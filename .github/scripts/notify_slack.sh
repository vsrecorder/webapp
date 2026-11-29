#!/bin/bash

# 途中のコマンドが失敗したら、その場で失敗として終わる(jq が落ちたのに空の本文を送る、などを防ぐ)
set -euo pipefail

if [ -z "${SLACK_WEBHOOK_URL:-}" ] || \
   [ -z "${SUCCESS:-}" ] || [ -z "${WORKFLOW:-}" ] || [ -z "${SERVER_URL:-}" ] || [ -z "${REPOSITORY:-}" ] || \
   [ -z "${BRANCH:-}" ] || [ -z "${SHA:-}" ] || [ -z "${RUN_ID:-}" ] || [ -z "${ACTOR:-}" ] \
   ; then
    echo "実行に必要な環境変数が設定されていません。"
    exit 1
fi

if [ "${SUCCESS}" = true ]; then
    STATUS_COLOR="#36a64f"
    STATUS_ICON=":white_check_mark:"
    STATUS_TEXT="Success"
else
    STATUS_COLOR="#C04040"
    STATUS_ICON=":x:"
    STATUS_TEXT="Failure"
fi

_COMMIT="<${SERVER_URL}/${REPOSITORY}/commit/${SHA}|${SHA::8}>"
_ACTIONS="<${SERVER_URL}/${REPOSITORY}/actions/runs/${RUN_ID}|${WORKFLOW}>"
_REPOSITORY="<${SERVER_URL}/${REPOSITORY}/commits/${BRANCH}|${REPOSITORY}>"

TEXT="${STATUS_ICON} ${STATUS_TEXT}: ${_ACTIONS}
:memo: Commit: ${_COMMIT}
:github: Repository: ${_REPOSITORY}
:bust_in_silhouette: Author: ${ACTOR}"

# 本文は jq に組み立てさせる。文字列をそのまま JSON へ埋め込むと、ブランチ名に " や \ が
# 入っていたときに JSON として壊れ、Slack に 400 で弾かれる(どちらも git の参照名に使える)。
PAYLOAD="$(jq -n --arg color "${STATUS_COLOR}" --arg text "${TEXT}" \
    '{attachments: [{color: $color, blocks: [{type: "section", text: {type: "mrkdwn", text: $text}}]}]}')"

# --fail-with-body: Slack が 4xx/5xx を返したら、このスクリプトも失敗で終わる。
# 付けないと curl は HTTP のエラーでも 0 で終わり、webhook が無効になって通知が
# 一通も届いていなくても、ジョブは成功のままになる。応答の本文(invalid_payload など)は表示する。
curl --fail-with-body --silent --show-error -X POST \
    -H "Content-type: application/json" \
    --data "${PAYLOAD}" \
    "${SLACK_WEBHOOK_URL}"
