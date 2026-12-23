import PulseBar from "@app/components/atoms/PulseBar";

/*
 * デッキ詳細の「対戦成績」の中身の骨格。
 *
 * 戦績があるときの形(勝率リング＋戦績＋先攻/後攻)にしてある。低い形にしておくと、
 * 届いたときにカードが伸びて下のきずな以降が押し下がる(詳細ページを開くのは記録のある
 * デッキが多いので、そちらの大きさに合わせる)。
 */
export default function DeckUsageStatSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <span className="sr-only">対戦成績を読み込み中</span>
      <div className="flex items-center gap-4">
        <div className="h-20 w-20 shrink-0 animate-pulse rounded-full bg-default-200" />
        <div className="flex flex-col gap-2">
          <div className="h-6 w-16 animate-pulse rounded-full bg-default-200" />
          <div className="h-3 w-20 animate-pulse rounded-full bg-default-100" />
        </div>
      </div>
      {/* 先攻/後攻の枠。実物と同じ文字の箱に棒を置き、行の高さを実物に合わせる */}
      <div aria-hidden className="grid grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-lg bg-default-100 px-2.5 py-2">
            <div className="mb-1 text-tiny font-bold">
              <PulseBar className="h-2.5 w-8" />
            </div>
            <div className="grid grid-cols-1 gap-y-0.5 text-[0.6875rem]">
              <span>
                <PulseBar className="h-2 w-full" />
              </span>
              <span>
                <PulseBar className="h-2 w-full" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
