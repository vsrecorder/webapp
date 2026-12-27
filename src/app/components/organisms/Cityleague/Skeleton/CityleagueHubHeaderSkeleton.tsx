import type { ReactNode } from "react";

import PulseBar from "@app/components/atoms/PulseBar";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import { CityleagueHubHeaderFrame } from "@app/components/organisms/Cityleague/CityleagueHubHeader";

export type CityleagueHubHeaderSkeletonProps = {
  backHref: string;
  backLabel: string;
  eyebrow: string;
  // 見出しの各行。読み込む前から分かっている行は文字、分からない行は棒(TitleBar)を渡す
  titleLines: ReactNode[];
  // 補足行。分かっていれば文字、行はあるが中身が分からなければ棒(SubtitleBar)を渡す
  subtitle?: ReactNode;
  // 件数。分からなければ数字の所だけ棒にする
  count?: number;
  countLabel?: string;
  // シェアのボタンを持つページか(開催日・開催月・シーズン・環境の個別ページ)
  withShare?: boolean;
};

// 見出しの行のうち、読み込むまで分からないもの(シーズン名・環境名など)。幅は実測に近いものを渡す
export function TitleBar({ className }: { className: string }) {
  return <PulseBar className={`h-5 max-w-full ${className}`} />;
}

// 補足行。既定の幅は期間「2026年11月27日 〜 2027年1月28日」相当。ほかの文なら幅を渡す
export function SubtitleBar({ className = "w-44" }: { className?: string }) {
  return <PulseBar className={`h-3 max-w-full ${className}`} />;
}

/*
 * CityleagueHubHeader の骨格。索引・個別の両方の骨格から使う。
 *
 * 実体と同じ枠(CityleagueHubHeaderFrame)を使い、読み込む前から決まっている戻るリンク・小見出し・
 * 題・件数の前の文・シェアのボタンは実物を出す。読み込み中は押せない。
 * シェアの中身(題など)は、押せないので渡さない。
 */
export default function CityleagueHubHeaderSkeleton({
  titleLines,
  subtitle,
  count,
  withShare = false,
  ...frame
}: CityleagueHubHeaderSkeletonProps) {
  return (
    <div inert>
      <CityleagueHubHeaderFrame
        {...frame}
        // 実体の見出し(h1)と二重にならないよう、骨格では見出しにしない
        titleTag="div"
        titleLines={titleLines}
        subtitle={subtitle}
        count={count ?? <PulseBar className="h-3 w-6" />}
        actions={
          withShare ? <CityleagueHubShareButtons path="" title="" utmCampaign="" /> : undefined
        }
      />
    </div>
  );
}
