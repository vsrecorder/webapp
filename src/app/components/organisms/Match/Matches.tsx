"use client";

import {
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type RefObject,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
} from "@heroui/react";

import { Button } from "@heroui/react";
import { Chip } from "@heroui/react";
import { addToast } from "@heroui/react";

import GameStreak from "@app/components/organisms/Match/GameStreak";
import { Card, CardBody } from "@heroui/react";

import { useDisclosure } from "@heroui/react";

import { LuSwords, LuChevronUp, LuChevronDown } from "react-icons/lu";

import UpdateMatchModal from "@app/components/organisms/Match/Modal/UpdateMatchModal";
import DisplayMatchDetailModal from "@app/components/organisms/Match/Modal/DisplayMatchDetailModal";
import CreateMatchModalButton, {
  useCreateMatchModal,
} from "@app/components/organisms/Match/CreateMatchModalButton";
import MatchSkeleton, {
  matchPanelHeight,
} from "@app/components/organisms/Match/Skeleton/MatchSkeleton";
import FetchError from "@app/components/molecules/FetchError";

import { RecordGetByIdResponseType } from "@app/types/record";
import { MatchGetResponseType, MatchOrderItemType } from "@app/types/match";

import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { recordSkeletonHint } from "@app/utils/recordSkeletonHint";
import { getSpriteBySlot } from "@app/utils/spriteSlot";
import { hasPrizeCards } from "@app/utils/match";
import { useTagResolver } from "@app/hooks/useTagResolver";
import { errorMessageOf, httpErrorMessage } from "@app/utils/httpError";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

type SectionKey = "qualifying" | "final" | "other";

// 並び替えの送信を待つ上限。応答はふだん 1 秒もかからない
export const ORDER_SAVE_TIMEOUT_MS = 15_000;

const SECTION_LABELS: Record<SectionKey, string> = {
  qualifying: "🎯 予選",
  final: "🏆 本戦",
  other: "その他",
};

const SECTION_FLAGS: Record<
  SectionKey,
  { qualifying_round_flg: boolean; final_tournament_flg: boolean }
> = {
  qualifying: { qualifying_round_flg: true, final_tournament_flg: false },
  final: { qualifying_round_flg: false, final_tournament_flg: true },
  other: { qualifying_round_flg: false, final_tournament_flg: false },
};

function sectionKeyOf(match: MatchGetResponseType): SectionKey {
  if (match.qualifying_round_flg) return "qualifying";
  if (match.final_tournament_flg) return "final";
  return "other";
}

type Section = {
  key: SectionKey | "all";
  label: string | null;
  items: MatchGetResponseType[];
};

// 予選/本戦/その他のセクションに分ける。いずれのフラグも立っていない場合は
// セクション分けせず単一グループとして扱う(見出しは表示しない)。
function buildSections(matches: MatchGetResponseType[]): Section[] {
  const hasAnyPhaseFlag = matches.some(
    (m) => m.qualifying_round_flg || m.final_tournament_flg,
  );

  if (!hasAnyPhaseFlag) {
    return [{ key: "all", label: null, items: matches }];
  }

  return (["qualifying", "final", "other"] as SectionKey[])
    .map((key) => ({
      key,
      label: SECTION_LABELS[key],
      items: matches.filter((m) => sectionKeyOf(m) === key),
    }))
    .filter((section) => section.items.length > 0);
}

/*
 * 並び替えに失敗したとき、サーバが受け付けた最後の並び(confirmed)へ戻す。
 *
 * confirmed をそのまま入れ直さないのは、送信しているあいだに対戦が足された・直された場合に、
 * そのぶんを巻き戻さないため。いまの一覧(current)の中身は保ち、順番と、セクションを跨いだ移動で
 * 付け替えた予選/決勝のしるしだけを戻す。confirmed に無い対戦(あとから足されたもの)は末尾に残す。
 */
export function restoreMatchOrder(
  current: MatchGetResponseType[] | null,
  confirmed: MatchGetResponseType[],
): MatchGetResponseType[] | null {
  if (!current) return current;

  const confirmedById = new Map(confirmed.map((m, index) => [m.id, { match: m, index }]));

  return current
    .map((m, index) => {
      const hit = confirmedById.get(m.id);

      return hit
        ? {
            order: hit.index,
            match: {
              ...m,
              qualifying_round_flg: hit.match.qualifying_round_flg,
              final_tournament_flg: hit.match.final_tournament_flg,
            },
          }
        : { order: confirmed.length + index, match: m };
    })
    .sort((x, y) => x.order - y.order)
    .map(({ match }) => match);
}

// 指定した対戦を1つ上/下に移動する。セクションの境界を跨ぐ場合は、
// 移動先セクションに応じて qualifying_round_flg / final_tournament_flg を付け替える。
// 移動できない(先頭/末尾)場合は null を返す。
function moveMatch(
  matches: MatchGetResponseType[],
  matchId: string,
  direction: "up" | "down",
): MatchGetResponseType[] | null {
  const sections = buildSections(matches);
  const sectionIndex = sections.findIndex((s) => s.items.some((m) => m.id === matchId));
  if (sectionIndex === -1) return null;

  const section = sections[sectionIndex];
  const itemIndex = section.items.findIndex((m) => m.id === matchId);

  if (direction === "up") {
    if (itemIndex > 0) {
      const items = [...section.items];
      [items[itemIndex - 1], items[itemIndex]] = [items[itemIndex], items[itemIndex - 1]];
      sections[sectionIndex] = { ...section, items };
    } else {
      if (sectionIndex === 0) return null;

      const prevSection = sections[sectionIndex - 1];
      const moving =
        prevSection.key === "all"
          ? section.items[0]
          : { ...section.items[0], ...SECTION_FLAGS[prevSection.key] };

      sections[sectionIndex - 1] = {
        ...prevSection,
        items: [...prevSection.items, moving],
      };
      sections[sectionIndex] = { ...section, items: section.items.slice(1) };
    }
  } else {
    if (itemIndex < section.items.length - 1) {
      const items = [...section.items];
      [items[itemIndex], items[itemIndex + 1]] = [items[itemIndex + 1], items[itemIndex]];
      sections[sectionIndex] = { ...section, items };
    } else {
      if (sectionIndex === sections.length - 1) return null;

      const nextSection = sections[sectionIndex + 1];
      const moving =
        nextSection.key === "all"
          ? section.items[itemIndex]
          : { ...section.items[itemIndex], ...SECTION_FLAGS[nextSection.key] };

      sections[sectionIndex + 1] = {
        ...nextSection,
        items: [moving, ...nextSection.items],
      };
      sections[sectionIndex] = {
        ...section,
        items: section.items.slice(0, itemIndex),
      };
    }
  }

  return sections.filter((s) => s.items.length > 0).flatMap((s) => s.items);
}

// 対戦結果1行の背景グラデーション(勝ち=緑・負け=赤)。
// 通常戦: 勝敗色を左からやわらかく敷き、右へフェードする。
// チーム戦: 左をチーム勝敗、右を個人勝敗の色とし、中央で両色が混ざり合うようにする。
// ※ Tailwind は動的なクラス名を検出できないため、全パターンをリテラルで列挙する。
function matchRowGradientClass(match: MatchGetResponseType): string {
  if (match.group_match_flg) {
    const team = match.group_match_victory_flg;
    const indiv = match.victory_flg;
    if (team && indiv)
      return "bg-linear-to-r from-success/10 to-success/10 dark:from-success/15 dark:to-success/15";
    if (team && !indiv)
      return "bg-linear-to-r from-success/15 to-danger/15 dark:from-success/20 dark:to-danger/20";
    if (!team && indiv)
      return "bg-linear-to-r from-danger/15 to-success/15 dark:from-danger/20 dark:to-success/20";
    return "bg-linear-to-r from-danger/10 to-danger/10 dark:from-danger/15 dark:to-danger/15";
  }
  // 両者引き分け(BO3のみ)はニュートラル色。勝ちでも負けでもないことを表す。
  if (match.draw_flg)
    return "bg-linear-to-r from-default-300/25 to-transparent dark:from-default-300/20";
  return match.victory_flg
    ? "bg-linear-to-r from-success/10 to-transparent dark:from-success/15"
    : "bg-linear-to-r from-danger/10 to-transparent dark:from-danger/15";
}

// 集計から外した対戦の行の背景。勝ち(緑)・負け(赤)の色を外し、勝率に入っていないことを
// 色でも示す。「集計対象外」のチップと同じ warning の色にする(無彩色は BO3 の引き分けの色なので使わない)。
const IGNORED_MATCH_ROW_CLASS =
  "bg-linear-to-r from-warning/15 to-transparent dark:from-warning/15";

// 集計から外した対戦の勝敗バッジ。結果(W/L)の文字は残し、色だけ warning にする。
// 文字色は「集計対象外」のチップ(HeroUI の flat の warning)と同じ段にそろえる
const IGNORED_MATCH_BADGE_COLOR_CLASS = "bg-warning/20 text-warning-700 dark:text-warning";

// 勝敗バッジの色(勝ち=緑・負け=赤)
function resultBadgeColorClass(victory: boolean): string {
  return victory ? "bg-success/15 text-success" : "bg-danger/15 text-danger";
}

/*
 * 集計から外した対戦は、画面では行とバッジを warning の色にする。ただしシェア画像には
 * 「集計対象外」のチップを写さない(集計の設定は本人の管理用の情報)ので、色も勝敗の色のまま
 * 写す。そのため画面用の class と、書き出し用の class(data-capture-class)を組で返す。
 * captureThemedPng が複製の class を data-capture-class の値へ差し替える。
 */
function withIgnoredColor(
  ignored: boolean | undefined,
  base: string,
  resultColor: string,
  ignoredColor: string,
): { className: string; "data-capture-class"?: string } {
  if (!ignored) return { className: `${base} ${resultColor}` };
  return {
    className: `${base} ${ignoredColor}`,
    "data-capture-class": `${base} ${resultColor}`,
  };
}

type Props = {
  record: RecordGetByIdResponseType | null;
  // 対戦一覧は親で一元管理する(ヒーローの戦績と同じデータソースを共有し、
  // 追加・更新・削除・並び替えを即座に戦績へ反映させるため)
  matches: MatchGetResponseType[] | null;
  setMatches: Dispatch<SetStateAction<MatchGetResponseType[] | null>>;
  loading: boolean;
  // 対戦一覧の取得に失敗したか。0件(「対戦結果がありません」)とは別に、
  // 取り直せるエラーカードを出す。取得できていないだけの記録に「まだ何も無い」と
  // 言ってしまわないための分岐。
  error?: boolean;
  // エラーカードの「再読み込み」
  onRetry?: () => void;
  // 取り直し中。エラーカードは出したままボタンだけ回す
  isRetrying?: boolean;
  enableCreateMatchModalButton: boolean;
  enableUpdateMatchModalButton: boolean;
  matchCardRef?: RefObject<HTMLDivElement | null>;
  // ボードのパネル内に置く場合は true。外側のカード枠(border/bg/影)を外す。
  flat?: boolean;
  // 一覧の外から対戦の編集を開くための口(記録の詳細画面の「次に向けて」が使う)
  handleRef?: Ref<MatchesHandle>;
};

export type MatchesHandle = {
  /*
   * その対戦の編集モーダルを開く。memoLinePrefix を渡すと、メモにその行の型の行
   * (「次に試すこと：」など)を用意し、メモ欄まで送ってカーソルを置く。
   * 編集できない一覧・見つからない対戦では何もしない。
   */
  openEdit: (matchId: string, options?: { memoLinePrefix?: string }) => void;
};

// この対戦だけを戦績集計から外している印。チップの行の先頭に置き、勝率に入っていないことが
// 一覧で分かるようにする(記録ごと外しているときは記録の側で示すので、ここでは見ない)。
//
// シェア画像には含めない(capture-hide は captureThemedPng が複製後に取り除く目印)。記録ごと
// 外したときのバナー(RecordHero の IgnoreStatsBanner)と同じ扱いで、集計の設定は本人の管理用の
// 情報であり、人に見せる結果の画像に「この試合は数えていない」と写す必要は無い。
function IgnoreStatsChip() {
  return (
    <Chip
      size="sm"
      variant="flat"
      radius="sm"
      color="warning"
      classNames={{
        base: "capture-hide h-4 px-1",
        content: "px-1 text-[0.5rem] font-bold",
      }}
    >
      集計対象外
    </Chip>
  );
}

export default function Matches({
  record,
  matches,
  setMatches,
  loading,
  error = false,
  onRetry,
  isRetrying = false,
  enableCreateMatchModalButton,
  enableUpdateMatchModalButton,
  matchCardRef,
  flat = false,
  handleRef,
}: Props) {
  // この端末でのタグの名前変更・削除を、行のタグ表示へ当てる
  const resolveTags = useTagResolver();
  const [selectedMatch, setSelectedMatch] = useState<MatchGetResponseType | null>(null);
  // 骨格の行数。件数が分かっている記録では実体に合わせる
  const [matchCountHint] = useState(() => recordSkeletonHint(record?.id).matchCount);
  // 編集モーダルを開いたとき、メモに用意しておく行の型(openEdit から開いたときだけ入る)
  const [memoLinePrefix, setMemoLinePrefix] = useState<string | null>(null);

  /*
   * 並び替えの送信の状態。
   *
   * 矢印は続けて押される(3 つ上へ動かすなら 3 回)。以前は押すたびに、その時点の全体の並びを
   * 別々の PUT で送っていた。届く順番は保証されないので、後から押したぶんが先に届くと、
   * サーバには古い並びが残り、画面は新しい並びのままになる(読み込み直すと並びが変わる)。
   * 先に送ったぶんが失敗した場合は、後のぶんがサーバに通っているのに画面だけ昔の並びへ戻っていた。
   *
   * そこで送信は 1 本ずつにする。送っている最中に押されたぶんは画面にだけ反映しておき、
   * 終わったら最新の並びを 1 回で送る(途中の並びは送らない)。
   *   confirmed … サーバが受け付けた最後の並び(失敗したときに戻す先)
   *   pending   … まだ送っていない最新の並び
   */
  const orderSyncRef = useRef<{
    confirmed: MatchGetResponseType[] | null;
    pending: MatchGetResponseType[] | null;
    sending: boolean;
  }>({ confirmed: null, pending: null, sending: false });

  const {
    isOpen: isOpenForUpdateMatchModal,
    onOpen: onOpenForUpdateMatchModal,
    onOpenChange: onOpenChangeForUpdateMatchModal,
    onClose: onCloseForUpdateMatchModal,
  } = useDisclosure();

  const {
    isOpen: isOpenForDisplayMatchDetailModal,
    onOpen: onOpenForDisplayMatchDetailModal,
    onOpenChange: onOpenChangeForDisplayMatchDetailModal,
  } = useDisclosure();

  // 並び替えの送信中なら知らせて true を返す(編集を開かせない。理由は行を押す処理のコメント)
  function isOrderSaving(): boolean {
    if (!orderSyncRef.current.sending) return false;

    addToast({
      title: "並び替えを保存しています",
      description: "保存が終わってから開いてください",
      color: "default",
      timeout: 3000,
    });
    return true;
  }

  useImperativeHandle(handleRef, () => ({
    openEdit(matchId, options) {
      if (!enableUpdateMatchModalButton) return;

      const target = (matches ?? []).find((match) => match.id === matchId);
      if (!target) return;
      if (isOrderSaving()) return;

      setSelectedMatch(target);
      setMemoLinePrefix(options?.memoLinePrefix ?? null);
      onOpenForUpdateMatchModal();
    },
  }));

  // 対戦結果を追加するモーダル。追加ボタンは空状態の中と一覧の下の2か所にあるが、
  // モーダル(と環境リターン)はここで1つだけ持つ。ボタン側に持たせると、1戦目を足して
  // 空状態のボタンが消えたときにモーダルごと破棄され、環境リターンが出なくなる
  const createMatch = useCreateMatchModal({
    record,
    matches,
    setMatches,
    autoOpenReady: enableCreateMatchModalButton && !loading && !error,
  });

  // 取得に失敗しているあいだは骨格を出さない(下でエラーカードを出す)。
  // 取り直し中も同じで、エラー → 骨格 → エラーと往復させない
  if (loading && !error) {
    return (
      <MatchSkeleton
        enableCreateMatchModalButton={enableCreateMatchModalButton}
        enableUpdateMatchModalButton={enableUpdateMatchModalButton}
        flat={flat}
        matchCount={matchCountHint}
      />
    );
  }

  // フェーズフラグの有無でセクション分けするかを決定
  const orderedItems = (() => {
    if (!matches || matches.length === 0) return [];

    const sections = buildSections(matches);

    const items: Array<
      | { kind: "header"; label: string; id: string }
      | {
          kind: "match";
          match: MatchGetResponseType;
          canMoveUp: boolean;
          canMoveDown: boolean;
        }
    > = [];

    sections.forEach((section, sectionIdx) => {
      if (section.label) {
        items.push({
          kind: "header",
          label: section.label,
          id: `section-${section.key}`,
        });
      }

      section.items.forEach((match, itemIdx) => {
        items.push({
          kind: "match",
          match,
          canMoveUp: !(sectionIdx === 0 && itemIdx === 0),
          canMoveDown: !(
            sectionIdx === sections.length - 1 && itemIdx === section.items.length - 1
          ),
        });
      });
    });

    return items;
  })();

  // 並び替えを画面に反映し、API へ送る(送信の順序の扱いは orderSyncRef を参照)
  const handleMove = async (matchId: string, direction: "up" | "down") => {
    if (!matches || !record) return;

    const reordered = moveMatch(matches, matchId, direction);
    if (!reordered) return;

    const sync = orderSyncRef.current;

    // 送信中でなければ、いまの並びがサーバと一致している並び
    if (!sync.sending) sync.confirmed = matches;
    sync.pending = reordered;
    setMatches(reordered);

    // 送信中なら、終わったあとに最新の並びが続けて送られる
    if (sync.sending) return;

    sync.sending = true;

    try {
      while (sync.pending) {
        const target = sync.pending;
        sync.pending = null;

        const body: { matches: MatchOrderItemType[] } = {
          matches: target.map((m) => ({
            id: m.id,
            qualifying_round_flg: m.qualifying_round_flg,
            final_tournament_flg: m.final_tournament_flg,
          })),
        };

        const res = await fetch(`/api/records/${record.id}/matches/order`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          // 送信は 1 本ずつなので、1 本が返ってこないと後から押したぶんも送られないまま残る
          // (電波の悪い場所で起きる)。時間を区切って失敗として扱い、受け付けた並びへ戻す
          signal: AbortSignal.timeout(ORDER_SAVE_TIMEOUT_MS),
        });

        if (!res.ok) {
          throw new Error(await httpErrorMessage(res));
        }

        sync.confirmed = target;
      }
    } catch (err) {
      console.error(err);

      // 送れなかったぶん(送信待ちも含む)は捨て、サーバが受け付けた最後の並びへ戻す
      sync.pending = null;
      const confirmed = sync.confirmed;
      if (confirmed) setMatches((current) => restoreMatchOrder(current, confirmed));

      addToast({
        title: "並び替えに失敗",
        description: (
          <>
            対戦結果の並び替えに失敗しました
            <br />
            {errorMessageOf(err)}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });
    } finally {
      sync.sending = false;
    }
  };

  return (
    <>
      <UpdateMatchModal
        match={selectedMatch}
        setMatches={setMatches}
        focusMemoLine={memoLinePrefix}
        isOpen={isOpenForUpdateMatchModal && enableUpdateMatchModalButton}
        onOpenChange={onOpenChangeForUpdateMatchModal}
        onClose={onCloseForUpdateMatchModal}
      />

      {enableCreateMatchModalButton && createMatch.modal}

      <DisplayMatchDetailModal
        match={selectedMatch}
        record={record}
        isOpen={isOpenForDisplayMatchDetailModal}
        onOpenChange={onOpenChangeForDisplayMatchDetailModal}
      />

      <div>
        <Card className={flat ? "bg-transparent shadow-none" : ""}>
          <CardBody className={`${flat ? "p-0" : "px-1 py-1"} w-full`}>
            <div className="flex flex-col gap-1.5 w-full">
              <div ref={matchCardRef} className={flat ? "" : "p-1"}>
                <Card className={flat ? "bg-transparent shadow-none" : ""}>
                  <CardBody
                    className="px-0 py-0.5 w-full"
                    // 0件・取得失敗のときは取得中の骨格と同じ高さを下限にする。これが無いと
                    // 「骨格 → 対戦0件」の差し替えでパネルが縮み、カードごと跳ねる
                    // (実測: 詳細ページ 10px / 記録情報モーダル 34px)。
                    style={
                      error || (matches && matches.length === 0)
                        ? {
                            minHeight: matchPanelHeight(
                              enableUpdateMatchModalButton,
                              enableCreateMatchModalButton,
                            ),
                          }
                        : undefined
                    }
                  >
                    {error ? (
                      /* 取得に失敗した。空状態(「対戦結果がありません」)と混ぜると、
                         対戦を持つ記録に「まだ何も無い」と言ってしまう。ここでこの
                         データだけ取り直せるようにする。 */
                      <div className="flex flex-1 flex-col justify-center px-1 py-1">
                        <FetchError
                          message="対戦結果を取得できませんでした"
                          onRetry={() => onRetry?.()}
                          isRetrying={isRetrying}
                          compact
                          className="border-none bg-transparent shadow-none"
                        />
                      </div>
                    ) : matches && matches.length !== 0 ? (
                      <div className="px-0 py-0 w-full">
                        <Table
                          hideHeader
                          aria-label="対戦結果"
                          className=""
                          classNames={{
                            wrapper: "px-1 py-0 shadow-none overflow-x-hidden",
                            table: "",
                            th: "px-0 py-0",
                            td: "px-0 py-0",
                          }}
                        >
                          <TableHeader>
                            <TableColumn>対戦結果</TableColumn>
                          </TableHeader>
                          <TableBody>
                            {orderedItems.map((item) => {
                              if (item.kind === "header") {
                                return (
                                  <TableRow
                                    key={item.id}
                                    className="bg-content1! hover:bg-content1! cursor-default"
                                  >
                                    <TableCell className="px-2 py-[3px]">
                                      <div className="flex items-center gap-2">
                                        <div className="flex-1 h-px bg-default-200" />
                                        <span className="text-[0.625rem] font-bold text-default-400">
                                          {item.label}
                                        </span>
                                        <div className="flex-1 h-px bg-default-200" />
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                );
                              }

                              const { match, canMoveUp, canMoveDown } = item;
                              return (
                                <TableRow key={match.id}>
                                  <TableCell>
                                    {/* 勝敗でグラデ(勝ち=緑・負け=赤)。通常戦は左から敷いて右へフェード、
                                        チーム戦は左=チーム勝敗・右=個人勝敗の2色で表す。
                                        行同士は my-0.5 の余白で分ける。各行が勝敗の地色と角丸を
                                        持っているので、区切り線を引かなくても粒が分かれて見える
                                        (線を残すと余白の中に線が浮いて見える)。
                                        パネルとの間は四辺とも 4px。行の角丸(8px)はパネルの角丸(12px)から
                                        その 4px を引いた値で、内側と外側の丸みが同心になる。 */}
                                    <div
                                      {...withIgnoredColor(
                                        match.ignore_stats_flg,
                                        "my-0.5 flex w-full items-center gap-1 rounded-lg",
                                        matchRowGradientClass(match),
                                        IGNORED_MATCH_ROW_CLASS,
                                      )}
                                    >
                                      {/*
                                      並び替えボタンが表示される場合のみガターを描画する。
                                      BO1/チーム戦に関わらず同じ位置にボタンを表示する。
                                      data-capture-hide は画像保存時にこの要素ごと除去する対象の目印。
                                    */}
                                      {enableUpdateMatchModalButton && (
                                        <div
                                          className="flex flex-col gap-1.5 shrink-0 pt-1 pb-1 items-start pl-1.5 w-8"
                                          data-capture-hide="true"
                                        >
                                          <Button
                                            isIconOnly
                                            size="sm"
                                            variant="flat"
                                            radius="md"
                                            className="min-w-6 w-6 h-6"
                                            isDisabled={!canMoveUp}
                                            aria-label="上に移動"
                                            onPress={() => handleMove(match.id, "up")}
                                          >
                                            <LuChevronUp className="text-lg" />
                                          </Button>
                                          <Button
                                            isIconOnly
                                            size="sm"
                                            variant="flat"
                                            radius="md"
                                            className="min-w-6 w-6 h-6"
                                            isDisabled={!canMoveDown}
                                            aria-label="下に移動"
                                            onPress={() => handleMove(match.id, "down")}
                                          >
                                            <LuChevronDown className="text-lg" />
                                          </Button>
                                        </div>
                                      )}
                                      <Button
                                        radius="md"
                                        variant="light"
                                        className={`pl-1.5 pr-0.5 w-full ${
                                          match.group_match_flg ? "py-7" : "py-6"
                                        }`}
                                        onPress={() => {
                                          /*
                                           * 並び替えの送信中は編集を開かない。並び替えの PUT は押した時点の
                                           * 予選/決勝のしるしを持っているので、編集で付け替えた直後にそれが
                                           * 届くと、サーバ側のしるしが古い値へ戻る。送信は長くても
                                           * ORDER_SAVE_TIMEOUT_MS で終わる
                                           */
                                          if (
                                            enableUpdateMatchModalButton &&
                                            isOrderSaving()
                                          ) {
                                            return;
                                          }

                                          setSelectedMatch(match);
                                          setMemoLinePrefix(null);
                                          // 編集可能な場合は編集モーダル、
                                          // それ以外は対戦の詳細モーダル(環境データ・タグ・メモ)を開く
                                          if (enableUpdateMatchModalButton) {
                                            onOpenForUpdateMatchModal();
                                          } else {
                                            onOpenForDisplayMatchDetailModal();
                                          }
                                        }}
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5 w-full">
                                          {/* チーム戦は個人とチームの勝敗を並べて表示、BO1は個人の勝敗のみ */}
                                          {match.group_match_flg ? (
                                            // チーム戦はチーム/個人の2勝敗をラベル付きバッジで並べる
                                            <div className="flex shrink-0 items-end gap-1.5">
                                              <div className="flex flex-col items-center gap-0.5">
                                                <span className="text-[0.5625rem] leading-none text-default-400">
                                                  チーム
                                                </span>
                                                <span
                                                  {...withIgnoredColor(
                                                    match.ignore_stats_flg,
                                                    "flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold",
                                                    resultBadgeColorClass(
                                                      match.group_match_victory_flg,
                                                    ),
                                                    IGNORED_MATCH_BADGE_COLOR_CLASS,
                                                  )}
                                                >
                                                  {match.group_match_victory_flg
                                                    ? "W"
                                                    : "L"}
                                                </span>
                                              </div>
                                              <div className="flex flex-col items-center gap-0.5">
                                                <span className="text-[0.5625rem] leading-none text-default-400">
                                                  個人
                                                </span>
                                                <span
                                                  {...withIgnoredColor(
                                                    match.ignore_stats_flg,
                                                    "flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold",
                                                    resultBadgeColorClass(match.victory_flg),
                                                    IGNORED_MATCH_BADGE_COLOR_CLASS,
                                                  )}
                                                >
                                                  {match.victory_flg ? "W" : "L"}
                                                </span>
                                              </div>
                                            </div>
                                          ) : (
                                            <span
                                              {...withIgnoredColor(
                                                match.ignore_stats_flg && !match.draw_flg,
                                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-bold",
                                                match.draw_flg
                                                  ? "bg-default-300/40 text-default-600"
                                                  : resultBadgeColorClass(match.victory_flg),
                                                IGNORED_MATCH_BADGE_COLOR_CLASS,
                                              )}
                                            >
                                              {match.draw_flg
                                                ? "D"
                                                : match.victory_flg
                                                  ? "W"
                                                  : "L"}
                                            </span>
                                          )}

                                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                            {match.default_victory_flg ||
                                            match.default_defeat_flg ? (
                                              <>
                                                <>
                                                  <div className="flex items-center gap-1 shrink-0 ml-1.5">
                                                    {/* 不戦勝/不戦敗: 相手不明のためデフォルト(unknown)スプライトを表示 */}
                                                    <PokemonSprite size={44} />
                                                    <PokemonSprite size={44} />
                                                  </div>
                                                </>

                                                <div className="flex flex-col justify-center gap-1 min-w-0 flex-1">
                                                  <div className="min-w-0">
                                                    <div className="font-bold truncate text-left">
                                                      {match.default_victory_flg
                                                        ? "不戦勝"
                                                        : "不戦敗"}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                      {match.ignore_stats_flg && <IgnoreStatsChip />}
                                                      {/* BO3は独立したチップで示す
                                                          (チーム戦は勝敗バッジの「チーム/個人」表記で判別できるためチップ不要) */}
                                                      {match.bo3_flg && (
                                                        <Chip
                                                          size="sm"
                                                          variant="flat"
                                                          radius="sm"
                                                          color="primary"
                                                          classNames={{
                                                            base: "h-4 px-1",
                                                            content:
                                                              "px-1 text-[0.5rem] font-bold",
                                                          }}
                                                        >
                                                          BO3
                                                        </Chip>
                                                      )}
                                                    </div>
                                                  </div>
                                                </div>
                                              </>
                                            ) : (
                                              <>
                                                <>
                                                  <div className="flex items-center gap-1 shrink-0 ml-1.5">
                                                    {/* 対戦相手のポケモン2体。各スプライトを枠内で最適表示(PokemonSprite) */}
                                                    <PokemonSprite
                                                      id={
                                                        getSpriteBySlot(
                                                          match.pokemon_sprites,
                                                          1,
                                                        )?.id
                                                      }
                                                      size={44}
                                                    />
                                                    <PokemonSprite
                                                      id={
                                                        getSpriteBySlot(
                                                          match.pokemon_sprites,
                                                          2,
                                                        )?.id
                                                      }
                                                      size={44}
                                                    />
                                                  </div>
                                                </>

                                                <div className="flex flex-col justify-center gap-1 min-w-0 flex-1">
                                                  <div className="min-w-0">
                                                    <div className="font-bold truncate text-left text-xs">
                                                      {match.opponents_deck_info}
                                                    </div>

                                                    {/* 種別・先後・サイド数・タグを chip で表示。
                                                        タグが多くても行が縦に伸びて情報が見切れないよう、
                                                        折り返さず1行で横スクロールさせる([&>*]:shrink-0 で各chipを潰さない)。 */}
                                                    <div className={`mt-1 flex flex-nowrap items-center gap-1 ${H_SCROLL_ROW} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0`}>
                                                      {match.ignore_stats_flg && <IgnoreStatsChip />}
                                                      {/* BO3は独立したチップで示す
                                                          (チーム戦は勝敗バッジの「チーム/個人」表記で判別できるためチップ不要) */}
                                                      {match.bo3_flg && (
                                                        <Chip
                                                          size="sm"
                                                          variant="flat"
                                                          radius="sm"
                                                          color="primary"
                                                          classNames={{
                                                            base: "h-4 px-1",
                                                            content:
                                                              "px-1 text-[0.5rem] font-bold",
                                                          }}
                                                        >
                                                          BO3
                                                        </Chip>
                                                      )}
                                                      {match.bo3_flg ? (
                                                        // BO3は複数ゲームあるため、勝敗の推移(W/L)をまとめて表示する
                                                        <>
                                                          {/* 勝敗の推移（1本目→3本目の順にW/Lを並べる） */}
                                                          <Chip
                                                            size="sm"
                                                            variant="flat"
                                                            radius="sm"
                                                            classNames={{
                                                              base: "h-4 px-1",
                                                              content: "px-1",
                                                            }}
                                                          >
                                                            <GameStreak
                                                              games={match.games}
                                                              size={11}
                                                              isDraw={match.draw_flg}
                                                            />
                                                          </Chip>
                                                        </>
                                                      ) : (
                                                        <>
                                                          <Chip
                                                            size="sm"
                                                            variant="flat"
                                                            radius="sm"
                                                            classNames={{
                                                              base: "h-4 px-1",
                                                              content:
                                                                "px-1 text-[0.5rem] font-bold",
                                                            }}
                                                          >
                                                            {match.games[0]?.go_first
                                                              ? "先攻"
                                                              : "後攻"}
                                                          </Chip>
                                                          {/* チーム戦はサイド枚数を扱わないためチップを非表示にする。
                                                              0 - 0 は未入力とみなして同じく非表示 */}
                                                          {!match.group_match_flg &&
                                                            hasPrizeCards(
                                                              match.games[0]
                                                                ?.your_prize_cards,
                                                              match.games[0]
                                                                ?.opponents_prize_cards,
                                                            ) && (
                                                              <Chip
                                                                size="sm"
                                                                variant="flat"
                                                                radius="sm"
                                                                classNames={{
                                                                  base: "h-4 px-1",
                                                                  content:
                                                                    "px-1 text-[0.5rem] font-bold",
                                                                }}
                                                              >
                                                                {match.games[0]
                                                                  ?.your_prize_cards ?? 0}
                                                                {" - "}
                                                                {match.games[0]
                                                                  ?.opponents_prize_cards ??
                                                                  0}
                                                              </Chip>
                                                            )}
                                                        </>
                                                      )}
                                                      {/* 付与タグ。先攻/後攻・サイド数などの後ろに、
                                                          同じ横スクロール行で続ける。表示は付与順(position 昇順)。 */}
                                                      {resolveTags(match.tags)?.map((tag) => (
                                                        <Chip
                                                          key={tag.id}
                                                          size="sm"
                                                          variant="flat"
                                                          radius="sm"
                                                          style={
                                                            tag.color
                                                              ? {
                                                                  backgroundColor:
                                                                    tag.color,
                                                                }
                                                              : undefined
                                                          }
                                                          classNames={{
                                                            base: "h-4 px-1",
                                                            content: tag.color
                                                              ? "px-1 text-[0.5rem] font-bold text-white"
                                                              : "px-1 text-[0.5rem] font-bold",
                                                          }}
                                                        >
                                                          {tag.name}
                                                        </Chip>
                                                      ))}
                                                    </div>
                                                  </div>
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      // 縦の余白は py-4。py-8 だと、対戦結果を追加できない記録情報モーダルでは
                      // 中身だけで骨格より 34px 高くなり、差し替えでカードが伸びる。
                      // 足りないぶんは上の minHeight と justify-center が埋める。
                      <div className="flex flex-col items-center justify-center gap-5 py-4 px-4">
                        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-default-100">
                          <LuSwords className="text-3xl text-default-400" />
                        </div>
                        <div className="flex flex-col items-center gap-1.5 text-center">
                          <div className="font-bold text-sm text-default-600">
                            対戦結果がありません
                          </div>
                          <div className="text-tiny text-default-400 max-w-75">
                            {enableCreateMatchModalButton
                              ? "対戦を記録して勝率や傾向を把握しましょう！"
                              : "このイベントの対戦結果は登録されていません"}
                          </div>
                        </div>
                        {enableCreateMatchModalButton && (
                          <CreateMatchModalButton onPress={createMatch.open} />
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              </div>

              {matches && matches.length !== 0 && enableCreateMatchModalButton && (
                // flat(戦績カード内のパネル)では、対戦行と同じ 4px のインセットに揃える。
                // 上は行の my-0.5 と合わせて 6px 空き、ボタンが行の一部に見えない程度に離れる。
                // ボタンは横幅いっぱい＋縦を高めにして押しやすくする。
                <div className={flat ? "px-1 pt-1 pb-1" : ""}>
                  <CreateMatchModalButton onPress={createMatch.open} fullWidth={flat} />
                </div>
              )}
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
