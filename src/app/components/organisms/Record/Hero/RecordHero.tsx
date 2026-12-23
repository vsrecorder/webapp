"use client";

import { useEffect, useState } from "react";
import { SetStateAction, Dispatch } from "react";

import { useSeededResource } from "@app/hooks/useSeededResource";

import { Card, Image, Link, Chip, Skeleton, useDisclosure } from "@heroui/react";

import {
  LuClock,
  LuLayers,
  LuMapPin,
  LuPencilLine,
  LuRotateCw,
  LuScrollText,
  LuSwords,
  LuTriangleAlert,
} from "react-icons/lu";

import FetchErrorBox from "@app/components/molecules/FetchErrorBox";
import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";
import RecordStatPanel from "@app/components/organisms/Record/Hero/RecordStatPanel";
import RecordStatPanelSkeleton from "@app/components/organisms/Record/Hero/RecordStatPanelSkeleton";
import {
  HERO_INFO_COL_CLASS,
  heroColRowStyle,
} from "@app/components/organisms/Record/Hero/heroColumns";
import IgnoreStatsBanner from "@app/components/organisms/Record/IgnoreStatsBanner";
import TonamelEventBg from "@app/components/organisms/Record/Hero/TonamelEventBg";
import RecordHeroSkeleton, {
  SectionLabelSkeleton,
} from "@app/components/organisms/Record/Hero/RecordHeroSkeleton";
import EditTCGMeisterURLModal from "@app/components/organisms/Record/Modal/EditTCGMeisterURLModal";
import UpdateUsedDeckModal from "@app/components/organisms/Deck/Modal/UpdateUsedDeckModal";
import {
  getEventIconUrl,
  getEventVenueLabel,
  getEventAccentColor,
  cleanOfficialEventTitle,
  shouldShowEnvironmentChip,
} from "@app/components/organisms/Record/officialEventHelpers";

import TagChips from "@app/components/molecules/TagChips";
import RecordMetaRows, {
  type RecordMetaRow,
} from "@app/components/organisms/Record/RecordMetaRows";

import { recordMatchCountHint, rememberRecordDeck } from "@app/utils/recordSkeletonHint";
import { tagTextColor } from "@app/utils/tagColor";
import { isParenNoteLine, keepNamesUnbroken, splitTitleLines } from "@app/utils/titleBreak";

import { MatchStats } from "@app/utils/matchStats";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { getDeckSpriteBySlot, resolveVersionSprites } from "@app/utils/deckSprite";
import { useDeckCodes } from "@app/hooks/useDeckCodes";

import { RecordGetByIdResponseType } from "@app/types/record";
import { OfficialEventGetByIdResponseType } from "@app/types/official_event";
import { TonamelEventGetByIdResponseType } from "@app/types/tonamel_event";
import { UnofficialEventGetByIdResponseType } from "@app/types/unofficial_event";
import { DeckGetByIdResponseType } from "@app/types/deck";
import { TagType } from "@app/types/tag";
import { REGULATION_ID_STANDARD, regulationDisplay } from "@app/types/regulation";

import { safeExternalUrl } from "@app/utils/url";
import { formatJSTDateWithWeekday, formatJSTTime, isZeroDate, nonZeroDate } from "@app/utils/date";

async function fetchOfficialEvent(id: number): Promise<OfficialEventGetByIdResponseType> {
  const res = await fetch(`/api/official_events/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

async function fetchTonamelEvent(id: string): Promise<TonamelEventGetByIdResponseType> {
  const res = await fetch(`/api/tonamel_events/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

async function fetchUnofficialEvent(
  id: string,
): Promise<UnofficialEventGetByIdResponseType> {
  const res = await fetch(`/api/unofficial_events/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

async function fetchDeck(id: string): Promise<DeckGetByIdResponseType> {
  const res = await fetch(`/api/decks/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

// 開催日文字列を「YYYY年M月D日(曜)」へ整形する
function formatEventDate(dateStr: string): string {
  return formatJSTDateWithWeekday(dateStr);
}

// 開始時刻を「HH:MM」へ整形する。未設定(ゼロ値)・不正値のときは空文字を返し、
// 呼び出し側でその行ごと落とせるようにする。
function formatEventTime(value: Date | string | undefined | null): string {
  if (!value) return "";

  // APIは未設定の日時にゼロ値(0001-01-01)を返す。formatJSTTime がゼロ値も不正値も空文字にする
  return formatJSTTime(value);
}

// イベント名にスペースや空白(半角/全角スペース・タブ等)が含まれる場合、
// その位置で改行して表示する。空白の連なりは1つの区切りとして扱う。
// 「30th CELEBRATION」のような名前は1行にまとめる(\s は NBSP にも一致するので区切りから除く)。
// 行の中では普通の空白へ戻す。NBSP のままだと、1行に入らない狭い画面(幅320px)で
// wrap-break-word が「CELEBRATIO / N」と語の途中で切ってしまう。普通の空白ならそこで折り返す
// 【】で囲まれた注記の後ろも、空白が無くても改行する(「【26/9】 / ジムバトル」)
// 末尾の（）書きの前でも改行する(「トレカアライブ決勝大会 / （ポケモンカード）」)。
// （）書きの中は空白で分けない(「（30th CELEBRATION　BOX争奪戦）」を 1 行に保つ)
function renderEventTitle(title: string): React.ReactNode {
  const segments = splitTitleLines(title)
    .flatMap((line) =>
      isParenNoteLine(line) ? [line] : keepNamesUnbroken(line).split(/[^\S\u00A0]+/),
    )
    .filter((s) => s.length > 0);
  if (segments.length <= 1) return title;
  return segments.map((seg, i) => (
    <span key={i} className="block">
      {seg.replaceAll("\u00A0", " ")}
    </span>
  ));
}

// 左サイドバーのアクセントクラス → 背景グラデ左下グロー用のRGB。
// 左バーの色(bg-*)と戦績カードのグラデーションを同色にするための対応表。
const ACCENT_RGB: Record<string, string> = {
  "bg-yellow-400": "250, 204, 21",
  "bg-purple-500": "168, 85, 247",
  "bg-blue-300": "147, 197, 253",
  "bg-green-500": "34, 197, 94",
  "bg-teal-500": "20, 184, 166",
  "bg-slate-400": "148, 163, 184",
  "bg-pink-400": "244, 114, 182",
  "bg-orange-500": "249, 115, 22",
  "bg-default-400": "161, 161, 170",
  "bg-default-300": "212, 212, 216",
};

// 補足行の上限。これを超えるとイベントパネルが戦績パネルより明らかに高くなり、
// 上段が「対になった2枚」に見えなくなる(390px 幅で戦績パネルは約172px)。
const HERO_META_MAX = 4;

// ヒーロー内で共有する見た目の骨格。差分のみ props で受け取る。
type ShellProps = {
  iconNode: React.ReactNode;
  iconBoxClassName: string;
  title: string;
  // 指定した場合、アイコンとイベント名を外部リンクにする(Tonamel記録などで使用)
  titleHref?: string;
  // 指定した場合、アイコンとイベント名タップでこのハンドラを呼ぶ(TCGマイスターURL編集など)。
  // titleHref と同時指定時は titleHref を優先する。
  onTitleClick?: () => void;
  date: string;
  chips: React.ReactNode;
  // イベントの事実(会場・開始時刻・リーグ・対戦環境など)。優先度の高い順に渡すと、
  // 上から HERO_META_MAX 行までを補足行として並べる。
  meta?: RecordMetaRow[];
  // 記録に付与されたタグ。大会順位(優勝・ベスト4 など)はパネル右上のメダルバッジへ、
  // それ以外はチップ行へ振り分ける。
  tags?: TagType[];
  action?: React.ReactNode;
  stats: MatchStats;
  // 対戦一覧をまだ取得中か。stats は対戦一覧から集計するため、取得中は total が 0 で
  // 「対戦0件の記録」と見分けが付かない。取得中は戦績パネルの骨格を置き、
  // 0件と確定してから中身がグレーの実体パネルへ差し替える。
  loadingStats?: boolean;
  // 対戦一覧の取得に失敗したか。戦績パネルの数字を「-」にして 0勝0敗 と読ませない
  statsError?: boolean;
  // 戦績パネルの裏面(貢献度)を表示するか / その切り替え
  showSynergy?: boolean;
  onToggleSynergy?: () => void;
  ignoreStatsFlg: boolean;
  // 使用デッキ(登録済みの場合のみ)。上段2カラムの下に全幅の帯として表示する
  deckSlot?: React.ReactNode;
  // 対戦結果(対戦一覧)。ヒーロー最下段に表示する。
  // かつての「勝敗の推移」の位置を、より情報量のある対戦結果へ置き換える。
  matchesSlot?: React.ReactNode;
  // 記録一覧カードの左サイドバーと同じ、種別ごとのアクセント色(bg-*)
  accentColorClass: string;
  // イベント情報パネルの背景に敷くレイヤー(Tonamelイベント画像など)。任意
  infoBg?: React.ReactNode;
};

function HeroShell({
  iconNode,
  iconBoxClassName,
  title,
  titleHref,
  onTitleClick,
  date,
  chips,
  meta,
  tags,
  action,
  stats,
  loadingStats,
  statsError,
  showSynergy,
  onToggleSynergy,
  ignoreStatsFlg,
  deckSlot,
  matchesSlot,
  accentColorClass,
  infoBg,
}: ShellProps) {
  // 補足行は上限まで。行の取捨は組み立て側の優先順に委ね、ここでは切るだけにする。
  const metaRows = (meta ?? []).slice(0, HERO_META_MAX);

  /*
   * 大会順位のタグはメダルバッジとしてパネル右上へ引き上げる。
   * 「優勝」はその記録でいちばん誇らしい情報なのに、チップ行では「調整中」のような
   * 自分用ラベルと同じ見た目で並んでしまい埋もれていた。
   *
   * 記録に付くプリセットタグは大会順位だけなので preset_flg で判別できる
   * (もう一つのプリセット群 ACE SPEC はデッキ・デッキコード・対戦結果に付くもので、
   *  記録の TagSelector は presetCategory="placement" しか出さない)。
   * 順位は TagSelector 側で排他選択にしてあるので通常は1つだが、それ以前に付けた
   * 記録は複数持ちうる。その場合はバッジを1つに絞り、残りはチップ行へ回す。
   */
  const placementTag = (tags ?? []).find((tag) => tag.preset_flg);
  const chipTags = (tags ?? []).filter((tag) => tag !== placementTag);

  // 背景グラデ左下のグローを左サイドバーと同色にする。対応表に無い場合は
  // CSS側の従来色(青)へフォールバックさせるため変数を指定しない。
  const accentRgb = ACCENT_RGB[accentColorClass];
  const heroStyle = accentRgb
    ? ({ "--hero-accent-rgb": accentRgb } as React.CSSProperties)
    : undefined;

  return (
    <div className="flex w-full flex-col gap-3">
      {/* 集計対象外の記録は、戦績カードとは切り離した独立カードとしてその上部に表示する。
          シェア画像には含めない(data-capture-hide で除外) */}
      {ignoreStatsFlg && (
        <div data-capture-hide="true">
          <IgnoreStatsBanner />
        </div>
      )}

      <Card
        shadow="sm"
        style={heroStyle}
        className="record-hero-bg relative w-full overflow-hidden"
      >
        {/* 種別ごとのアクセント(記録一覧カードと同じ配色)をカード上部の枠線としてのみ表示。
            色は heroStyle で設定済みの --hero-accent-rgb を使い、対応表に無い場合は
            従来色(青)へフォールバックする。カードの角丸に合わせるため rounded-[inherit] を指定。 */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] border-t-[3px]"
          style={{ borderTopColor: `rgb(${accentRgb ?? "59, 130, 246"})` }}
        />

        <div className="px-3 py-3">
          {/* 上段は左右2カラム。左カラムはイベント情報、右カラムは戦績パネル。
            items-stretch で両カラムの高さを揃え、低い方が引き伸ばされることで
            左右のバランスが取れる。
            幅比と間隔は heroColumns.ts で一元管理する(比率の変更もそこだけでよい)。 */}
          <div className="flex items-stretch" style={heroColRowStyle}>
            {/* 左：イベント情報。右の戦績パネルと同じ枠線・角丸・面にして、上段を
              「左＝イベント / 右＝戦績」の対になった2枚として読ませる。
              グローは戦績パネル(右上・勝率色)と対称になるよう左上からアクセント色を差す。 */}
            <div
              className={`${HERO_INFO_COL_CLASS} relative flex flex-col overflow-hidden rounded-2xl border border-divider bg-content1/60 px-2 py-2.5`}
            >
              {/* イベント画像の背景レイヤー(Tonamel)。グローより下に敷く */}
              {infoBg}

              {/* アクセントのグロー(パネル背景)。中身は relative なラッパーで前面に置く */}
              <span
                aria-hidden
                className="record-event-glow pointer-events-none absolute inset-0"
              />

              {/* 大会順位のメダルバッジ。パネルの角に貼り付いたリボンとして見せる。
                色はタグ自身が持つ配色(シティリーグ入賞バッジと揃えてサーバ側で決めている)を使い、
                万一色を持たないプリセットが来ても既定色で成立させる。 */}
              {placementTag && (
                <span
                  // 幅の上限はパネルの 45%。バッジは絶対配置で日付を押しのけないため、
                  // 上限が無いと長い順位名(「予選抜けベスト16」など)が 320px 端末で
                  // 日付に重なる。45% なら実在する順位名(最長「ベスト16」)は truncate されない。
                  //
                  // top-0/right-0 で枠線の内側にちょうど合わせると、左カラムの幅が端数になる
                  // 端末(幅は calc の残りなので大半がそう)で丸めがずれ、バッジと枠線のあいだに
                  // 1px の隙間が出る。1px はみ出させてパネルの overflow-hidden に切らせれば、
                  // 切り口は枠線の内側と同じ位置に揃う。右上の角もその切り抜き(枠線の内側の
                  // 角丸)が作るので、バッジ自身には rounded-tr を付けない。
                  className={`absolute -top-px -right-px z-10 flex max-w-[45%] items-center rounded-bl-xl px-2.5 py-1.5 text-[0.8125rem] leading-none font-bold ${
                    placementTag.color ? "" : "bg-default-200 text-default-700"
                  }`}
                  style={
                    placementTag.color
                      ? {
                          backgroundColor: placementTag.color,
                          color: tagTextColor(
                            placementTag.color,
                            placementTag.text_color,
                          ),
                        }
                      : undefined
                  }
                >
                  <span className="truncate">{placementTag.name}</span>
                </span>
              )}

              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[0.6875rem] font-medium text-default-400">
                  {date}
                </span>
                {action}
              </div>

              {/* 使用デッキを全幅の区画へ移したぶん、左カラムは戦績パネルより低くなりやすい。
                日付はパネル上端に揃えたまま、イベント名とチップの塊だけを残りの高さの
                中央へ置き、勝率リングとの視覚的な釣り合いを取る(my-auto)。
                左カラムの方が高いときは余白が無いので、この指定は効かない。 */}
              <div className="relative my-auto">
                {(() => {
                  // アイコン＋イベント名の中身は共通。リンク/タップ/静的で外側だけ切り替える
                  const iconTitle = (
                    <>
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-inset ring-black/5 ${iconBoxClassName}`}
                      >
                        {iconNode}
                      </div>
                      {/* イベント名。1行に入る文字数を1文字増やすため、パネルの左右余白(10→8px)・
                        アイコン(45→40px)・アイコンとの間隔(10→8px)を詰めて 11px ぶん幅を稼いでいる。
                        2行までならアイコンが行の高さを決めるので、パネルの寸法は変わらない */}
                      <h3 className="min-w-0 text-[0.9375rem] leading-tight font-bold wrap-break-word">
                        {renderEventTitle(title)}
                      </h3>
                    </>
                  );
                  const rowClass =
                    "mt-1 flex items-center gap-2 transition-opacity hover:opacity-80";

                  if (titleHref) {
                    return (
                      <Link
                        isExternal
                        href={titleHref}
                        color="foreground"
                        className={rowClass}
                      >
                        {iconTitle}
                      </Link>
                    );
                  }
                  if (onTitleClick) {
                    return (
                      <button
                        type="button"
                        onClick={onTitleClick}
                        className={`${rowClass} w-full text-left`}
                      >
                        {iconTitle}
                      </button>
                    );
                  }
                  return <div className="mt-1 flex items-center gap-2">{iconTitle}</div>;
                })()}

                {/* イベントの事実(会場・時刻・対戦環境)。記録一覧のカードと同じ部品を使う */}
                <RecordMetaRows rows={metaRows} className="mt-2 empty:hidden" />

                {/* チップ行はラベル(イベント種別・自分用のタグ)だけにする。事実は上の補足行、
                  大会順位は右上のメダルバッジが持つ。
                  どちらも無ければ行ごと消えて mt-2 の余白も残らない(empty:hidden)。 */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                  {chips}
                  <TagChips tags={chipTags} />
                </div>
              </div>
            </div>

            {/* 右：戦績パネル。対戦一覧の取得中は骨格を置いて枠を先に確保する
              (取得できてから描くと、その間だけイベント欄が全幅になり、
              届いた瞬間にパネルが割り込んでカードが組み替わる)。
              対戦0件と確定した記録でもパネルは出す。消すとその記録だけ上段が1カラムになり、
              対戦を1件追加した瞬間に同じ組み替えが起きる(中身はグレーの「-」になる)。 */}
            {loadingStats ? (
              <RecordStatPanelSkeleton />
            ) : (
              <RecordStatPanel
                stats={stats}
                error={statsError}
                showSynergy={showSynergy}
                onToggleSynergy={onToggleSynergy}
              />
            )}
          </div>

          {/* 使用デッキ(登録済みの場合のみ)。かつては左カラムの最下部に置いていたが、
            左カラムは戦績パネルのぶん狭く、デッキ名がほぼ必ず省略されていた。
            対戦結果と同じ全幅の区画として独立させ、カード幅いっぱいを名前に使わせる。 */}
          {deckSlot && (
            <div className="mt-3.5 w-full border-t border-divider pt-3">{deckSlot}</div>
          )}

          {/* 対戦結果(親から受け取る)。かつて「勝敗の推移」があった位置に配置する */}
          {matchesSlot && (
            <div className="mt-3.5 flex w-full flex-col gap-1.5 border-t border-divider pt-3">
              <span className="text-[0.5625rem] font-bold tracking-wide text-default-400">
                対戦結果
              </span>
              {/* 戦績カードのグラデーションと各行の勝敗グラデーションが干渉して
                見づらくなるのを防ぐため、対戦結果は不透明なサーフェスの
                パネルに収めて視覚的に分離する */}
              <div className="overflow-hidden rounded-xl border border-divider bg-content1">
                {matchesSlot}
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

// 種別ごとのイベント情報。鍵(「種別:id」)に応じてどれか1つが入る
type EventData = {
  official?: OfficialEventGetByIdResponseType;
  tonamel?: TonamelEventGetByIdResponseType;
  unofficial?: UnofficialEventGetByIdResponseType;
};

// 鍵「種別:id」からイベント情報を取る
async function fetchEventByKey(key: string): Promise<EventData> {
  const separator = key.indexOf(":");
  const kind = key.slice(0, separator);
  const id = key.slice(separator + 1);

  if (kind === "official") {
    const data = await fetchOfficialEvent(Number(id));
    data.title = cleanOfficialEventTitle(data.title);
    return { official: data };
  }
  if (kind === "tonamel") {
    return { tonamel: await fetchTonamelEvent(id) };
  }
  return { unofficial: await fetchUnofficialEvent(id) };
}

type Props = {
  record: RecordGetByIdResponseType;
  setRecord: Dispatch<SetStateAction<RecordGetByIdResponseType | null>>;
  // 対戦一覧から集計した戦績(親で管理し、対戦の追加・更新・削除に即追従させる)
  stats: MatchStats;
  // 対戦一覧をまだ取得中か。戦績パネルの出現でカードが組み替わるのを防ぐために使う。
  // シェア画像のキャプチャ用インスタンスでは渡さない(骨格を撮ってしまうため)。
  loadingStats?: boolean;
  // 対戦一覧の取得に失敗したか。stats は対戦一覧から集計するため、失敗すると 0勝0敗 になり
  // 対戦0件の記録と見分けが付かない。戦績パネルの数字を「-」にして数字が無いことを示す。
  statsError?: boolean;
  // 戦績パネルの裏面(貢献度)を表示するか。表示状態は親で管理する。
  // シェア画像は別インスタンスの RecordHero を画面外に描画して撮るため、
  // 状態を親で持たないと画面と同じ面を撮れない。
  showSynergy?: boolean;
  // 戦績パネルのタップで裏表を切り替える。未指定ならパネルはタップできない
  // (シェア画像のキャプチャ用インスタンスでは渡さない)。
  onToggleSynergy?: () => void;
  // 公式イベントで TCGマイスターURL の編集ボタンを表示するか(詳細ページのみ true)
  enableEditTCGMeisterURL?: boolean;
  // 使用デッキ行のタップで使用デッキ編集モーダルを開けるようにするか(詳細ページのみ true)
  enableEditUsedDeck?: boolean;
  // 対戦結果を編集できる画面か(詳細ページのみ true)。実体の対戦結果は matchesSlot として
  // 親から渡ってくるのでここでは使わず、ローディング中の骨格の形を実体へ寄せるためだけに使う。
  enableEditMatches?: boolean;
  // 対戦結果(対戦一覧)。ヒーロー最下段に融合して表示する。
  // 記録詳細ページ・記録情報モーダルから <Matches> を渡す。
  matchesSlot?: React.ReactNode;
  // イベント・使用デッキの取得が完了して実データを描画できる状態かを通知する。
  // シェア画像のキャプチャで、スケルトン状態のまま撮影されるのを防ぐために使う。
  onReadyChange?: (ready: boolean) => void;
  // 使用デッキの区画を描画しない(シェア画像で「使用デッキを表示する」オプションOFF時に使う)。
  // 見出しごと消えるため、画像には使用デッキが「あったこと」自体が残らない。
  hideDeck?: boolean;
  // 公式イベントの会場(店舗名)チップを描画しない
  // (シェア画像で「会場を表示する」オプションOFF時に使う)。
  hideVenue?: boolean;
  // 値が変わるとイベント情報を取り直す。自由形式イベントの編集は参照先IDが
  // 変わらないため、record の変化だけでは新しいイベント名を取得できない。
  eventRefreshKey?: number;
  // true の間はデータが揃っていてもスケルトンを出し続ける。
  // モーダルの入場アニメーション中に実データへの差し替え(大きなコミット)が走ると
  // シートの動きが止まるため、着地までの間これを立てて差し替えを遅延させる。
  holdSkeleton?: boolean;
};

/*
 * 記録詳細ページ・記録情報モーダルの最上部に置くヒーロー。
 * イベント情報(公式/Tonamel/自由形式)と、対戦から集計した勝率リング・勝敗・
 * 勝敗の推移を1つのカードへ融合する。集計対象外の記録は最上部にバナーを表示する。
 * 戦績(stats)は親から受け取り、対戦一覧の変更に追従させる。
 */
export default function RecordHero({
  record,
  setRecord,
  stats,
  loadingStats = false,
  statsError = false,
  showSynergy = false,
  onToggleSynergy,
  enableEditTCGMeisterURL = false,
  enableEditUsedDeck = false,
  enableEditMatches = false,
  matchesSlot,
  onReadyChange,
  hideDeck = false,
  hideVenue = false,
  eventRefreshKey = 0,
  holdSkeleton = false,
}: Props) {
  const isOfficial = record.official_event_id !== 0;
  const isTonamel = record.tonamel_event_id !== "";
  const isUnofficial = record.unofficial_event_id !== "";

  // イベント情報を種別に応じて取得する。鍵は「種別:id」で、参照先が変わると取り直す。
  // eventRefreshKey は同じ参照先のまま取り直すためのトリガー(自由形式イベントの編集)。
  // 失敗時は retry(FetchError のリロード)で取り直す
  const eventKey = isOfficial
    ? `official:${record.official_event_id}`
    : isTonamel
      ? `tonamel:${record.tonamel_event_id}`
      : isUnofficial
        ? `unofficial:${record.unofficial_event_id}`
        : null;
  const {
    data: eventData,
    loading: loadingEvent,
    error,
    retry: loadEvent,
  } = useSeededResource(eventKey, fetchEventByKey, undefined, { refreshKey: eventRefreshKey });
  const officialEvent = eventData?.official ?? null;
  const tonamelEvent = eventData?.tonamel ?? null;
  const unofficialEvent = eventData?.unofficial ?? null;

  // 使用デッキ(登録済みの記録のみ。ヒーロー下段に名前とスプライトを表示)。
  // デッキ変更時に古いデッキが一瞬残らないよう、取得完了までデッキ行をローディング表示にする
  const {
    data: fetchedDeck,
    loading: loadingDeck,
    error: deckError,
    retry: retryDeck,
  } = useSeededResource(record.deck_id, fetchDeck);
  const deck = record.deck_id ? fetchedDeck : null;

  /*
   * 使用バージョン。バージョンにスプライトの設定があれば、デッキのスプライトより優先して出す。
   *
   * デッキの全バージョンを SWR(useDeckCodes)で引き、その中から記録のバージョンを探す。
   * 記録詳細では下の「デッキ情報」(UsedDeckCard)が同じ鍵で引いているので往復は増えず、
   * バージョン履歴でスプライトを変えたとき(useRevalidateDeckCodes)にもここへ反映される。
   * バージョンが紐付いていない記録や、使用デッキを描かないとき(hideDeck)は引かない。
   */
  const usesVersionSprites = !hideDeck && !!record.deck_id && !!record.deck_code_id;
  const {
    deckcodes,
    isLoading: loadingDeckCodes,
    error: deckCodesError,
  } = useDeckCodes(usesVersionSprites ? record.deck_id : null);
  const usedDeckCode = usesVersionSprites
    ? deckcodes?.find((deckcode) => deckcode.id === record.deck_code_id)
    : undefined;
  // 取得が決着したか。失敗も「決着」として扱い、デッキのスプライトで描く
  // (スプライトがデッキのものに落ちるだけなので、行ごと失敗表示にはしない)
  const versionSettled = !usesVersionSprites || !!deckcodes || !!deckCodesError || !loadingDeckCodes;
  const deckSprites = resolveVersionSprites(deck?.pokemon_sprites, usedDeckCode?.pokemon_sprites);

  const {
    isOpen: isOpenForTCGMeisterURLModal,
    onOpen: onOpenForTCGMeisterURLModal,
    onOpenChange: onOpenChangeForTCGMeisterURLModal,
  } = useDisclosure();

  const {
    isOpen: isOpenForUsedDeckModal,
    onOpen: onOpenForUsedDeckModal,
    onOpenChange: onOpenChangeForUsedDeckModal,
  } = useDisclosure();

  // 骨格の対戦の行数。骨格を出しているあいだに対戦が届いても行数を変えないよう、最初の値で固定する
  const [matchCountHint] = useState(() => recordMatchCountHint(record.id));

  // 記録詳細の骨格が「デッキ情報」の区画を出すかどうかの手がかりにする
  useEffect(() => {
    rememberRecordDeck(record.id, record.deck_id);
  }, [record.id, record.deck_id]);

  // イベント・使用デッキの取得が完了したら親へ通知する(シェア画像のスケルトン撮影防止)。
  // 使用デッキは未登録なら取得不要。登録済みは現在の deck_id と一致するまで待つ。
  useEffect(() => {
    if (!onReadyChange) return;
    // 使用デッキを描画しない場合はデッキの取得完了を待つ必要はない。
    // 失敗も「決着した」として扱う。待ち続けても取得は再開しないので、待たせると
    // シェア画像が生成されないまま止まる(デッキ行は失敗表示のまま写る)。
    const deckReady =
      hideDeck ||
      !record.deck_id ||
      deckError ||
      // バージョンのスプライトが決まる前に撮ると、シェア画像にデッキのスプライトが写ってしまう
      (!loadingDeck && deck?.id === record.deck_id && versionSettled);
    onReadyChange(!loadingEvent && !error && deckReady);
  }, [
    onReadyChange,
    loadingEvent,
    error,
    loadingDeck,
    deckError,
    deck,
    record.deck_id,
    hideDeck,
    versionSettled,
  ]);

  if (error) {
    // 骨格・実体と同じ高さで出す。ヒーローが縮むと下のカードが一気にせり上がる
    return (
      <FetchErrorBox
        sizer={
          <RecordHeroSkeleton
            metaRows={isOfficial ? 3 : 0}
            matchesEditable={enableEditMatches}
            hasDeck={!!record.deck_id}
            matchCount={matchCountHint}
          />
        }
        onRetry={loadEvent}
      />
    );
  }

  if (loadingEvent || holdSkeleton) {
    // 補足行はイベント側のデータから作るため、公式イベントだけ本数がある。
    // 参照先IDは取得前から分かるので、骨格の行数を実体に寄せておく。
    return (
      <RecordHeroSkeleton
        metaRows={isOfficial ? 3 : 0}
        matchesEditable={enableEditMatches}
        hasDeck={!!record.deck_id}
        matchCount={matchCountHint}
      />
    );
  }

  // 使用デッキの中身を収める不透明パネル。対戦結果と同じ枠線・角丸・面にして、
  // カード背景のグラデーションから切り離す。
  const deckPanelClass =
    "flex w-full items-center gap-2.5 rounded-xl border border-divider bg-content1 px-2.5 py-2";

  // 使用デッキ行(各イベント種別で共通)。対戦結果と同じ「見出し＋不透明パネル」の
  // 区画としてカード全幅に置く。左カラム内に畳んでいた頃はデッキ名の実効幅が
  // 150px 程度しかなく、10文字前後でほぼ必ず省略されていた。
  // 名前は2行まで折り返す(それでも収まらない極端な長さだけ省略)。
  // 行全体がタップで編集モーダルを開ける(右端の鉛筆はその見た目上の手がかり)。
  const deckRowInner = deck ? (
    <>
      {/* 見出しは日付・対戦結果と統一感を出すため左上に配置する */}
      <span className="text-[0.5625rem] font-bold tracking-wide text-default-400">
        使用デッキ
      </span>
      <div className={deckPanelClass}>
        {/* スプライト(2枚は隣接) */}
        <div className="flex shrink-0 items-center">
          <PokemonSprite
            id={getDeckSpriteBySlot(deckSprites, 1)?.id}
            size={44}
          />
          <PokemonSprite
            id={getDeckSpriteBySlot(deckSprites, 2)?.id}
            size={44}
          />
        </div>
        {/* デッキ名 */}
        <span className="line-clamp-2 min-w-0 flex-1 text-sm font-bold leading-snug wrap-break-word">
          {deck.name}
        </span>
        {enableEditUsedDeck && (
          <LuPencilLine className="h-3.5 w-3.5 shrink-0 text-default-400" />
        )}
      </div>
    </>
  ) : null;

  /*
   * 使用デッキが未登録のときの行。見出しとパネルの枠だけを登録済みと同じ寸法で置く。
   * 区画ごと消すと、ローディングの骨格(使用デッキを必ず出す)より実体が 108.5px 低くなり、
   * 実データへの差し替えでカードが縮む。中身はスプライトの代わりに枠、名前の代わりに
   * 「未登録」にする。高さを決めるのは登録済みと同じ 44px のスプライト枠。
   */
  const deckEmptyRowInner = (
    <>
      <span className="text-[0.5625rem] font-bold tracking-wide text-default-400">
        使用デッキ
      </span>
      <div className={deckPanelClass}>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-default-300">
          <LuLayers className="h-5 w-5 text-default-300" />
        </div>
        <span className="min-w-0 flex-1 text-sm font-bold text-default-400">未登録</span>
        {enableEditUsedDeck && (
          <LuPencilLine className="h-3.5 w-3.5 shrink-0 text-default-400" />
        )}
      </div>
    </>
  );

  /*
   * 使用デッキの取得に失敗したときの行。未登録の行と同じ枠で文言だけを変え、
   * タップでその場で取り直せるようにする(右端の矢印がその手がかり)。
   */
  const deckErrorRowInner = (
    <>
      <span className="text-[0.5625rem] font-bold tracking-wide text-default-400">
        使用デッキ
      </span>
      <div className={deckPanelClass}>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-default-300">
          <LuTriangleAlert className="h-5 w-5 text-default-300" />
        </div>
        <span className="min-w-0 flex-1 text-sm font-bold text-default-400">
          読み込めませんでした
        </span>
        <LuRotateCw className="h-3.5 w-3.5 shrink-0 text-default-400" />
      </div>
    </>
  );

  const deckRowClass = "flex w-full flex-col gap-1.5";

  /*
   * 取得中、または保持しているデッキが record の現在の deck_id と一致しない
   * (＝変更直後でまだ新しいデッキを取得できていない)場合はローディング表示にする。
   *
   * 失敗したときは除く。deck が null のままなので「一致しない」が永久に成り立ち、
   * ローディングの行が消えずに残り続ける(取得は止まっているので待っても変わらない)。
   * 代わりに下の失敗行を出して、その場で取り直せるようにする。
   */
  const isDeckFailed = !!record.deck_id && !loadingDeck && deckError;
  // バージョンのスプライトが決まるまでもローディングにする。先にデッキのスプライトを出すと、
  // バージョンに設定がある記録で「デッキのスプライト → バージョンのスプライト」と絵が入れ替わる
  const isDeckLoading =
    !!record.deck_id &&
    !deckError &&
    (loadingDeck || deck?.id !== record.deck_id || !versionSettled);

  // 使用デッキ取得中のローディング行(実表示と同じ骨格でガタつきを抑える)
  const deckLoadingRow = (
    <div className={deckRowClass}>
      {/* 見出しは実体と同じ行の高さ(13.5px)にする。h-2.5 のバーだけだと 3.5px 低くなる */}
      <SectionLabelSkeleton text="使用デッキ" />
      <div className={deckPanelClass}>
        <DeckSpritesSkeleton size={44} />
        <div className="min-w-0 flex-1">
          <Skeleton className="h-4 w-32 max-w-full rounded-md" />
        </div>
      </div>
    </div>
  );

  // 「使用デッキを表示する」OFF時は区画ごと描画しない。かつては同じ場所に
  // 「非公開」の行を出していたが、シェア画像では伏せたこと自体を写したくないため、
  // 見出しごと消して他の区画が詰まるようにする。
  // シェア画像は未登録の記録でも hideDeck を立てて渡してくるので、画像に「未登録」は写らない。
  const deckNode = hideDeck ? null : (
    <>
      {enableEditUsedDeck && (
        <UpdateUsedDeckModal
          record={record}
          setRecord={setRecord}
          isOpen={isOpenForUsedDeckModal}
          onOpenChange={onOpenChangeForUsedDeckModal}
        />
      )}
      {isDeckLoading ? (
        deckLoadingRow
      ) : isDeckFailed ? (
        <button
          type="button"
          onClick={retryDeck}
          className={`${deckRowClass} text-left transition-opacity hover:opacity-80`}
        >
          {deckErrorRowInner}
        </button>
      ) : enableEditUsedDeck ? (
        // 未登録の行もタップで登録モーダルを開ける(右端の鉛筆がその手がかり)
        <button
          type="button"
          onClick={onOpenForUsedDeckModal}
          className={`${deckRowClass} text-left transition-opacity hover:opacity-80`}
        >
          {deck ? deckRowInner : deckEmptyRowInner}
        </button>
      ) : (
        <div className={deckRowClass}>{deck ? deckRowInner : deckEmptyRowInner}</div>
      )}
    </>
  );

  // 記録側のレギュレーション。大半の記録がスタンダードで、毎回出しても情報にならないため、
  // それ以外(エクストラ・殿堂・その他)のときだけ行にする。
  const regulationRow: RecordMetaRow | null =
    record.regulation_id && record.regulation_id !== REGULATION_ID_STANDARD
      ? {
          icon: <LuScrollText className="h-3 w-3" />,
          text: regulationDisplay(record.regulation_id).name,
        }
      : null;

  // ---- 公式イベント ----
  if (isOfficial && officialEvent) {
    const dateStr =
      !isZeroDate(record.event_date)
        ? record.event_date
        : record.created_at.toString();
    const venue = hideVenue ? "" : getEventVenueLabel(officialEvent);

    // 補足行の候補を優先度順に積む。上限(HERO_META_MAX)は HeroShell 側で切るので、
    // ここでは「値があるものを優先度順に並べる」ことだけを考えればよい。
    // 会場を伏せる(シェア画像)ときは1行目が落ち、後ろの行が繰り上がる。
    const startLabel = formatEventTime(officialEvent.started_at);
    const capacityLabel =
      officialEvent.capacity > 0 ? `定員 ${officialEvent.capacity}人` : "";
    // 開始時刻は「10:00 〜」の形にする(終了時刻は出さない)。
    // 会場を伏せるとき(シェア画像で「会場を表示する」OFF)はこの行も出さない。
    // 開催日・開始時刻・定員が揃うと、公式イベントの一覧から会場を絞り込めてしまい、
    // 店舗名を伏せた意味が無くなるため。
    const scheduleText = hideVenue
      ? ""
      : [startLabel && `${startLabel} 〜`, capacityLabel].filter(Boolean).join(" ・ ");

    const officialMeta: RecordMetaRow[] = [
      venue ? { icon: <LuMapPin className="h-3 w-3" />, text: venue } : null,
      scheduleText ? { icon: <LuClock className="h-3 w-3" />, text: scheduleText } : null,
      officialEvent.environment_title && shouldShowEnvironmentChip(officialEvent)
        ? {
            icon: <LuSwords className="h-3 w-3" />,
            text: `『${officialEvent.environment_title}』`,
          }
        : null,
      regulationRow,
    ].filter((row): row is RecordMetaRow => row !== null);

    return (
      <>
        <EditTCGMeisterURLModal
          record={record}
          setRecord={setRecord}
          isOpen={isOpenForTCGMeisterURLModal && enableEditTCGMeisterURL}
          onOpenChange={onOpenChangeForTCGMeisterURLModal}
        />
        <HeroShell
          accentColorClass={getEventAccentColor(officialEvent)}
          iconBoxClassName="bg-default-50"
          iconNode={
            <Image
              alt={officialEvent.title}
              src={getEventIconUrl(officialEvent)}
              radius="none"
              className="h-9 w-9 object-contain"
            />
          }
          title={officialEvent.title}
          // 編集可能な詳細ページ: アイコン＋イベント名タップでTCGマイスターURL編集モーダルを開く。
          // それ以外(情報モーダル等)でURL登録済みなら、タップで外部リンクを開く。
          onTitleClick={enableEditTCGMeisterURL ? onOpenForTCGMeisterURLModal : undefined}
          titleHref={
            !enableEditTCGMeisterURL ? safeExternalUrl(record.tcg_meister_url) : undefined
          }
          date={formatEventDate(dateStr)}
          // 公式イベントは種別チップを持たないため、チップ行はタグだけになる
          // (会場・対戦環境は補足行へ移した)
          chips={null}
          meta={officialMeta}
          tags={record.tags}
          stats={stats}
          loadingStats={loadingStats}
          statsError={statsError}
          showSynergy={showSynergy}
          onToggleSynergy={onToggleSynergy}
          ignoreStatsFlg={record.ignore_stats_flg}
          deckSlot={deckNode}
          matchesSlot={matchesSlot}
        />
      </>
    );
  }

  // ---- Tonamel ----
  if (isTonamel && tonamelEvent) {
    const dateStr =
      !isZeroDate(record.event_date)
        ? record.event_date
        : record.created_at.toString();

    return (
      <HeroShell
        accentColorClass="bg-orange-500"
        iconBoxClassName="bg-orange-500"
        iconNode={<span className="text-xl font-black text-white">T</span>}
        title={tonamelEvent.title}
        titleHref={`https://tonamel.com/competition/${record.tonamel_event_id}`}
        date={formatEventDate(dateStr)}
        chips={
          <Chip
            size="sm"
            variant="flat"
            className="h-5 bg-orange-100 text-[0.625rem] font-bold text-orange-500"
          >
            Tonamel
          </Chip>
        }
        meta={[regulationRow].filter((row): row is RecordMetaRow => row !== null)}
        tags={record.tags}
        stats={stats}
        loadingStats={loadingStats}
        statsError={statsError}
        showSynergy={showSynergy}
        onToggleSynergy={onToggleSynergy}
        ignoreStatsFlg={record.ignore_stats_flg}
        deckSlot={deckNode}
        matchesSlot={matchesSlot}
        infoBg={<TonamelEventBg image={tonamelEvent.image} />}
      />
    );
  }

  // ---- 自由形式 ----
  if (isUnofficial) {
    const dateStr =
      nonZeroDate(record.event_date) ??
      nonZeroDate(unofficialEvent?.date) ??
      record.created_at.toString();

    return (
      <HeroShell
        accentColorClass="bg-default-400"
        iconBoxClassName="bg-default-100"
        iconNode={<LuPencilLine className="h-6 w-6 text-default-500" />}
        title={unofficialEvent?.title ?? "無題のイベント"}
        date={formatEventDate(dateStr)}
        chips={
          <Chip
            size="sm"
            variant="flat"
            className="h-5 gap-0.5 bg-default-200 pl-1.5 text-[0.625rem] font-bold text-default-600"
          >
            自由形式
          </Chip>
        }
        meta={[regulationRow].filter((row): row is RecordMetaRow => row !== null)}
        tags={record.tags}
        stats={stats}
        loadingStats={loadingStats}
        statsError={statsError}
        showSynergy={showSynergy}
        onToggleSynergy={onToggleSynergy}
        ignoreStatsFlg={record.ignore_stats_flg}
        deckSlot={deckNode}
        matchesSlot={matchesSlot}
      />
    );
  }

  return null;
}
