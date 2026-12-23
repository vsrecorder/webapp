SHELL := /bin/bash

include .env.production
export

# .next を消すときは tsconfig.tsbuildinfo も一緒に消す。
# tsbuildinfo が .next/types/** を参照したまま残ると、次のビルドが
# 「File '.next/types/...' not found」で失敗する。
.PHONY: run
run:
	rm -rf .next tsconfig.tsbuildinfo
	pnpm run dev

.PHONY: build
build:
	pnpm run build

.PHONY: install
install:
	rm -rf node_modules .next tsconfig.tsbuildinfo
	pnpm install

.PHONY: clean
clean:
	rm -rf .next tsconfig.tsbuildinfo

#
# 入っている依存が、いまの Node と OS で動くかを確かめる(engines / os / cpu)。合わないものがあると失敗する。
# CI(pull_request-to-main-branch.yml の Check Engines)でも同じものを、本番と同じ Node の版で走らせている。
# 手元の Node が Dockerfile の版(FROM node:<版>-… AS base)と違うと、本番とは違う答えになる。
#
.PHONY: engines
engines:
	pnpm audit engines

#
# registry が非推奨にした依存を一覧する。表示だけで、出ても失敗にしない。
# firebase-admin の中の node-domexception は常に出るが、こちらでは直せない
# (firebase の中の OpenTelemetry の古い版は、firebase 13.4.0 で出なくなった。webapp #86)。
# 直接の依存(package.json に書いたもの)が出たら、置き換え先を見て直す。
#
# pnpm audit deprecations は registry に繋がらないと止まったまま戻らないので、DEPRECATIONS_TIMEOUT 秒で打ち切る
# (ふだんは 2 秒、パッケージ情報のキャッシュが空でも 5 秒ほど。2026-11-30 に測った)。
#
DEPRECATIONS_TIMEOUT ?= 60
# timeout(GNU coreutils)が無い環境(macOS の標準など)では、打ち切らずにそのまま実行する
# (付けたままにすると「timeout: command not found」で、確認を飛ばしたまま成功に見える)
timeout_for = $(if $(shell command -v timeout 2>/dev/null),timeout --foreground -k 5 $(1))

.PHONY: deprecations
deprecations:
	@$(call timeout_for,$(DEPRECATIONS_TIMEOUT)) pnpm audit deprecations; \
	status=$$?; \
	if [ $$status -eq 124 ] || [ $$status -eq 137 ]; then \
		echo "$(DEPRECATIONS_TIMEOUT) 秒で打ち切りました(registry に繋がらない可能性があります)。延ばすなら DEPRECATIONS_TIMEOUT=120"; \
	fi; \
	exit 0

.PHONY: image
image:
	docker build . -t vsrecorder/webapp:local \
		--build-arg NEXT_PUBLIC_FIREBASE_API_KEY="$(PROD_NEXT_PUBLIC_FIREBASE_API_KEY)" \
		--build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="$(PROD_NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN)" \
		--build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID="$(PROD_NEXT_PUBLIC_FIREBASE_PROJECT_ID)" \
		--build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="$(PROD_NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET)" \
		--build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="$(PROD_NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID)" \
		--build-arg NEXT_PUBLIC_FIREBASE_APP_ID="$(PROD_NEXT_PUBLIC_FIREBASE_APP_ID)" \
		--build-arg NEXT_PUBLIC_VAPID_PUBLIC_KEY="$(PROD_NEXT_PUBLIC_VAPID_PUBLIC_KEY)"
	docker push vsrecorder/webapp:local

#
# deploy は git pull だけを行い、残りは make を起動し直して deploy-pulled で行う。
#
# make は起動時に Makefile を読み切るので、同じ make の中で pull しても、その回の手順は
# pull する前の Makefile のままになる(deploy に手順を足したコミットは、最初のデプロイで
# その手順が走らない)。起動し直すと、pull した後の Makefile が読まれる。
# make deploy SKIP_IMAGE_CHECK=1 のようなコマンドラインの変数は、起動し直した側にも引き継がれる。
#
.PHONY: deploy
deploy:
	git pull --ff-only
	$(MAKE) deploy-pulled

.PHONY: deploy-pulled
deploy-pulled:
	git fetch --prune
	docker compose pull
	$(MAKE) verify-image
	$(MAKE) swap

#
# 本体のコンテナを、応答を止めずに作り直す(イメージか .env が変わっていなければ何もしない)。
#
# 新しい版の控えを先に立て、nginx の流す先を控えへ切り替えてから本体を作り直す。
# 手順と、途中で止まったときの扱いは scripts/deploy-swap.sh の冒頭を参照。
# .env の変更(機能の緊急停止用フラグなど)を止めずに反映するときも、これを使う。
# make up はその場で作り直すので速いが(10 秒ほど)、そのあいだ利用者には 503 が出る。
#
.PHONY: swap
swap:
	DEPLOY_SWAP_FROM_MAKE=1 ./scripts/deploy-swap.sh

#
# 取り込んだイメージが、いまチェックアウトしているコミットから作られたものかを確かめる。
#
# latest は「最後に push されたビルド」を指すだけで、どのコミットの中身かは名前から分からない。
# CI(For Staging)が終わる前や失敗した後に deploy すると、古いイメージのままコンテナを
# 作り直して「デプロイした」ことになってしまう。CI はイメージに元のコミットをラベル
# (org.opencontainers.image.revision)で刻んでいるので、それを HEAD と照らし合わせる。
# 食い違ったら、コンテナを作り直す前に止める(動いているコンテナには触らない)。
#
# わざと別のコミットのイメージを動かすとき(切り戻しなど)は、確認を飛ばす:
#   make deploy SKIP_IMAGE_CHECK=1
#
# DEPLOY_IMAGE は docker-compose.yml の image と揃えること。
#
DEPLOY_IMAGE ?= vsrecorder/webapp:latest

.PHONY: verify-image
verify-image:
	@image_rev="$$(docker image inspect '$(DEPLOY_IMAGE)' --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' 2>/dev/null || true)"; \
	head_rev="$$(git rev-parse HEAD)"; \
	echo "イメージの元コミット: $${image_rev:-(ラベル無し)}"; \
	echo "チェックアウト中    : $${head_rev}"; \
	if [ -n "$$image_rev" ] && [ "$$image_rev" = "$$head_rev" ]; then \
		exit 0; \
	fi; \
	if [ -n "$(SKIP_IMAGE_CHECK)" ]; then \
		echo "食い違っていますが、SKIP_IMAGE_CHECK が指定されているので続けます。"; \
		exit 0; \
	fi; \
	echo "エラー: $(DEPLOY_IMAGE) は、チェックアウト中のコミットから作られたものではありません。"; \
	echo "  GitHub Actions の For Staging が終わっているか(失敗していないか)を確かめてください。"; \
	echo "  このイメージのまま進めるなら: make deploy SKIP_IMAGE_CHECK=1"; \
	exit 1

#
# 起動直後の最初の閲覧者に初回レンダリングを負わせないための予熱。
#
# healthcheck(/health/web)が通っても、ホーム(/)はまだ一度も描かれていない。Next は
# 動的レンダリングのルートを最初のリクエストで組み立てるため、その1人が待たされる。
#
# pm2 が cluster で2プロセス動いており、リクエストはプロセスに振り分けられる。
# 片方だけ温めても、もう片方に当たった人が同じ目に遭うので複数回叩く。
# 失敗してもデプロイ自体は成功扱いにする(予熱は最適化であって、可否の判定ではない)。
# 実行用イメージはディストロレスで wget が無いので、コンテナの node に fetch させる。
#
# 画像の最適化 API(/_next/image)も同じように温める。Next はプロセスごとに、最初の画像リクエストで
# ディスク上の画像キャッシュ(volume の .next/cache/images)を全件読み込んでから応答する
# (容量上限の管理のため。next/dist/server/image-optimizer.js の initCacheEntries)。
# キャッシュは volume でデプロイをまたいで残るので、溜まった分だけ待たされる。
# 2026-11-25 の本番(6,446件・382MB)では、起動後の最初の1件がキャッシュ済みの画像でも 5〜16 秒かかっていた。
# 読み込みはプロセスごとなので、こちらも複数回叩く。URL は実在する画像でなければならない
# (400/404 になるリクエストでは読み込みが済まない)。ヘッダーのアイコンを使う。
# pm2 がメモリ上限でプロセスを立ち上げ直したときの分までは温められない。
#
# 温める相手。入れ替えのあいだは控え(webapp-standby)も温める(scripts/deploy-swap.sh)。
# 控えは profiles で隠してあるので --profile を付ける(本体だけを相手にするときも害は無い)。
WARMUP_SERVICE ?= webapp

WARMUP_IMAGE_URL = http://127.0.0.1:3003/_next/image?url=https%3A%2F%2Fxx8nnpgt.user.webaccel.jp%2Fimages%2Ficons%2Ficon.png&w=48&q=75

.PHONY: warmup
warmup:
	for i in 1 2 3 4; do \
		docker compose --profile standby exec -T $(WARMUP_SERVICE) node -e "fetch('http://127.0.0.1:3003/',{signal:AbortSignal.timeout(30000)}).then(r=>r.arrayBuffer()).catch(()=>{})" || true; \
	done
	for i in 1 2 3 4; do \
		docker compose --profile standby exec -T $(WARMUP_SERVICE) node -e "fetch('$(WARMUP_IMAGE_URL)',{signal:AbortSignal.timeout(60000)}).then(r=>r.arrayBuffer()).catch(()=>{})" || true; \
	done

#
# カード画像のキャッシュを温める。
#
# 今環境の入賞デッキに入っているカードの印刷（バトラボ /api/cards/prints、約 1,900 枚）を、
# サムネイル用（w=256）とモーダル用（w=828）の 2 サイズで最適化 API に通しておく。
# 最適化の初回は 1 枚 300〜540ms かかって直リンクより遅いので、利用者に引かせない。
# 温めた画像は next.config の minimumCacheTTL（30 日）のあいだ残る。
# ホストに node は無いので、コンテナの node に stdin でスクリプトを渡して走らせる。
# 毎日 05:17 JST に cron で回す（crontab は本番ホストの ubuntu ユーザー）。デプロイ直後にも手で流せる。
#
.PHONY: warm-images
warm-images:
	docker compose exec -T webapp node --input-type=module - < scripts/warm-card-images.mjs

.PHONY: restart
restart:
	docker compose down
	docker compose up -d

.PHONY: up
up:
	docker compose up -d

.PHONY: down
down:
	docker compose down
