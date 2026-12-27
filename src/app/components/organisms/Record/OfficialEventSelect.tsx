"use client";

import { useEffect, useMemo, useRef } from "react";
import useSWR from "swr";
import WindowedSelect from "@app/components/molecules/Select/WindowedSelect";
import { FINE_POINTER_QUERY } from "@app/utils/sheetCloseButton";
import {
  components as reactSelectComponents,
  GroupBase,
  OptionProps,
} from "react-select";
import { Card, CardBody } from "@heroui/react";
import { CgSearch } from "react-icons/cg";
import { LuBookmark, LuCalendar, LuHouse, LuMapPin } from "react-icons/lu";

import {
  reactSelectControlStyle,
  reactSelectTheme,
} from "@app/components/molecules/Select/reactSelectStyles";
import ScrollingText from "@app/components/molecules/ScrollingText";
import {
  OfficialEventOption,
  matchesOfficialEvent,
  toOfficialEventOption,
} from "@app/components/organisms/Record/officialEventOption";
import {
  isHiddenFromOfficialEventSelect,
  sortOfficialEventsForSelect,
} from "@app/components/organisms/Record/officialEventHelpers";
import {
  OfficialEventResponseType,
  RecordCreateOfficialEventType,
} from "@app/types/official_event";
import { officialEventListKey } from "@app/utils/officialEventList";

/*
 * 種別アイコンは HeroUI の <Image> を使わない。読み込み完了まで opacity-0 で、
 * キャッシュ済みの画像だと load を取りこぼして透明のまま残ることがある
 * (小さなPNGにフェードインも要らない)。素の <img> で出す。
 */

/*
 * 開催日で絞った公式イベントの選択欄(検索バー＋選んだイベントのプレビュー)。
 *
 * 記録の作成(RecordCreate)・クイック作成(QuickRecordCreate)・記録のイベント情報編集
 * (EditEventInfoModal)が共有する。選択肢の整形は officialEventOption、
 * 種別アイコンは officialEventHelpers に寄せてあるので、どれも二重管理にならない。
 */

// 失敗レスポンスのボディをそのまま返すと、選択肢を組み立てる map がレンダー中に例外になり
// ページ全体が落ちる。取得できなかったことは SWR の error として扱い、
// 「エラーが発生しました」を選択肢の代わりに出す。
async function fetcher(url: string): Promise<RecordCreateOfficialEventType[]> {
  const res = await fetch(url, { method: "GET", headers: { Accept: "application/json" } });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  const ret: OfficialEventResponseType = await res.json();

  return ret.official_events;
}

/*
 * 候補の1件。iOS で1回目のタップが落ちるため、click ではなく touchend で確定させる。
 *
 * iOS Safari は「候補をタップ → 検索欄の blur → キーボードが閉じてビューポートが伸びる
 * → click」の順でイベントを出す。click が来る頃にはメニュー(menuPosition="fixed")が
 * 動いていて、指を離した位置に目的の候補が無いため選択が落ちる。候補をタップしても
 * メニューが閉じないのはこのため(2回目はキーボードが閉じた後でレイアウトが動かず効く)。
 * Android はキーボードでビューポートが動かないので元から1回で選べる。
 *
 * touchend はレイアウトが動く前に来るので、ここで確定させれば1回目から選べる。
 * 指が動いていたらリスト送りなので何もしない。
 */
const TAP_MOVE_THRESHOLD = 5; // react-select が control のドラッグ判定に使うのと同じ

function TouchFriendlyOption(
  props: OptionProps<OfficialEventOption, boolean, GroupBase<OfficialEventOption>>,
) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <reactSelectComponents.Option
      {...props}
      innerProps={{
        ...props.innerProps,
        onTouchStart: (event) => {
          const touch = event.touches[0];
          touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        },
        onTouchEnd: (event) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;

          if (!start || props.isDisabled) return;

          const touch = event.changedTouches[0];
          if (!touch) return;

          if (
            Math.abs(touch.clientX - start.x) > TAP_MOVE_THRESHOLD ||
            Math.abs(touch.clientY - start.y) > TAP_MOVE_THRESHOLD
          ) {
            return;
          }

          // touchend で確定したので、後から来る click で二重に選ばない
          event.preventDefault();
          props.selectOption(props.data);
        },
      }}
    />
  );
}

/*
 * リーグ区分(オープン/マスター/シニア/ジュニア)のバッジ。タイトルの前に置く。
 *
 * トレーナーズリーグはタイトルから区分の注記が消えるため、同じ店舗の4区分が
 * 同名で並ぶ。区分の無いイベント(ジムバトル等)では何も出さない。
 * 枠線込みで16pxに収め、テキスト1行(text-xs)の行の高さを変えない
 * (プレビューカードの骨格 RecordCreateFormSkeleton と行の高さを揃えるため)。
 */
function LeagueBadge({ league }: { league: string }) {
  if (!league) return null;

  return (
    <span className="shrink-0 rounded border border-default-300 px-1 text-[10px] leading-[14px] text-default-600">
      {league}
    </span>
  );
}

// 毎レンダー新しいオブジェクトを渡すと react-select が中の部品を作り直すため固定する
const selectComponents = { Option: TouchFriendlyOption };

type Props = {
  // 公式イベントを絞り込む開催日(YYYY-MM-DD)
  date: string;
  selectedId: number | null;
  onChange: (option: OfficialEventOption | null) => void;
  // 検索メニューを閉じたときの処理。渡さなければ検索欄からフォーカスを外して
  // ソフトウェアキーボードを閉じる。モーダル内ではフォーカストラップがあるので、
  // フォーカスを受け皿へ移す処理を渡すこと(EditEventInfoModal 参照)。
  onMenuClose?: () => void;
  // react-select の instanceId。同じページに2つ置く場合と、SSR済みのHTMLと
  // id を合わせたい場合に指定する。
  instanceId?: string;
  /*
   * false の間は取得しない。公式イベントのタブを見ているときだけ取りに行くために使う。
   *
   * この一覧は土日で1,400件を超える(gzip でも90KB台)。本番のログ7日ぶんでは、
   * 作られた記録194件のうち65件(34%)が自由形式で、その分がまるごと無駄になっていた。
   * 一度取れば SWR のキャッシュに残るので、タブを行き来しても取り直さない。
   */
  enabled?: boolean;
  // サーバ側で先読みした候補と、それが対象とする開催日。開催日が一致するときだけ使う
  // (fallbackData はキーに紐づかないので、日付を変えた直後に前の日の候補を出してしまう)。
  initialEvents?: RecordCreateOfficialEventType[];
  initialEventsDate?: string;
  // URL 指定などで最初から選んでおくイベント。候補が届いた時点で一度だけ選ぶ。
  presetId?: number;
};

export default function OfficialEventSelect({
  date,
  selectedId,
  onChange,
  onMenuClose,
  instanceId = "official-event-select",
  enabled = true,
  initialEvents,
  initialEventsDate,
  presetId,
}: Props) {
  // 開催日を打ち直している途中の値("202-11-24" など)では引かない(isOfficialEventDateKey)。
  // その間は候補が空になり、日付が揃った時点で引き直す
  const url = officialEventListKey(date);

  /*
   * 再検証を切るのは、初期データがあるのにマウント直後へ同じ内容の取得
   * (土日は1,400件超)を重ねないため。公式イベントの一覧は上流でも5分
   * キャッシュしている程度の更新頻度で(officialEventListServer.ts の
   * REVALIDATE_SECONDS)、記録を作っている間に変わることはまず無い。
   */
  const { data, isLoading, error } = useSWR<RecordCreateOfficialEventType[], Error>(
    enabled ? url : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateIfStale: false,
      fallbackData:
        initialEventsDate && initialEventsDate === date ? initialEvents : undefined,
    },
  );

  // イベント一覧の整形(正規表現・日付ローカライズ)はコストが高いため、
  // データが更新されたときだけ再計算する。これを怠ると、些細な state 変更による
  // 再レンダーごとに全件分の整形が走り重くなる。
  //
  // ジャッジの募集・稼働・研修(isJudgeStaffEvent)、オーガナイザーの研修・資格試験(isOrganizerStaffEvent)、
  // CL のシニア・ジュニアの「どちらの日でも可」の応募枠(isEitherDayEntryEvent)は、
  // 記録を付ける対象ではないので候補から外す。
  // 候補は種別 → 区分(オープン → マスター → シニア → ジュニア)の順に並べる
  // (同じ種別・区分の中は開催時刻順。sortOfficialEventsForSelect 参照)。
  const options = useMemo<OfficialEventOption[]>(
    () =>
      sortOfficialEventsForSelect(
        (data ?? []).filter((event) => !isHiddenFromOfficialEventSelect(event)),
      ).map(toOfficialEventOption),
    [data],
  );

  /*
   * 選択中のイベントは候補から外したものでも表示する。外す前に作られた記録の
   * イベント情報を編集する(EditEventInfoModal)と、元のイベントが選択欄から消えてしまうため。
   * 候補から外したものは1件だけ整形するので、選択のたびに全件を整形し直すことはない。
   */
  const selected = useMemo<OfficialEventOption | null>(() => {
    if (selectedId == null) return null;

    const option = options.find((o) => o.id === selectedId);
    if (option) return option;

    const hidden = data?.find((event) => event.id === selectedId);
    return hidden ? toOfficialEventOption(hidden) : null;
  }, [data, options, selectedId]);

  /*
   * URL 指定のイベント(presetId)は、その候補が届いた時点で一度だけ選ぶ。
   * 開催日を変えたら選び直しになるので、渡された開催日が変わった時点で諦める。
   *
   * ここは再マウントで巻き戻る(HeroUI のタブは選ばれていないパネルを破棄する)。
   * 既に選ばれているときに選び直しを上書きしないよう、選択済みなら諦める。
   * 呼び出し側も、一度選ばれたら presetId に 0 を渡すこと(RecordCreate 参照)。
   */
  const presetRef = useRef<{ id: number; date: string }>({ id: presetId ?? 0, date });

  useEffect(() => {
    const preset = presetRef.current;

    if (!preset.id) return;

    if (preset.date !== date || selectedId != null) {
      preset.id = 0;
      return;
    }

    const option = options.find((o) => o.id === preset.id);

    if (!option) return;

    preset.id = 0;
    onChange(option);
  }, [date, options, onChange, selectedId]);

  /*
   * メニューを閉じたら検索欄からフォーカスを外し、ソフトウェアキーボードを閉じる。
   *
   * react-select がフォーカスを外すのは、タッチ端末で候補を選んだとき
   * (blurInputOnSelect)と欄の外をタップしたときだけ。開いている欄や右端の矢印を
   * もう一度タップして閉じた場合や Esc で閉じた場合は、検索欄にフォーカスが残り
   * キーボードが出たままになる。閉じ方によらず外す。
   * 他の欄へフォーカスが移って閉じた場合は、移った先を外さないよう自分の中だけを見る。
   *
   * マウス主体の端末(pointer: fine)では何もしない。ソフトウェアキーボードは無く、
   * キーボードで候補を選んで(Enter)閉じたときにフォーカスを外すと、Tab での移動が
   * ページ(モーダル)の先頭からやり直しになる。
   */
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMenuClose = () => {
    if (typeof window.matchMedia === "function" && window.matchMedia(FINE_POINTER_QUERY).matches) {
      return;
    }

    if (onMenuClose) {
      onMenuClose();
      return;
    }

    const active = document.activeElement;

    if (active instanceof HTMLElement && containerRef.current?.contains(active)) {
      active.blur();
    }
  };

  let optionsMessage = "対象のイベントがありません";
  if (error) optionsMessage = "エラーが発生しました";
  else if (isLoading) optionsMessage = "検索中...";
  else if (data && options.length === 0) optionsMessage = "イベントがありません";

  return (
    /*
     * 選択欄とプレビューカードの間隔は gap-2 + カード側の pt-1 で 12px。
     * 骨格(RecordCreateFormSkeleton の OfficialEventFieldSkeleton)も同じ間隔で組んで
     * あるので、変えるときは両方を直すこと(ここだけ変えると骨格→実体で行がずれる)。
     */
    <div ref={containerRef} className="flex flex-col gap-2">
      <WindowedSelect
        instanceId={instanceId}
        // 案内文(placeholder)は読み上げの名前にならないので、名前を別に付ける
        aria-label="イベントを検索"
        theme={reactSelectTheme}
        components={selectComponents}
        placeholder={
          <div className="flex items-center gap-2">
            <div className="text-xl">
              <CgSearch />
            </div>
            <span className="text-sm">例）町田市</span>
          </div>
        }
        isClearable={true}
        isSearchable={true}
        noOptionsMessage={() => optionsMessage}
        options={options}
        filterOption={matchesOfficialEvent}
        value={selected}
        onChange={(option) => onChange((option as OfficialEventOption) ?? null)}
        maxMenuHeight={485}
        windowThreshold={100}
        menuPosition="fixed"
        onMenuClose={handleMenuClose}
        menuPortalTarget={typeof document !== "undefined" ? document.body : null}
        styles={{
          control: reactSelectControlStyle,
          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
          // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
          // 崩さないよう、明示的に横方向のはみ出しをクリップする
          menu: (base) => ({ ...base, maxWidth: "100%", overflow: "hidden" }),
        }}
        formatOptionLabel={(option, { context }) => {
          const opt = option as OfficialEventOption;

          if (context === "menu") {
            return (
              <div className="text-sm border p-2 w-full">
                <div className="flex items-center gap-3 w-full min-w-0">
                  <div className="flex items-center justify-center shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      alt={opt.image_alt}
                      src={opt.image_src}
                      className="h-18 w-18 object-contain"
                    />
                  </div>
                  <div className="grid gap-0.5 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">
                        <LuBookmark color="gray" />
                      </span>
                      <LeagueBadge league={opt.league} />
                      <ScrollingText text={opt.title} className="flex-1 min-w-0 text-sm" />
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span>
                        <LuCalendar color="gray" />
                      </span>
                      <span className="truncate">{opt.event_datetime}</span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">
                        <LuHouse color="gray" />
                      </span>
                      <ScrollingText text={opt.shop_name} className="flex-1 min-w-0 text-sm" />
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">
                        <LuMapPin color="gray" />
                      </span>
                      <ScrollingText text={opt.address} className="flex-1 min-w-0 text-sm" />
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <ScrollingText
              text={`${opt.title}${opt.league ? `（${opt.league}）` : ""} - ${opt.shop_name}`}
              className="text-sm"
            />
          );
        }}
      />

      <div className="pt-1">
        <Card radius="none" shadow="sm">
          {/* overflow-visible は iOS のスクロール不能対策(モーダル内で使う場合に効く)。
              HeroUI の CardBody 既定 overflow-y-auto は、溢れていなくても
              react-aria にスワイプを殺されるため打ち消しておく。 */}
          <CardBody className="overflow-visible">
            <div className="pl-1 pr-1 flex items-center gap-5 w-full min-w-0">
              <div className="flex items-center justify-center gap-5 min-w-0">
                <div className="z-0 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={selected ? selected.image_alt : "ポケモンカードゲーム"}
                    src={
                      selected
                        ? selected.image_src
                        : "https://xx8nnpgt.user.webaccel.jp/images/icons/pokemon_card_game.png"
                    }
                    className="h-18 w-18 object-contain"
                  />
                </div>
                <div className="flex flex-col gap-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0">
                      <LuBookmark color="gray" />
                    </span>
                    {selected && <LeagueBadge league={selected.league} />}
                    <ScrollingText
                      text={selected ? selected.title : "イベント名"}
                      className="flex-1 min-w-0 text-xs text-default-600"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0">
                      <LuCalendar color="gray" />
                    </span>
                    <span className="text-xs text-default-600 truncate">
                      {selected ? selected.event_datetime : "イベント日時"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0">
                      <LuHouse color="gray" />
                    </span>
                    <ScrollingText
                      text={selected ? selected.shop_name : "イベント主催者"}
                      className="flex-1 min-w-0 text-xs text-default-600"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0">
                      <LuMapPin color="gray" />
                    </span>
                    <ScrollingText
                      text={selected ? selected.address : "イベント会場"}
                      className="flex-1 min-w-0 text-xs text-default-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
