# VSRecorder Webapp

ポケモンカードの対戦記録を作成・管理できる Web サービス **VSRecorder** のフロントエンドアプリケーションです。

## 概要

VSRecorder は、ポケモンカードゲームの対戦記録を残すための Web サービスです。

本リポジトリ（`webapp`）はそのフロントエンド（および BFF 相当の API ルート）を担当し、コア機能は別リポジトリの `core-apiserver` が提供します。

### 主な機能

- **デッキ登録**: 公式サイトで発行したデッキコードを使ってデッキを登録
- **対戦記録の作成**: ジムバトル・トレーナーズリーグ・シティリーグなどの公式イベントに紐づく対戦記録を作成
- **勝敗の記録**: 使用デッキ・対戦相手のデッキ情報・勝敗を記録
- **シティリーグ結果 / 対戦環境分析（β機能）の閲覧**: 2027 シーズン以降の入賞デッキには、姉妹サービスのバトラボ（vslab）が分類ルールで決めたデッキの種類（主デッキ・型・スプライト）を添える
- **統計・グラフ表示**: 戦績を可視化

## 技術スタック

| 分類           | 使用技術                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------- |
| フレームワーク | [Next.js 16](https://nextjs.org)（App Router / standalone 出力 / バンドラは webpack）     |
| 言語           | TypeScript / React 19                                                                     |
| UI             | HeroUI, Tailwind CSS 4, Framer Motion, Swiper                                             |
| 認証           | NextAuth (Auth.js) v5 + Firebase Authentication（Credentials プロバイダ, IDトークン検証） |
| データ取得     | SWR                                                                                       |
| グラフ         | Chart.js / react-chartjs-2, Recharts                                                      |
| ストレージ     | さくらのクラウド オブジェクトストレージ（S3 互換, AWS SDK）                               |
| インフラ       | Docker / Docker Compose, PM2                                                              |

## ディレクトリ構成

```
src/
├── app/
│   ├── api/            # API ルート（core-apiserver へのプロキシ / BFF）
│   ├── components/     # UI コンポーネント（Atomic Design: atoms/molecules/organisms/templates）
│   ├── contexts/       # React Context
│   ├── hooks/          # カスタムフック
│   ├── handlers/       # イベント/データハンドラ
│   ├── types/          # 型定義
│   ├── utils/          # ユーティリティ
│   ├── auth.ts         # NextAuth 設定
│   ├── records/        # 対戦記録ページ
│   ├── decks/          # デッキページ
│   ├── deck_meta/      # 対戦環境分析（β機能）ページ
│   ├── cityleague_results/  # シティリーグ結果ページ
│   ├── users/          # ユーザーページ
│   └── ...             # terms / privacy / policy / credits など
└── firebase/           # Firebase 初期化
```

## セットアップ

### 必要環境

- Node.js 26 系（Dockerfile ではビルドが `node:26.15.1-trixie-slim`、実行がディストロレスの `gcr.io/distroless/nodejs26-debian13`）
- pnpm（版は `package.json` の `packageManager` で固定。`corepack enable pnpm` で入れると、その版が使われる）

### 環境変数

`.env.sample` をもとに環境変数を設定します。主な変数は以下のとおりです。

| 変数                                                                     | 説明                                               |
| ------------------------------------------------------------------------ | -------------------------------------------------- |
| `VSRECORDER_DOMAIN` / `VSRECORDER_JWT_SECRET`                            | バックエンド（core-apiserver）連携用               |
| `VSRECORDER_UPSTREAM_ORIGIN`                                             | サーバ側から core-apiserver へ直接つなぐオリジン（任意。未設定なら `https://VSRECORDER_DOMAIN` 経由） |
| `VSLAB_ORIGIN`                                                           | バトラボ（vslab）のオリジン。シティリーグ結果の入賞デッキに添えるデッキ分類と、「類似デッキ」（類似している入賞デッキ。デッキ詳細・大会結果の入賞デッキから開く）を引く（任意。未設定なら `https://lab.vsrecorder.mobi`） |
| `AUTH_URL` / `AUTH_SECRET` / `AUTH_TRUST_HOST`                           | NextAuth (Auth.js) 設定                            |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Firebase Admin SDK（サービスアカウント）           |
| `NEXT_PUBLIC_FIREBASE_*`                                                 | クライアント用 Firebase 設定                       |
| `SAKURA_OBJECTSTORAGE_*`                                                 | さくらのクラウド オブジェクトストレージ（S3 互換） |

> **注意**: Firebase Admin SDK には、`verifyIdToken` / `updateUser` / `deleteUser` に必要な最小権限（例: `roles/firebaseauth.admin`）のみを持つ専用サービスアカウントを使用してください。App Engine default service account（Editor ロール）は使用しないこと。

### インストール

```bash
pnpm install
# または（node_modules と .next を消してから入れ直す）
make install
```

依存の上書き（`overrides`）と、インストール時にスクリプトを実行してよい依存（`allowBuilds`）は
`pnpm-workspace.yaml` に書く。pnpm 11 以降は package.json の `overrides` を読まない。

pnpm は package.json に書いていないパッケージを import できない（npm のように、依存の依存がたまたま
`node_modules` の直下に並んで import できてしまう、ということが起きない）。`@heroui/react` に含まれる
部品でも、`@heroui/spinner` のように個別のパッケージから import するなら package.json に足す。
`@heroui/theme` も同じ理由で直接の依存にしている。`src/app/globals.css` の `@source` が
`node_modules/@heroui/theme` を読むので、ここに無いと HeroUI の部品が使うクラスが CSS から黙って抜ける
（ビルドは通り、CSS が半分ほどの大きさになる）。
`@internationalized/date` は `@heroui/date-picker` と同じ版に固定している（版がずれると、
`CalendarDate` を DatePicker に渡すところで型が合わなくなる）。

## 開発

```bash
pnpm run dev
# または（.next を削除してから起動）
make run
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開くとアプリが表示されます。

## ビルド

```bash
pnpm run build   # make build
```

## スクリプト

| コマンド        | 説明                                         |
| --------------- | -------------------------------------------- |
| `pnpm run dev`   | 開発サーバの起動                             |
| `pnpm run build` | 本番ビルド                                   |
| `pnpm run start` | ビルド済みの standalone 出力をローカルで起動 |
| `pnpm run lint`  | Lint 実行                                    |
| `pnpm test`      | テスト実行(vitest)                           |
| `pnpm run test:watch` | テストを監視モードで実行                |
| `make engines`   | 依存がいまの Node・OS で動くかを確認(合わないと失敗。CI でも実行) |
| `make deprecations` | 非推奨になった依存を一覧(表示だけ)        |

`pnpm run start` は `next start` ではなく `.next/standalone/server.js` を直接起動する。
`output: "standalone"` を使っている場合 `next start` は動作せず、Next.js 16 は
「`next start` does not work with `output: standalone`」と警告して案内する。

standalone 出力には `.next/static` が含まれず、`public/` もビルドがトレースした
一部のファイルしか入らない。Dockerfile が両方を別途コピーしているのと同じ理由で、
このスクリプトも起動前に `public/` と `.next/static` をコピーしている。
コピー内容を変えるときは Dockerfile 側と揃えること。


- `scripts/warm-card-images.mjs` — カード画像のキャッシュを温める。今環境の入賞デッキが使う印刷（バトラボ `/api/cards/prints`）を next/image の最適化 API に 2 サイズで通しておく。本番では `make warm-images`（毎日 05:17 JST の cron と、デプロイ直後）。手元では `WARM_ORIGIN=https://local.vsrecorder.mobi VSLAB_ORIGIN=http://localhost:6757 WARM_LIMIT=20 node scripts/warm-card-images.mjs`

## テスト

テストランナーは vitest(`vitest.config.ts`)。テストは実装ファイルの隣に `*.test.ts` / `*.test.tsx`
で置く(`src/app/utils/date.test.ts` など)。既定の実行環境は node で、フックやコンポーネントの
テストはファイル先頭に `// @vitest-environment jsdom` を書いて jsdom に切り替える
(`@testing-library/react` の `renderHook` / `render` が使える)。

対象にしているのは、純粋関数(日付・スプライトの枠解決など)と、
状態機械を持つフック(`useReturnPosition` など)、見た目を共通化した小さな部品(`SegmentedButtons`)。
ページ全体の描画やログイン必須の画面は対象外で、そこは `tsc` / `next build` と手動確認で見る。

`vendor/` 配下(上流に修正版が無く、手を入れて同梱している依存。いまは `vendor/deepmerge`)の
テストも対象にしている。同梱の理由と外し方は各ディレクトリの README を参照。

```
pnpm test              # 一度だけ実行
pnpm run test:watch    # 変更を監視して再実行
```

## UI の決まり

### 入力欄の文字サイズは 16px 以上

iOS(Safari だけでなく iOS 上の全ブラウザ = WebKit)は、文字サイズが 16px 未満の入力欄に
フォーカスするとページごと拡大する。拡大はフォーカスを外しても戻らず、以降は横スクロールが
出たまま操作することになる。拡大させない手段は実質「入力欄の文字を 16px 以上にする」だけで、
viewport の `maximum-scale=1` / `user-scalable=no` はページ全体のピンチズームまで奪う
(WCAG 1.4.4 に反する)ため採らない。

HeroUI の Input / Textarea は `size="sm"` も `"md"` も入力部が `text-small`(14px)、
DatePicker の日付セグメント(contenteditable な div)も同じく 14px なので、既定のままでは
すべて拡大の対象になる。個々の画面で `text-base` を足して回ると必ず漏れるため、
`globals.css` の末尾で一括して底上げしている(カスケードレイヤーの外に置いてあるので、
`@layer utilities` に入る Tailwind の `text-*` より常に優先される)。

したがって新しい入力欄では**何も指定しなくてよい**。`classNames={{ input: "text-sm" }}` の
ような指定で 16px を下回らせないこと。`src/app/utils/inputFontSize.test.ts` が
「底上げが消えていないか」と「入力欄に 16px 未満のクラスを当てていないか」を機械的に見ている。

`<select>` は対象外。iOS はキーボードではなくピッカーを出すため拡大せず、含めると
期間セレクタなど 12px 前提の小さなピルが崩れる。

## Docker / デプロイ

Docker イメージのビルドと Docker Compose によるデプロイに対応しています。

```bash
make image     # Docker イメージのビルド & push
make deploy    # git pull → イメージ pull → イメージの元コミットを確認 → 止めずに入れ替え(make swap)
make swap      # 本体のコンテナを、応答を止めずに作り直す(.env の変更の反映・切り戻しにも使う)
make up        # docker compose up -d(その場で作り直す。10 秒ほど 503 になる)
make down      # docker compose down
make restart   # 再起動
```

`make deploy` は、取り込んだイメージがチェックアウト中のコミットから作られたものでなければ、コンテナを作り直す前に止まります
（CI がイメージに刻むラベル `org.opencontainers.image.revision` と `HEAD` を比べる）。
止まったときは GitHub Actions の For Staging が終わっているかを確かめてください。
切り戻しなどでわざと別のコミットのイメージを動かすときは `make deploy SKIP_IMAGE_CHECK=1`。

入れ替えのあいだも応答は止まりません。`make swap`（`scripts/deploy-swap.sh`）が、新しい版の控え（`webapp-standby`、3004 番）を
先に立てて温め、nginx の流す先を控えへ切り替えてから本体を作り直し、本体へ戻して控えを消します（1 分ほど）。
切り替えは nginx が旗のファイル（`/run/vsrecorder-deploy/webapp-standby`）の有無で決めます（proxy リポジトリの `sites-enabled/vsrecorder.mobi`）。

- 新しい版が起動しない・API に届かないときは、控えの段階で止まります。本体には触らないので、利用者にはいまの版が出続けます。
- 入れ替えのあいだは本体と控えが同時に動くので、空きメモリが 700MB 無いと始めません。
- 入れ替えのあいだの要求は控えが処理します。控えの直近のログは、消す前に
  `/run/vsrecorder-deploy/webapp-standby.last.log` に写してあります（反映直後のエラーを調べるときはここも見る）。
- 本体が立たずに止まったときは、控えが応答を続けています。原因を直して `make deploy`（または `make swap`）を流し直すと、本体の作り直しから続けます。
- 切り戻しは、戻し先のイメージに `latest` を付け直して `make swap`（`make deploy` は pull で `latest` を上書きするので使わない）。
- `docker compose up -d` を直接流すと、控えを使わずにその場で作り直します（そのあいだ 503）。急いで止めたい機能のフラグなど、速さを優先するときだけ。

ログ（アプリの標準出力・標準エラーと、pm2 のワーカーの再起動とその理由）は journald に出ていて、デプロイでコンテナを作り直しても残ります。

```bash
journalctl -t webapp --since "2026-12-30 06:00"                        # 本体と控えの両方
journalctl -t webapp CONTAINER_NAME=webapp-webapp-standby-1            # 控えの分だけ
journalctl -t webapp -o cat | grep "PM2 log" | grep -v "online\|starting" # ワーカーが落ちた・再起動した記録
```

実利用者の INP（押してから画面が変わるまでの時間。Search Console の「INP の問題」の元になる値）も、このログに 1 件 1 行（`web_vitals {…}`）で出ています。画面がページを離れるときに `/api/vitals` へ送ったもので、項目の意味は `src/app/utils/webVitalsReport.ts` にあります。同じ表示（`id`）から複数回届くことがあるので、`id` ごとに最大を取ってから数えます。

```bash
# Search Console(CrUX)に数えられる端末(Android の Chrome)の、直近 7 日の件数と 75 パーセンタイル
journalctl -t webapp -o cat --since "7 days ago" | grep -o 'web_vitals {.*' | cut -d' ' -f2- \
  | jq -s 'map(select(.crux)) | group_by(.id) | map(max_by(.value)) | sort_by(.value) | {count: length, p75: (.[(length * 0.75 | floor)] // {}).value}'

# 200ms を超えた操作を、画面・押した要素・読み込みの段階ごとに数える(多い順)
journalctl -t webapp -o cat --since "7 days ago" | grep -o 'web_vitals {.*' | cut -d' ' -f2- \
  | jq -s 'group_by(.id) | map(max_by(.value)) | map(select(.value > 200)) | group_by([.path, .target, .loadState]) | map({n: length, path: .[0].path, target: .[0].target, label: .[0].label, loadState: .[0].loadState, median: (sort_by(.value) | .[(length / 2 | floor)].value)}) | sort_by(-.n)'
```

実行用イメージはディストロレス（`gcr.io/distroless/nodejs26-debian13`）で、シェルも `wget` も `ps` も入っていません。

- コンテナの中で何かを確かめるときは node に直接やらせます: `docker compose exec -T webapp node -e '...'`
- キャッシュの volume を覗く・掃除するときは、別のコンテナに付けて触ります（手順は `docker-compose.yml` の volumes のコメント）
- 実行時の Node の版はディストロレスのダイジェストで決まります。上げ方は `Dockerfile` の冒頭を参照

## 関連リポジトリ

| ディレクトリ     | 役割                                           |
| ---------------- | ---------------------------------------------- |
| `core-apiserver` | コア機能を提供する API サーバ                  |
| `webapp`         | フロントエンドアプリケーション（本リポジトリ） |
