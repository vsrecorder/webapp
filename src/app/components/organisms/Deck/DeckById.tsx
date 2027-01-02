"use client";

import { useState } from "react";

import { useSession } from "next-auth/react";

import { Card, CardBody, CardHeader } from "@heroui/react";
import { Chip, useDisclosure } from "@heroui/react";

import { LuCalendar } from "react-icons/lu";

import { useKizunaDeck } from "@app/hooks/useKizunaLevels";
import { useReopenFlagsOnBack } from "@app/hooks/useReopenFlagsOnBack";
import { DECK_MODAL_REOPEN_KEYS } from "@app/utils/deckModalReopen";
import { DeckDetailTopBar } from "@app/components/organisms/Deck/DeckDetailParts";
import DeckKizunaPanel from "@app/components/organisms/Deck/DeckKizunaPanel";
import DeckDetailSkeleton from "@app/components/organisms/Deck/Skeleton/DeckDetailSkeleton";
import DeckUsageStatPanel from "@app/components/organisms/Deck/DeckUsageStatPanel";
import DeckUsageStatSkeleton from "@app/components/organisms/Deck/Skeleton/DeckUsageStatSkeleton";
import DeckValueMeter, {
  DeckValueMeterSkeleton,
} from "@app/components/organisms/Deck/DeckValueMeter";
import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import DeckVersionPanel from "@app/components/organisms/Deck/DeckVersionPanel";
import DeckOpponentAnalysisPanel from "@app/components/organisms/Deck/DeckOpponentAnalysisPanel";
import DeckUnavailable from "@app/components/organisms/Deck/DeckUnavailable";
import DeckRecordsSection from "@app/components/organisms/Deck/DeckRecordsSection";
import FetchError from "@app/components/molecules/FetchError";

import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import DeckSummaryShareCard from "@app/components/organisms/Deck/DeckSummaryShareCard";
import { buildDeckSummaryPostText } from "@app/utils/panelPostText";

import CreateDeckCodeModal from "@app/components/organisms/Deck/Modal/CreateDeckCodeModal";

import { useDeckCodes } from "@app/hooks/useDeckCodes";
import { useDeckUsageAllTime } from "@app/hooks/useDeckUsageStats";
import { useDeckEnvWinRate } from "@app/hooks/useDeckEnvWinRate";
import { useSeededResource } from "@app/hooks/useSeededResource";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { useIsFreshServerRender } from "@app/utils/serverRenderFreshness";

import { DeckDetailInitialDataType, DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { formatJSTDateWithWeekday, isZeroDate } from "@app/utils/date";

// デッキ本体を取得する。
// 開いた人に見せられないデッキ(他人の非公開デッキ・削除済み・存在しない ID)なら null を返す。
// 再読み込みしても変わらないので、取得の失敗(FetchError)とは分けて「表示できません」を出す
async function fetchDeckById(id: string): Promise<DeckGetByIdResponseType | null> {
  const res = await fetch(`/api/decks/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 400 || res.status === 403 || res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return res.json();
}

type Props = {
  id: string;
  // 施策E-3「価値メーター＋暫定値の環境補完」の表示可否（サーバーから props で受け取る）。
  valueMeterEnabled?: boolean;
  /*
   * サーバで取った初期データ(デッキ本体・戦績・きずな・環境平均)。
   *
   * これがあると最初の描画から中身が出そろう。クライアントで取ると、デッキ本体 → 戦績 →
   * 環境平均 がばらばらに届き、届くたびに対戦成績・価値メーターの高さが変わって、
   * 下のきずな以降が何度も押し下がる。無い・取れなかったものだけクライアントが取る。
   */
  initial?: DeckDetailInitialDataType;
};

export default function DeckById({ id, valueMeterEnabled = false, initial }: Props) {
  const { data: session, status: sessionStatus } = useSession();
  const userId = session?.user?.id;

  // デッキモーダルの「詳細」から遷移してきた場合、バック遷移で戻ったときだけ
  // デッキモーダルを開き直せるよう、再開フラグをこのページで預かる。
  useReopenFlagsOnBack(DECK_MODAL_REOPEN_KEYS);

  /*
   * initial がこの描画で取られたものか(戻る操作で使い回された結果なら false)。
   *
   * 使い回しのときは古いかもしれない(このページで編集した・記録を付けてから戻った)ので、
   * デッキ本体・戦績・きずなは先に出して裏で取り直す(各フックの isInitialFresh)。
   * 環境平均は週が変わるまで動かないのでそのまま使う。
   */
  const isInitialFresh = useIsFreshServerRender(initial?.renderId);

  // デッキ本体。失敗時は retry(FetchError のリロード)で取り直し、
  // 最初のバージョンを作ったとき(setDeck)に差し替える。
  // 戻る操作で使い回された初期値は、取り直しが終わるまでそのまま出しておく
  // (以前は使わずに取り直していたため、戻るたびにページ全体が「読み込み中...」になっていた)
  const {
    data: deck,
    setData: setDeck,
    loading,
    error: deckError,
    retry: loadDeck,
  } = useSeededResource(id, fetchDeckById, initial?.deck ?? undefined, {
    revalidateInitial: !isInitialFresh,
  });

  // きずな。灯の濃さ・スプライトの揺れ方と、きずなカードの表示に使う
  const kizuna = useKizunaDeck(userId, id, initial?.kizuna, isInitialFresh);
  const kizunaLevel = kizuna?.level ?? null;

  // 画面上部に表示する代表デッキコード（＝最新バージョン）。
  // 取得したデッキの最新バージョンから入れ、バージョンの作成・削除(setDeckCode)で
  // 差し替わる。デッキ本体を取り直したり編集モーダルが差し替えたりしたら、そのデッキの
  // 最新バージョンで入れ直す(前回のデッキを控えておき、描画中に入れ直す)
  const [deckcode, setDeckCode] = useState<DeckCodeType | null>(null);
  useSyncOnChange({ deck }, () => {
    setDeckCode(deck?.latest_deck_code ?? null);
  });
  /*
   * このデッキの全期間の対戦数・勝率・先攻/後攻情報。デッキ一覧と同じ取得(SWR)を使う。
   * 全デッキ分がまとめて返るので、このデッキ分だけ抜き出す。
   *
   * 対戦記録が無いデッキは結果に含まれず null になる。null だけでは「まだ取得していない」
   * 「取得に失敗した」と見分けられず、以前はどちらも「まだ対戦記録がありません」と
   * 出していた(開いた直後に一瞬出る・失敗すると出たままになる)。取得中と失敗を別に受け取り、
   * 記録が無いと言えるのは取得できたときだけにする。
   * デッキ一覧から来たときはキャッシュがあるので、取得を待たずに出る。
   */
  const {
    stats: usageStats,
    isLoading: usageFetching,
    isValidating: usageValidating,
    failed: usageFailed,
    isRetrying: usageRetrying,
    retry: retryUsage,
  } = useDeckUsageAllTime(userId, initial?.usage, isInitialFresh);
  const usageStat = deck ? (usageStats.get(deck.id) ?? null) : null;
  // セッションの確認中は取得も始まっていないので、取得中に含める
  const usageLoading = sessionStatus === "loading" || usageFetching;
  // 対戦成績について何か言える状態か(取得できた。記録が無い場合も含む)
  const usageReady = !usageLoading && !usageFailed;

  // 施策E-3: 同デッキの先週の環境平均勝率（0〜1）。価値メーターの「借りて→返す」で
  // 個人勝率の錨として併記する。環境データが引けない・圏外なら null のまま。
  // ふつうはサーバで突き合わせ済みの値(initial.env)をそのまま使い、スプライトを編集した
  // ときなど使えない場合だけクライアントが取る(useDeckEnvWinRate)。
  // 価値メーターが有効なときだけ引く。
  const { winRate: deckEnvWinRate, ready: deckEnvReady } = useDeckEnvWinRate(
    valueMeterEnabled,
    deck ? deck.pokemon_sprites.map((s) => s.id) : null,
    initial?.env,
  );

  // 「シェアする」モーダル（記録情報のシェアと同じ流れ：画像＋ポスト文を共有）の開閉。
  const [shareOpen, setShareOpen] = useState(false);

  // 新しいバージョンの作成。「デッキ」のカードから開く
  const {
    isOpen: isOpenForCreateDeckCodeModal,
    onOpen: onOpenForCreateDeckCodeModal,
    onOpenChange: onOpenChangeForCreateDeckCodeModal,
  } = useDisclosure();
  // 元にするバージョン(差分・タグ・アイコンの引き継ぎ元)。「デッキ」のカードで選んでいるもの。
  // null なら最新(バージョンの無いデッキで最初のバージョンを作るとき)
  const [createBaseDeckCode, setCreateBaseDeckCode] = useState<DeckCodeType | null>(null);
  const handleCreateVersion = (base?: DeckCodeType) => {
    setCreateBaseDeckCode(base ?? null);
    onOpenForCreateDeckCodeModal();
  };

  // このデッキの全バージョン（デッキコード）。「デッキ」のカードでバージョンを切り替えるのに使う。
  const { deckcodes } = useDeckCodes(
    deck?.id,
    deckcode?.id,
    initial?.deckcodes,
    isInitialFresh,
  );

  // 手元にデッキがあれば(戻る操作で使い回した初期値)、取り直しの間もそれを出す
  if (loading && !deck) {
    return <DeckDetailSkeleton valueMeterEnabled={valueMeterEnabled} />;
  }

  if (deckError) {
    return <FetchError onRetry={loadDeck} />;
  }

  // 見せられないデッキ(取得の結果が null)と、他人のデッキ。公開デッキは他人でも取れて
  // しまうが、デッキ詳細は持ち主だけのページなので出さない(ふつうはサーバの notFound() で
  // 止まり、ここに来るのは戻る操作やサーバ側の取得失敗のあとに取り直したときだけ)
  if (!deck || (userId && deck.user_id && deck.user_id !== userId)) {
    return <DeckUnavailable />;
  }

  const createdDate = formatJSTDateWithWeekday(deck.created_at);

  // archived_atがゼロ値(年が1)なら未アーカイブ
  const isArchived = !isZeroDate(deck.archived_at);

  const hasStats = !!usageStat && usageStat.count > 0;
  const winRate = usageStat?.win_rate ?? 0;

  return (
    <div className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3">
      {/* 上部バー(戻る・シェア)。骨格と同じものを使う。
          対戦成績が出そろうまでは「シェア」を押せなくする。シェア画像は開いた時点の内容で作るので、
          取得前・失敗時に開くと、記録があるのに「まだ対戦記録がありません」の画像になる */}
      <DeckDetailTopBar onShare={() => setShareOpen(true)} shareDisabled={!usageReady} />

      {/*
        先頭の1枚：どのデッキで、何戦して、勝率はいくつか。開いてすぐ要点が見えるよう、
        デッキ名と対戦成績を1枚にまとめる。操作(記録する・編集・アーカイブ・削除)は
        置かず、デッキ一覧から開くデッキのモーダルで行う。新しいバージョンの作成だけは、
        下の「デッキ」のカードからできる。
        CardBody を使わないのは、縦のスクロールの箱(overflow-y-auto)になり、きずなの灯が
        はみ出したぶんでカードの中が縦に動くため
      */}
      <Card className="w-full" data-testid="deck-summary-card">
        <div className="flex flex-col gap-3 px-3 py-3">
          <div className="flex items-center gap-3">
            {/* きずなの段階で灯がともり、上下にゆれる（デッキ一覧のカードと同じ見た目） */}
            <div className="shrink-0">
              <KizunaDeckSprites sprites={deck.pokemon_sprites} size={48} level={kizunaLevel} />
            </div>
            {/* relative は、灯(absolute)のにじみが文字の上に重ならないようにするため */}
            <div className="relative flex min-w-0 flex-1 flex-col gap-1">
              <h1 className="wrap-anywhere text-large font-bold leading-snug">
                {deck.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="flex items-center gap-1 text-tiny text-default-400">
                  <LuCalendar className="text-xs" />
                  {createdDate} 登録
                </span>
                {isArchived && (
                  <Chip
                    size="sm"
                    variant="flat"
                    color="warning"
                    className="h-5 text-[0.625rem] font-bold"
                  >
                    アーカイブ済み
                  </Chip>
                )}
              </div>
            </div>
          </div>

          {/* 対戦成績：勝率リング＋戦績＋先攻/後攻の内訳 */}
          <div className="relative flex flex-col gap-3 border-t border-default-200 pt-3">
            <h2 className="sr-only">対戦成績</h2>
            {usageLoading ? (
              <DeckUsageStatSkeleton />
            ) : usageFailed ? (
              // 取得できなかったときは「記録が無い」とは言わず、その場で取り直せるようにする
              <FetchError
                message="対戦成績を取得できませんでした"
                onRetry={retryUsage}
                isRetrying={usageRetrying}
                compact
              />
            ) : (
              <DeckUsageStatPanel stat={usageStat} />
            )}
          </div>
        </div>
      </Card>

      {/* 施策E-3「価値メーター＋暫定値の環境補完」。勝率パネルの直下・きずなの直前に置き、
        「あと◯件で勝率が"参考になる"精度に解錠」＋件数が少ないうちの環境平均併記で、
        後払いの報酬を"見える距離"に変える。件数十分・環境データ無しなら自身で非表示にする。 */}
      {/* 戦績が届くまでは場所取りの枠を置き、届いたら出す。件数 0 として出すと
          「あと10戦」と一瞬出てしまう。環境平均は戦績より遅れて届くので、待たずに出して
          その欄だけを読み込み中にする(待ってから出すと、後から割り込んで下を押し下げる)。
          表示時に1回だけ送る計測(value_meter_impression)は、環境平均が届き、戦績の
          取り直しも済んでから送る(手元に残っていた古い対戦数で送らないため)。
          対戦成績が取れなかったときは出さない(0戦として案内することになるため) */}
      {valueMeterEnabled &&
        !usageFailed &&
        (usageLoading ? (
          <DeckValueMeterSkeleton />
        ) : (
          <DeckValueMeter
            count={usageStat?.count ?? 0}
            winRate={winRate}
            envWinRate={deckEnvWinRate}
            envLoading={!deckEnvReady}
            // 古い戦績を先に出して裏で取り直しているあいだは、計測を送らせない
            impressionReady={!usageValidating}
          />
        ))}

      {/* きずな：対戦成績（勝率）のすぐ下に置き、
        「強かったか」と「どう歩んできたか」を対等に並べる */}
      {kizuna && <DeckKizunaPanel kizuna={kizuna} />}

      {/* デッキ：バージョンを選ぶと、そのバージョンの画像・コード・戦績・カードに切り替わる。
          選んでいるバージョンを元に、新しいバージョンも作れる */}
      <DeckVersionPanel
        deckId={deck.id}
        deckSprites={deck.pokemon_sprites}
        latest={deckcode}
        deckcodes={deckcodes}
        userId={userId}
        isArchived={isArchived}
        onCreateVersion={handleCreateVersion}
      />

      {/* 対戦相手のデッキ分析・勝率の分析 */}
      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">対戦分析</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3">
          <DeckOpponentAnalysisPanel deckId={deck.id} />
        </CardBody>
      </Card>

      {/* 対戦記録一覧(タブと絞り込み) */}
      <DeckRecordsSection deckId={deck.id} userId={deck.user_id} hasMatches={hasStats} />

      {/* シェア：デッキ成績を画像化し、ポスト文とともに共有する（記録情報のシェアと同じ流れ）。 */}
      <PanelShareModal
        isOpen={shareOpen}
        onOpenChange={() => setShareOpen((open) => !open)}
        onClose={() => setShareOpen(false)}
        description="このデッキの成績を画像にして、ポスト文と一緒にシェアできます。"
        postText={buildDeckSummaryPostText(deck.name, usageStat)}
        filenamePrefix="deck_summary"
      >
        {() => (
          <DeckSummaryShareCard
            deckName={deck.name}
            sprites={deck.pokemon_sprites}
            stat={usageStat}
          />
        )}
      </PanelShareModal>

      {/* 新しいバージョンを作る(「デッキ」のカードから開く) */}
      <CreateDeckCodeModal
        deck={deck}
        setDeck={setDeck}
        deckcode={createBaseDeckCode ?? deckcode}
        setDeckCode={setDeckCode}
        isOpen={isOpenForCreateDeckCodeModal}
        onOpenChange={onOpenChangeForCreateDeckCodeModal}
      />
    </div>
  );
}
