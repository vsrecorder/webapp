# syntax=docker.io/docker/dockerfile:1

#
# ビルド用は Debian(glibc)、実行用はディストロレス(gcr.io/distroless/nodejs26-debian13)。
#
# 実行用イメージにはシェルもパッケージマネージャも busybox も入っていない。
# 侵入されても足場になるコマンドが無く、OS パッケージ由来の脆弱性もほぼ無くなる。
# 代わりに `docker exec ... sh` や wget は使えないので、コンテナの中で何かするときは
# node に直接やらせる(docker-compose.yml の healthcheck、Makefile の warmup を参照)。
#
# ビルド側を alpine(musl)にしてはいけない。sharp などのネイティブモジュールは
# 依存を入れた libc 向けのバイナリが入るので、実行側(glibc)で読み込めなくなる。
# Debian の版(trixie = 13)もディストロレスの debian13 と揃えている。
#
# Node の版: ディストロレスのタグはメジャー版までしか選べない(nodejs26)。タグだけで指すと、
# パッチ版も OS のライブラリも「イメージを作り直した時点の最新」になり、同じコミットから
# 違う中身ができる。ダイジェストで固定し、更新は Dependabot の PR で受ける
# (.github/dependabot.yml の docker。公開直後の版を黙って取り込まないのは npm の依存と同じ方針)。
#
# ビルド側(base)の Node を上げるときは、下の runtime のダイジェストも
# その版以上の Node が入ったものへ上げること。ずれていると prep 段の検査でビルドが落ちる。
# いまのダイジェストの中身: Node 26.15.1(2026-12-22 に確認)。
# 最新のダイジェストは次で分かる(先頭の Digest。プラットフォーム別ではなく index のもの):
#   docker buildx imagetools inspect gcr.io/distroless/nodejs26-debian13:latest
#
# CI の lint・テスト(.github/workflows/pull_request-to-main-branch.yml)は、下の行から Node の版を
# 読んで同じ版で走る。`FROM node:<x.y.z>-… AS base` の形を変えると、読み取れずに CI が落ちる。
#
FROM node:26.15.1-trixie-slim AS base

#
# pnpm は corepack 経由で、package.json の packageManager に書いた版を使う。
# Node 25 から corepack は Node に同梱されなくなった(node:26 のイメージにも入っていない)ので、npm で入れる。
# 版を固定するのは、ビルドのたびに入るものが変わらないようにするため(use-up の apps/web と同じ)。
# 上げるときは手元の corepack と揃える(corepack --version)。
#
# pnpm 12 は Node のスクリプトではなく単体の実行ファイル(約 60MB)で、corepack は最初に pnpm を使ったときに
# その実行ファイルを registry から取ってくる(pnpm が署名を確かめる)。版と整合性は pnpm-lock.yaml の先頭の文書にも記録される。
# 取ってくるのは下の pnpm 段の 1 回だけにする。置き場所(COREPACK_HOME)はここで決めておく。
#
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    COREPACK_HOME=/opt/corepack
RUN npm install -g corepack@0.36.0 && corepack enable pnpm

FROM gcr.io/distroless/nodejs26-debian13:latest@sha256:351a33934f885827006929ac6195ad0b6dacd860f039285affa9ff7f23daa578 AS runtime

#
# pnpm の実行ファイルを 1 回だけ取ってくる段。deps と builder はここから始める。
#
# 以前は deps と builder が別々に取っていた(1 回のビルドで 2 回、計 120MB)。builder はソースを 1 行変えても
# 作り直されるので、レイヤキャッシュが効く手元でも毎回取りに行っていた。ここは package.json(packageManager)が
# 変わったときだけ作り直される。base に入れないのは、package.json の変更で prep 段(pm2 の導入)まで作り直さないため。
#
FROM base AS pnpm
WORKDIR /app
COPY package.json ./
RUN pnpm --version

# Install dependencies only when needed
FROM pnpm AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# package.json の "deepmerge": "file:vendor/deepmerge" が指す先。pnpm install の前に要る
# (pnpm は vendor/deepmerge の中身を node_modules/.pnpm へ写して使う)。
COPY vendor ./vendor
# pnpm-workspace.yaml の patchedDependencies が指すパッチ。これも pnpm install の前に要る
# (無いと ENOENT で落ちる)。
COPY patches ./patches

# --frozen-lockfile: pnpm-lock.yaml と package.json / pnpm-workspace.yaml が食い違っていたら、lock を書き換えずに落とす
RUN pnpm install --frozen-lockfile

# Rebuild the source code only when needed
FROM pnpm AS builder

ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY

ENV NEXT_PUBLIC_FIREBASE_API_KEY=$NEXT_PUBLIC_FIREBASE_API_KEY
ENV NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ENV NEXT_PUBLIC_FIREBASE_PROJECT_ID=$NEXT_PUBLIC_FIREBASE_PROJECT_ID
ENV NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=$NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
ENV NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=$NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ENV NEXT_PUBLIC_FIREBASE_APP_ID=$NEXT_PUBLIC_FIREBASE_APP_ID
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the build.
# ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm run build

#
# 実行用イメージに載せるファイルを、所有者・権限込みで組み立てる段。
#
# ディストロレスにはシェルが無く RUN が使えない(mkdir も chown も npm もできない)ので、
# 必要なものはここで全部作り、runner へは COPY だけで持ち込む。
#
FROM base AS prep

#
# 実行側の Node が、ビルド側(base)より古くないことを確かめる。
#
# 実行側の版はディストロレスのダイジェストで決まるので、base のタグだけ上げても
# 本番で動く Node は変わらない。セキュリティリリースで base を上げたのに実行側が
# 古いまま、という取りこぼしをビルドの失敗で気付けるようにする。
# メジャーが違う場合も落とす(nodejs26 のタグを変え忘れている)。
# 実行側の方が新しいのは構わない(Dependabot がダイジェストだけ先に上げた場合)。
#
RUN --mount=type=bind,from=runtime,source=/nodejs/bin/node,target=/tmp/runtime-node \
  node -e 'const [b, r] = process.argv.slice(1).map((v) => v.split(".").map(Number)); \
    const older = r[0] !== b[0] || r[1] < b[1] || (r[1] === b[1] && r[2] < b[2]); \
    console.log("Node: build " + b.join(".") + " / runtime " + r.join(".")); \
    if (older) { console.error("実行側(distroless)の Node がビルド側より古い、またはメジャーが違います。runtime のダイジェストを上げてください。"); process.exit(1); }' \
  "$(node -p process.versions.node)" "$(/tmp/runtime-node -p process.versions.node)"

#
# pm2 は npm が無い実行用イメージでは入れられないので、ここで入れて丸ごと運ぶ。
#
# 版は docker/pm2/package-lock.json で、pm2 が依存するパッケージごと固定する。
# 以前は `npm install -g pm2` で、ビルドのたびにその時点の最新版(依存も含む)が入っていた。
# 同じコミットから違う中身のイメージができ、公開直後の版が本番の pid 1 にそのまま入る
# (npm の依存に掛けている 7 日の cooldown が、ここだけ効いていなかった)。
# 更新は Dependabot の PR で受ける(.github/dependabot.yml の /docker/pm2)。
# 手で上げるときは docker/pm2 で package.json の版を書き換え、`npm install --package-lock-only`。
#
# package.json の overrides は、pm2 の依存の脆弱性への対応。pm2 は最新の 7.1.4 でも下の3つを
# 修正前の版に固定していて、pm2 を上げても直らないので上書きしている。
#   semver  7.8.6 以上  範囲の解析の ReDoS(GHSA-rfgr-cjwv-66j6)
#   ws      8.23.2 以上 細工したフレームでの停止・メモリの枯渇(GHSA-w7p6-25gg-jppr、GHSA-rx28-c24h-x234)
#   js-yaml 4.3.3 以上  細工した YAML での CPU・メモリの枯渇(GHSA-2xrw-5p2q-h55j)
# pm2 が修正済みの版を指定するようになったものから、overrides の行を消して lock を作り直す。
#
# アプリの依存は pnpm に移したが(2026-11-30)、ここは npm のまま残している。
# pm2 はアプリから import しない独立した道具で、本番の pid 1 として動く。pnpm にすると node_modules が
# シンボリックリンクで組まれた形に変わり、runner への COPY やメモリ上限での入れ替えを確かめ直す必要がある。
# また docker/pm2 で pnpm を走らせると、上の階層にあるアプリ側の pnpm-workspace.yaml を拾ってしまう。
#
COPY docker/pm2/package.json docker/pm2/package-lock.json /opt/pm2/
RUN cd /opt/pm2 && npm ci --omit=dev --no-audit --no-fund

#
# 実行ユーザ nextjs(uid 1001)。ディストロレス既定の nonroot(uid 65532)にしないのは、
# 本番の named volume(.next/cache)の中身が uid 1001 所有で溜まっているため。
# uid を変えると書けなくなり、キャッシュが黙って一切効かなくなる。
#
# passwd にも載せる。載っていない uid で動かすと HOME が決まらず(pm2 は $HOME/.pm2 に
# ソケットとログを置く)、os.userInfo() も例外になる。
# ディストロレスの passwd / group に 1 行ずつ足したものを作って差し替える。
#
COPY --from=runtime /etc/passwd /etc/group /out/etc/
RUN echo 'nextjs:x:1001:1001:nextjs:/home/nextjs:/sbin/nologin' >> /out/etc/passwd \
  && echo 'nodejs:x:1001:' >> /out/etc/group \
  && mkdir -p /out/home/nextjs

COPY --from=builder /app/public /out/app/public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=1001:1001 /app/.next/standalone /out/app/
COPY --from=builder --chown=1001:1001 /app/.next/static /out/app/.next/static
COPY --chown=1001:1001 ecosystem.config.cjs /out/app/

#
# Next のサーバキャッシュ(.next/cache)の置き場所を、所有者付きで先に作っておく。
#
# ここには fetch の結果(revalidate 付きで取った上流の応答)と、next/image の最適化結果が入る。
# 中身はアプリが実行時に作るため、イメージにこのディレクトリが無いまま docker の
# named volume を割り当てると、docker がマウント先を root 所有で作ってしまい、
# nextjs ユーザ(uid 1001)が書けずキャッシュが一切効かなくなる。
# イメージ側に正しい所有者で存在させておくと、volume の初期化時にその所有者が引き継がれる。
#
# 永続化する理由は docker-compose.yml の volumes を参照。
#
RUN mkdir -p /out/app/.next/cache && chown -R 1001:1001 /out/app/.next/cache

# Production image, copy all the files and run next
FROM runtime AS runner
WORKDIR /app

ENV NODE_ENV=production
# Uncomment the following line in case you want to disable telemetry during runtime.
# ENV NEXT_TELEMETRY_DISABLED=1

#
# node を PATH に通す。ディストロレスの node は /nodejs/bin にあり、既定の PATH には無い。
# healthcheck・`make warmup`・`make warm-images` が `node` の名前で呼ぶほか、
# pm2 も子プロセスの起動に PATH 上の node を探す。
#
ENV PATH=/nodejs/bin:$PATH

#
# pm2 が使う pidusage は、起動時に `getconf CLK_TCK` / `getconf PAGESIZE` をシェル経由で呼ぶ。
# シェルが無いので必ず失敗し、既定値(100 / 4096)に落ちる。x86_64・arm64(4K ページ)の
# Linux では実際の値と同じなので、max_memory_restart の判定は狂わない(起動して確認済み)。
# 失敗のたびにスタックトレースがログへ出るので、それだけ止める。
#
ENV PIDUSAGE_SILENT=1

#
# もう一つ、pm2 はプロセスを止めるとき `ps` で子孫をたどって一緒に止める。ps も無いので、
# 最初の停止時に「[TreeKill] ps unavailable ... children may be orphaned」と 1 回だけ出て、
# 対象の pid だけを止める動きになる(pm2 が想定している縮退動作)。
# next-server は子プロセスを作らないので取り残しは出ない(/proc で全プロセスの親が
# pm2 = pid 1 であることを確認済み。メモリ上限での入れ替え・docker stop とも正常)。
# 子プロセスを作る処理を足すときは、ここを思い出すこと。
#

#
# glibc の malloc が使うアリーナ(スレッドごとのメモリ置き場)を 2 つまでに抑える。
#
# 既定ではスレッド数に応じてアリーナが増え(64bit は CPU 数 × 8 まで)、sharp(libvips)の
# 画像処理のように複数スレッドが大きな確保と解放を繰り返すと、解放した分が OS へ返らず
# RSS が膨らんだままになる(sharp の文書にも glibc の断片化として書かれている)。
# alpine(musl)のときには無かった問題で、ディストロレス(glibc)にした直後の本番で
# ワーカーの RSS が 25 分で 282MB まで伸びた(alpine は 9 日稼働後で 176MB)。
# pm2 の max_memory_restart(384M。ecosystem.config.cjs)に届くと、ワーカーが入れ替わる。
#
# 同じ負荷(画像最適化 約 1,000 回)をかけた後の 1 ワーカーあたりの RSS(2026-11-13、手元):
#   alpine 約 245MB / glibc 既定 約 305MB / この設定 約 265MB
# 処理時間は変わらなかった(カード画像 320 枚: 5.4 秒 → 5.3 秒)。
# jemalloc(LD_PRELOAD)は負荷後に約 230MB まで戻るが、負荷中のピークが 331MB と最も高く、
# ライブラリを別途持ち込む必要もあるので採らなかった。
#
ENV MALLOC_ARENA_MAX=2

# ステージをまたぐ COPY は元の所有者をそのまま引き継ぐ(prep で付けた uid 1001 が残る)。
COPY --from=prep /out/etc/passwd /out/etc/group /etc/
COPY --from=prep --chown=1001:1001 /out/home/nextjs /home/nextjs
# pm2 本体は /opt/pm2/node_modules/pm2、その依存は隣(/opt/pm2/node_modules/*)に並ぶ
COPY --from=prep /opt/pm2 /opt/pm2
COPY --from=prep /out/app /app

USER nextjs

EXPOSE 3003

ENV PORT=3003

# server.js is created by next build from the standalone output
# https://nextjs.org/docs/pages/api-reference/config/next-config-js/output
ENV HOSTNAME="0.0.0.0"

# ENTRYPOINT はディストロレス既定の /nodejs/bin/node。シェルが無いので
# pm2-runtime の shebang(#!/usr/bin/env node)は解決できず、node の引数として渡す。
CMD ["/opt/pm2/node_modules/pm2/bin/pm2-runtime", "start", "ecosystem.config.cjs"]
