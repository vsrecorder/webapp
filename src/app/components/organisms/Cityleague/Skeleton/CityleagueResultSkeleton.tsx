import { Card, CardHeader, CardBody, CardFooter } from "@heroui/react";
import { Skeleton } from "@heroui/react";
import { Link as HeroLink } from "@heroui/react";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import CityleagueInfoChip from "@app/components/organisms/Cityleague/CityleagueInfoChip";
import CityleagueLogo from "@app/components/organisms/Cityleague/CityleagueLogo";
import CityleagueResultCardSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultCardSkeleton";
import { CITYLEAGUE_TAB_TITLES, leagueTypeToCityleagueTab } from "@app/utils/cityleagueListPrefs";

/*
 * 一覧(CityleagueResults)の1件ぶん。実体(CityleagueResult)と同じ
 * 「イベントヘッダー＋公式サイトアイコン＋入賞カード＋詳細ページ導線」の枠に合わせる。
 *
 * 各行の高さは実体をブラウザで実測した行ボックスに合わせてある(390px 幅で計測)。
 * 実体の見出し類はインラインテキストなので、行は親の strut(16px/1.5 = 24px)や
 * 自身の line-height ぶんの高さを取る。Skeleton はブロック要素でこの分を持たないため、
 * 同じ高さの枠を用意してからバーを入れないと骨格のほうが縮む。
 */
type Props = {
  /*
   * 入賞カードにデッキの種類の行を取っておくか(CityleagueResultCardSkeleton と同じ意味)。
   * 実体は種類が付く 2027 シーズン以降の大会だけこの行を出す。一覧は常に直近のシーズンなので既定は取る。
   * 旧シーズンの大会を並べる場所(古い開催日のページなど)では外す
   */
  withDeckArchetype?: boolean;
  /*
   * リーグ区分(1=オープン / 2=ジュニア / 3=シニア)。分かっている場所(一覧の選択中のタブなど)で渡すと、
   * チップを実物の文字で出す。リーグ名の長さで折り返しが変わり、320px 幅のシニアではカードの高さが
   * 28px ずれていた。渡さなければ、いちばん多いオープンリーグの大きさの骨格にする
   */
  leagueType?: number;
};

export function CityleagueResultSkeleton({ withDeckArchetype = true, leagueType }: Props = {}) {
  const leagueTitle =
    leagueType === undefined
      ? undefined
      : CITYLEAGUE_TAB_TITLES[leagueTypeToCityleagueTab(leagueType)];

  return (
    <div className="">
      <Card className="pt-3 w-full">
        <CardHeader className="pt-0 pb-0 px-3 flex-col items-start gap-0.5">
          {/* 両端配置 */}
          <div className="flex items-center justify-between w-full">
            <div>
              {/* イベント名。実体は <small> のインラインテキストで、行は親の strut ぶん 24px。
                  幅はスケジュール名の実測 166.5px に合わせる */}
              <div className="h-6 flex items-center">
                <Skeleton className="h-4 w-42 rounded-md" />
              </div>

              {/* 開催日。実体は text-tiny の1行 = 16px。
                  幅は「2026年5月16日(水)」相当の 104px */}
              <div className="h-4 flex items-center">
                <Skeleton className="h-3 w-26 rounded-md" />
              </div>

              {/* 店舗名。実体は pt-1 pb-1 + text-[0.8125rem] の行(13px×1.5 = 19.5px)で 27.5px。
                  幅は実データの中央値 143px。px はルート16px時 */}
              <div className="pt-1 pb-1">
                <div className="h-[1.21875rem] flex items-center">
                  <Skeleton className="h-3.5 w-36 rounded-md" />
                </div>
              </div>

              {/* リーグ区分・都道府県・環境のチップ(実体と同じ並び・同じ部品)。都道府県と環境は
                  届くまで分からないので、代表的な長さの文字を見えない形で敷いて大きさを取る */}
              <div className="flex flex-wrap items-start gap-1 pt-0.5">
                {leagueTitle ? (
                  <CityleagueInfoChip>{leagueTitle}</CityleagueInfoChip>
                ) : (
                  <ChipSkeleton>
                    <CityleagueInfoChip>オープンリーグ</CityleagueInfoChip>
                  </ChipSkeleton>
                )}
                <ChipSkeleton>
                  <CityleagueInfoChip>東京都</CityleagueInfoChip>
                </ChipSkeleton>
                <ChipSkeleton>
                  <CityleagueInfoChip>『ハドウシーカー』</CityleagueInfoChip>
                </ChipSkeleton>
              </div>
            </div>

            {/* 公式サイトの結果ページへのアイコンリンク。ロゴは決まった画像なので実物を出す。
                実体は inline-flex の <a> なので、包む div は 42px の行ボックスになり、
                アイコン(36px)はその上端に載る。ここを 36px の枠にすると、
                items-center による中央寄せの結果が 3px ずれる。

                位置合わせに transform を使わないのは、iOS Safari で
                「角丸(overflow:hidden)の内側にシマーの transform アニメを持つ子」が
                transform 祖先の下に来ると、角丸コーナーが黒く合成されるバグを踏むため。 */}
            <div className="relative z-0 shrink-0 left-1 -top-5 h-10.5">
              <CityleagueLogo alt="" />
            </div>
          </div>
        </CardHeader>
        <CardBody className="px-0 py-1">
          {/* Swiper のスライド（px-2 pt-2 pb-10：ドット分の下余白を含む）1枚ぶん */}
          <div className="px-2 pt-2 pb-10">
            <CityleagueResultCardSkeleton withDeckArchetype={withDeckArchetype} />
          </div>
        </CardBody>
        <CardFooter className="pt-1 pb-2">
          {/* 決まった文なので実物を出す。まだ行き先が無いので押せないようにしておく */}
          <div inert>
            <HeroLink as="span" showAnchorIcon underline="always" className="text-xs">
              <span>このイベント結果の詳細ページを見る</span>
            </HeroLink>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}

export function CityleagueResultSkeletons(props: Props = {}) {
  return (
    <>
      <CityleagueResultSkeleton {...props} />
      <CityleagueResultSkeleton {...props} />
    </>
  );
}
