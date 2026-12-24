import { useState, useRef } from "react";

import { Card, CardBody } from "@heroui/react";
import { LuLayers, LuChartNoAxesColumn, LuScrollText, LuTag } from "react-icons/lu";

import RecordHero from "@app/components/organisms/Record/Hero/RecordHero";
import BoardPanel from "@app/components/organisms/Record/BoardPanel";
import IgnoreStatsFlgSetting from "@app/components/organisms/Record/IgnoreStatsFlgSetting";
import RegulationSetting from "@app/components/organisms/Record/RegulationSetting";
import RecordTagSetting from "@app/components/organisms/Record/RecordTagSetting";
import Matches, { MatchesHandle } from "@app/components/organisms/Match/Matches";
import UsedDeckById from "@app/components/organisms/Deck/UsedDeckById";
import RecordNextGymPrompt from "@app/components/organisms/NextGym/RecordNextGymPrompt";
import RecordNextStepCard from "@app/components/organisms/NextStep/RecordNextStepCard";
import NextTryNotes from "@app/components/organisms/Match/NextTryNotes";
import RecordActionsFloating from "@app/components/molecules/Floating/RecordActionsFloating";
import FloatingButtonClearance from "@app/components/atoms/Floating/FloatingButtonClearance";

import {
  RECORD_SETTING_DESCRIPTIONS,
  ignoreStatsSummary,
  regulationSummary,
  tagSummary,
} from "@app/components/organisms/Record/recordSettings";

import { useRecordMatches } from "@app/hooks/useRecordMatches";

import { NEXT_LINE_PREFIX } from "@app/utils/matchMemoTemplate";
import { summarizeMatches } from "@app/utils/matchStats";

import { RecordGetByIdResponseType } from "@app/types/record";
import { useTagResolver } from "@app/hooks/useTagResolver";

type Props = {
  recordData: RecordGetByIdResponseType;
};

export default function DisplayRecordById({ recordData }: Props) {
  const [record, setRecord] = useState<RecordGetByIdResponseType | null>(recordData);
  // タグの件数表示へ、この端末での削除を当てる
  const resolveTags = useTagResolver();

  // 対戦一覧を親で一元管理し、ヒーローの戦績と対戦結果表示で共有する。
  // 取得に失敗したときは空配列にせず failed で伝える(0件と混ぜない)
  const {
    matches,
    setMatches,
    loading: loadingMatches,
    failed: matchesFailed,
    isRetrying: retryingMatches,
    retry: retryMatches,
  } = useRecordMatches(recordData.id);

  // 戦績パネルの裏面(貢献度)の表示状態。シェア画像は画面外に別の RecordHero を
  // 描画して撮るため、画面と同じ面を撮れるよう状態はここで持ちシェア側にも渡す。
  const [showSynergy, setShowSynergy] = useState(false);

  // イベント情報を変更したときにヒーローへ取り直しを促すためのキー。
  // 自由形式イベントの編集は参照先IDが変わらないため、record の変化では追従できない。
  const [eventRefreshKey, setEventRefreshKey] = useState(0);

  const deckCardRef = useRef<HTMLDivElement>(null);

  // 対戦一覧の外(「次に向けて」のカード)から、対戦の編集を開くための口
  const matchesHandleRef = useRef<MatchesHandle>(null);

  const stats = summarizeMatches(matches ?? []);

  return (
    <>
      <div className="px-0.5 pt-6 pb-6 flex flex-col gap-4 lg:max-w-2xl lg:mx-auto overflow-y-auto">
        {/* ヒーロー：イベント情報＋戦績(勝率リング・勝敗)＋使用デッキ＋対戦結果＋集計対象外バナー */}
        {record && (
          <RecordHero
            record={record}
            setRecord={setRecord}
            stats={stats}
            loadingStats={loadingMatches}
            statsError={matchesFailed}
            showSynergy={showSynergy}
            onToggleSynergy={() => setShowSynergy((prev) => !prev)}
            enableEditTCGMeisterURL={true}
            enableEditUsedDeck={true}
            enableEditMatches={true}
            eventRefreshKey={eventRefreshKey}
            matchesSlot={
              <Matches
                record={record}
                matches={matches}
                setMatches={setMatches}
                loading={loadingMatches}
                error={matchesFailed}
                onRetry={retryMatches}
                isRetrying={retryingMatches}
                enableCreateMatchModalButton={true}
                enableUpdateMatchModalButton={true}
                flat={true}
                handleRef={matchesHandleRef}
              />
            }
          />
        )}

        {/* 同じデッキの対戦メモに書いた「次に試すこと：」。大会の前・最中に見返せるよう、
          戦績と対戦結果(ヒーロー)のすぐ下に置く。開催日が今日以降の記録だけで、
          無ければ何も描かない */}
        {record && (
          <NextTryNotes recordId={record.id} deckId={record.deck_id} eventDate={record.event_date} />
        )}

        {/* 案A「次はどこで対戦する？」(SECOND_WEEK_PLAN.md)。対戦結果の一覧(ヒーローの中)の
          すぐ下に置く。出す場面と相手の判定は中で行い、出さないときは何も描かない */}
        {record && (
          <RecordNextGymPrompt
            record={record}
            matches={matchesFailed ? null : matches}
            loadingMatches={loadingMatches}
          />
        )}

        {/* 「次に向けて」(SECOND_WEEK_PLAN.md §6.5 案8)。勝ち越せなかった記録で、負けた相手の
          デッキ・入賞デッキとの比較・次に試すことを書く入口をまとめる。案Aが出るあいだは出さない */}
        {record && (
          <RecordNextStepCard
            record={record}
            matches={matchesFailed ? null : matches}
            loadingMatches={loadingMatches}
            onWriteNextTry={(matchId) =>
              matchesHandleRef.current?.openEdit(matchId, { memoLinePrefix: NEXT_LINE_PREFIX })
            }
          />
        )}

        {/* デッキ情報：この記録について「見るもの」。下の設定カードとは役割が違うので分ける。
          ヒーロー内の「使用デッキ」がデッキ名とスプライトを示すのに対し、
          こちらは中身(デッキコード・カード一覧)を見るための区画なので名前で区別する。

          使用デッキが未登録のときは区画ごと出さない。見る中身がまだ無く、登録の誘いが
          ヒーローの「使用デッキ(未登録)」と二重になるため。登録するとこの区画が現れる。 */}
        {record?.deck_id && (
          <Card shadow="sm" className="w-full overflow-hidden">
            <CardBody className="p-0">
              <BoardPanel icon={<LuLayers />} label="デッキ情報">
                <div ref={deckCardRef}>
                  <UsedDeckById
                    record={record}
                    setRecord={setRecord}
                    enableUpdateUsedDeckModal={true}
                    enableCardList={true}
                  />
                </div>
              </BoardPanel>
            </CardBody>
          </Card>
        )}

        {/* この記録の設定：「変えるもの」をまとめる。
          各パネルは見出しの右に現在値を出し、説明文は「?」の吹き出しへ畳んである
          (説明を3つ常時出すと、それだけで画面を占めてしまうため)。 */}
        {record && (
          <Card shadow="sm" className="w-full overflow-hidden">
            <CardBody className="p-0">
              <div className="px-4 pt-3.5 pb-2.5">
                <span className="text-xs font-bold tracking-wide text-default-500">
                  この記録の設定
                </span>
              </div>

              <BoardPanel
                icon={<LuScrollText />}
                label="レギュレーション"
                value={regulationSummary(record)}
                help={RECORD_SETTING_DESCRIPTIONS.regulation}
              >
                <RegulationSetting
                  record={record}
                  setRecord={setRecord}
                  flat={true}
                  showDescription={false}
                />
              </BoardPanel>

              <BoardPanel
                icon={<LuTag />}
                label="タグ"
                value={tagSummary({ ...record, tags: resolveTags(record.tags) })}
                help={RECORD_SETTING_DESCRIPTIONS.tag}
              >
                <RecordTagSetting
                  record={record}
                  setRecord={setRecord}
                  flat={true}
                  showDescription={false}
                />
              </BoardPanel>

              <BoardPanel
                icon={<LuChartNoAxesColumn />}
                label="戦績集計"
                value={ignoreStatsSummary(record)}
                help={RECORD_SETTING_DESCRIPTIONS.ignoreStats}
              >
                <IgnoreStatsFlgSetting
                  record={record}
                  setRecord={setRecord}
                  flat={true}
                  showDescription={false}
                />
              </BoardPanel>
            </CardBody>
          </Card>
        )}

        {record && (
          <RecordActionsFloating
            record={record}
            setRecord={setRecord}
            matches={matches}
            matchesFailed={matchesFailed}
            stats={stats}
            showSynergy={showSynergy}
            deckCardRef={deckCardRef}
            onEventInfoUpdated={() => setEventRefreshKey((prev) => prev + 1)}
          />
        )}
      </div>

      {/* 最下部のカードが右下のフローティング操作群(シェア / 3点メニュー)に隠れないよう
          余白を確保する。末尾がボタンに掛からないときは余白を出さないので、
          空白へスクロールできてしまうことはない。
          gap-4 が効かないよう、上のカラムの外に置いている。 */}
      <FloatingButtonClearance />
    </>
  );
}
