"use client";

import { useCallback, useState } from "react";

import { Card, CardBody, CardHeader, Tab, Tabs } from "@heroui/react";

import Records from "@app/components/organisms/Record/Records";
import RecordListFilterBar from "@app/components/organisms/Record/Filter/RecordListFilterBar";

import { useRecordListFilterInUrl } from "@app/hooks/useRecordListFilterInUrl";
import { useRecordListTotals } from "@app/hooks/useRecordListTotals";
import { RecordsTab } from "@app/utils/recordListPrefs";

type Props = {
  deckId: string;
  // デッキの持ち主(絞り込みの選択肢の取得に使う)
  userId: string;
  // このデッキに対戦があるか(戦績から分かる)。あれば記録も必ずあるので、最初の描画から絞り込みのバーを出す
  hasMatches: boolean;
};

/*
 * デッキの詳細ページの「記録一覧」。タブ(すべて/公式イベント/Tonamel/自由形式)と絞り込み。
 *
 * 絞り込みは記録一覧ページと同じ(使用デッキはこのデッキに決まっているので、その条件は無い)。
 * 条件は全タブに共通で、記録一覧ページと同じく URL のクエリに持つ(useRecordListFilterInUrl)。
 * 記録の詳細から戻ったときやリロードしたときに、同じ条件の一覧になる。
 */
export default function DeckRecordsSection({ deckId, userId, hasMatches }: Props) {
  const [recordTab, setRecordTab] = useState<RecordsTab>("all");

  // 条件を変えても、ページのスクロール位置は動かさない(この節はページの下のほうにあり、バーは節の先頭にある)
  const { filter, filterKey, applyFilter, clearFilter } = useRecordListFilterInUrl({ fixedDeck: true });
  // バーに出す件数(表示中のタブの、いまの条件に当たる記録の件数。一覧が通知する)
  const { total, isTotalStale, onTotalCountChange } = useRecordListTotals({
    tab: recordTab,
    filterKey,
    ownerKey: deckId,
  });

  /*
   * 一覧を読み込んで分かった、このデッキに記録があるか(null は未判定)。
   * どのタブでも1件あれば「ある」。「すべて」タブに無ければ「無い」。ほかのタブに無いだけでは決めない。
   * (Records の onHasRecordsChange。読み込み中・絞り込み中は何も知らせてこない)
   */
  const [listHasRecords, setListHasRecords] = useState<boolean | null>(null);
  const handleFound = useCallback((has: boolean) => {
    if (has) setListHasRecords(true);
  }, []);

  /*
   * 絞り込みのバーは、記録が無いデッキには出さない(絞り込む対象が無い)。
   * 対戦があるデッキ(ほとんど)は最初の描画から出す。対戦の無いデッキは一覧を読み込むまで分からないので、
   * 分かるまではバーの場所だけ空けておく(分かってから場所を作ると一覧が下へ動く)。
   * 無いと分かったら場所も畳む。条件付きの URL で開いたときは、条件を外せるよう必ず出す。
   *
   * 一度でも絞り込んだら、条件を外したあとも「無い」と分かるまでは出したままにする。
   * 絞り込み中は一覧が記録の有無を知らせてこないので、条件付きの URL で開いた対戦の無いデッキでは、
   * 条件をすべて外した瞬間に出す理由が無くなり、バーが一度消えていた(記録の無い種別のタブにいると、
   * タブを切り替えるまで出なかった)
   */
  const isFiltered = filterKey !== "";
  const [wasFiltered, setWasFiltered] = useState(isFiltered);
  if (isFiltered && !wasFiltered) setWasFiltered(true);
  const showBar =
    hasMatches || listHasRecords === true || isFiltered || (wasFiltered && listHasRecords !== false);
  const reserveBar = showBar || listHasRecords === null;

  return (
    <Card className="w-full">
      <CardHeader className="px-3 pt-3 pb-2 flex flex-col items-start gap-2">
        <span className="font-bold text-medium">記録一覧</span>
        <Tabs
          fullWidth
          size="sm"
          selectedKey={recordTab}
          onSelectionChange={(key) => setRecordTab(key as RecordsTab)}
          classNames={{ tab: "h-8", tabContent: "font-bold" }}
        >
          <Tab key="all" title="すべて" />
          <Tab key="official" title="公式イベント" />
          <Tab key="tonamel" title="Tonamel" />
          <Tab key="unofficial" title="自由形式" />
        </Tabs>
        {reserveBar && (
          // 高さはバーのボタン・チップ(h-8)と同じ。min-w-0 はチップの列を枠の幅で横スクロールにするため
          <div className="h-8 w-full min-w-0">
            {showBar && (
              <RecordListFilterBar
                userId={userId}
                filter={filter}
                tab={recordTab}
                onChange={applyFilter}
                placement="inline"
                deckId={deckId}
                total={total}
                isTotalStale={isTotalStale}
              />
            )}
          </div>
        )}
      </CardHeader>
      <CardBody className="px-2 pt-0 pb-3">
        {/* タブ切り替えごとに Records を作り直す（再開用の重複排除ロジックを避けるため）。
            条件が変わったときも作り直す(読み込んだページ・カーソルを持ち越さない) */}
        <Records
          key={`${recordTab}:${filterKey}`}
          event_type={recordTab}
          deck_id={deckId}
          filter={filter}
          onClearFilter={clearFilter}
          onHasRecordsChange={recordTab === "all" ? setListHasRecords : handleFound}
          onTotalCountChange={onTotalCountChange}
          onShowAllTab={recordTab === "all" ? undefined : () => setRecordTab("all")}
        />
      </CardBody>
    </Card>
  );
}
