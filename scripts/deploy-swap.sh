#!/bin/bash
#
# 本体のコンテナ(webapp)を、応答を止めずに作り直す。make deploy・make swap から呼ぶ。
#
# docker compose up で本体を作り直すと、古いコンテナが止まってから新しいコンテナが応答できるまで、
# nginx は 502 を返すしかない(2026-11-25〜12-23 の 29 日間で、webapp の入れ替えのたびに計 47 本。
# 記録の保存の POST も含む)。そこで、新しい版の「控え」を先に立てて、そちらへ流してから本体を作り直す。
#
#   1. 控え(webapp-standby、127.0.0.1:3004)を新しい版で起動し、温める
#   2. 旗のファイルを置く       → nginx はここから先の要求を控えへ流す
#   3. 本体を作り直し、温める
#   4. 旗のファイルを消す       → 要求が本体へ戻る
#   5. 控えを消す
#
# 流す先は nginx が要求ごとに旗のファイルの有無で決める(proxy リポジトリの
# sites-enabled/vsrecorder.mobi の「入れ替えのあいだの切り替え」)。reload が要らないので sudo も要らない。
# 応答の途中の要求は切り替える前の宛先で最後まで処理されるので、切り替えのあと少し待ってから止める。
#
# 新しい版が起動しない・API に届かないときは、1 で止まる。本体には触らないので、利用者には古い版が出続ける
# (以前は、起動しない版をデプロイすると本体ごと落ちていた)。
#
# 3 で本体が立たないときは、旗を残したまま止まる。控え(新しい版)が応答を続けるので、
# 原因を直してから流し直す(控えが動いていれば、流し直しは 3 から続ける)。
# 古い版へ戻すなら、戻し先のイメージに latest を付け直して `make swap`(pull はしない)。
#
# nginx が旗を見ない環境(proxy の deploy.sh を流す前の本番、開発機)では、従来どおりその場で作り直す。
#
# make から呼ぶこと。Makefile は .env.production を読み込んで export しており、compose が受け取る
# 環境変数がそれで決まる。直接流すと、本体と違う環境変数でコンテナを作ってしまう。
#
set -euo pipefail

cd "$(dirname "$0")/.."

SERVICE=webapp
STANDBY=webapp-standby
MAIN_URL=http://127.0.0.1:3003/health/web
STANDBY_URL=http://127.0.0.1:3004/health/web
#
# API(nginx 経由の core-apiserver)と DB まで届くかを見る口(src/app/health/route.ts)。
# 控えは本体と別のネットワークに置くので、そこから API に届くのを、切り替える前に確かめる。
#
MAIN_API_URL=http://127.0.0.1:3003/health
STANDBY_API_URL=http://127.0.0.1:3004/health

# 旗の置き場。nginx の設定に書いたパスと揃える
FLAG_DIR=${DEPLOY_FLAG_DIR:-/run/vsrecorder-deploy}
FLAG=$FLAG_DIR/webapp-standby
# nginx がこの旗を見る設定になっているかを確かめるファイルと、そこに書いてあるはずの旗のパス
# (nginx をコンテナで動かす試験では、nginx から見たパスが FLAG と違うので分けてある)
NGINX_SITE=${DEPLOY_NGINX_SITE:-/etc/nginx/sites-enabled/vsrecorder.mobi}
NGINX_FLAG=${DEPLOY_NGINX_FLAG:-$FLAG}
# 控えのログの控え。消す前に、控えの直近の分をここへ写す。
# 入れ替えのあいだの要求は控えが処理しているので、反映直後のエラーを調べるときはここも見る。
# (ログは journald にも残る(journalctl -t webapp)。本体と控えは同じ tag なので、
# 控えの分だけ見るなら journalctl -t webapp CONTAINER_NAME=webapp-webapp-standby-1)
STANDBY_LOG=$FLAG_DIR/webapp-standby.last.log
#
# 切り替えてから止めるまでに待つ秒数(応答の途中の要求を終わらせる)。
# nginx は上流の応答を受け取りきってから利用者へ送るので、上流が抱える時間は短い
# (2026-12 の本番 8 日分・88 万本で、10 秒を超えたのは利用者側の受信が遅い静的ファイルと画像だけ)。
#
DRAIN_SECONDS=${DEPLOY_DRAIN_SECONDS:-10}
#
# 控えを立てる前に要る空きメモリ(MB)。入れ替えのあいだは本体と控えが同時に動く。
# 起動して温めた直後のコンテナは 300MB 前後(上限は 1GiB)。同じホストに PostgreSQL が居るので、
# 足りないときは始めない(2026-11-02 に、別のサービスのビルドでメモリを使い切って障害になった)。
#
MIN_AVAILABLE_MB=${DEPLOY_MIN_AVAILABLE_MB:-700}
#
# コンテナが healthy になるのを待つ上限(秒)。healthcheck の start_period(60 秒)より長くする。
# 上限が無いと、起動に失敗して再起動を繰り返すコンテナを待ち続けて、デプロイが終わらない。
#
WAIT_TIMEOUT=${DEPLOY_WAIT_TIMEOUT:-180}

if [ -z "${DEPLOY_SWAP_FROM_MAKE:-}" ]; then
	echo "make deploy か make swap から呼んでください(compose に渡す環境変数を Makefile が決めています)。" >&2
	exit 2
fi

log() { echo "[deploy-swap $(date +%H:%M:%S)] $*"; }

# 控えは profiles で隠してあるので、控えを扱うときは --profile を付ける
compose() { docker compose --profile standby "$@"; }

# 動いているコンテナの ID(無ければ空)
container_id() { compose ps -q "$1" 2>/dev/null | head -n 1; }

is_healthy() {
	local id
	id=$(container_id "$1")
	[ -n "$id" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null)" = healthy ]
}

# nginx を通さずに、ホストのポートから直接確かめる(nginx が使う経路と同じ)
responds() { curl -fsS -o /dev/null --max-time 10 "$1"; }

warm() { "${MAKE:-make}" -s warmup WARMUP_SERVICE="$1"; }

# 本体が、いまの設定とイメージで作ったものと同じなら 0
main_is_current() {
	local id image
	id=$(container_id "$SERVICE")
	[ -n "$id" ] || return 1
	image=$(compose config --images "$SERVICE" | head -n 1)
	[ "$(docker inspect -f '{{.Image}}' "$id")" = "$(docker image inspect -f '{{.Id}}' "$image")" ] || return 1
	[ "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.config-hash"}}' "$id")" = "$(compose config --hash "$SERVICE" | awk '{print $2}')" ]
}

swap_supported() {
	[ -d "$FLAG_DIR" ] && [ -w "$FLAG_DIR" ] && grep -qsF "$NGINX_FLAG" "$NGINX_SITE"
}

remove_standby() {
	local id networks
	id=$(compose ps -aq "$STANDBY" 2>/dev/null | head -n 1)
	[ -n "$id" ] || return 0
	networks=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}} {{end}}' "$id" 2>/dev/null || true)
	compose logs --no-color --no-log-prefix --tail 5000 "$STANDBY" >"$STANDBY_LOG" 2>&1 || true
	compose rm -sf "$STANDBY"
	# 控え専用のネットワークは、控えを消したら要らない(残っても害は無いので、消せなくても続ける)
	for n in $networks; do docker network rm "$n" >/dev/null 2>&1 || true; done
}

if ! swap_supported; then
	log "nginx が控えへの切り替えに対応していないので、その場で作り直します(数秒のあいだ 503 になります)。"
	docker compose up -d --no-deps --wait --wait-timeout "$WAIT_TIMEOUT" "$SERVICE"
	warm "$SERVICE"
	exit 0
fi

# 同時に 2 つ流さない。あとから来たほうが、応答中の控えを消してしまう
exec 9>"$FLAG_DIR/.$SERVICE.lock"
if ! flock -n 9; then
	log "ほかの入れ替えが進行中です。終わってから流し直してください。" >&2
	exit 1
fi

#
# 途中で止まったとき(失敗・Ctrl-C・ssh の切断)に、応答に使っていない控えを動かしたままにしない。
# 控えは本体と同じようにメモリを持つので、残すと次のデプロイまで空きを減らし続ける。
# 旗があるあいだは控えが応答しているので触らない。止めるだけで消さないので、ログは読める。
#
standby_touched=""
on_exit() {
	local status=$?
	trap - EXIT
	if [ "$status" -ne 0 ] && [ -n "$standby_touched" ] && [ ! -e "$FLAG" ]; then
		log "応答に使っていない控えを止めます(消さないので、ログは読めます)。" >&2 || true
		compose stop "$STANDBY" >/dev/null 2>&1 || true
	fi
	exit "$status"
}
trap on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

resume=""
if [ -e "$FLAG" ]; then
	if is_healthy "$STANDBY" && responds "$STANDBY_URL"; then
		log "前回の入れ替えが途中で止まっています(控えが応答中)。本体の作り直しから続けます。"
		resume=1
		standby_touched=1
	else
		log "旗が残っていますが控えが応答していません。旗を消して本体へ戻します。"
		rm -f "$FLAG"
	fi
fi

if [ -z "$resume" ]; then
	if main_is_current && is_healthy "$SERVICE"; then
		log "本体はすでにこの版・この設定で動いています。入れ替えは要りません。"
		remove_standby
		exit 0
	fi

	if [ -z "$(container_id "$SERVICE")" ]; then
		log "本体が動いていないので、そのまま起動します。"
		docker compose up -d --no-deps --wait --wait-timeout "$WAIT_TIMEOUT" "$SERVICE"
		warm "$SERVICE"
		remove_standby
		exit 0
	fi

	available_mb=$(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo)
	if [ "$available_mb" -lt "$MIN_AVAILABLE_MB" ]; then
		log "空きメモリが ${available_mb}MB で、控えを立てるのに要る ${MIN_AVAILABLE_MB}MB に足りません。本体には触らずに止めます。" >&2
		log "それでも進めるなら make swap DEPLOY_MIN_AVAILABLE_MB=<値>、その場で作り直すなら make up(そのあいだ 503 になります)。" >&2
		exit 1
	fi

	log "1/5 控えを新しい版で起動します。"
	standby_touched=1
	if ! compose up -d --no-deps --force-recreate --wait --wait-timeout "$WAIT_TIMEOUT" "$STANDBY"; then
		log "控えが起動しません。本体には触っていないので、利用者にはいまの版が出続けています。" >&2
		log "ログ: docker compose --profile standby logs --tail 50 $STANDBY" >&2
		exit 1
	fi
	warm "$STANDBY"
	if ! responds "$STANDBY_URL"; then
		log "控えが $STANDBY_URL に応答しません。本体には触らずに止めます。" >&2
		exit 1
	fi
	# 本体からは届くのに控えからだけ届かないなら、控えのネットワークからの経路の問題なので切り替えない
	# (本体からも届かないなら控えのせいではないので、そのまま進める)
	if ! responds "$STANDBY_API_URL" 2>/dev/null; then
		if responds "$MAIN_API_URL" 2>/dev/null; then
			log "控えから API に届きません(本体からは届いています)。本体には触らずに止めます。" >&2
			log "ログ: docker compose --profile standby logs --tail 50 $STANDBY" >&2
			exit 1
		fi
		log "控えから API に届きませんが、本体からも届いていないので、そのまま進めます。"
	fi

	log "2/5 要求を控えへ切り替えます(${DRAIN_SECONDS} 秒待って、本体が受けた要求を終わらせます)。"
	touch "$FLAG"
	sleep "$DRAIN_SECONDS"
fi

#
# 本体を止める前に、控えがまだ応答しているのを確かめる。待っているあいだに控えが落ちていると、
# 本体を止めた時点で全部の要求が 502 になる。落ちていたら旗を消して、本体のまま終える。
#
if ! responds "$STANDBY_URL"; then
	rm -f "$FLAG"
	log "控えが応答しなくなりました。旗を消して本体へ戻しました(本体は作り直していません)。" >&2
	exit 1
fi

log "3/5 本体を作り直します。"
if ! docker compose up -d --no-deps --wait --wait-timeout "$WAIT_TIMEOUT" "$SERVICE" || ! responds "$MAIN_URL"; then
	log "本体が起動しません。控え(新しい版)が応答を続けています。旗は残してあります: $FLAG" >&2
	log "原因を直してから、もう一度 make deploy を流してください(本体の作り直しから続けます)。" >&2
	exit 1
fi
warm "$SERVICE"

log "4/5 要求を本体へ戻します(${DRAIN_SECONDS} 秒待って、控えが受けた要求を終わらせます)。"
rm -f "$FLAG"
sleep "$DRAIN_SECONDS"

log "5/5 控えを消します。"
remove_standby

log "入れ替えが終わりました。"
