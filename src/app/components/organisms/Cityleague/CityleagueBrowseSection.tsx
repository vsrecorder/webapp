import Link from "next/link";

import { LuCalendar, LuCalendarDays, LuCrown, LuLayers, LuTrophy } from "react-icons/lu";

import CityleagueBrowseBar from "@app/components/organisms/Cityleague/CityleagueBrowseBar";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

// 一覧のタブは直近シーズンしか遡れないため、過去の結果へ辿り着く導線をここに置く。
// サーバコンポーネントのままにすることで、リンクがHTMLに載りクローラからも辿れる。
// 画面上部への固定（と、それに伴う揺らぎ対策）は CityleagueBrowseBar 側が持つ。
// 大型大会（チャンピオンズリーグ / PJCS）はシティリーグと別テーブルだが、
// 「公式大会の結果を見る」入口はここに集約する。年に数回しか開催されず、
// シーズン・環境・開催月のような期間の軸では埋もれるため、独立した軸として並べる。
const AXES = [
  { href: "/cityleague_results/seasons", icon: LuTrophy, label: "シーズン" },
  { href: "/cityleague_results/environments", icon: LuLayers, label: "環境" },
  { href: "/cityleague_results/months", icon: LuCalendar, label: "開催月" },
  { href: "/cityleague_results/dates", icon: LuCalendarDays, label: "開催日" },
  { href: "/cityleague_results/championsleagues", icon: LuCrown, label: "大型大会" },
];

export default function CityleagueBrowseSection() {
  return (
    <CityleagueBrowseBar>
      {/* justify-center-safe: 横幅が足りず溢れたときは左寄せに戻り、先頭が見切れないようにする。
          見出しラベルは置かないため、このチップ群が何なのかは nav の aria-label だけが伝える。 */}
      <nav
        aria-label="過去の公式大会の結果を探す"
        // 5つ(開催日を足した)で 390px 幅に収まるよう、横の余白は詰めてある
        // (以前の gap-2 / px-2.5 のままだと 43px はみ出し、右端の「大型大会」が見切れていた)。
        // 縦の余白(py)は変えないこと: 固定バー(CityleagueBrowseBar)の高さが変わる
        className={`flex items-center justify-center-safe gap-1.5 ${H_SCROLL_ROW} px-1.5 py-2`}
      >
        {AXES.map((axis) => (
          <Link
            key={axis.href}
            href={axis.href}
            className="flex shrink-0 items-center gap-0.5 rounded-full border border-default-200 bg-content1 px-2 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
          >
            {/* 390px 未満(375px・360px の端末)ではアイコンを外して文字だけにし、5つを収める */}
            <axis.icon className="h-3 w-3 text-primary max-[389px]:hidden" />
            <span>{axis.label}</span>
          </Link>
        ))}
      </nav>
    </CityleagueBrowseBar>
  );
}
