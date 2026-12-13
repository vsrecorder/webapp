import { Card, CardBody } from "@heroui/react";
import { Skeleton } from "@heroui/react";
import { Chip } from "@heroui/react";
import { PopoverTrigger, PopoverContent } from "@heroui/react";

import { LuRotateCw } from "react-icons/lu";

import { Popover } from "@app/components/atoms/AppPopover";
import ScrollingText from "@app/components/molecules/ScrollingText";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { RecordDeckRowSkeleton } from "@app/components/organisms/Record/Skeleton/RecordCardSkeleton";
import TagChips from "@app/components/molecules/TagChips";
import RecordMetaRows, {
  type RecordMetaRow,
} from "@app/components/organisms/Record/RecordMetaRows";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { TagType } from "@app/types/tag";
import { getSpriteBySlot } from "@app/utils/spriteSlot";
import { regulationDisplay } from "@app/types/regulation";

type Props = {
  // カード識別子(record-card-${id}) とクリックハンドラ
  cardId: string;
  onClick: () => void;
  // 左アクセントバーの色(イベント種別/ブランドごとに変える)
  accentColorClass: string;
  // 開催日(整形済み文字列)
  date: string;
  // イベント名
  title: string;
  loadingTitle: boolean;
  titleFallback?: string;
  // イベント種別のチップ(Tonamel / 自由形式)。持たないカードは行ごと省略する
  chips?: React.ReactNode;
  // イベントの事実(会場・対戦環境)。記録詳細のヒーローと同じアイコン付きの行で出す。
  // 空なら行ごと省略する
  meta?: RecordMetaRow[];
  // 記録に付けたタグ。無い(空)なら行ごと省略する
  tags?: TagType[];
  // アイコン枠(8x8)の中身。種別アイコン/ブランドロゴ/記号など
  icon: React.ReactNode;
  // デッキ名
  deckName?: string | null;
  // デッキに紐付くポケモンスプライト(先頭2体を表示)
  deckSprites?: DeckPokemonSpriteType[];
  loadingDeck: boolean;
  // 対戦の勝敗数(デッキ行の右端に表示)
  winCount?: number;
  lossCount?: number;
  // 両者引き分け数(BO3のみ。0のときは表示しない)
  drawCount?: number;
  // 対戦結果にチーム戦が1つでも含まれるか(勝敗の左横にバッジ表示)
  hasGroupMatch?: boolean;
  // 対戦結果にBO3が1つでも含まれるか(勝敗の左横にバッジ表示)
  hasBo3?: boolean;
  loadingMatches: boolean;
  // 対戦の集計を取得できなかったか。0件(「対戦なし」)とは分けて示す。
  // 失敗を 0勝0敗 として描くと、対戦を持つ記録に「対戦なし」と言うことになる
  matchesError?: boolean;
  // 勝敗バッジの位置に出す取り直し(カードを開かずにここだけ取り直す)
  onRetryMatches?: () => void;
  isRetryingMatches?: boolean;
  // 戦績集計から除外されているか。true の場合カード右上にバッジを表示する
  ignoreStatsFlg?: boolean;
  // レギュレーション(regulations テーブルのID)。全ての記録でチップを表示する
  regulationId: number;
  // カード背景に敷くレイヤー(Tonamelイベント画像など)。任意
  bgMedia?: React.ReactNode;
};

/*
 * 公式/Tonamel/自由形式の記録カードで共有する共通レイアウト。
 * 「枠線 + 左アクセントバー → 開催日 → イベント名 → チップ → 区切り線 → アイコン枠 + 情報行」
 * という骨格を一元管理し、差分(色・チップ・アイコン・情報行)のみを props で受け取る。
 */
export default function RecordCardBase({
  cardId,
  onClick,
  accentColorClass,
  date,
  title,
  loadingTitle,
  titleFallback = "無題のイベント",
  chips,
  meta,
  tags,
  icon,
  deckName,
  deckSprites,
  loadingDeck,
  winCount,
  lossCount,
  drawCount,
  hasGroupMatch,
  hasBo3,
  loadingMatches,
  matchesError = false,
  onRetryMatches,
  isRetryingMatches = false,
  ignoreStatsFlg,
  regulationId,
  bgMedia,
}: Props) {
  const regulation = regulationDisplay(regulationId);

  // 右上のバッジ(チーム戦/BO3)は absolute で最上段の行に重なるため、タグや
  // 「集計対象外」がその下へ潜り込まないよう、バッジの有無に応じて右側を空けておく。
  const topBadgeReserveClass =
    hasGroupMatch && hasBo3 ? "pr-24" : hasGroupMatch || hasBo3 ? "pr-14" : "";

  const hasMatchResult =
    (winCount ?? 0) + (lossCount ?? 0) + (drawCount ?? 0) > 0;
  const matchResultColorClass =
    (winCount ?? 0) > (lossCount ?? 0)
      ? "text-success"
      : (winCount ?? 0) < (lossCount ?? 0)
        ? "text-danger"
        : "text-default-500";
  // バッジの枠線色(勝敗に応じて文字色と揃える)
  const matchResultBorderColorClass =
    (winCount ?? 0) > (lossCount ?? 0)
      ? "border-success/40"
      : (winCount ?? 0) < (lossCount ?? 0)
        ? "border-danger/40"
        : "border-default-300";
  // バッジの背景色(勝敗に応じて薄く色付け)
  const matchResultBgColorClass =
    (winCount ?? 0) > (lossCount ?? 0)
      ? "bg-success/10"
      : (winCount ?? 0) < (lossCount ?? 0)
        ? "bg-danger/10"
        : "bg-default-100";

  return (
    <div id={cardId} className="cursor-pointer group" onClick={onClick}>
      <Card
        shadow="none"
        className="relative border border-divider overflow-hidden hover:border-primary/50 transition-colors duration-200"
      >
        {/* イベント画像の背景レイヤー(Tonamel)。中身(CardBody)は relative で前面に置く */}
        {bgMedia}

        {/* カード右上のバッジ群(チーム戦/BO3)。対戦結果の集計後に確定するものを横並びで表示。
            右端は勝敗マーク(デッキ行の px-4)と同じ 16px ガターに揃える */}
        {(hasGroupMatch || hasBo3) && (
          <div className="absolute right-4 top-2 z-10 flex items-center gap-1.5">
            {/* チーム戦が1つでも含まれる場合に表示(文字色は対戦結果一覧のチーム戦タグと統一) */}
            {hasGroupMatch && (
              <span className="text-[0.625rem] font-bold shrink-0 rounded-md border px-1.5 py-0.5 text-secondary border-secondary/40 bg-secondary/10">
                チーム戦
              </span>
            )}
            {/* BO3が1つでも含まれる場合に表示(色は対戦結果一覧のBO3チップと統一) */}
            {hasBo3 && (
              <span className="text-[0.625rem] font-bold shrink-0 rounded-md border px-1.5 py-0.5 text-primary border-primary/40 bg-primary/10">
                BO3
              </span>
            )}
          </div>
        )}

        {/* touch-pan-y: カードの上では縦の動きだけをスクロールに使う。HeroUI の CardBody は
            overflow-y-auto(スクロールの箱)で、touch-action は箱ごとに初期値へ戻る。付けないと、
            モーダルの本文に付けた touch-pan-y がカードの上では効かず、iOS で一覧が左右に跳ねる
            (DisplayRecordsModal の本文のコメント)。カードの中の横スクロール(タグの列)は
            自分の箱で初期値に戻るので、これまでどおり横に送れる */}
        <CardBody className="relative p-0 touch-pan-y">
          <div className="flex">
            {/* イベント種別/ブランドごとの左アクセントバー */}
            <div className={`w-1 shrink-0 ${accentColorClass}`} />

            <div className="flex-1 px-4 py-3.5 min-w-0">
              {/* レギュレーション → タグ → 集計対象外のマーク。日付の上に表示する。
                  レギュレーションは全ての記録に付くため、この行は常に描画する。
                  「集計対象外」は例外を示す印なので、常に行の最後に置く */}
              <div className={`flex h-5 items-center gap-1.5 mb-1 ${topBadgeReserveClass}`}>
                <Chip
                  size="sm"
                  variant="flat"
                  color={regulation.chipColor}
                  className="h-5 shrink-0 text-[0.625rem] font-bold"
                >
                  {regulation.name}
                </Chip>

                {/* タグ。タグが多いときはここが縮んで横スクロールになり、
                    後ろの「集計対象外」は押し出されずに残る。
                    行を増やすとタグ数でカードの高さが変わって一覧がガタつくため、
                    この行の高さ(h-5)は保ったままにする。
                    overflow-y-hidden は、横スクロールの列を縦のスクロールの箱にしないため。
                    overflow-x-auto だけだと overflow-y も auto に計算され、iOS では横にあふれた
                    この列が縦のフリックを受け取ってタグが上下に跳ねる(モーダルの中では react-aria が
                    overscroll-behavior: contain を付けるので外へ渡らない。DeckCardDetailRow と同じ対策)。
                    overscroll-x-contain は、横の端まで送ったときにモーダルの外枠へ伝えないため。
                    overscroll-y-auto は、列の上から始めた縦の動きを外の一覧へ渡すため(WebKit は contain の
                    向きを親へ渡さないので、react-aria の contain を縦だけ auto に戻す) */}
                {tags && tags.length > 0 && (
                  <div className="min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain overscroll-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <TagChips tags={tags} nowrap />
                  </div>
                )}

                {ignoreStatsFlg && (
                  <Popover placement="bottom-start">
                    <PopoverTrigger>
                      {/* ボタンにも高さと flex を持たせる。持たせないと中の Chip だけが
                          20px でも、ボタン自身の行送りで隣のチップと base がずれる。 */}
                      <button
                        type="button"
                        className="flex h-5 shrink-0 items-center"
                        onClick={(e) => e.stopPropagation()}
                        aria-label="集計対象外の詳細を表示"
                      >
                        {/* レギュレーションのチップは flat。こちらは塗り(solid)で差をつけて、
                            いちばん先に目に入るようにする。色は集計対象外を示す warning で、
                            バナー・「集計から除外」の選択と揃えてある。 */}
                        <Chip
                          size="sm"
                          variant="solid"
                          color="warning"
                          className="h-5 text-[0.625rem] font-bold"
                        >
                          ⚠ 集計対象外
                        </Chip>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent onClick={(e) => e.stopPropagation()}>
                      <div className="px-1 py-2 max-w-64 flex flex-col gap-1">
                        <span className="text-sm font-bold text-warning">
                          ⚠ この記録は分析・集計の対象外です
                        </span>
                        <span className="text-xs text-default-500">
                          勝率・使用デッキ分析・相手のデッキ分析・週次レポートから除外されています
                        </span>
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>

              {/* 開催日。インラインのままだと行ボックスが親の strut(24px)まで膨らんで
                  イベント名との間が間延びするため、block + leading-snug で 16.5px に締める */}
              <span className="block text-xs leading-snug text-default-500">{date}</span>

              {/* イベントのアイコン + イベント名。
                  アイコンはイベントを表すものなので、記録詳細のヒーローと同じく
                  イベント名の横に置く(以前は区切り線の下、デッキ行の左に置いていたが、
                  デッキの情報とイベントのアイコンが並んで見えて意味が繋がらなかった) */}
              <div className="mt-1.5 flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-default-100 ring-1 ring-black/5 ring-inset">
                  {icon}
                </div>
                {loadingTitle ? (
                  <Skeleton className="h-5 w-48 rounded" />
                ) : (
                  <ScrollingText
                    text={title || titleFallback}
                    animationClass="animate-marquee-card-slow"
                    className="min-w-0 flex-1 text-sm leading-snug font-bold"
                  />
                )}
              </div>

              {/*
                補足の行。公式イベントは会場(アイコン付きの行。かつてはチップを2段
                並べていたが、チップは数が増えるほど同じ重さの札に見えて読み解く手間が
                増えるため行に変えた)、Tonamel / 自由形式は種別のチップが入る。

                中身が何であっても 20px の枠を確保する。会場の行(15.125px)とチップ(20px)、
                そしてどちらも持たないカード(会場が登録されていない公式イベント)で
                ここが伸び縮みすると、一覧でカードの高さが4通りに割れて、読み込み中の
                骨格と実体が合わなくなる(先頭が何のカードかは読み込むまで分からない)。
              */}
              <div className="mt-2 flex min-h-5 flex-col justify-center">
                <RecordMetaRows rows={meta ?? []} />
                {chips && <div className="flex flex-wrap items-center gap-2">{chips}</div>}
              </div>

              {/* 区切り線 */}
              <div className="border-t border-divider mt-3 mb-2.5" />

              {/* 情報行(使用デッキ + 勝敗)。
                  デッキのスプライト(32px)で決まる高さを、デッキを紐付けていない記録
                  (勝敗バッジだけで 22px)でも確保する。ここも揃えないと、同じ一覧の中で
                  カードが 10px 低いものと混ざる */}
              <div className="flex min-h-8 min-w-0 items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {loadingDeck ? (
                    <RecordDeckRowSkeleton />
                  ) : deckName ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      {/* デッキの2枠スプライト。position でスロットを固定(無い枠はデフォルトを表示) */}
                      <div className="flex items-center shrink-0">
                        {([1, 2] as const).map((slot) => (
                          <PokemonSprite
                            key={slot}
                            id={getSpriteBySlot(deckSprites, slot)?.id}
                            size={32}
                          />
                        ))}
                      </div>
                      <span className="text-sm text-default-600 truncate">
                        {deckName}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-sm text-default-600 truncate"></span>
                    </div>
                  )}
                </div>

                {/* 対戦の勝敗数(対戦結果が無い場合は「対戦なし」を同じ位置に表示) */}
                {loadingMatches ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Skeleton className="h-5 w-12 rounded-md" />
                  </div>
                ) : matchesError ? (
                  /* 取得できなかった。勝敗の数字を持っていないことを「-」で示し、
                     ここを押せばこの記録の集計だけ取り直せるようにする
                     (カードを開く onClick と取り合わないよう伝播を止める)。 */
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="対戦結果を再読み込みする"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRetryMatches?.();
                      }}
                      /* バッジは高さ20pxしかないため、当たり判定だけ疑似要素で外へ8px広げる
                         (見た目は変えない。狭いままだと押したつもりでカードが開く) */
                      className="relative flex items-center gap-1 text-xs font-bold shrink-0 rounded-md border px-1.5 py-0.5 text-default-400 border-default-200 bg-default-50 after:absolute after:-inset-2 after:content-['']"
                    >
                      <LuRotateCw
                        className={`text-[0.6875rem] ${isRetryingMatches ? "animate-spin" : ""}`}
                      />
                      -
                    </button>
                  </div>
                ) : hasMatchResult ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-xs font-bold shrink-0 rounded-md border px-1.5 py-0.5 ${matchResultColorClass} ${matchResultBorderColorClass} ${matchResultBgColorClass}`}
                    >
                      {winCount}勝{lossCount}敗
                      {(drawCount ?? 0) > 0 && `${drawCount}分`}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold shrink-0 rounded-md border px-1.5 py-0.5 text-default-400 border-default-200 bg-default-50">
                      対戦なし
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
