import { NextRequest, NextResponse } from "next/server";

import {
  VITALS_MAX_BODY_BYTES,
  classifyVitalsDevice,
  sanitizeInpReport,
} from "@app/utils/webVitalsReport";

/*
 * 実利用者の INP の受け口。画面(utils/webVitalsClient)が、ページを離れるときに 1 件ずつ送ってくる。
 * 経緯と中身は utils/webVitalsReport を参照。
 *
 * DB には入れず、標準出力へ 1 行で書く。本番では journald に残る(README の「ログ」の節):
 *
 *   journalctl -t webapp -o cat --since "2 days ago" | grep '^web_vitals '
 *
 * ログインの有無に関係なく受ける(未ログインの大会結果ページも測りたい)。利用者の ID と IP は書かない。
 * 誰でも叩けるので、大きさを切り、形の合う項目だけを残す(sanitizeInpReport)。
 * 他サイトのページからの POST は proxy.ts が断る。
 */
export async function POST(request: NextRequest) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > VITALS_MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  // sendBeacon は text/plain で送ってくるので、本文は文字列で読んでから JSON として解く
  const body = await request.text().catch(() => "");
  if (body.length > VITALS_MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const report = sanitizeInpReport(parsed);
  if (!report) {
    return new NextResponse(null, { status: 400 });
  }

  const device = classifyVitalsDevice(request.headers.get("user-agent"));
  console.log("web_vitals " + JSON.stringify({ name: "INP", ...report, ...device }));

  return new NextResponse(null, { status: 204 });
}
