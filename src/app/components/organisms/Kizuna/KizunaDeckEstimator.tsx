"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Spinner, Switch, addToast } from "@heroui/react";

import {
  LuShare2,
  LuDownload,
  LuSwords,
  LuCheck,
  LuCopy,
  LuTriangleAlert,
  LuChevronRight,
  LuChevronDown,
  LuImage,
} from "react-icons/lu";

import KizunaShareCard from "@app/components/organisms/Kizuna/KizunaShareCard";
import KizunaBreakdownCard from "@app/components/organisms/Kizuna/KizunaBreakdownCard";
import KizunaHeaderShareModal from "@app/components/organisms/Kizuna/KizunaHeaderShareModal";
import { useSetKizunaPreviewDeck } from "@app/components/organisms/Kizuna/KizunaPreviewContext";

import { captureThemedPng } from "@app/utils/captureImage";
import { useCaptureWidth } from "@app/hooks/useCaptureWidth";
import { useClientValue } from "@app/hooks/useClientValue";
import {
  shareRecord,
  saveGeneratedImage,
  saveImages,
  dataUrlToFile,
  ANDROID_SHARE_IMAGES_ONLY,
  type ShareImage,
} from "@app/utils/saveImage";
import { sendGAEvent } from "@next/third-parties/google";

import { shareUrlWithUtm } from "@app/utils/attribution";
import { isAndroid } from "@app/utils/platform";
import { estimateKizuna, kizunaTierOf, type KizunaEstimate } from "@app/utils/kizuna";
import { spriteImageUrl } from "@app/utils/sprite";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { getDeckSpriteBySlot, sortedDeckSprites } from "@app/utils/deckSprite";

import { DeckData, DeckGetAllType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckUsageItemType, DeckUsageStatType } from "@app/types/deck_usage_stat";
import { RecordGetResponseType, RecordType } from "@app/types/record";
import { MatchType } from "@app/types/match";
import { OfficialEventType } from "@app/types/official_event";
import { PokemonSpriteType } from "@app/types/pokemon_sprite";
import { formatJSTDateWithWeekday } from "@app/utils/date";

// 結果カードの画像生成にかける上限時間。これを超えたら失敗として扱う。
const CAPTURE_TIMEOUT_MS = 15000;

// 記録の取得ページ数の上限。1デッキの記録がこれを超えることは稀で、
// 超えた場合も試算の精度に大きくは影響しないため打ち切る。
const MAX_RECORD_PAGES = 10;

// デッキ一覧の初期表示数と、「さらに読み込む」1回あたりの追加数。
const DECKS_PER_PAGE = 5;

// 託し度は舞台の格（ジムバトルかシティリーグか）で決まるが、記録は official_event_id しか
// 持たないため、イベントを1件ずつ引いて種別を調べる必要がある。
// 引く件数と並列数に上限を置き、記録の多いデッキでもAPIを叩き潰さないようにする。
const MAX_OFFICIAL_EVENT_FETCHES = 60;
const OFFICIAL_EVENT_CONCURRENCY = 6;

// 語り度は対戦（matches）のメモを見るが、記録一覧に対戦は含まれないため、記録ごとに
// 対戦を1件ずつ引いてメモを集める。イベント種別と同じく件数・並列数に上限を置く。
const MAX_MATCH_FETCHES = 60;
const MATCH_CONCURRENCY = 6;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`failed: ${url}`);
  return res.json();
}

// 指定デッキの記録を、カーソルをたどってすべて取得する
async function fetchAllRecords(deckId: string): Promise<RecordType[]> {
  const all: RecordType[] = [];
  let cursor = "";

  for (let page = 0; page < MAX_RECORD_PAGES; page++) {
    const res = await fetchJson<RecordGetResponseType>(
      `/api/records?deck_id=${deckId}&event_type=&cursor=${cursor}`,
    );
    const records = res.records ?? [];
    all.push(...records);

    if (!res.cursor || records.length === 0 || res.cursor === cursor) break;
    cursor = res.cursor;
  }

  return all;
}

// 公式イベントの種別（type_id）を引く。cache はデッキをまたいで使い回す。
async function fetchOfficialEventTypes(
  records: RecordType[],
  cache: Map<number, number>,
): Promise<Map<number, number>> {
  const ids = [
    ...new Set(records.map((r) => r.data.official_event_id).filter((id) => id > 0)),
  ]
    .filter((id) => !cache.has(id))
    .slice(0, MAX_OFFICIAL_EVENT_FETCHES);

  for (let i = 0; i < ids.length; i += OFFICIAL_EVENT_CONCURRENCY) {
    const chunk = ids.slice(i, i + OFFICIAL_EVENT_CONCURRENCY);
    const events = await Promise.all(
      chunk.map((id) =>
        fetchJson<OfficialEventType>(`/api/official_events/${id}`).catch(() => null),
      ),
    );

    // 引けなかったイベントは載せない。載せないほうが控えめな値になる（utils/kizuna.ts）
    events.forEach((event, index) => {
      if (event?.type_id) cache.set(chunk[index], event.type_id);
    });
  }

  return cache;
}

// 語り度用に、このデッキの対戦（matches）のメモ（空でないものだけ）を集める。
// 記録ごとに /api/records/{id}/matches を引き、対戦メモと記録ごとの対戦数を集める。
// 件数は上限で打ち切る（試算の精度に大きくは影響しないため）。取得に失敗した記録は黙って飛ばす。
//
// 記録ごとの対戦数は「出会ったばかり」の上限の判定（対戦のある日・集計対象外を含む対戦数）に使う。
// 判定が効くのは9戦未満のデッキだけで、記録が上限（60件）を超えることはまず無いため、
// 打ち切りが判定に響くことは無い。
async function fetchMatchStats(
  records: RecordType[],
): Promise<{ memos: string[]; matchCountsByRecord: Map<string, number> }> {
  const recordIds = records.map((r) => r.data.id).slice(0, MAX_MATCH_FETCHES);
  const memos: string[] = [];
  const matchCountsByRecord = new Map<string, number>();

  for (let i = 0; i < recordIds.length; i += MATCH_CONCURRENCY) {
    const chunk = recordIds.slice(i, i + MATCH_CONCURRENCY);
    const results = await Promise.all(
      chunk.map((id) =>
        fetchJson<MatchType[]>(`/api/records/${id}/matches`).catch(() => []),
      ),
    );

    results.forEach((matches, j) => {
      matchCountsByRecord.set(chunk[j], matches.length);
      for (const match of matches) {
        const memo = match.memo?.trim() ?? "";
        if (memo.length > 0) memos.push(memo);
      }
    });
  }

  return { memos, matchCountsByRecord };
}

type Props = {
  userId: string;
  // 登録デッキが1つも無いユーザーには、質問式のシミュレーターを出す
  onNoDecks: () => void;
};

/*
 * ログイン済みユーザー向けのきずなLv.試算。
 *
 * 質問には答えさせない。登録済みのデッキを選ぶだけで、実際の対戦記録・
 * デッキコードの組み直し履歴・メモから、きずなLv.を算出する。
 * （算出ロジックは utils/kizuna.ts。既存APIだけで求まる6指標を使う簡易版）
 */
export default function KizunaDeckEstimator({ userId, onNoDecks }: Props) {
  const [decks, setDecks] = useState<DeckData[] | null>(null);
  const [usages, setUsages] = useState<DeckUsageItemType[]>([]);
  const [spriteMaster, setSpriteMaster] = useState<Map<string, PokemonSpriteType>>(
    new Map(),
  );
  const [loadError, setLoadError] = useState(false);

  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<KizunaEstimate | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);

  // デッキを何十個も持つユーザーがいるため、初期表示は記録の多い5つに絞る。
  const [visibleCount, setVisibleCount] = useState(DECKS_PER_PAGE);

  // official_event_id → type_id。同じイベントを複数のデッキで使い回すため、選択をまたいで保持する。
  const officialEventTypesRef = useRef<Map<number, number>>(new Map());

  // デッキを選んだら結果の位置まで送る。
  // 結果はデッキ一覧の下に出るため、選んだだけでは画面外にあって気づけない。
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selectedDeckId || !resultRef.current) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    resultRef.current.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [selectedDeckId]);

  // ── 初期ロード：デッキ・戦績・スプライト名の対応表 ─────────────
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [deckRes, usageRes, sprites] = await Promise.all([
          // 何十個もデッキを持つユーザーを想定した一覧なので、全件を返す
          // /api/decks/all を使う。ページングの /api/decks は1ページ10件で、
          // 「さらに読み込む」を押しても11個目以降に辿り着けない。
          fetchJson<DeckGetAllType>("/api/decks/all"),
          fetchJson<DeckUsageStatType>(`/api/users/${userId}/deck-usage?all_time=true`),
          fetchJson<PokemonSpriteType[]>("/api/pokemon-sprites").catch(() => []),
        ]);

        if (cancelled) return;

        const deckList = deckRes ?? [];
        setDecks(deckList);
        setUsages(usageRes.decks ?? []);
        setSpriteMaster(new Map(sprites.map((s) => [s.id, s])));

        if (deckList.length === 0) onNoDecks();
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, onNoDecks]);

  // 記録の多い順に並べる（いちばん長く使っているデッキを最初に出す）
  const orderedDecks = useMemo(() => {
    if (!decks) return [];
    const countOf = (id: string) => usages.find((u) => u.deck_id === id)?.count ?? 0;
    return [...decks].sort((a, b) => countOf(b.id) - countOf(a.id));
  }, [decks, usages]);

  const visibleDecks = orderedDecks.slice(0, visibleCount);
  const hiddenDeckCount = orderedDecks.length - visibleDecks.length;

  const selectedDeck = orderedDecks.find((d) => d.id === selectedDeckId) ?? null;

  const spritesOf = useCallback(
    (deck: DeckData): PokemonSpriteType[] =>
      sortedDeckSprites(deck.pokemon_sprites).map(
        (s) =>
          spriteMaster.get(s.id) ?? {
            id: s.id,
            name: "",
            image_url: spriteImageUrl(s.id),
          },
      ),
    [spriteMaster],
  );

  // ── デッキを選んだら、その場で試算する ────────────────────────
  const handleSelectDeck = async (deckId: string) => {
    setSelectedDeckId(deckId);
    setEstimate(null);
    setIsEstimating(true);

    try {
      const [records, deckCodes] = await Promise.all([
        fetchAllRecords(deckId),
        fetchJson<DeckCodeType[]>(`/api/decks/${deckId}/deckcodes`).catch(() => []),
      ]);

      // 舞台の格（公式イベントの種別）と、語り度に使う対戦メモを並行して集める
      const [officialEventTypes, matchStats] = await Promise.all([
        fetchOfficialEventTypes(records, officialEventTypesRef.current),
        fetchMatchStats(records),
      ]);

      setEstimate(
        estimateKizuna({
          records,
          deckCodes,
          officialEventTypes,
          usage: usages.find((u) => u.deck_id === deckId),
          allUsages: usages,
          matchMemos: matchStats.memos,
          matchCountsByRecord: matchStats.matchCountsByRecord,
        }),
      );
    } catch {
      addToast({ title: "試算に失敗しました", color: "danger", timeout: 5000 });
      setSelectedDeckId(null);
    } finally {
      setIsEstimating(false);
    }
  };

  // ── シェア画像 ───────────────────────────────────────────────
  // iOS の transient activation 制約があるため、タップ前に生成しておく
  // （詳細は utils/saveImage.ts の shareRecord のコメントを参照）
  const shareCardRef = useRef<HTMLDivElement>(null);
  const breakdownCardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<null | "share" | "save">(null);
  // 内訳カードを2枚目の画像として一緒にシェアするか。
  // 既定はOFF。シェアしたいのはまず結果であり、内訳まで出すかは本人が選ぶこと。
  const [includeBreakdown, setIncludeBreakdown] = useState(false);

  // X ヘッダー画像モーダルの開閉
  const [headerModalOpen, setHeaderModalOpen] = useState(false);

  // 書き出し画像の横幅が端末の画面幅いっぱいになるようキャプチャ対象の幅を決める
  const captureWidth = useCaptureWidth();

  const tier = estimate ? kizunaTierOf(estimate.score) : null;
  const hasResult = !!selectedDeck && !!estimate && estimate.recordCount > 0;

  /*
   * 下の「デッキ一覧では、こう見えます」プレビューに、選んだデッキと試算結果を映す。
   * 戦績（勝率・先攻率）は本人の記録から出せるため、カードの数値はすべて実データになる。
   */
  const setPreviewDeck = useSetKizunaPreviewDeck();
  useEffect(() => {
    if (!hasResult) {
      setPreviewDeck(null);
      return;
    }

    const deck = selectedDeck!;
    const usage = usages.find((u) => u.deck_id === deck.id);

    // position でスロットを固定した2枠(空スロットは"")。両枠空なら空配列にして
    // プレビュー側のサンプル差し替え(spriteIds.length>0 判定)を維持する。
    const slot1Id = getDeckSpriteBySlot(deck.pokemon_sprites, 1)?.id;
    const slot2Id = getDeckSpriteBySlot(deck.pokemon_sprites, 2)?.id;

    setPreviewDeck({
      deckName: deck.name,
      spriteIds: slot1Id || slot2Id ? [slot1Id ?? "", slot2Id ?? ""] : [],
      kizunaLevel: estimate!.score,
      registeredAt: formatJSTDateWithWeekday(deck.created_at),
      // 戦績の集計が無いデッキ（記録が集計対象外のみ等）はサンプルの数字に任せる
      stats: usage
        ? {
            winRate: usage.win_rate,
            wins: usage.wins,
            losses: usage.losses,
            matchCount: usage.game_count,
            goFirstCount: usage.go_first_count,
            goFirstRate: usage.go_first_rate,
            goFirstWinRate: usage.go_first_win_rate,
            goSecondCount: usage.go_second_count,
            goSecondWinRate: usage.go_second_win_rate,
          }
        : null,
    });
  }, [hasResult, selectedDeck, estimate, usages, setPreviewDeck]);

  /*
   * 生成した画像。どの条件(captureKey)で撮ったかも持ち、今の条件と一致するときだけ使う。
   * 条件が変わると(古い画像を出さずに)作り直しになり、生成中に条件が変わった場合は
   * 後から終わった古い生成結果も条件が合わないので捨てられる
   */
  const captureKey = hasResult
    ? [estimate?.score, selectedDeckId, captureWidth, includeBreakdown ? 1 : 0].join("|")
    : null;
  const [capture, setCapture] = useState<{
    key: string;
    images: ShareImage[] | null;
    failed: boolean;
  } | null>(null);
  const currentCapture = captureKey !== null && capture?.key === captureKey ? capture : null;
  const images = currentCapture?.images ?? null;
  const captureFailed = currentCapture?.failed ?? false;

  useEffect(() => {
    if (captureKey === null) return;

    // 1枚目=結果カード、2枚目=内訳カード（トグルON時のみ）
    const capture = async (el: HTMLElement, name: string): Promise<ShareImage> => {
      const dataUrl = await Promise.race([
        captureThemedPng(el, { targetWidth: captureWidth, theme: "dark" }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("capture timeout")), CAPTURE_TIMEOUT_MS),
        ),
      ]);
      const filename = `kizuna_${name}_${estimate!.score}_${Date.now()}.png`;
      return { dataUrl, filename, file: await dataUrlToFile(dataUrl, filename) };
    };

    (async () => {
      try {
        if (!shareCardRef.current) return;

        const captured: ShareImage[] = [await capture(shareCardRef.current, "result")];

        if (includeBreakdown && breakdownCardRef.current) {
          captured.push(await capture(breakdownCardRef.current, "breakdown"));
        }

        setCapture({ key: captureKey, images: captured, failed: false });
      } catch (e) {
        console.error(e);
        setCapture({ key: captureKey, images: null, failed: true });
      }
    })();
    // 撮る条件は captureKey にまとめてある(それ以外は撮る中身の参照に使うだけ)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captureKey]);

  // 共有からの流入を計測するため、URLにはUTMを付ける(P-5 柱1)。
  // utm_content で実データ式(estimator)か質問式(simulator)かを区別する。
  const shareUrl = shareUrlWithUtm("/kizuna", "kizuna", "estimator");
  const shareHashtags = "#バトレコ #きずなLv";

  // 本文とURL・ハッシュタグを分けて持つ。X インテント(下の xIntentHref)では
  // URL を text に埋めず url= で渡すため、URL 抜きの本文を再利用する。
  const shareTextLines =
    selectedDeck && estimate && tier
      ? [
          // デッキ名が長いと1行に収まらないため、数値の前で改行する。
          // 数値だけを1行に立たせたいので、「でした。」もさらに次の行へ送る。
          `${selectedDeck.name}とのきずなLv.は`,
          `【${estimate.score} / 255】`,
          "でした。",
          "",
          `「${tier.name}」`,
          "",
          tier.message,
          "",
          "勝率では測れない、デッキとのきずなを数値化する",
          "バトレコの新機能「きずな」で試算しました👇",
        ]
      : null;

  const shareText = shareTextLines
    ? [...shareTextLines, shareUrl, "", shareHashtags].join("\n")
    : "";

  const canShare = hasResult && images !== null;

  // ポスト文をコピーしたか(コピーボタンの見た目を一時的に切り替えるのに使う)
  const [textCopied, setTextCopied] = useState(false);
  // Android 端末か。SSR では navigator を参照できないため、ハイドレーション後に判定する。
  const isAndroidDevice = useClientValue(isAndroid, false);
  // Android の回避策(画像だけ共有し、ポスト文はコピーしてもらう)を使うか。
  // X の挙動が戻れば ANDROID_SHARE_IMAGES_ONLY を false にするだけで無効になる。
  const androidImagesOnly = ANDROID_SHARE_IMAGES_ONLY && isAndroidDevice;

  // ポスト文をクリップボードへコピーする。
  // Android では画像だけを共有するため、ここでコピーして X の投稿画面に貼り付けてもらう。
  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setTextCopied(true);
      // Android では画像だけを共有してポスト文はコピーで補ってもらうため、
      // コピーも共有導線の一部として同じイベントで数える(method で区別する)。
      sendGAEvent("event", "share", { method: "copy", content_type: "kizuna", item_id: "estimator" });
      addToast({ title: "ポスト文をコピーしました", color: "success", timeout: 2000 });
      setTimeout(() => setTextCopied(false), 1500);
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  };

  const handleShare = async () => {
    if (!canShare || !images?.length) return;

    setBusy("share");
    try {
      const result = await shareRecord(images, shareText, {
        imagesOnlyOnAndroid: androidImagesOnly,
      });

      // GA4推奨のshareイベント（記録・分析パネルの共有と同じ形で送る）
      sendGAEvent("event", "share", {
        method: "web_share",
        content_type: "kizuna",
        item_id: "estimator",
        share_result: result,
      });

      if (result === "images-only") {
        // Android では画像だけを共有したため、ポスト文は含まれていない。
        // コピーして貼り付けてもらうよう促す。
        addToast({
          title: "画像を共有しました",
          description: "ポスト文はコピーして貼り付けてください",
          color: "warning",
          timeout: 6000,
        });
      } else if (result === "unsupported") {
        await saveGeneratedImage(images[0].dataUrl, images[0].filename);
        addToast({
          title: "共有に非対応のため画像を保存しました",
          description: "保存した画像を添えてポストしてください",
          color: "warning",
          timeout: 5000,
        });
      } else if (result === "failed") {
        addToast({ title: "共有に失敗しました", color: "danger", timeout: 5000 });
      }
    } catch (e) {
      console.error(e);
      addToast({ title: "共有に失敗しました", color: "danger", timeout: 5000 });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!canShare || !images?.length) return;

    setBusy("save");
    try {
      // 内訳カードを含める場合は2枚まとめて保存する
      await saveImages(images.map((i) => ({ dataUrl: i.dataUrl, filename: i.filename })));
    } catch (e) {
      console.error(e);
      addToast({ title: "画像の保存に失敗しました", color: "danger", timeout: 5000 });
    } finally {
      setBusy(null);
    }
  };

  // URL は text に埋めず url= で渡す。X が投稿末尾のリンクとして扱い、/kizuna の OGP が
  // リンクカード(画像付き)として展開される(画像を添えた通常の共有ではカードは出ない)。
  const xIntentHref = shareTextLines
    ? `https://twitter.com/intent/tweet?text=${encodeURIComponent([...shareTextLines, "", shareHashtags].join("\n"))}` +
      `&url=${encodeURIComponent(shareUrl)}`
    : "";

  if (loadError) {
    return (
      <p role="alert" className="py-6 text-center text-sm text-danger">
        デッキの取得に失敗しました。時間をおいて再度お試しください。
      </p>
    );
  }

  if (!decks) {
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* デッキ選択：質問は一切しない。選ぶだけ。 */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[0.6875rem] font-bold tracking-widest text-amber-600 lg:text-xs dark:text-amber-400">
            登録済みのデッキから
          </span>
          <span className="text-base font-bold text-foreground lg:text-lg">
            きずなLv.を見たいデッキを選んでください
          </span>
          <span className="text-xs text-default-500">
            あなたの対戦記録・デッキの組み直し履歴・メモから自動で算出します。入力は不要です。
          </span>
        </div>

        <ul className="flex flex-col gap-2">
          {visibleDecks.map((deck, index) => {
            const isSelected = selectedDeckId === deck.id;
            const count = usages.find((u) => u.deck_id === deck.id)?.count ?? 0;

            return (
              <li key={deck.id} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDeck(deck.id)}
                  className={`group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border px-4 py-3 text-left transition-all ${
                    isSelected
                      ? "border-amber-400/70 bg-amber-500/10 shadow-[0_16px_40px_-24px_rgba(251,191,36,0.9)]"
                      : "border-default-200/70 bg-default-50/40 hover:border-amber-400/50 hover:bg-amber-500/5"
                  }`}
                >
                  {/* 選択中の灯。左端に一本ともるだけで、選んだ行が遠目にも分かる */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 w-1 bg-linear-to-b from-rose-500 to-amber-400 transition-opacity ${
                      isSelected ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  <span className="relative flex h-12 w-19 shrink-0 items-center justify-center">
                    {/* 焚き火の残光。選ばれたポケモンだけが光を受ける */}
                    <span
                      aria-hidden="true"
                      className={`absolute h-10 w-14 rounded-full bg-amber-500/30 blur-lg transition-opacity ${
                        isSelected ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    <span className="relative flex items-end">
                      {([1, 2] as const).map((slot) => (
                        <PokemonSprite
                          key={slot}
                          id={getDeckSpriteBySlot(deck.pokemon_sprites, slot)?.id}
                          size={44}
                        />
                      ))}
                    </span>
                  </span>

                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    {/* バッジが名前と並びきらないときは、名前を削らずバッジを次の行へ落とす。
                        折り返さないと、いちばん見せたい先頭の行だけ名前が「バシャド…」と
                        切れる(幅 360px・6文字の名前で起きていた)。名前だけで1行を超える
                        ときは、これまでどおり末尾を省く。 */}
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="max-w-full truncate text-sm font-bold lg:text-base">
                        {deck.name}
                      </span>
                      {/* 記録が最も多いデッキ＝いちばん長く歩いてきた相手。最初に目を留めさせる */}
                      {index === 0 && count > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.625rem] font-bold whitespace-nowrap text-amber-500 dark:text-amber-400">
                          最も記録が多い
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-1.5 text-[0.6875rem] text-default-500">
                      <LuSwords className="shrink-0 text-xs" />
                      {count > 0 ? (
                        <span>
                          <span className="font-bold tabular-nums text-default-600">
                            {count}
                          </span>
                          件の記録
                        </span>
                      ) : (
                        <span>まだ対戦記録がありません</span>
                      )}
                    </span>
                  </span>

                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all ${
                      isSelected
                        ? "bg-amber-400 text-neutral-900"
                        : "text-default-400 group-hover:translate-x-0.5 group-hover:text-amber-500"
                    }`}
                  >
                    {isSelected ? (
                      <LuCheck className="text-sm" />
                    ) : (
                      <LuChevronRight className="text-base" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* 何十個も並べない。まず記録の多い5つを出し、続きは求められたときだけ出す */}
        {hiddenDeckCount > 0 && (
          <Button
            variant="bordered"
            className="self-center border-default-200 font-bold"
            endContent={<LuChevronDown className="text-base" />}
            onPress={() => setVisibleCount((c) => c + DECKS_PER_PAGE)}
          >
            さらに読み込む（残り{hiddenDeckCount}）
          </Button>
        )}
      </div>

      {/* デッキを選んだらここまでスクロールする。
          算出中・記録なし・結果のいずれもこの位置に出るため、アンカーは1つで足りる。 */}
      <div ref={resultRef} className="flex scroll-mt-20 flex-col gap-6 lg:gap-8">
        {isEstimating && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-dashed border-default-200 py-8">
            <Spinner size="sm" />
            <span className="text-sm text-default-500">
              対戦記録からきずなLv.を算出しています...
            </span>
          </div>
        )}

        {/* 記録がまだ無いデッキ */}
        {selectedDeck && estimate && estimate.recordCount === 0 && !isEstimating && (
          <div className="flex items-center gap-3 rounded-2xl border border-default-200 px-5 py-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-500">
              <LuSwords />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-bold">
                このデッキとは、まだ一緒に戦っていません
              </span>
              <span className="text-xs leading-relaxed text-default-500">
                きずなLv.は対戦記録から算出されます。1戦記録すると、ここに表示されます。
              </span>
            </div>
          </div>
        )}

        {/* 結果 */}
        {hasResult && !isEstimating && tier && (
          <div className="flex flex-col gap-4">
            <KizunaShareCard
              sprites={spritesOf(selectedDeck!)}
              deckName={selectedDeck!.name}
              score={estimate!.score}
              tierName={tier.name}
              tierMessage={tier.message}
            />

            {/* 算出の内訳。自動で出した数値だからこそ、根拠を見せる。
              画面のこのカードが、そのまま2枚目のシェア画像になる。 */}
            <KizunaBreakdownCard
              deckName={selectedDeck!.name}
              score={estimate!.score}
              tierName={tier.name}
              metrics={estimate!.metrics}
            />

            <p className="px-1 text-[0.6875rem] leading-relaxed text-default-400 lg:text-xs">
              これは対戦記録から6指標で算出したきずなLv.です。今後、指標を追加していく予定です。
              <br />
              きずなはβ版のため、指標や重み付けは変更される可能性があります（同じ記録でも数値が変わることがあります）。
            </p>

            {/* 内訳カードを2枚目としてシェアに含めるか */}
            <div className="flex items-center gap-3 rounded-xl border border-default-200 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">内訳カードも一緒にシェア</div>
                <div className="text-[0.6875rem] text-default-400">
                  きずなLv.の内訳を2枚目の画像として追加します
                </div>
              </div>
              <Switch
                name="kizuna-share-include-breakdown"
                size="sm"
                isSelected={includeBreakdown}
                onValueChange={setIncludeBreakdown}
                isDisabled={busy !== null}
                aria-label="内訳カードも一緒にシェア"
              />
            </div>

            {captureFailed && (
              <p role="alert" className="px-1 text-xs text-danger lg:text-sm">
                画像の生成に失敗しました。テキストだけでシェアできます。
              </p>
            )}

            {/* Android では画像とポスト文を一緒に共有できない(X が片方を捨てる)ため、
                画像のみ共有し、ポスト文はコピーして貼り付けてもらう。
                X の挙動が戻れば androidImagesOnly が false になり、この案内も消える。 */}
            {androidImagesOnly && !captureFailed && (
              <div className="flex items-start gap-2.5 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3">
                <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" />
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <p className="text-xs leading-relaxed text-warning-700 lg:text-sm">
                    Android
                    では画像とポスト文を一緒に共有できないため、画像のみ共有します。
                    ポスト文はコピーして X の投稿画面に貼り付けてください。
                  </p>
                  <Button
                    size="sm"
                    variant="flat"
                    color="warning"
                    className="self-start font-bold"
                    startContent={
                      textCopied ? (
                        <LuCheck className="text-base" />
                      ) : (
                        <LuCopy className="text-base" />
                      )
                    }
                    onPress={handleCopyText}
                  >
                    {textCopied ? "コピーしました" : "ポスト文をコピー"}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              {captureFailed ? (
                <Button
                  as="a"
                  href={xIntentHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="lg"
                  className="bg-amber-400 font-bold text-neutral-900"
                  startContent={<LuShare2 className="text-lg" />}
                  onPress={() =>
                    sendGAEvent("event", "share", {
                      method: "x_intent",
                      content_type: "kizuna",
                      item_id: "estimator",
                    })
                  }
                >
                  テキストだけでシェア
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="bg-amber-400 font-bold text-neutral-900"
                  startContent={
                    busy !== "share" && canShare && <LuShare2 className="text-lg" />
                  }
                  isLoading={busy === "share" || !canShare}
                  isDisabled={busy !== null || !canShare}
                  onPress={handleShare}
                >
                  {canShare ? "結果カードをシェア" : "画像を準備しています"}
                </Button>
              )}

              {!captureFailed && (
                <Button
                  size="lg"
                  variant="bordered"
                  className="font-bold"
                  startContent={<LuDownload className="text-lg" />}
                  isDisabled={busy !== null || !canShare}
                  isLoading={busy === "save"}
                  onPress={handleSave}
                >
                  画像を保存
                </Button>
              )}
            </div>

            {/* X プロフィールのヘッダー画像(横長 1500×500)を作る。
                結果カードのシェアとは別に、保存して自分のプロフィールに設定してもらう導線。 */}
            <Button
              size="lg"
              variant="bordered"
              className="font-bold"
              startContent={<LuImage className="text-lg" />}
              isDisabled={busy !== null}
              onPress={() => setHeaderModalOpen(true)}
            >
              X ヘッダー画像を作る
            </Button>

            <KizunaHeaderShareModal
              isOpen={headerModalOpen}
              onClose={() => setHeaderModalOpen(false)}
              sprites={spritesOf(selectedDeck!)}
              deckName={selectedDeck!.name}
              score={estimate!.score}
              tierName={tier.name}
              tierMessage={tier.message}
            />
          </div>
        )}
      </div>

      {/* キャプチャ用の画面外DOM */}
      {hasResult && tier && (
        <div
          className="pointer-events-none fixed left-[-10000px] top-0"
          aria-hidden="true"
        >
          <div ref={shareCardRef} style={{ width: captureWidth }}>
            <KizunaShareCard
              sprites={spritesOf(selectedDeck!)}
              deckName={selectedDeck!.name}
              score={estimate!.score}
              tierName={tier.name}
              tierMessage={tier.message}
            />
          </div>

          {/* 2枚目：内訳カード。トグルOFFでも描画しておく（ONに切り替えた瞬間に撮れるように） */}
          <div ref={breakdownCardRef} style={{ width: captureWidth }}>
            <KizunaBreakdownCard
              deckName={selectedDeck!.name}
              score={estimate!.score}
              tierName={tier.name}
              metrics={estimate!.metrics}
            />
          </div>
        </div>
      )}
    </div>
  );
}
