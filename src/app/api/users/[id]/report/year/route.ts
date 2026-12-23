import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { upstreamErrorResponse } from "@app/utils/upstream";
import { isValidReportYear } from "@app/utils/year";
import { fetchYearReportExtras } from "@app/utils/yearReportServer";

/*
 * 年のバトルレポートだけが使う材料(思い出の大会・デッキのレシピ)。
 * 戦績などの集計は、ほかの期間と同じ集計の BFF(stat / deck-usage / …)に year=YYYY を付けて引く。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  // 本人の記録だけを扱う。上流も本人以外を弾くが、無駄な往復を避けるため手前で弾く
  if (session.user.id !== id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const year = new URL(request.url).searchParams.get("year") ?? "";
  if (!isValidReportYear(year)) {
    return NextResponse.json({ error: "invalid year" }, { status: 400 });
  }

  try {
    return NextResponse.json(await fetchYearReportExtras(id, year), { status: 200 });
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
