"use client";

import { useCallback, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

import { Button, Card, CardBody, CardHeader } from "@heroui/react";
import { Chip, Tabs, Tab, useDisclosure, addToast } from "@heroui/react";
import { DropdownTrigger, DropdownMenu, DropdownItem } from "@heroui/dropdown";

import { LuCalendar } from "react-icons/lu";
import { LuSwords } from "react-icons/lu";
import { LuFilePen } from "react-icons/lu";
import { LuBookPlus } from "react-icons/lu";
import { LuLayers } from "react-icons/lu";
import { LuSquarePen } from "react-icons/lu";
import { LuFolderInput } from "react-icons/lu";
import { LuFolderOutput } from "react-icons/lu";
import { LuTrash2 } from "react-icons/lu";
import { LuEllipsis } from "react-icons/lu";
import { LuLink } from "react-icons/lu";
import { LuCopy } from "react-icons/lu";
import { LuCheck } from "react-icons/lu";
import { LuShare2 } from "react-icons/lu";
import { LuCirclePlus } from "react-icons/lu";

import { Dropdown } from "@app/components/atoms/AppDropdown";
import { useKizunaDeck } from "@app/hooks/useKizunaLevels";
import {
  useReopenFlagsOnBack,
  clearReopenFlagsOnBack,
} from "@app/hooks/useReopenFlagsOnBack";
import { DECK_MODAL_REOPEN_KEYS } from "@app/utils/deckModalReopen";
import { navigateAfterModalClose } from "@app/utils/modalHistory";
import DeckKizunaPanel from "@app/components/organisms/Deck/DeckKizunaPanel";
import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";
import PulseBar from "@app/components/atoms/PulseBar";
import DeckValueMeter, {
  DeckValueMeterSkeleton,
} from "@app/components/organisms/Deck/DeckValueMeter";
import CopyableDeckCode from "@app/components/atoms/CopyableDeckCode";
import DeckSprites from "@app/components/molecules/DeckSprites";
import { resolveVersionSprites } from "@app/utils/deckSprite";
import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import DeckCodeCard from "@app/components/organisms/Deck/DeckCodeCard";
import DeckCardDetailRow from "@app/components/organisms/Deck/DeckCardDetailRow";
import DeckOpponentAnalysisPanel from "@app/components/organisms/Deck/DeckOpponentAnalysisPanel";
import DeckUnavailable from "@app/components/organisms/Deck/DeckUnavailable";
import Records from "@app/components/organisms/Record/Records";
import FetchError from "@app/components/molecules/FetchError";

import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import DeckSummaryShareCard from "@app/components/organisms/Deck/DeckSummaryShareCard";
import { buildDeckSummaryPostText } from "@app/utils/panelPostText";

import UpdateDeckModal from "@app/components/organisms/Deck/Modal/UpdateDeckModal";
import CreateDeckCodeModal from "@app/components/organisms/Deck/Modal/CreateDeckCodeModal";
import DeleteDeckModal from "@app/components/organisms/Deck/Modal/DeleteDeckModal";
import ArchiveDeckModal from "@app/components/organisms/Deck/Modal/ArchiveDeckModal";
import UnarchiveDeckModal from "@app/components/organisms/Deck/Modal/UnarchiveDeckModal";

import { useDeckCodes, getDeckCodeVersionNumber } from "@app/hooks/useDeckCodes";
import { useDeckUsageAllTime } from "@app/hooks/useDeckUsageStats";
import { useDeckEnvWinRate } from "@app/hooks/useDeckEnvWinRate";
import { useClientValue } from "@app/hooks/useClientValue";
import { useSeededResource } from "@app/hooks/useSeededResource";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { useIsFreshServerRender } from "@app/utils/serverRenderFreshness";

import { DeckDetailInitialDataType, DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { formatJSTDate, formatJSTDateWithWeekday, isZeroDate } from "@app/utils/date";

type RecordTabKey = "all" | "official" | "tonamel" | "unofficial";

// バージョン履歴の初期表示数と、「更に読み込む」1回あたりの追加数。
// デッキコードは1回のリクエストで全件返るため、これは取得ではなく表示の段階分けだが、
// 長く使っているデッキほど履歴が伸び、下にある対戦分析・記録一覧が遠くなるため畳む。
const VERSIONS_PER_PAGE = 5;

// 勝率に応じた色分け（DeckCard/UserStatPanel などの勝率表示と同じ閾値に合わせる）
function winRateTextColor(rate: number): string {
  if (rate >= 0.55) return "text-success";
  if (rate >= 0.45) return "text-default-500";
  if (rate >= 0.4) return "text-warning";
  return "text-danger";
}

// 小数点第1位までフォーマットした数値文字列から、ちょうど割り切れる場合の
// 末尾".0"を取り除く（例: "50.0" → "50", "33.3" はそのまま）
function trimTrailingZeroDecimal(value: string): string {
  return value.endsWith(".0") ? value.slice(0, -2) : value;
}

// 割合(0〜1)を小数点第1位までのパーセント表記にする
function formatPercent(rate: number): string {
  return `${trimTrailingZeroDecimal((rate * 100).toFixed(1))}%`;
}

// 先攻時/後攻時の勝率が、デッキ全体の勝率からどれだけ乖離しているかを
// ポイント差（引き算）で表すラベルと色を算出する。
function formatWinRateDeviation(rate: number, overallWinRate: number) {
  const diffPt = Math.round((rate - overallWinRate) * 1000) / 10;
  const absLabel = trimTrailingZeroDecimal(Math.abs(diffPt).toFixed(1));

  return {
    label: diffPt === 0 ? "±0" : diffPt > 0 ? `+${absLabel}` : `-${absLabel}`,
    colorClass:
      diffPt > 0 ? "text-success" : diffPt < 0 ? "text-danger" : "text-default-400",
  };
}

// このページのオリジン(絶対URLの組み立てに使う)。window はクライアントでのみ参照できる
function readLocationOrigin(): string {
  return window.location.origin;
}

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
  /*
   * サイトのオリジン(https://ドメイン)。サーバ(ページ)が環境変数から渡す。
   * 「ページのURLをコピー」の URL を、サーバ描画の時点から完全な形で出すのに使う。
   * 渡さないと、サーバ描画ではオリジンが分からずパスだけを出し、ハイドレーション後に
   * 完全な URL へ差し替わって一瞬表示が変わる(サーバ描画にした #148 で見えるようになった)。
   */
  siteOrigin?: string;
};

export default function DeckById({
  id,
  valueMeterEnabled = false,
  initial,
  siteOrigin = "",
}: Props) {
  const router = useRouter();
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
  // 編集モーダルの結果(setDeck)で差し替える。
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

  const [recordTab, setRecordTab] = useState<RecordTabKey>("all");

  // バージョン履歴の表示件数。新しい順に並ぶため、増やすと古いバージョンが下に伸びる。
  const [visibleVersionCount, setVisibleVersionCount] = useState(VERSIONS_PER_PAGE);

  // このページの絶対URL（NFCタグに書き込む用途でコピーできるものにする）。
  // サーバ描画とハイドレーションではサーバが渡したオリジンを使い、その後は実際に開いている
  // オリジン(window.location)に合わせる。ふつうは同じなので表示は変わらない
  const origin = useClientValue(readLocationOrigin, siteOrigin);
  const pageUrl = deck && origin ? `${origin}/decks/${deck.id}` : "";
  const [copied, setCopied] = useState(false);

  // 「シェアする」モーダル（記録情報のシェアと同じ流れ：画像＋ポスト文を共有）の開閉。
  const [shareOpen, setShareOpen] = useState(false);

  // 各操作モーダルの開閉状態
  const {
    isOpen: isOpenForUpdateDeckModal,
    onOpen: onOpenForUpdateDeckModal,
    onOpenChange: onOpenChangeForUpdateDeckModal,
  } = useDisclosure();
  const {
    isOpen: isOpenForCreateDeckCodeModal,
    onOpen: onOpenForCreateDeckCodeModal,
    onOpenChange: onOpenChangeForCreateDeckCodeModal,
  } = useDisclosure();
  const {
    isOpen: isOpenForDeleteDeckModal,
    onOpen: onOpenForDeleteDeckModal,
    onOpenChange: onOpenChangeForDeleteDeckModal,
  } = useDisclosure();
  const {
    isOpen: isOpenForArchiveDeckModal,
    onOpen: onOpenForArchiveDeckModal,
    onOpenChange: onOpenChangeForArchiveDeckModal,
  } = useDisclosure();
  const {
    isOpen: isOpenForUnarchiveDeckModal,
    onOpen: onOpenForUnarchiveDeckModal,
    onOpenChange: onOpenChangeForUnarchiveDeckModal,
  } = useDisclosure();

  // このデッキの全バージョン（デッキコード）。バージョン履歴と件数の表示に使う。
  const { deckcodes } = useDeckCodes(deck?.id, deckcode?.id);
  const versionCount = deckcodes?.length ?? null;

  // 削除・アーカイブ操作の完了後はデッキ一覧へ戻す（このデッキはもう表示できないため）。
  // モーダルを閉じるときの履歴の巻き戻しを待ってから遷移する。待たずに遷移すると
  // 打ち消されてこのページに残ってしまう（navigateAfterModalClose のコメントを参照）。
  // replace なのは、戻ったときに削除済みのこのページへ着地させないため。あわせて、
  // 戻り先でこのデッキのモーダルが開き直さないよう再開フラグを捨てる
  // （replace では pushState 由来の破棄が働かないので、アーカイブしたデッキの
  //   モーダルがデッキ一覧で勝手に開いてしまう）。
  const handleRemove = useCallback(() => {
    navigateAfterModalClose(
      () => {
        clearReopenFlagsOnBack(DECK_MODAL_REOPEN_KEYS);
        router.replace("/decks");
      },
      { fallbackHref: "/decks" },
    );
  }, [router]);

  // ページURLをクリップボードへコピーする。NFCタグへの書き込みに使ってもらう。
  const handleCopyUrl = useCallback(async () => {
    if (!pageUrl) return;
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      addToast({ title: "URLをコピーしました", color: "success", timeout: 2000 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  }, [pageUrl]);

  // 手元にデッキがあれば(戻る操作で使い回した初期値)、取り直しの間もそれを出す
  if (loading && !deck) {
    return (
      <div className="flex justify-center py-16 text-default-400">読み込み中...</div>
    );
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

  // 対戦成績の各種指標
  const hasStats = !!usageStat && usageStat.count > 0;
  const winRate = usageStat?.win_rate ?? 0;
  const ignoredCount = usageStat?.ignored_count ?? 0;
  // 不戦勝・不戦敗として勝率の集計から外した対戦数
  const defaultMatchCount = usageStat?.default_match_count ?? 0;

  const goFirstHasStats = !!usageStat && usageStat.go_first_count > 0;
  const goSecondHasStats = !!usageStat && usageStat.go_second_count > 0;

  const goFirstDeviation =
    goFirstHasStats &&
    usageStat!.go_first_win_rate > 0 &&
    usageStat!.go_first_win_rate < 1
      ? formatWinRateDeviation(usageStat!.go_first_win_rate, usageStat!.win_rate)
      : null;
  const goSecondDeviation =
    goSecondHasStats &&
    usageStat!.go_second_win_rate > 0 &&
    usageStat!.go_second_win_rate < 1
      ? formatWinRateDeviation(usageStat!.go_second_win_rate, usageStat!.win_rate)
      : null;

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <div className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3">
      {/* 上部バー：左に「デッキ一覧」への戻る導線、右に「シェアする」。スクロールしても
          追従させる(PinnedBar。sticky にしない理由はそちら)。シェアをここに置くのは、
          ヘッダーカードの右上に置くと、この固定バー（z-40）にスクロール時に覆われて
          隠れてしまうため（常時タップできる位置にする）。 */}
      <PinnedBar className="flex items-center justify-between">
        <BackLink href="/decks" label="デッキ一覧" />
        {/* シェア：記録情報のシェアと同じく、プライマリ色で強調した独立ボタン。
            寸法(余白・文字・アイコン)は左の BackLink に合わせ、同じ大きさの対で見せる */}
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          // 対戦成績が出そろうまでは押せなくする。シェア画像は開いた時点の内容で作るので、
          // 取得前・失敗時に開くと、記録があるのに「まだ対戦記録がありません」の画像になる
          disabled={!usageReady}
          aria-label="このデッキをシェアする"
          /* 左の BackLink と同じ大きさ・同じ浮きにする。あちらが使う bg-content1 は
             ダークでだけ 1px の境界線を持ち(実測: ライト 32px / ダーク 34px)、
             その白い縁と影で浮いて見える。こちらも同じ境界線(実測 rgba(255,255,255,0.3))と
             shadow-small を置いて揃える */
          className="inline-flex items-center gap-1 rounded-full border-white/30 bg-primary/10 py-1.5 pl-2 pr-3.5 text-sm font-bold text-primary shadow-small active:opacity-70 disabled:opacity-50 dark:border"
        >
          <LuShare2 className="shrink-0 text-base" />
          <span className="truncate">シェア</span>
        </button>
      </PinnedBar>

      {/* ヘッダー：スプライト・デッキ名・登録日・アーカイブ状態 */}
      <Card className="w-full">
        <CardHeader className="flex flex-col items-center gap-1.5 px-3 pt-4 pb-3">
          {/* きずなの段階で灯がともり、上下にゆれる（デッキ詳細モーダルと同じ見た目） */}
          <KizunaDeckSprites
            sprites={deck.pokemon_sprites}
            size={52}
            level={kizunaLevel}
          />
          <div className="w-full min-w-0 truncate text-center font-bold text-xl">
            {deck.name}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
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
        </CardHeader>
      </Card>

      {/* 操作：記録する・新バージョン・編集・その他 */}
      <div className="grid grid-cols-4 gap-1.5">
        {isArchived ? (
          <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-50 py-2.5 text-default-300">
            <LuFilePen className="text-base" />
            <span className="text-tiny font-medium">記録する</span>
          </div>
        ) : (
          <Link
            href={`/records/create?deck_id=${deck.id}${deckcode?.id ? `&deck_code_id=${deckcode.id}` : ""}`}
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-primary py-2.5 text-white active:opacity-85"
          >
            <LuFilePen className="text-base" />
            <span className="text-tiny font-bold">記録する</span>
          </Link>
        )}

        {isArchived ? (
          <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-50 py-2.5 text-default-300">
            <LuBookPlus className="text-base" />
            <span className="text-tiny font-medium">新バージョン</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenForCreateDeckCodeModal}
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-100 py-2.5 active:opacity-70"
          >
            <LuBookPlus className="text-base" />
            <span className="text-tiny font-medium">新バージョン</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenForUpdateDeckModal}
          className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-100 py-2.5 active:opacity-70"
        >
          <LuSquarePen className="text-base" />
          <span className="text-tiny font-medium">編集</span>
        </button>

        <Dropdown placement="bottom-end">
          <DropdownTrigger>
            <button
              type="button"
              className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-100 py-2.5 text-default-500 active:opacity-70"
            >
              <LuEllipsis className="text-base" />
              <span className="text-tiny font-medium">その他</span>
            </button>
          </DropdownTrigger>
          <DropdownMenu aria-label="デッキの操作">
            <DropdownItem
              key="archive-toggle"
              startContent={isArchived ? <LuFolderOutput /> : <LuFolderInput />}
              onPress={
                isArchived ? onOpenForUnarchiveDeckModal : onOpenForArchiveDeckModal
              }
            >
              {isArchived ? "アーカイブを解除する" : "アーカイブする"}
            </DropdownItem>
            <DropdownItem
              key="delete"
              color="danger"
              className="text-danger"
              startContent={<LuTrash2 />}
              onPress={onOpenForDeleteDeckModal}
            >
              このデッキを削除する
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>

      {/* ページURLのワンタップコピー。NFCタグに書き込んでおくと、かざすだけで
          このデッキ詳細ページを開き、そのまま記録を追加できる。 */}
      <button
        type="button"
        onClick={handleCopyUrl}
        aria-label="このページのURLをコピー"
        className="flex w-full items-center gap-2.5 rounded-xl bg-default-100 px-3 py-2.5 text-left transition-colors hover:bg-default-200 active:opacity-80"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <LuLink className="text-base" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-tiny font-bold text-default-600">ページのURLをコピー</div>
          <div className="truncate text-[0.625rem] text-default-400">
            {pageUrl || `/decks/${deck.id}`}
          </div>
        </div>
        {copied ? (
          <LuCheck className="h-4 w-4 shrink-0 text-success" />
        ) : (
          <LuCopy className="h-4 w-4 shrink-0 text-default-400" />
        )}
      </button>
      {/* NFC活用のヒント */}
      <p className="-mt-1.5 px-1 text-[0.625rem] text-default-400">
        NFCタグに書き込むと、かざすだけでこのページを開いて素早く記録を追加できます。
      </p>

      {/* 対戦成績：勝率リング＋戦績＋先攻/後攻の内訳 */}
      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">対戦成績</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3 flex flex-col gap-3">
          {usageLoading ? (
            // 取得が終わるまでは、戦績があるときの形(勝率リング＋戦績＋先攻/後攻)を出す。
            // 低い形にしておくと、届いたときにカードが伸びて下のきずな以降が押し下がる
            // (詳細ページを開くのは記録のあるデッキが多いので、そちらの大きさに合わせる)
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
          ) : usageFailed ? (
            // 取得できなかったときは「記録が無い」とは言わず、その場で取り直せるようにする
            <FetchError
              message="対戦成績を取得できませんでした"
              onRetry={retryUsage}
              isRetrying={usageRetrying}
              compact
            />
          ) : hasStats ? (
            <>
              <div className="flex items-center gap-4">
                {/* 勝率リング */}
                <div className="relative h-20 w-20 shrink-0">
                  <svg
                    viewBox="0 0 64 64"
                    className={`h-full w-full ${winRateTextColor(winRate)}`}
                  >
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="7"
                      className="text-default-200"
                      stroke="currentColor"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="7"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringCircumference * (1 - winRate)}
                      transform="rotate(-90 32 32)"
                    />
                  </svg>
                  <div
                    className={`absolute inset-0 flex flex-col items-center justify-center ${winRateTextColor(winRate)}`}
                  >
                    <span className="text-medium font-black leading-none tabular-nums">
                      {formatPercent(winRate)}
                    </span>
                    <span className="text-[0.5625rem] font-bold opacity-80">勝率</span>
                  </div>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-2xl font-black tabular-nums leading-none">
                    {usageStat!.count}
                    <span className="ml-0.5 text-sm font-bold text-default-400">戦</span>
                  </span>
                  <span className="text-tiny tabular-nums text-default-500">
                    {`${usageStat!.wins}勝 ${usageStat!.losses}敗`}
                  </span>
                </div>
              </div>

              {/* 先攻/後攻の内訳 */}
              {usageStat!.game_count > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-default-100 px-2.5 py-2">
                    <div className="text-tiny font-bold text-default-600 mb-1">先攻</div>
                    <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5 text-[0.6875rem] tabular-nums">
                      <span className="text-default-400">割合</span>
                      <span className="text-right text-default-600">
                        {usageStat!.go_first_count > 0 ? (
                          <>
                            {formatPercent(usageStat!.go_first_rate)}
                            <span className="text-default-400">
                              （{usageStat!.go_first_count}件）
                            </span>
                          </>
                        ) : (
                          "-"
                        )}
                      </span>
                      <span className="text-default-400">勝率</span>
                      <span
                        className={`text-right font-bold ${goFirstHasStats ? winRateTextColor(usageStat!.go_first_win_rate) : "text-default-500"}`}
                      >
                        {goFirstHasStats
                          ? formatPercent(usageStat!.go_first_win_rate)
                          : "-"}
                        {goFirstDeviation && (
                          <span
                            className={`ml-1 text-[0.625rem] font-semibold ${goFirstDeviation.colorClass}`}
                          >
                            （全体差 {goFirstDeviation.label}）
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-default-100 px-2.5 py-2">
                    <div className="text-tiny font-bold text-default-600 mb-1">後攻</div>
                    <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5 text-[0.6875rem] tabular-nums">
                      <span className="text-default-400">割合</span>
                      <span className="text-right text-default-600">
                        {usageStat!.go_second_count > 0 ? (
                          <>
                            {formatPercent(1 - usageStat!.go_first_rate)}
                            <span className="text-default-400">
                              （{usageStat!.go_second_count}件）
                            </span>
                          </>
                        ) : (
                          "-"
                        )}
                      </span>
                      <span className="text-default-400">勝率</span>
                      <span
                        className={`text-right font-bold ${goSecondHasStats ? winRateTextColor(usageStat!.go_second_win_rate) : "text-default-500"}`}
                      >
                        {goSecondHasStats
                          ? formatPercent(usageStat!.go_second_win_rate)
                          : "-"}
                        {goSecondDeviation && (
                          <span
                            className={`ml-1 text-[0.625rem] font-semibold ${goSecondDeviation.colorClass}`}
                          >
                            （全体差 {goSecondDeviation.label}）
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {defaultMatchCount > 0 && (
                <span className="text-[0.625rem] text-default-400">
                  不戦勝・不戦敗{defaultMatchCount}件を除いて集計しています
                </span>
              )}

              {ignoredCount > 0 && (
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  {/* 記録カードの「集計対象外」チップと同じ塗り(solid)・同じ warning で揃える */}
                  <Chip
                    size="sm"
                    variant="solid"
                    color="warning"
                    className="h-5 text-[0.625rem] font-bold"
                  >
                    ⚠ 集計対象外 {ignoredCount}件
                  </Chip>
                  <span className="text-[0.625rem] text-default-400">
                    勝率などの集計に未反映
                  </span>
                </div>
              )}
            </>
          ) : ignoredCount > 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-warning-200 bg-warning-100 px-3 py-4 text-center">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
                <span aria-hidden className="text-base">
                  ⚠
                </span>
              </span>
              <div className="text-tiny font-bold text-warning-700">
                集計対象外の記録が{ignoredCount}件あります
              </div>
              <div className="text-[0.625rem] text-warning-600/80">
                勝率・先攻/後攻などの集計には含まれていません
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-4 text-center">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <LuSwords className="text-base text-primary" />
              </div>
              {/* 不戦は対戦が行われていないため勝率を出せないが、記録はある。
                  「まだ対戦記録がありません」と出すと事実に反するので分けて伝える。 */}
              {defaultMatchCount > 0 ? (
                <>
                  <div className="text-tiny font-bold text-default-600">
                    不戦勝・不戦敗のみ{defaultMatchCount}件です
                  </div>
                  <div className="text-[0.625rem] text-default-400">
                    対戦していないため、勝率や先攻・後攻の集計には含まれません
                  </div>
                </>
              ) : (
                <>
                  <div className="text-tiny font-bold text-default-600">
                    まだ対戦記録がありません
                  </div>
                  <div className="text-[0.625rem] text-default-400">
                    対戦を記録すると勝率や先攻・後攻の成績が見られます
                  </div>
                </>
              )}
            </div>
          )}
        </CardBody>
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

      {/* デッキ画像・デッキコード・カード構成 */}
      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">最新のデッキ</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3 flex flex-col gap-3">
          <DeckCodeCard
            deckcode={deckcode}
            totalVersionCount={versionCount}
            onCreateVersion={isArchived ? undefined : onOpenForCreateDeckCodeModal}
            isArchived={isArchived}
          />
          {deckcode?.code && (
            <div className="rounded-xl bg-default-100 p-2">
              <DeckCardDetailRow code={deckcode.code} />
            </div>
          )}
        </CardBody>
      </Card>

      {/* バージョン履歴 */}
      {deckcodes && deckcodes.length > 0 && (
        <Card className="w-full">
          <CardHeader className="px-3 pt-3 pb-1 flex items-center justify-between">
            <span className="font-bold text-medium">バージョン履歴</span>
            <span className="flex items-center gap-1 text-tiny text-default-400">
              <LuLayers className="text-xs" />
              {versionCount}件
            </span>
          </CardHeader>
          <CardBody className="px-3 pt-1 pb-3">
            <ol className="flex flex-col gap-2">
              {deckcodes.slice(0, visibleVersionCount).map((dc) => {
                const versionNo = getDeckCodeVersionNumber(deckcodes, dc.id);
                const dcDate = formatJSTDate(dc.created_at);
                const isCurrent = dc.id === deckcode?.id;

                return (
                  <li
                    key={dc.id}
                    className={`rounded-lg border px-3 py-2 ${isCurrent ? "border-primary/40 bg-primary/5" : "border-default-200 bg-content1"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {/* このバージョンのスプライト(未設定ならデッキのもの)。
                            相棒を入れ替えたバージョンを一覧で見分けられるようにする */}
                        <DeckSprites
                          sprites={resolveVersionSprites(deck.pokemon_sprites, dc.pokemon_sprites)}
                          size={32}
                          hideWhenEmpty
                        />
                        <span className="font-bold text-small">
                          Ver.{versionNo ?? "-"}
                        </span>
                        {isCurrent && (
                          <Chip
                            size="sm"
                            variant="flat"
                            color="primary"
                            className="h-5 text-[0.625rem] font-bold"
                          >
                            最新
                          </Chip>
                        )}
                      </div>
                      <span className="flex items-center gap-1 text-tiny text-default-400">
                        <LuCalendar className="text-xs" />
                        {dcDate}
                      </span>
                    </div>
                    {dc.code && (
                      <CopyableDeckCode
                        code={dc.code}
                        label="コード"
                        background="none"
                        className="mt-1"
                      />
                    )}
                    {dc.memo && (
                      <p className="mt-1 whitespace-pre-wrap wrap-break-word text-tiny text-default-500">
                        {dc.memo}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* 残りは求められたときだけ出す（表記と見た目は同ページの記録一覧に合わせる）。
                総数が分かっているので、あと何件あるかまで出す */}
            {deckcodes.length > visibleVersionCount && (
              <div className="flex justify-center pt-3">
                <Button
                  size="sm"
                  radius="full"
                  className="w-48 max-w-full"
                  onPress={() =>
                    setVisibleVersionCount((count) => count + VERSIONS_PER_PAGE)
                  }
                >
                  <div className="flex items-center gap-1">
                    <span className="text-xs">
                      <LuCirclePlus />
                    </span>
                    <span className="font-bold text-xs">
                      更に読み込む（残り{deckcodes.length - visibleVersionCount}件）
                    </span>
                  </div>
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* 対戦相手のデッキ分析・勝率の分析 */}
      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">対戦分析</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3">
          <DeckOpponentAnalysisPanel deckId={deck.id} />
        </CardBody>
      </Card>

      {/* 対戦記録一覧 */}
      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-2 flex flex-col items-start gap-2">
          <span className="font-bold text-medium">記録一覧</span>
          <Tabs
            fullWidth
            size="sm"
            selectedKey={recordTab}
            onSelectionChange={(key) => setRecordTab(key as RecordTabKey)}
            classNames={{ tab: "h-8", tabContent: "font-bold" }}
          >
            <Tab key="all" title="すべて" />
            <Tab key="official" title="公式イベント" />
            <Tab key="tonamel" title="Tonamel" />
            <Tab key="unofficial" title="自由形式" />
          </Tabs>
        </CardHeader>
        <CardBody className="px-2 pt-0 pb-3">
          {/* タブ切り替えごとに Records を作り直す（再開用の重複排除ロジックを避けるため）。 */}
          <Records key={recordTab} event_type={recordTab} deck_id={deck.id} />
        </CardBody>
      </Card>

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

      {/* 操作モーダル群 */}
      <UpdateDeckModal
        deck={deck}
        setDeck={setDeck}
        isOpen={isOpenForUpdateDeckModal}
        onOpenChange={onOpenChangeForUpdateDeckModal}
      />

      <CreateDeckCodeModal
        deck={deck}
        setDeck={setDeck}
        deckcode={deckcode}
        setDeckCode={setDeckCode}
        isOpen={isOpenForCreateDeckCodeModal}
        onOpenChange={onOpenChangeForCreateDeckCodeModal}
      />

      <DeleteDeckModal
        deck={deck}
        isOpen={isOpenForDeleteDeckModal}
        onOpenChange={onOpenChangeForDeleteDeckModal}
        onRemove={handleRemove}
      />

      <ArchiveDeckModal
        deck={deck}
        isOpen={isOpenForArchiveDeckModal}
        onOpenChange={onOpenChangeForArchiveDeckModal}
        onRemove={handleRemove}
      />

      <UnarchiveDeckModal
        deck={deck}
        isOpen={isOpenForUnarchiveDeckModal}
        onOpenChange={onOpenChangeForUnarchiveDeckModal}
        onRemove={handleRemove}
      />
    </div>
  );
}
