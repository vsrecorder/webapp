"use client";

import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";

import { Card, CardHeader, CardBody } from "@heroui/react";
import { Skeleton, Chip } from "@heroui/react";

import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import KizunaHintPopover from "@app/components/molecules/KizunaHintPopover";
import ScrollingText from "@app/components/molecules/ScrollingText";
import {
  KizunaLevelInline,
  KizunaLevelBar,
  KizunaLevelBillboard,
} from "@app/components/molecules/KizunaDeckLevel";
import DeckGoStatsGrid from "@app/components/molecules/DeckGoStatsGrid";
import TagChips from "@app/components/molecules/TagChips";
//import { Chip } from "@heroui/react";

import { useDisclosure } from "@heroui/react";

import { LuCalendar } from "react-icons/lu";
import { LuHistory } from "react-icons/lu";
import { LuChevronDown } from "react-icons/lu";
import { LuSwords } from "react-icons/lu";
import { LuStar } from "react-icons/lu";
import { LuTriangleAlert } from "react-icons/lu";

import { deckImageUrl } from "@app/utils/deckImage";
import DeckCodeCard from "@app/components/organisms/Deck/DeckCodeCard";
import { createLazyModal } from "@app/utils/lazyModal";

import { useDeckCodes } from "@app/hooks/useDeckCodes";

import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckUsageItemType } from "@app/types/deck_usage_stat";

import {
  deckAnchorId,
  scrollToDeckCard,
  REOPEN_DECK_MODAL_DECK_ID,
  REOPEN_DECK_MODAL_WITH_RECORDS,
} from "@app/utils/deckModalReopen";
import { readSessionStorage, writeSessionStorage } from "@app/utils/sessionStorageStore";
import { formatJSTDateWithWeekday, isZeroDate } from "@app/utils/date";
import { sortTagsPresetFirst } from "@app/utils/tagOrder";
import { FAVORITE_DECK_CARD_CLASS } from "@app/utils/favoriteDeckClass";

// デッキ詳細モーダルは子モーダル9個と chart.js などを抱える。
// 初期JSと初期マウントから外すため、開くまで読み込まない(理由は createLazyModal を参照)。
const ShowDeckModal = createLazyModal(
  () => import("@app/components/organisms/Deck/Modal/ShowDeckModal"),
);

// 一覧の表示モード。gallery=従来の詳細カード、list=1行に畳んだコンパクト表示。
export type DeckCardView = "gallery" | "list";

type Props = {
  deckData: DeckGetByIdResponseType | null;
  deckcodeData: DeckCodeType | null;
  /*
   * 一覧(Decks)がサーバから取り直して差し替えた回数。増えたら deckData / deckcodeData で
   * 手元の状態を入れ直す。増えないあいだは、渡されるデータが変わっても入れ直さない
   * (理由は Decks の refreshCount を参照)。
   */
  refreshCount?: number;
  deckUsageStat?: DeckUsageItemType | null;
  /*
   * 戦績(deckUsageStat)がいまどういう状態か。対戦記録が無いデッキは deckUsageStat が null に
   * なるので、null だけでは「まだ取得していない」「取得に失敗した」と見分けられない。
   *   ready   … 取得できた(null なら対戦記録が無い)。既定
   *   loading … まだ結果が出ていない。戦績の欄は読み込み中の形にする
   *   failed  … 取得できなかった。取り直しは一覧側が1か所に出すので、カードは事実だけ伝える
   * ready 以外のあいだは「対戦なし」「まだ対戦記録がありません」と言わない
   * (記録のあるデッキに「まだ使っていない」と言うことになる)。
   */
  usageStatus?: "ready" | "loading" | "failed";
  /*
   * きずなLv.（0〜255）。灯の濃さ・スプライトの揺れ方と、数値の表示に使う。
   * 取得できなかった場合（未取得・他人のデッキ）は null で、
   * そのとき灯も揺れも数値も出さず、従来どおりの見た目になる。
   */
  kizunaLevel?: number | null;
  onRemove: (id: string) => void;
  enableShowDeckModal: boolean;
  view?: DeckCardView;
  /*
   * お気に入りに設定されているか。お気に入りはユーザごとに最大1つで、
   * 1つ設定すると他のデッキは解除される。そのため状態は個々のカードではなく
   * 一覧側(Decks)が持ち、ここへは表示用に渡ってくる。
   */
  isFavorited?: boolean;
  /*
   * ★ボタンのタップ。API呼び出しと一覧全体への反映(他のデッキの解除)は
   * 一覧側が担う。onToggleFavorite が渡されない場合は★ボタンを表示しない。
   */
  onToggleFavorite?: (id: string, next: boolean) => void;
  // 切り替えの通信中。二重タップを防ぐためボタンを無効化する。
  isFavoritePending?: boolean;
  // ギャラリー表示のデッキ画像を優先して読むか(最初の画面に入る先頭のカードだけ true)。
  // それ以外は近づくまで読まない
  priorityImage?: boolean;
};

// 勝率に応じた色分け（UserStatPanelの勝率表示と同じ閾値に合わせる）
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

// 割合(0〜1)を整数のパーセント表記にする（リスト表示の勝率リングなど、
// 省スペースで概数を示せば十分な箇所で使う）
function formatPercentInt(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

export default function DeckCard({
  deckData,
  deckcodeData,
  refreshCount = 0,
  deckUsageStat,
  usageStatus = "ready",
  kizunaLevel,
  onRemove,
  enableShowDeckModal,
  view = "list",
  isFavorited = false,
  onToggleFavorite,
  isFavoritePending = false,
  priorityImage = false,
}: Props) {
  const [deck, setDeck] = useState<DeckGetByIdResponseType | null>(deckData);
  const [deckcode, setDeckCode] = useState<DeckCodeType | null>(deckcodeData);

  /*
   * 一覧がサーバから取り直したら、手元の状態を取り直した内容で入れ直す。
   *
   * ブラウザの「戻る」では一覧の初期データ(サーバ描画の結果)が使い回され、カードはその古い
   * データで state を作る。一覧はマウント直後に取り直して差し替えるが、state は初期値しか
   * 見ないので、入れ直さないと古いまま残る。デッキ詳細ページで新しいバージョンを作って戻ると、
   * 自動で開き直したデッキ情報モーダルが前のバージョンを出し続けていた
   * (件数だけは SWR から取り直されて増えるので、件数とデッキコードが食い違う)。
   * effect で入れ直すと古い内容での描画が一度挟まるので、前回の回数を控えて描画中に入れ直す
   */
  const [syncedRefreshCount, setSyncedRefreshCount] = useState(refreshCount);
  /*
   * カードのモーダルで、手元の中身を変えたか(新しいバージョンの作成・デッキ情報の更新など)。
   *
   * 取り直しの要求はマウント直後に出るので、応答が遅いと、その前にモーダルで変えた中身を
   * 「変える前の内容」で上書きしてしまう(作ったばかりのバージョンが前のものへ戻る)。
   * 手元で変えたあとは、取り直しの結果を入れない(手元の中身は保存の応答から作った最新のもの)。
   */
  const [changedLocally, setChangedLocally] = useState(false);
  if (syncedRefreshCount !== refreshCount) {
    setSyncedRefreshCount(refreshCount);
    if (!changedLocally) {
      setDeck(deckData);
      setDeckCode(deckcodeData);
    }
  }
  // モーダルへ渡す setter。呼ばれたら「手元で変えた」とする
  const setDeckFromModal = useCallback((value: SetStateAction<DeckGetByIdResponseType | null>) => {
    setChangedLocally(true);
    setDeck(value);
  }, []);
  const setDeckCodeFromModal = useCallback((value: SetStateAction<DeckCodeType | null>) => {
    setChangedLocally(true);
    setDeckCode(value);
  }, []);

  // 段階的開示の開閉状態はリスト表示とギャラリー表示で独立させる。
  // リスト表示は先攻/後攻の内訳・デッキコード画像、ギャラリー表示はヒーロー画像より
  // 下の情報（デッキコード・戦績・先攻/後攻）を畳む。表示モードごとに畳む対象も
  // レイアウトも異なるため、片方の開閉状態がもう片方に引き継がれないようにする。
  const [listExpanded, setListExpanded] = useState(false);
  const [galleryExpanded, setGalleryExpanded] = useState(false);

  // 表示モードを切り替えたら、両方の開閉状態を初期化（閉じた状態）に戻す。
  // effect で戻すと開いたままの描画が一度挟まるので、前回の表示モードを控えて描画中に戻す
  const [prevView, setPrevView] = useState(view);
  if (prevView !== view) {
    setPrevView(view);
    setListExpanded(false);
    setGalleryExpanded(false);
  }

  // ギャラリー表示のヒーロー画像の読み込み状態
  const [heroImageLoaded, setHeroImageLoaded] = useState(false);
  // 画像を読めなかった(CDN にまだ無い・消えている等で 404)。スケルトンを止め、
  // ブラウザ既定の壊れた画像アイコンと alt(デッキコードの文字列)を出さないために使う。
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const heroImageRef = useRef<HTMLImageElement | null>(null);

  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  // このデッキの全バージョン（デッキコード）。開閉部のデッキコードカードに出す件数バッジに使う。
  // 開くまで取らない: 畳んだ状態では使わないのに一覧のマウント時にカードごとの往復が走り、
  // 本番ログでは一覧取得の4倍の件数になっていた。
  const isExpanded = listExpanded || galleryExpanded;
  const { deckcodes } = useDeckCodes(isExpanded ? deck?.id : null, deckcode?.id);
  const versionCount = deckcodes?.length ?? null;

  // バッジタップ時、デッキ詳細を開くと同時にバージョン履歴も自動で開く
  const [openHistoryOnShow, setOpenHistoryOnShow] = useState(false);

  // 記録の詳細ページ・デッキ詳細ページ・記録作成ページから戻ってきた際、
  // 対象デッキならデッキモーダルを再開する。
  // 記録一覧モーダルも再開する意図は、React state ではなく sessionStorage で
  // 伝える（StrictMode の二重マウントで state 同期が壊れるのを避けるため）。
  useEffect(() => {
    if (!enableShowDeckModal || !deck) return;
    const pendingDeckId = readSessionStorage(REOPEN_DECK_MODAL_DECK_ID);
    if (pendingDeckId && pendingDeckId === deck.id) {
      // 消すと一覧(Decks)側の再開対象もその場で外れる
      writeSessionStorage(REOPEN_DECK_MODAL_DECK_ID, null);
      // 記録一覧モーダル発の遷移だった場合のみ、記録一覧モーダルも開き直す。
      // デッキモーダルの「詳細」「記録する」発の遷移では立っておらず、
      // デッキモーダルだけが再開する。
      const withRecords = readSessionStorage(REOPEN_DECK_MODAL_WITH_RECORDS) === "1";
      writeSessionStorage(REOPEN_DECK_MODAL_WITH_RECORDS, null);
      if (withRecords) {
        // ShowDeckModal が開いたときに記録一覧モーダルも開くための意図フラグ
        sessionStorage.setItem("reopenRecordsModalForDeckId", deck.id);
      }
      /*
       * 開く前にこのカードの位置まで移動する(開くと背面がその位置で固定され、閉じたときの戻り先になる)。
       * 一覧(Decks)側にも同じ移動があるが、記録詳細・デッキ詳細ページから戻ったときは届かない。
       * それらのページは離れるとき(アンマウント)にフラグを書き戻すので、一覧が描かれた後に
       * フラグが立ち、一覧が描き直されるより先にこの effect がフラグを消してしまう。
       */
      scrollToDeckCard(deck.id);
      onOpen();
    }
    // deck.id を依存に含め、対象デッキのカードでのみ一度だけ実行する。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enableShowDeckModal, deck?.id]);

  // 表示中のデッキコード（画像）が変わったらヒーロー画像の読み込み状態をリセットする。
  // あわせて、その時点で既に決着が付いているかどうかも見る。React が onLoad / onError を
  // 張る前に読み込みが終わっていることがあり（キャッシュ済み、あるいはサーバ描画された
  // 画像がハイドレーションより先に読み終わる場合）、その場合 load も error も二度と
  // 飛ばずスケルトンが乗ったまま残る。complete かつ naturalWidth が 0 なら失敗。
  useEffect(() => {
    const img = heroImageRef.current;
    const settled = !!img?.complete;
    setHeroImageLoaded(settled && img.naturalWidth > 0);
    setHeroImageFailed(settled && img.naturalWidth === 0);
  }, [deckcode?.code]);

  if (!deck) {
    return (
      <>
        <div className="" onClick={onOpen}>
          <Card className="pt-3 w-full">
            <CardHeader className="pt-0 pb-0 px-3">
              <div className="flex flex-col gap-1 w-full">
                {/* 両端配置 */}
                <div className="flex items-center justify-between w-full">
                  {/* 左側 */}
                  <div className="font-bold text-large truncate w-full min-w-0">
                    <>なし</>
                  </div>

                  {/* 右側：登録日 */}
                  <div className="flex items-center gap-1 text-tiny text-default-400 shrink-0">
                    <LuCalendar className="text-xs" />
                    なし
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardBody className="px-3 py-2">
              <DeckCodeCard deckcode={deckcode} />
            </CardBody>
          </Card>
        </div>

        {enableShowDeckModal && (
          <ShowDeckModal
            deck={deck}
            setDeck={setDeckFromModal}
            deckcode={deckcode}
            setDeckCode={setDeckCodeFromModal}
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            onRemove={onRemove}
            autoOpenHistory={false}
            onAutoOpenHistoryHandled={() => {}}
          />
        )}
      </>
    );
  }

  // 登録日（曜日付き）。例: 2026年7月9日(木)。カード表示とリスト表示の両方で使う
  const date = formatJSTDateWithWeekday(deck.created_at);

  /*
   * 右上に出す日付。ふだんは登録日。
   * 一覧を最近使った順で取ったとき(上流が last_used_on を返す)は、最後に使った日に替える。
   * 登録日のままだと、なぜその順に並んでいるのかが画面から読み取れない。
   * 一度も使っていないデッキ(空文字)は「まだ使っていません」。読めない値なら登録日のまま。
   */
  const lastUsedDate = deck.last_used_on ? formatJSTDateWithWeekday(deck.last_used_on) : "";
  const dateLine =
    deck.last_used_on === undefined || (deck.last_used_on !== "" && lastUsedDate === "") ? (
      <>
        <LuCalendar className="text-xs" />
        {date}
      </>
    ) : (
      <>
        <LuHistory className="text-xs" />
        {deck.last_used_on === "" ? "まだ使っていません" : `最終使用 ${lastUsedDate}`}
      </>
    );

  // archived_atがゼロ値(年が1)なら未アーカイブ
  const isArchived = !isZeroDate(deck.archived_at);

  /*
   * お気に入りの★ボタン。リスト/ギャラリー双方の右上（登録日の対角）に置く。
   *
   * カードはどこをタップしてもデッキ情報モーダルが開くため、ギャラリー表示の
   * 開閉ボタンと同じく伝播を止める。アーカイブ済みのデッキはお気に入りにできない
   * （アーカイブ時に自動で解除される）ため、ボタン自体を出さない。
   */
  const favoriteButton =
    onToggleFavorite && !isArchived ? (
      <button
        type="button"
        aria-label={isFavorited ? "お気に入りを解除する" : "お気に入りに設定する"}
        aria-pressed={isFavorited}
        disabled={isFavoritePending}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(deck.id, !isFavorited);
        }}
        className={`shrink-0 flex h-9 w-9 items-center justify-center rounded-full active:opacity-70 disabled:opacity-50 ${
          isFavorited
            ? "bg-amber-400/15 text-amber-500"
            : "bg-default-100 text-default-400"
        }`}
      >
        <LuStar
          aria-hidden
          className={`text-base ${isFavorited ? "fill-current" : ""}`}
        />
      </button>
    ) : null;

  // お気に入りであることを示すラベル。★ボタンだけだと「押せる」ことは伝わっても
  // 「今どちらの状態か」が一覧をスクロール中に読み取りにくいため、名前の近くに添える。
  // お気に入りのカードは枠を琥珀色にして、一覧の中で一目で見分けられるようにする。
  const favoriteCardClass = isFavorited ? FAVORITE_DECK_CARD_CLASS : "";

  const hasStats = !!deckUsageStat && deckUsageStat.count > 0;
  // 戦績がまだ分からない(取得中・取得失敗)。このあいだは「記録が無い」とは言えない
  const usageLoading = !deckUsageStat && usageStatus === "loading";
  const usageFailed = !deckUsageStat && usageStatus === "failed";
  const winRate = deckUsageStat?.win_rate ?? 0;
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;

  // 集計対象外(ignore_stats_flg=true)の記録件数。1件以上あればその旨を表示する。
  const ignoredCount = deckUsageStat?.ignored_count ?? 0;

  // 対戦記録がまだ無いデッキ向けの案内（味気ない「なし」表示を避ける）。
  // リスト/ギャラリー双方で同じ表示にする。
  const noRecordsNote = usageLoading ? (
    // 取得中: 案内パネルと同じ大きさの枠だけを出す(届いたときに下がずれないように)
    <div
      aria-busy="true"
      className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-3"
    >
      <span className="sr-only">戦績を読み込み中</span>
      <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-default-200" />
      {/* 案内パネルの2行(16px と 15px)と同じ高さの行に棒を置く */}
      <div className="flex flex-col items-center">
        <div className="flex h-4 items-center">
          <div className="h-2.5 w-32 animate-pulse rounded-full bg-default-200" />
        </div>
        <div className="flex h-[15px] items-center">
          <div className="h-2 w-44 max-w-full animate-pulse rounded-full bg-default-200" />
        </div>
      </div>
    </div>
  ) : usageFailed ? (
    // 取得失敗: 取り直しのボタンは一覧の上に1つだけ出ている(Decks)。ここは事実だけ
    <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-3 text-center">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-default-200">
        <LuTriangleAlert className="text-base text-default-400" />
      </div>
      <div className="min-w-0">
        <div className="text-tiny font-bold text-default-600">
          戦績を取得できませんでした
        </div>
        <div className="text-[0.625rem] text-default-400">
          一覧の上にある「再読み込み」から取り直せます
        </div>
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-3 text-center">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <LuSwords className="text-base text-primary" />
      </div>
      <div className="min-w-0">
        <div className="text-tiny font-bold text-default-600">
          まだ対戦記録がありません
        </div>
        <div className="text-[0.625rem] text-default-400">
          対戦を記録すると勝率や先攻・後攻の成績が見られます
        </div>
      </div>
    </div>
  );

  // 不戦勝・不戦敗として勝率の集計から外した対戦数。
  const defaultMatchCount = deckUsageStat?.default_match_count ?? 0;

  // 不戦勝・不戦敗しか記録が無いデッキ向けの案内。
  // 対戦記録は存在するので「まだ対戦記録がありません」とは出せない
  // (不戦は勝率の集計に含めないため、戦績としては何も出せない)。
  const defaultOnlyNote = (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-3 text-center">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <LuSwords className="text-base text-primary" />
      </div>
      <div className="min-w-0">
        <div className="text-tiny font-bold text-default-600">
          不戦勝・不戦敗のみ{defaultMatchCount}件です
        </div>
        <div className="text-[0.625rem] text-default-400">
          対戦していないため、勝率などの集計には含まれません
        </div>
      </div>
    </div>
  );

  // 対戦単位で集計から外した対戦数(記録ごと外したぶんは ignoredCount)。
  const ignoredMatchCount = deckUsageStat?.ignored_match_count ?? 0;

  // 集計から外した対戦しか無いデッキ向けの案内。不戦のみのデッキと同じく、
  // 対戦記録は存在するので「まだ対戦記録がありません」とは出せない。
  const ignoredMatchOnlyNote = (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-default-100 px-3 py-3 text-center">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <LuSwords className="text-base text-primary" />
      </div>
      <div className="min-w-0">
        <div className="text-tiny font-bold text-default-600">
          集計対象外の対戦のみ{ignoredMatchCount}件です
        </div>
        <div className="text-[0.625rem] text-default-400">
          集計から外しているため、勝率などには含まれません
        </div>
      </div>
    </div>
  );

  // 戦績があるデッキで、集計から外した対戦がいくつあるかを示す注記(不戦の注記と同じ役目)。
  const ignoredMatchNote =
    hasStats && ignoredMatchCount > 0 ? (
      <span className="text-[0.625rem] text-default-400">
        集計対象外の対戦{ignoredMatchCount}件を除いて集計しています
      </span>
    ) : null;

  // 「集計対象外の記録がある」旨を示す注記。リスト/ギャラリー双方で使い回す。
  const ignoredNote =
    ignoredCount > 0 ? (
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
        <span className="text-[0.625rem] text-default-400">勝率などの集計に未反映</span>
      </div>
    ) : null;

  // 戦績があるデッキで、不戦をいくつ外したかを示す注記。
  // 「なぜ記録した対戦数と戦績の合計が合わないのか」がこれで分かる。
  const defaultMatchNote =
    hasStats && defaultMatchCount > 0 ? (
      <span className="text-[0.625rem] text-default-400">
        不戦勝・不戦敗{defaultMatchCount}件を除いて集計しています
      </span>
    ) : null;

  /*
   * きずなの説明への入口。きずなLv.の数値の真横に置き、リスト/ギャラリー双方で使い回す。
   *
   * カードはどこをタップしてもデッキ情報モーダルが開くため、ここで伝播を止めないと
   * 「説明を開いたつもりがモーダルも開く」になる（★ボタンと同じ扱い）。
   * 吹き出し側は層(backdrop)を敷いてあるので、閉じる操作はカードまで届かない。
   */
  const kizunaHint = (
    <span className="flex" onClick={(e) => e.stopPropagation()}>
      <KizunaHintPopover />
    </span>
  );

  // 1行に畳んだコンパクト表示。スプライト＋勝率リングで識別する。
  // タップ＝デッキ詳細を開く（ギャラリー表示と同じルール）。先攻/後攻の内訳や
  // デッキコード画像の段階的開示は、カード下部の開閉ボタンだけが担う。
  const listCard = (
    // 戻り遷移でデッキモーダルを再開する際、この id を目印にスクロールする
    <div id={deckAnchorId(deck.id)} className="w-full">
      <Card
        className={`w-full transition-transform active:scale-[0.985] ${
          // お気に入りの枠線(1px)で高さが変わらないよう、それ以外も透明の枠線を持つ。
          // 骨格(DeckListRowSkeleton)も同じ枠線を持ち、193px で揃う(★の有無によらず)
          favoriteCardClass || "border border-transparent"
        }`}
      >
        {/* ヘッダー：タップでデッキ詳細（ShowDeckModal）を開く。
            下の余白は開閉ボタンの枠(pt-2)と分け合うため、ギャラリー表示と同じ pb-2 にする */}
        <div
          className="flex flex-col gap-1.5 px-3 pt-3 pb-2 cursor-pointer"
          onClick={onOpen}
        >
          {/* 上段：左に★ボタン、右に登録日（見切れ防止のため独立した行にする）。
              ★ボタンが出ない（アーカイブ済み）ときも 36px の枠を空けたままにする:
              出る/出ないで上段が 36px と 16px に分かれると、利用中とアーカイブ済みで
              カードの高さが 20px 食い違い、タブを切り替えたときに大きさが揃わない */}
          <div className="flex h-9 items-center justify-between gap-2">
            {favoriteButton ?? <span />}
            <span className="flex items-center gap-1 text-tiny text-default-400 whitespace-nowrap">
              {dateLine}
            </span>
          </div>

          {/* コンテンツ行：スプライト・勝率リング・デッキ名/戦績。
              幅 360px 未満では間隔を詰めて、戦績ときずなの段階名が切れないだけの幅を文字の列に回す
              (骨格 DeckListRowSkeleton も同じ間隔にしてある) */}
          <div className="flex items-center gap-3 max-[359px]:gap-1.5">
            {/* スプライト2体（識別用）。きずなの段階に応じて灯がともり、上下にゆれる */}
            <KizunaDeckSprites
              sprites={deck.pokemon_sprites}
              size={48}
              level={kizunaLevel}
            />

            {/* 勝率リング（対戦記録が無い場合も枠を表示し、中央は「-」にする） */}
            <div
              className={`relative w-11 h-11 shrink-0 ${usageLoading ? "animate-pulse" : ""}`}
            >
              <svg
                viewBox="0 0 44 44"
                className={`w-full h-full ${hasStats ? winRateTextColor(winRate) : "text-default-300"}`}
              >
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="5"
                  className="text-default-200"
                  stroke="currentColor"
                />
                {hasStats && (
                  <circle
                    cx="22"
                    cy="22"
                    r={ringRadius}
                    fill="none"
                    strokeWidth="5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringCircumference * (1 - winRate)}
                    transform="rotate(-90 22 22)"
                  />
                )}
              </svg>
              <div
                className={`absolute inset-0 flex items-center justify-center text-tiny font-black tabular-nums ${hasStats ? winRateTextColor(winRate) : "text-default-300"}`}
              >
                {hasStats ? formatPercentInt(winRate) : usageLoading ? "" : "-"}
              </div>
            </div>

            {/* デッキ名＋戦績。対戦記録が無い場合は行内では一言に留め、
              詳しい案内は展開時にギャラリー表示と同じパネルで見せる。 */}
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="font-bold text-medium truncate">{deck.name}</div>
              {/* タグはリスト表示では出さない。1行に畳んだ表示で一覧性を優先する場所なので、
                  スプライト・勝率・戦績・きずなLv.に絞る。タグはギャラリー表示と
                  デッキ詳細モーダルで見せる（骨格もタグ行を持たない） */}
              {/* 戦績ときずなLv.を同じ行に置く。「強かったか」と「どう歩んできたか」が
                左右に並ぶことで、カードの中でも対比がそのまま読める。 */}
              <div className="flex items-baseline justify-between gap-2 text-tiny">
                {hasStats ? (
                  <span className="min-w-0 truncate text-default-400">
                    {`${deckUsageStat!.count}戦${deckUsageStat!.wins}勝${deckUsageStat!.losses}敗`}
                  </span>
                ) : ignoredCount > 0 ? (
                  /* きずなLv.と同じ行に並ぶと幅が足りず末尾が切れるため、
                    溢れるときだけ横に流して最後まで読めるようにする。
                    ⚠ は目印なので流さず頭に固定し、文言だけを流す。 */
                  <span className="flex min-w-0 flex-1 items-center gap-1 font-semibold text-warning-700">
                    <span aria-hidden className="shrink-0">
                      ⚠
                    </span>
                    <ScrollingText
                      text={`集計対象外の記録 ${ignoredCount}件`}
                      className="min-w-0 flex-1"
                      animationClass="animate-marquee-card-slow"
                    />
                  </span>
                ) : usageLoading ? (
                  /* 取得中は「対戦なし」と言わず、棒だけを出す。行は items-baseline で並ぶので、
                     文字(空白)を1つ置いて行の高さと baseline を戦績ありの行と揃える */
                  <span aria-busy="true" className="flex min-w-0 items-baseline">
                    <span className="sr-only">戦績を読み込み中</span>
                    <span
                      aria-hidden
                      className="self-center h-2.5 w-20 animate-pulse rounded-full bg-default-200"
                    />
                    {"\u00a0"}
                  </span>
                ) : usageFailed ? (
                  /* きずなLv.と同じ行を分け合うので短く言う(長いと途中で切れる)。
                     詳しい案内は展開部と、一覧の上の取り直しに任せる */
                  <span className="min-w-0 truncate text-default-400">戦績を取得できず</span>
                ) : (
                  /* 行は items-baseline で並ぶ。アイコンが先頭だと、この span の baseline が
                     アイコンの下端から決まって行が 18.5px に膨らむ(戦績ありは 17px)。
                     アイコンを baseline 揃えから外し(self-center)、文字の baseline で揃える */
                  <span className="flex min-w-0 items-baseline gap-1 text-default-400">
                    {/* 幅 320px の端末では、アイコンを省かないと「対戦なし」が2行に折れてカードが伸びる */}
                    <LuSwords className="self-center text-[0.6875rem] shrink-0 max-[359px]:hidden" />
                    <span className="truncate">対戦なし</span>
                  </span>
                )}
                {kizunaLevel != null && <KizunaLevelInline level={kizunaLevel} compactOnNarrow />}
              </div>
              {/* 説明への入口は段階名の行に置く。きずなLv.の数値側は戦績と同じ行を
                分け合っていて、ここに足すと戦績が先に切れてしまう（実測で 82→57px）。 */}
              {kizunaLevel != null && (
                <KizunaLevelBar level={kizunaLevel} trailing={kizunaHint} />
              )}
            </div>
          </div>
        </div>

        {/* 開閉ボタン：ギャラリー表示と同じ「カード下部の横幅いっぱいのボタン」に揃える。
            行の右端に置いていた頃と違い、デッキ名・戦績の幅を削らずに済む。
            カードのタップ領域(ヘッダー/展開部)の外にあるので伝播を止める必要はない。 */}
        <div className="px-3 pt-2 pb-3">
          <button
            type="button"
            aria-label={
              listExpanded ? "デッキコード・戦績を閉じる" : "デッキコード・戦績を開く"
            }
            aria-expanded={listExpanded}
            onClick={() => setListExpanded((v) => !v)}
            className="flex w-full items-center justify-center gap-1 rounded-lg bg-default-100 px-3 py-2 text-tiny font-bold text-default-600 active:opacity-70"
          >
            {listExpanded ? "閉じる" : "デッキコード・戦績を見る"}
            <LuChevronDown
              aria-hidden
              className={`text-base transition-transform ${listExpanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        {/* 展開部：タップでデッキ情報モーダルを開く。
            内部の CTA ボタン等は自身で stopPropagation して個別動作する。 */}
        {listExpanded && (
          <div className="px-3 pb-3 flex flex-col gap-2 cursor-pointer" onClick={onOpen}>
            {/* 対戦記録が無いデッキ：ギャラリー表示と同じ案内パネルを出す。
                不戦しか無いデッキは「記録が無い」ではなく、その旨を示す */}
            {!hasStats &&
              ignoredCount === 0 &&
              (defaultMatchCount > 0
                ? defaultOnlyNote
                : ignoredMatchCount > 0
                  ? ignoredMatchOnlyNote
                  : noRecordsNote)}

            {hasStats && deckUsageStat!.game_count > 0 && (
              <DeckGoStatsGrid
                winRate={deckUsageStat!.win_rate}
                goFirstCount={deckUsageStat!.go_first_count}
                goFirstRate={deckUsageStat!.go_first_rate}
                goFirstWinRate={deckUsageStat!.go_first_win_rate}
                goSecondCount={deckUsageStat!.go_second_count}
                goSecondWinRate={deckUsageStat!.go_second_win_rate}
              />
            )}

            {ignoredNote}
            {defaultMatchNote}
            {ignoredMatchNote}

            {/* デッキ詳細/記録情報モーダルと同じレイアウト（デッキ画像→デッキコード）。
                デッキ画像のタップは全画面表示（DeckCodeCard 側で伝播を止めるため、
                この展開部のタップで開くデッキ詳細モーダルとは競合しない）。 */}
            <DeckCodeCard
              deckcode={deckcode}
              totalVersionCount={versionCount}
              onCreateVersion={isArchived ? undefined : onOpen}
              isArchived={isArchived}
            />
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <>
      {view === "list" ? (
        listCard
      ) : (
        // 戻り遷移でデッキモーダルを再開する際、この id を目印にスクロールする
        <div
          id={deckAnchorId(deck.id)}
          onClick={onOpen}
          className="min-w-0 cursor-pointer"
        >
          <Card
            className={`w-full overflow-hidden shadow-sm transition-transform active:scale-[0.985] ${
              favoriteCardClass || "border border-default-200"
            }`}
          >
            {/* ヘッダー：登録日を右上に独立表示し、その下にスプライト＋デッキ名。
              デッキ画像は明るい場合が多く重ね文字が読みづらいため、名前とスプライトは
              画像上ではなくここに置く。日付を別行にしてデッキ名の幅を確保する。 */}
            <CardHeader className="flex flex-col gap-1.5 px-3 pt-3 pb-2">
              {/* 上段：左に★ボタン、右に登録日。リスト表示と同じく、★ボタンが
                出ないアーカイブ済みでも 36px の枠を空けて高さを揃える */}
              <div className="flex h-9 w-full items-center justify-between gap-2">
                {favoriteButton ?? <span />}
                <span className="flex items-center gap-1 whitespace-nowrap text-tiny text-default-400">
                  {dateLine}
                </span>
              </div>
              {/* スプライトを上、デッキ名を下に配置（中央揃え・フル幅で見切れを防ぐ）。
                デッキ名は折り返さない（truncate）ため、min-w-0 を挟まないと最小コンテンツ幅が
                名前の全長まで広がり、カードごと横に伸びてしまう。 */}
              <div className="flex w-full min-w-0 flex-col items-center gap-1">
                <KizunaDeckSprites
                  sprites={deck.pokemon_sprites}
                  size={48}
                  level={kizunaLevel}
                />
                <div className="w-full min-w-0 truncate text-center font-bold text-large">
                  {deck.name}
                </div>
                {/* タグが付いていないデッキでも1行ぶんを空けたままにする(reserveSpace)。
                  骨格も同じ行を持ち、タグの有無でカードの高さが変わらない。
                  溢れた分は折り返すが、見せるのは1行だけにする(max-h-5 overflow-hidden):
                  折り返したぶんまで見せると、タグ6個で48px(2行)高くなり一覧が揃わなくなる。
                  チップを途中で切らず行ごと隠すので、タグが半分だけ覗くことはない。
                  隠れるのは後ろのタグなので、ACE SPEC は先頭へ寄せる(sortTagsPresetFirst) */}
                <TagChips
                  tags={sortTagsPresetFirst(deck.tags)}
                  reserveSpace
                  className="max-h-5 justify-center overflow-hidden"
                />
                {/* きずなLv.は展開しなくても見えるようにする。戦績はアコーディオンの
                  中にあるため、ここに置かないと畳んだ状態では何も見えなくなる。
                  勝率との対比（二枚看板）は展開後に置く。 */}
                {kizunaLevel != null && (
                  <div className="flex w-full min-w-0 flex-col gap-1 pt-0.5">
                    <div className="flex items-center justify-center gap-0.5">
                      <KizunaLevelInline level={kizunaLevel} />
                      {kizunaHint}
                    </div>
                    <KizunaLevelBar level={kizunaLevel} showTierName={false} />
                  </div>
                )}
              </div>
            </CardHeader>

            {/* ヒーロー：デッキ画像を主役に大きく表示。
              重ね文字は置かず、画像だけを見せる。 */}
            {deckcode?.code && (
              /* 画像もカードの一部として扱い、タップはカード全体と同じくデッキ詳細を開く。
                カードの中で一番大きく目を引く領域なので、ここだけ別の挙動（拡大表示）に
                すると「デッキを開こうとしたのに開かない」になるため、伝播は止めない。
                画像の拡大表示はデッキ詳細モーダル内のデッキ画像から行える。 */
              <div className="relative block w-full aspect-2/1 bg-default-100">
                {!heroImageLoaded && !heroImageFailed && (
                  <Skeleton className="absolute inset-0" />
                )}
                {/* HeroUI の <Image> は使わない。あちらは表示用の <img> とは別に
                  detached な new Image() を作って読み込みを監視し、完了するまで
                  表示用の <img> を opacity-0 で伏せる作りになっている。detached な
                  要素の loading="lazy" は交差判定が永久に来ず読み込みが始まらないため、
                  表示用の <img> が読み終わっても伏せられたままになる
                  （実測: complete=true / naturalWidth>0 なのに opacity:0）。
                  素の <img> なら表示と読み込み判定が同じ要素になり、この食い違いが起きない。 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={heroImageRef}
                  alt={deckcode.code}
                  src={deckImageUrl(deckcode.code)}
                  // 1枚 120KB(1024×512)あり、1ページ10件で 1.2MB になる。画面外の分は近づくまで取らず、
                  // 最初の画面に入る先頭のカードだけは優先して取る(ギャラリー表示の LCP になる)
                  loading={priorityImage ? "eager" : "lazy"}
                  fetchPriority={priorityImage ? "high" : undefined}
                  onLoad={() => setHeroImageLoaded(true)}
                  onError={() => setHeroImageFailed(true)}
                  className={`absolute inset-0 h-full w-full object-cover ${
                    heroImageFailed ? "opacity-0" : ""
                  }`}
                />
              </div>
            )}

            {/* ヒーロー画像より下の情報（デッキコード・戦績・先攻/後攻）はアコーディオンに畳む。
              一覧をスクロールする段階ではスプライト・デッキ名・画像で足りるため、
              既定は閉じておき、必要なときだけ開く。カード自体のタップ（＝デッキ詳細を開く）と
              役割が衝突しないよう、開閉ボタンは伝播を止める。 */}
            <div className="px-3 pt-2 pb-3">
              <button
                type="button"
                aria-label={
                  galleryExpanded
                    ? "デッキコード・戦績を閉じる"
                    : "デッキコード・戦績を開く"
                }
                aria-expanded={galleryExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  setGalleryExpanded((v) => !v);
                }}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-default-100 px-3 py-2 text-tiny font-bold text-default-600 active:opacity-70"
              >
                {galleryExpanded ? "閉じる" : "デッキコード・戦績を見る"}
                <LuChevronDown
                  aria-hidden
                  className={`text-base transition-transform ${galleryExpanded ? "rotate-180" : ""}`}
                />
              </button>
            </div>

            {galleryExpanded && (
              <CardBody className="flex flex-col gap-3 px-3 pt-0 pb-3">
                {/* デッキ詳細/記録情報モーダルと同じレイアウト（デッキコードのみ）。
                デッキ画像はヒーローで表示済みのためhideImageで省き、
                ヒーロー画像の直下に続けて置く。 */}
                <DeckCodeCard
                  deckcode={deckcode}
                  totalVersionCount={versionCount}
                  onCreateVersion={isArchived ? undefined : onOpen}
                  isArchived={isArchived}
                  hideImage
                />

                {hasStats ? (
                  /* 戦績：勝率ときずなLv.を左右に並べ、カードの中心に
                     「強かったか／どう歩んできたか」の対比を据える
                     （登録日はヘッダーに表示）。きずなLv.が無いときは勝率のみ。 */
                  kizunaLevel != null ? (
                    <KizunaLevelBillboard
                      level={kizunaLevel}
                      winRateNode={
                        <span
                          className={`text-3xl font-black leading-none tabular-nums ${winRateTextColor(winRate)}`}
                        >
                          {formatPercent(winRate)}
                        </span>
                      }
                      matchSummary={`${deckUsageStat!.count}戦${deckUsageStat!.wins}勝${deckUsageStat!.losses}敗`}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-tiny font-bold text-default-400">勝率</span>
                      <span
                        className={`text-3xl font-black leading-none tabular-nums ${winRateTextColor(winRate)}`}
                      >
                        {formatPercent(winRate)}
                      </span>
                      <span className="text-tiny tabular-nums text-default-500">
                        {`${deckUsageStat!.count}戦${deckUsageStat!.wins}勝${deckUsageStat!.losses}敗`}
                      </span>
                    </div>
                  )
                ) : ignoredCount > 0 ? (
                  /* 集計対象外の記録だけがあるデッキ（勝率などは集計されない） */
                  <div className="flex flex-col items-center gap-2 rounded-lg border border-warning-200 bg-warning-100 px-3 py-3 text-center">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
                      <span aria-hidden className="text-base">
                        ⚠
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-tiny font-bold text-warning-700">
                        集計対象外の記録が{ignoredCount}件あります
                      </div>
                      <div className="text-[0.625rem] text-warning-600/80">
                        勝率・先攻/後攻などの集計には含まれていません
                      </div>
                    </div>
                  </div>
                ) : defaultMatchCount > 0 ? (
                  defaultOnlyNote
                ) : ignoredMatchCount > 0 ? (
                  ignoredMatchOnlyNote
                ) : (
                  noRecordsNote
                )}

                {/* 先攻/後攻：リスト表示と同じ共有部品（DeckGoStatsGrid）で揃える。 */}
                {hasStats && deckUsageStat!.game_count > 0 && (
                  <DeckGoStatsGrid
                    winRate={deckUsageStat!.win_rate}
                    goFirstCount={deckUsageStat!.go_first_count}
                    goFirstRate={deckUsageStat!.go_first_rate}
                    goFirstWinRate={deckUsageStat!.go_first_win_rate}
                    goSecondCount={deckUsageStat!.go_second_count}
                    goSecondWinRate={deckUsageStat!.go_second_win_rate}
                  />
                )}

                {/* 集計対象外の記録がある場合の注記（勝率などには未反映） */}
                {hasStats && ignoredNote}
                {defaultMatchNote}
                {ignoredMatchNote}
              </CardBody>
            )}
          </Card>
        </div>
      )}

      {enableShowDeckModal && (
        <ShowDeckModal
          deck={deck}
          setDeck={setDeckFromModal}
          deckcode={deckcode}
          setDeckCode={setDeckCodeFromModal}
          isOpen={isOpen}
          onOpenChange={onOpenChange}
          onRemove={onRemove}
          autoOpenHistory={openHistoryOnShow}
          onAutoOpenHistoryHandled={() => setOpenHistoryOnShow(false)}
          isFavorited={isFavorited}
          onToggleFavorite={onToggleFavorite}
          isFavoritePending={isFavoritePending}
        />
      )}
    </>
  );
}
