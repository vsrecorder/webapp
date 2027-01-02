import LinkButton from "@app/components/molecules/LinkButton";

import Footer from "@app/components/organisms/Layout/Footer";
import CityleagueEvents from "@app/components/organisms/Cityleague/CityleagueEvents";
import CityleagueOffSeasonCard from "@app/components/organisms/Cityleague/CityleagueOffSeasonCard";
import DashboardCalendar from "@app/components/organisms/Calendar/DashboardCalendar";
import MyGymPanel from "@app/components/organisms/MyGym/MyGymPanel";
import Records from "@app/components/organisms/Record/Records";
import UserStatPanel from "@app/components/organisms/UserStat/UserStatPanel";
import WeeklyDeckUsagePanel from "@app/components/organisms/DeckMeta/WeeklyDeckUsagePanel";
// chart.js を抱えるパネルは初期JSから切り離すため、ssr:false の動的importでまとめている。
// 詳細は DashboardChartPanels 側のコメントを参照。
import {
  UserStatHistoryChart,
  DeckUsagePanel,
  OpponentDeckUsagePanel,
} from "@app/components/organisms/Dashboard/DashboardChartPanels";
import UserProfileCard from "@app/components/organisms/User/UserProfileCard";
import UserProfileCardSkeleton from "@app/components/organisms/User/Skeleton/UserProfileCardSkeleton";
import FirstRecordCtaCard from "@app/components/organisms/Dashboard/FirstRecordCtaCard";
import RecordingNowCard from "@app/components/organisms/Dashboard/RecordingNowCard";
import QuickStartModal from "@app/components/organisms/Dashboard/QuickStartModal";
import EnvironmentWindowCard from "@app/components/organisms/Dashboard/EnvironmentWindowCard";
import WinbackCard from "@app/components/organisms/Dashboard/WinbackCard";
import NextBattleCard from "@app/components/organisms/Dashboard/NextBattleCard";
import NextGymPromptCard from "@app/components/organisms/NextGym/NextGymPromptCard";
import StreakPanel from "@app/components/organisms/Badge/StreakPanel";
import OnboardingBadgePanel from "@app/components/organisms/Badge/OnboardingBadgePanel";
import BadgeGallery from "@app/components/organisms/Badge/BadgeGallery";
import EnvironmentBadgeGallery from "@app/components/organisms/Badge/EnvironmentBadgeGallery";
import DesignationPanel from "@app/components/organisms/Designation/DesignationPanel";
import DashboardSections, {
  DashboardSection,
} from "@app/components/organisms/Dashboard/DashboardSections";
import DeferUntilVisible from "@app/components/organisms/Dashboard/DeferUntilVisible";
import { DashboardCalendarSkeleton } from "@app/components/organisms/Calendar/Skeleton/DashboardCalendarSkeleton";
import WeeklyDeckUsagePanelSkeleton from "@app/components/organisms/DeckMeta/Skeleton/WeeklyDeckUsagePanelSkeleton";
import EnvironmentWindowCardSkeleton from "@app/components/organisms/Dashboard/Skeleton/EnvironmentWindowCardSkeleton";
import { RecordCardSkeletons } from "@app/components/organisms/Record/Skeleton/RecordCardSkeleton";
import {
  DASHBOARD_RECENT_RECORDS_LIMIT,
  DashboardBlockId,
  splitDashboardLayout,
} from "@app/utils/dashboardLayout";

import { CityleagueScheduleType } from "@app/types/cityleague_schedule";
import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { UserType } from "@app/types/user";
import { isDevEnv } from "@app/utils/appIcon";
import {
  isFirstRecordCtaEnabled,
  isEnvWindowEnabled,
  isQuickStartModalEnabled,
  isWinbackCardEnabled,
  isRecordingNowEnabled,
  isNextGymEnabled,
} from "@app/utils/featureFlags";

import { upstreamUrl } from "@app/utils/upstream";
import { fetchCoreApi } from "@app/utils/coreApiFetch";
import { getAllChampionshipSeries } from "@app/utils/championshipSeriesServer";
import { getDashboardInitialData } from "@app/utils/dashboardServer";
import { getHomeRecordsHead, getRecordingNow } from "@app/utils/recordingNowServer";
import { formatElapsedDuration } from "@app/utils/recordingNow";
import { decideWinback } from "@app/utils/winback";
import { decideHomeNextGym } from "@app/utils/nextGymServer";
import { DEFAULT_EXCLUDE_DEFAULT_MATCHES } from "@app/utils/excludeDefaultMatches";
import {
  isPastCityleaguePreviewReveal,
  pickCityleagueScheduleState,
} from "@app/utils/cityleagueSchedule";
import { formatJSTDateWithWeekday, todayJSTDateString, toJSTDateString } from "@app/utils/date";
import { getOfficialEventList } from "@app/utils/officialEventListServer";

import { getJstNow } from "@app/utils/calendar";

// マスタデータ（対戦環境・スタンダードレギュレーション・チャンピオンシップシリーズ）の
// キャッシュ期間（秒）。滅多に増えないため長めに取る。
const MASTER_DATA_REVALIDATE_SEC = 3600;

// 日次更新のデータ（シティリーグ開催情報・対戦環境）のキャッシュ期間（秒）。
// 非会員向けの Home.tsx と同じ値に揃える。
const DAILY_DATA_REVALIDATE_SEC = 300;

/*
 * シティリーグのシーズン(開催期間)を全件取る。
 *
 * 日付を指定して1件だけ引くこともできるが、それだと開催期間外に「次はいつ始まるのか」を
 * 出せない。全件から今日の状態を決める(pickCityleagueScheduleState)。
 * 日付をURLに含めないぶんキャッシュのキーが日をまたいでも変わらず、
 * /cityleague_results が引くのと同じエントリに相乗りできる。
 */
async function getAllCityleagueSchedules(): Promise<CityleagueScheduleType[]> {
  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/cityleague_schedules`, {
    // シティリーグの開催情報は最大でも日次更新のため、毎回取得(no-store)は不要。
    // キャッシュしてサーバ応答(TTFB)を短縮する。
    next: { revalidate: DAILY_DATA_REVALIDATE_SEC },
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 200) return res.json();
  throw new Error("not found");
}

async function getEnvironmentByDate(date: Date): Promise<EnvironmentType> {
  const today = date.toISOString().split("T")[0];

  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/environments?date=${today}`, {
    // 対戦環境情報も日次更新のため、キャッシュしてTTFBを短縮する。
    next: { revalidate: DAILY_DATA_REVALIDATE_SEC },
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 200) return res.json();
  throw new Error("error");
}

type Props = {
  userId: string;
  /*
   * このユーザーのホームが前回描いた並び(cookie 由来。page.tsx が読む)。
   * DashboardSections が表示設定(localStorage)を読むまでの繋ぎに、この構成で骨格を出す。
   */
  storedLayout?: readonly DashboardBlockId[];
  /*
   * 不戦勝・不戦敗を戦績集計から外すか(cookie 由来。page.tsx が読む)。
   * localStorage を読めるまでの繋ぎで、各パネルの最初の描画とサーバでの取得に使う。
   * cookie が無い初回訪問は undefined(既定に従う)。
   */
  excludeDefaultMatches?: boolean;
  /*
   * 戦績を表示するか(cookie 由来。page.tsx が読む)。
   * トレーナー情報パネルの最初の描画に使う。cookie が無い初回訪問は undefined(既定=表示)。
   */
  statsVisible?: boolean;
  /*
   * 「記録を終える」で閉じた記録(cookie 由来。page.tsx が読む)。値は "YYYY-MM-DD:recordId"。
   * localStorage ではなく cookie に持たせているのは、ここ(サーバ)で読んで判定に混ぜ、
   * 閉じたカードが初回描画に一瞬だけ出るのを防ぐため(utils/recordingNow)。
   */
  recordingDismissed?: string;
  /*
   * 「おかえり」カード(D-4)を × で閉じてから7日以内か(cookie 由来。page.tsx が読む)。
   * 同じく、閉じたカードが初回描画に一瞬だけ出るのを防ぐためサーバで判定に混ぜる(utils/winback)。
   */
  winbackDismissed?: boolean;
  /*
   * 「次はどこで対戦する？」(SECOND_WEEK_PLAN.md 案A)を × で閉じた記録のID(cookie 由来)。
   * 同じく、閉じたカードが初回描画に一瞬だけ出るのを防ぐためサーバで判定に混ぜる(utils/nextGym)。
   */
  nextGymPromptDismissed?: string;
};

async function getUser(userId: string): Promise<UserType | null> {
  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/users/${userId}`, {
    // ユーザ自身が編集した名前・アイコンを即座に反映したいため、ここはキャッシュしない。
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 200) return res.json();
  return null;
}

// 全期間の対戦記録件数を「最大3件」だけ数える（施策0-6 CTA=0件 / 施策E-2=3件未満の判定用）。
// 返す値は 0〜3 にキャップされる（3 は「3件以上」を意味する）。
//
// 注意: user_stat の total_records は使えない。`/users/:id/stats` はクエリ無しだと
// 「当月」の集計を返すため（全期間ではない）、月初に履歴のあるユーザーへ誤って CTA/カードを
// 出してしまう。records 一覧の先頭を引き、その件数で全期間の到達状況を判定する。
//
// 一覧の取得は getHomeRecordsHead に集約してある（「記録中」カードの候補探しと同じ応答を
// 使い回す。あちらの都合で limit は 5 だが、ここが見るのは 0〜3 の境界だけなので
// 数え方は変わらない）。失敗時は null を返し、CTA・カードは「出さない」側に倒す
// （誤表示より非表示を優先）。
async function getCappedRecordCount(userId: string): Promise<number | null> {
  const records = await getHomeRecordsHead(userId);
  if (!records) return null;

  return Math.min(records.length, 3); // 0〜3。3なら「3件以上」の意味
}

// 登録日(created_at)から、計測ラベル用のコホート週(登録週の月曜日 YYYY-MM-DD, JST基準)と
// 登録からの経過日数を求める。コホートで表示を絞るためではなく、GAイベントに付与するだけ。
function computeCohort(createdAt: UserType["created_at"] | undefined): {
  cohortWeek?: string;
  daysSinceSignup?: number;
} {
  if (createdAt == null) return {};

  const created = new Date(String(createdAt));
  if (Number.isNaN(created.getTime())) return {};

  const DAY_MS = 24 * 60 * 60 * 1000;
  // JSTの壁時計に合わせるため +9h してから日付部分を扱う。
  const createdJst = new Date(created.getTime() + 9 * 60 * 60 * 1000);
  const dayOfWeek = createdJst.getUTCDay(); // 0=日曜
  const diffToMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(createdJst.getTime() - diffToMonday * DAY_MS);
  const cohortWeek = monday.toISOString().split("T")[0];

  const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const daysSinceSignup = Math.floor((nowJst.getTime() - createdJst.getTime()) / DAY_MS);

  return { cohortWeek, daysSinceSignup };
}

async function getAllEnvironments(): Promise<EnvironmentType[]> {
  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/environments`, {
    next: { revalidate: MASTER_DATA_REVALIDATE_SEC },
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 200) return res.json();
  return [];
}

async function getAllStandardRegulations(): Promise<StandardRegulationType[]> {
  const res = await fetchCoreApi(upstreamUrl`/api/v1beta/standard_regulations`, {
    next: { revalidate: MASTER_DATA_REVALIDATE_SEC },
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (res.status === 200) return res.json();
  return [];
}

export default async function TemplateDashboard({
  userId,
  storedLayout,
  excludeDefaultMatches,
  statsVisible,
  recordingDismissed,
  winbackDismissed,
  nextGymPromptDismissed,
}: Props) {
  const date = getJstNow();

  // 施策0-6: 記録0件のユーザーにだけ「最初の記録を作成する」CTAを出す。
  // 施策E-2: 同じく記録0件のユーザーに「環境の窓」カードを出す。
  // クイックスタートモーダル: 同じく記録0件のユーザーに、開いた直後の導線として自動表示する。
  // 施策D-4: 記録はあるが直前の4週すべてで対戦していないユーザーに「おかえり」カードを出す。
  // どのトグルも無効なら件数取得自体をスキップして無駄な往復を省く。
  const ctaEnabled = isFirstRecordCtaEnabled();
  const envWindowEnabled = isEnvWindowEnabled();
  const quickStartModalEnabled = isQuickStartModalEnabled();
  const winbackEnabled = isWinbackCardEnabled();
  const nextGymEnabled = isNextGymEnabled();
  const needTotalRecords =
    ctaEnabled || envWindowEnabled || quickStartModalEnabled || winbackEnabled || nextGymEnabled;
  const recordingNowEnabled = isRecordingNowEnabled();

  // 各取得は互いに独立しているため、直列に await すると往復回数ぶん
  // そのままサーバ応答(TTFB)が伸びる。並列化して全体の待ち時間を最も遅い1本ぶんに抑える。
  // シティリーグ開催情報と対戦環境は「無ければ undefined」で描画を続ける仕様のため、
  // ここで catch して他の取得を巻き込んで失敗させない。
  const [
    schedules,
    env,
    environments,
    standardRegulations,
    championshipSeries,
    user,
    totalRecords,
    recordingNow,
  ] = await Promise.all([
    getAllCityleagueSchedules().catch(() => undefined),
    getEnvironmentByDate(date).catch(() => undefined),
    getAllEnvironments(),
    getAllStandardRegulations(),
    getAllChampionshipSeries(),
    // 応答が無い(接続失敗・タイムアウト)ときは例外になる。ここで null に倒さないと
    // ページ全体がエラー画面になるので、取得失敗(非200)と同じ扱いにする
    getUser(userId).catch(() => null),
    needTotalRecords
      ? getCappedRecordCount(userId).catch(() => null)
      : Promise.resolve<number | null>(null),
    // 記録一覧の取得は getCappedRecordCount と共有される(getHomeRecordsHead が
    // React の cache で1回に畳む)ので、並べても往復は増えない
    recordingNowEnabled
      ? getRecordingNow(userId, recordingDismissed, { withNextTry: true }).catch(() => null)
      : Promise.resolve(null),
  ]);

  /*
   * 今日がシーズン(開催期間)の中かどうかと、期間外なら次に始まるシーズン。
   * 「本日のシティリーグ情報」はどちらの場合も出し、中身だけ入れ替える。
   *
   * schedules が undefined なのは取得に失敗したとき。期間の判定ができないので
   * 「開催期間外」と言い切らず、当日の会場を自分で取りに行く CityleagueEvents に任せる
   * (期間中なら会場が出るし、開催の無い日はそちらの空状態が出る)。
   */
  const { ongoing: cs, next: nextCs } = pickCityleagueScheduleState(
    schedules,
    todayJSTDateString(),
  );
  const showOffSeasonCard = schedules !== undefined && cs === null;

  /*
   * 開催期間外でも、次シーズンの解禁時刻(PREVIEW_REVEAL_LEAD_HOURS 参照)を過ぎていれば、
   * 案内カードの代わりに初日の会場一覧を先出しでプレビュー表示する。
   *
   * 上流の会場登録自体は境界日より数日前に済んでいることが多いが、それをそのまま
   * 出すと運営側の発表より早く漏れてしまうため、解禁時刻で絞る。
   * league_type を指定せず問い合わせ、リーグ区分によらず1件でも登録があればプレビューする。
   */
  const previewSchedule =
    showOffSeasonCard && nextCs
      ? { schedule: nextCs, date: toJSTDateString(nextCs.from_date) }
      : null;
  const pastPreviewReveal =
    previewSchedule !== null &&
    isPastCityleaguePreviewReveal(previewSchedule.schedule.from_date);

  let previewEventCount = 0;
  if (previewSchedule && pastPreviewReveal) {
    try {
      const preview = await getOfficialEventList("2", "", previewSchedule.date);
      previewEventCount = preview.count ?? 0;
    } catch {
      previewEventCount = 0;
    }
  }
  const showPreview = previewSchedule !== null && pastPreviewReveal && previewEventCount > 0;

  /*
   * 各パネル(バッジ・ストリーク・称号・戦績・プロフィール)が最初に出す値を、ここでまとめて取る。
   *
   * 上の取得のあとに置いているのは、シーズン(championshipSeries)と当日の対戦環境(env)が
   * 決まらないと同じクエリを投げられないため。どちらもキャッシュ付き(マスタ/日次)なので、
   * 直列にしても実質の待ちはほとんど無い。
   * 対戦環境は UserStatPanel の初期値と同じ「今日の環境、無ければ一覧の先頭」に揃えること。
   */
  const panels = await getDashboardInitialData(
    userId,
    championshipSeries,
    env?.id ?? environments[0]?.id ?? "",
    excludeDefaultMatches ?? DEFAULT_EXCLUDE_DEFAULT_MATCHES,
  );

  // totalRecords は「全期間の記録件数（0〜3にキャップ）」。3 は「3件以上」の意味。
  // 「最初の記録」CTAは記録0件のときだけ。取得失敗(null)時は非表示に倒す。
  const showFirstRecordCta = ctaEnabled && totalRecords === 0;
  // クイックスタートモーダルも記録0件のときだけ。取得失敗(null)時は非表示に倒す。
  // 実際に開くかどうか（前回閉じてから3日空いたか）はクライアント側で判定する。
  const showQuickStartModal = quickStartModalEnabled && totalRecords === 0;
  // 組み合わせパネル(環境ウィンドウ E-2 ＋ 対戦環境分析)。記録数で配置を出し分ける(境界=3件):
  //  ・3件未満 → プロフィール直下(pinned)。価値の後払いゾーン(blindspots §2)に前倒しで見せる。
  //  ・3件以上 → 「対戦環境分析」セクションの位置。実勝率での「あなたの勝率 vs 環境平均勝率」比較が主役になる。
  // フラグ無効・件数取得失敗(null)時は組み合わせパネルを出さず、セクションは従来の
  // WeeklyDeckUsagePanel をフォールバック表示する(対戦環境分析を全員から消さないため)。
  const combinedEnabled = envWindowEnabled && totalRecords !== null;
  const combinedAtTop = combinedEnabled && (totalRecords as number) < 3;
  const combinedAtSection = combinedEnabled && (totalRecords as number) >= 3;
  const cohort = computeCohort(user?.created_at);

  /*
   * 「おかえり」カード(施策D-4 ウィンバック)。直前の4週すべてで対戦していない人にだけ出す。
   * 判定に使う last_recorded_week はストリークパネルの初期値としてすでに取ってある
   * (追加の往復は無い)。記録0件(CTA が出る)・記録中(「記録中」カードが出る)・閉じた直後は出さない。
   */
  const todayJst = todayJSTDateString();
  const winback = winbackEnabled
    ? decideWinback({
        lastRecordedWeek: panels.streak?.last_recorded_week,
        today: todayJst,
        totalRecords,
        recordingNow: recordingNow !== null,
        dismissed: winbackDismissed === true,
      })
    : null;
  // 最後に対戦した週が属する、終わった環境。いまの環境と違うときだけレポートへの導線を出す
  // (その環境に記録があることが分かっている人にだけ出せる)。
  const winbackLastEnvironment =
    winback && env
      ? (environments.find(
          (e) =>
            e.id !== env.id &&
            toJSTDateString(e.from_date) <= winback.lastWeek &&
            winback.lastWeek <= toJSTDateString(e.to_date),
        ) ?? null)
      : null;

  /*
   * 「始めた人の2週目」の案(SECOND_WEEK_PLAN.md)。始めたばかりの人に、記録中カードの場所で
   * Myジムが未登録なら「次はどこで対戦する？」(案A)、登録済みなら「次の対戦」(案B)を出す。
   * 記録中・おかえりカードを出すとき、記録0件のときは出さない(判定は utils/nextGymServer)。
   * 「記録を終える」を押すと記録中カードが router.refresh() で取り直され、ここが代わりに出る。
   */
  const nextGym = nextGymEnabled
    ? await decideHomeNextGym({
        userId,
        totalRecords,
        daysSinceSignup: cohort.daysSinceSignup,
        recordingNow: recordingNow !== null,
        winback: winback !== null,
        myGymEvents: panels.myGymEvents,
        dismissed: nextGymPromptDismissed,
      }).catch(() => null)
    : null;

  const sections: DashboardSection[] = [];

  // はじめの一歩
  sections.push({
    id: "onboarding_badges",
    label: "はじめの一歩",
    node: (
      <section key="onboarding_badges" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">はじめの一歩</h2>
        <OnboardingBadgePanel userId={userId} initialBadges={panels.badges} />
      </section>
    ),
  });

  // ストリーク
  sections.push({
    id: "streak",
    label: "ストリーク",
    node: (
      <section key="streak" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">ストリーク</h2>
        <StreakPanel userId={userId} initialStreak={panels.streak} />
      </section>
    ),
  });

  /*
   * 本日のシティリーグ情報。
   *
   * シティリーグは年に数回のシーズンにまとまって開催される。以前は開催期間外だと
   * この節ごと消していたが、それだとホームの構成が時期によって変わり、利用者からは
   * 「パネルが消えた」ように見える。節は常に出し、中身だけ入れ替える:
   *   ・開催期間中(と、期間が分からなかったとき) … 当日の会場一覧(CityleagueEvents)
   *   ・開催期間外、次シーズン初日の会場がまだ無い … 次に始まるシーズンの案内(CityleagueOffSeasonCard)
   *   ・開催期間外、次シーズン初日の会場がもう登録済み … その日の会場一覧を先出し(showPreview)
   * 骨格も背丈が違うので skeletonId で分ける。
   */
  sections.push({
    id: "cityleague",
    label: "本日のシティリーグ情報",
    skeletonId: showPreview
      ? "cityleague_preview"
      : showOffSeasonCard
        ? "cityleague_off_season"
        : "cityleague",
    node: (
      <section key="cityleague" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-default-700">本日のシティリーグ情報</h2>
          <LinkButton
            href="/cityleague_results"
            size="sm"
            variant="light"
            color="primary"
            radius="full"
            className="text-xs font-bold h-7 px-3"
          >
            結果を見る
          </LinkButton>
        </div>
        {showPreview && previewSchedule ? (
          <CityleagueEvents
            date={previewSchedule.date}
            previewLabel={formatJSTDateWithWeekday(previewSchedule.schedule.from_date)}
          />
        ) : showOffSeasonCard ? (
          <CityleagueOffSeasonCard next={nextCs} />
        ) : (
          <CityleagueEvents />
        )}
      </section>
    ),
  });

  // Myジム(登録した店舗のイベント予定)
  sections.push({
    id: "my_gyms",
    label: "Myジム",
    node: (
      <section key="my_gyms" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">Myジムのイベント</h2>
        <MyGymPanel initialEvents={panels.myGymEvents} initialRange={panels.myGymRange} />
      </section>
    ),
  });

  // 称号とランク
  sections.push({
    id: "designation",
    label: "称号とランク",
    // 連携済みだと「入賞したシティリーグ」の節が増えるので、骨格もそちらに合わせる。
    // 判定は panels.userPlayer(null は「取れた上で未連携」/ undefined は取得失敗)
    skeletonId: panels.userPlayer != null ? "designation_linked" : "designation",
    node: (
      <section key="designation" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">称号とランク</h2>
        <DesignationPanel
          userId={userId}
          championshipSeries={championshipSeries}
          initialDesignation={panels.designation}
          initialSeason={panels.season}
          initialUserPlayer={panels.userPlayer}
        />
      </section>
    ),
  });

  // バッジ
  sections.push({
    id: "badges",
    label: "バッジ",
    node: (
      <section key="badges" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">バッジ</h2>
        <BadgeGallery
          userId={userId}
          championshipSeries={championshipSeries}
          initialBadges={panels.seasonBadges}
          initialSeason={panels.season}
        />
      </section>
    ),
  });

  // 対戦環境バッジ
  sections.push({
    id: "environment_badges",
    label: "対戦環境バッジ",
    node: (
      <section key="environment_badges" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">対戦環境バッジ</h2>
        <EnvironmentBadgeGallery
          userId={userId}
          initialBadges={panels.environmentBadges}
        />
      </section>
    ),
  });

  // 戦績分析
  sections.push({
    id: "stats",
    label: "戦績分析",
    node: (
      <section key="stats" className="flex flex-col gap-2">
        <UserStatPanel
          sectionTitle="戦績分析"
          userId={userId}
          environments={environments}
          currentEnvironmentId={env?.id}
          standardRegulations={standardRegulations}
          championshipSeries={championshipSeries}
          userCreatedAt={user?.created_at != null ? String(user.created_at) : undefined}
          initialStat={panels.stat}
          initialStatEnvironmentId={panels.statEnvironmentId}
          initialExcludeDefaultMatches={panels.excludeDefaultMatches}
        />
      </section>
    ),
  });

  // 月毎の勝率推移
  sections.push({
    id: "stats_history",
    label: "月毎の勝率推移",
    node: (
      <section key="stats_history" className="flex flex-col gap-2">
        <UserStatHistoryChart
          sectionTitle="月毎の勝率推移"
          userId={userId}
          championshipSeries={championshipSeries}
          initialExcludeDefaultMatches={panels.excludeDefaultMatches}
        />
      </section>
    ),
  });

  // デッキ使用率分析
  sections.push({
    id: "deck_usage",
    label: "デッキ使用率分析",
    node: (
      <section key="deck_usage" className="flex flex-col gap-2">
        <DeckUsagePanel
          sectionTitle="デッキ使用率分析"
          userId={userId}
          environments={environments}
          currentEnvironmentId={env?.id}
          standardRegulations={standardRegulations}
          championshipSeries={championshipSeries}
          userCreatedAt={user?.created_at != null ? String(user.created_at) : undefined}
        />
      </section>
    ),
  });

  // 対戦相手のデッキ分析
  sections.push({
    id: "opponent_deck_usage",
    label: "対戦相手のデッキ分析",
    node: (
      <section key="opponent_deck_usage" className="flex flex-col gap-2">
        <OpponentDeckUsagePanel
          sectionTitle="対戦相手のデッキ分析"
          userId={userId}
          environments={environments}
          currentEnvironmentId={env?.id}
          standardRegulations={standardRegulations}
          championshipSeries={championshipSeries}
          userCreatedAt={user?.created_at != null ? String(user.created_at) : undefined}
        />
      </section>
    ),
  });

  // 対戦環境分析（プラットフォーム全体の週次デッキ使用率・β機能）。
  // 記録3件未満のユーザーは組み合わせパネルをプロフィール直下(pinned)に出すため、
  // ここではセクションを積まない(ランキングの二重表示を避ける)。
  // 3件以上は組み合わせパネルをこの位置に、フラグ無効・件数不明時は従来パネルをフォールバック表示。
  if (!combinedAtTop) {
    sections.push({
      id: "environment_meta",
      label: "対戦環境データ",
      // 中身が組み合わせパネルと従来パネルで入れ替わるので、骨格もそれぞれに合わせる
      skeletonId: combinedAtSection ? "environment_meta_window" : "environment_meta",
      node: (
        <section key="environment_meta" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-default-700">対戦環境データ</h2>
            {/* 「詳しく見る」(→/deck_meta)は従来パネルのフォールバック表示時のみ。
                組み合わせパネル(3件以上)では不要なため出さない。 */}
            {!combinedAtSection && (
              <LinkButton
                href="/deck_meta"
                size="sm"
                variant="light"
                color="primary"
                radius="full"
                className="text-xs font-bold h-7 px-3"
              >
                詳しく見る
              </LinkButton>
            )}
          </div>
          {/* この節は初期表示では画面外。近づくまでマウントせず、取得(週次使用率・自分のデッキ)を
              ハイドレーション直後に走らせない(DeferUntilVisible 参照) */}
          {combinedAtSection ? (
            /* 見出し(「対戦環境データ」)はここで描画しているため、環境データが無い週でも
               カードを消さず空状態を出させる(showEmptyState)。消すと見出しだけが残る。 */
            <DeferUntilVisible fallback={<EnvironmentWindowCardSkeleton />}>
              <EnvironmentWindowCard
                userId={userId}
                totalRecords={totalRecords ?? 0}
                cohortWeek={cohort.cohortWeek}
                daysSinceSignup={cohort.daysSinceSignup}
                showEmptyState
              />
            </DeferUntilVisible>
          ) : (
            <DeferUntilVisible fallback={<WeeklyDeckUsagePanelSkeleton />}>
              <WeeklyDeckUsagePanel limit={5} />
            </DeferUntilVisible>
          )}
        </section>
      ),
    });
  }

  // 活動ログのカレンダー
  sections.push({
    id: "calendar",
    label: "活動ログのカレンダー",
    // サーバが描くのは骨格だけ(下の DeferUntilVisible)
    deferred: true,
    node: (
      <section key="calendar" className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-default-700">活動ログのカレンダー</h2>
        {/* 画面外。近づくまでマウントしない(DeferUntilVisible 参照) */}
        <DeferUntilVisible fallback={<DashboardCalendarSkeleton />}>
          <DashboardCalendar userId={userId} />
        </DeferUntilVisible>
      </section>
    ),
  });

  /*
   * pinned に並べたカードのID。次回のホームの骨格を同じ構成で出すため、
   * DashboardSections が実際に描いた並びとして cookie に残す(utils/dashboardLayout)。
   * 下の pinned の中身と順序を揃えること。
   */
  // user の取得に失敗してもプロフィールカードのIDは外さない。外すとその並びが cookie に残り、
  // 次回以降の読み込み骨格からもプロフィールカードが消えてしまう
  const pinnedIds: DashboardBlockId[] = [
    // 相棒デッキがあるかで骨格の背丈が変わるので、描いたほうのIDを残す(取れなかったときは
    // カードが自分で取りに行くので、あるものとして扱う)
    panels.partnerDeck === null ? "profile" : "profile_with_deck",
    // 使用デッキの行があるかで骨格の背丈が変わるので、描いたほうのIDを残す
    ...(recordingNow
      ? ([
          !recordingNow.deck
            ? "recording_now_no_deck"
            : recordingNow.nextTries.length > 0
              ? "recording_now_with_try"
              : "recording_now",
        ] as const)
      : []),
    // 案A・案B。当日の「次の対戦」はボタンのぶん背が高いので、描いたほうのIDを残す
    ...(nextGym?.kind === "prompt" ? (["next_gym_prompt"] as const) : []),
    ...(nextGym?.kind === "battle"
      ? ([nextGym.isToday ? "next_battle_today" : "next_battle"] as const)
      : []),
    ...(showFirstRecordCta ? (["first_record_cta"] as const) : []),
    // レポートへのリンクがあるかで骨格の背丈が変わるので、描いたほうのIDを残す
    ...(winback && env
      ? ([winbackLastEnvironment ? "winback_with_report" : "winback"] as const)
      : []),
    ...(combinedAtTop ? (["env_window"] as const) : []),
  ];

  const recentRecords = (
    <section key="recent-records" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-default-700">最近の記録</h2>
        <LinkButton
          href="/records"
          size="sm"
          variant="light"
          color="primary"
          radius="full"
          className="text-xs font-bold h-7 px-3"
        >
          すべて見る
        </LinkButton>
      </div>
      {/* ページ末尾。近づくまでマウントせず、記録とその周辺情報の取得を初期表示から外す。
          骨格の外枠は Records の一覧グリッド(desktopColumns=3)と同じ指定にする */}
      <DeferUntilVisible
        fallback={
          <div className="grid grid-cols-1 w-full gap-3 lg:grid-cols-2 xl:grid-cols-3 lg:gap-x-6">
            <RecordCardSkeletons
              desktopColumns={3}
              count={DASHBOARD_RECENT_RECORDS_LIMIT}
            />
          </div>
        }
      >
        <Records
          event_type="all"
          disable_more_load={true}
          limit={DASHBOARD_RECENT_RECORDS_LIMIT}
          desktopColumns={3}
        />
      </DeferUntilVisible>
    </section>
  );

  return (
    <>
      <div className="pt-3 lg:pt-9 xl:pt-9 max-w-2xl lg:max-w-6xl xl:max-w-7xl mx-auto w-full">
        <DashboardSections
          userId={userId}
          initialBadges={panels.badges}
          pinnedIds={pinnedIds}
          trailingId="recent_records"
          initialSectionLayout={
            storedLayout ? splitDashboardLayout(storedLayout).sections : undefined
          }
          pinned={
            <div className="flex flex-col gap-3 lg:gap-6">
                {/*
                ユーザ情報が取れなかった(上流の失敗・無応答)ときは、枠ごと消さずに骨格を残す。
                消すと下のカードが繰り上がって配置が崩れ、ユーザ情報の場所も分からなくなる。
                */}
                {user ? (
                <UserProfileCard
                  key="pinned"
                  user={user}
                  isDevEnv={isDevEnv()}
                  userCreatedAt={
                    user.created_at != null ? String(user.created_at) : undefined
                  }
                  initialStat={panels.monthlyStat}
                  initialYearMonth={panels.yearMonth}
                  initialExcludeDefaultMatches={panels.excludeDefaultMatches}
                  initialStatsVisible={statsVisible}
                  initialUserPlayer={panels.userPlayer}
                  initialPartnerDeck={panels.partnerDeck}
                />
                ) : (
                <UserProfileCardSkeleton
                  isDevEnv={isDevEnv()}
                  withPartnerDeck={panels.partnerDeck !== null}
                />
                )}
                {/*
                いま記録中のイベントがあれば、プロフィールカードの直後に置く。
                大会の合間に2戦目・3戦目を足すまでを1タップにするのが目的なので、
                ホームを開いた時点で目に入る位置に固定する(並べ替え・非表示の対象にしない)。
                出す条件(今日のイベント / 最後の動きから6時間・対戦0件なら18時間 / 未クローズ)は
                サーバ側で判定済み(utils/recordingNowServer)。
                */}
                {recordingNow && (
                <RecordingNowCard
                  record={recordingNow.record}
                  eventTitle={recordingNow.eventTitle}
                  eventIconUrl={recordingNow.eventIconUrl}
                  venue={recordingNow.venue}
                  deck={recordingNow.deck}
                  summary={recordingNow.summary}
                  nextTries={recordingNow.nextTries}
                  lastActiveAt={recordingNow.lastActiveAt}
                  windowMs={recordingNow.windowMs}
                  // 経過時間はサーバで一度組み立てて渡す。クライアントで初期値を
                  // 計算するとハイドレーションの前後で文言がずれることがある
                  initialElapsedLabel={formatElapsedDuration(recordingNow.lastActiveAt)}
                />
                )}
                {/*
                「始めた人の2週目」の案(SECOND_WEEK_PLAN.md)。記録中カードと同じ場所に、
                記録中でないときだけ出る(並べ替え・非表示の対象にしない)。
                */}
                {nextGym?.kind === "prompt" && (
                <NextGymPromptCard
                  placement="home"
                  recordId={nextGym.prompt.recordId}
                  shop={nextGym.prompt.shop}
                  nextEvent={nextGym.prompt.nextEvent}
                />
                )}
                {nextGym?.kind === "battle" && (
                <NextBattleCard event={nextGym.event} isToday={nextGym.isToday} />
                )}
                {/*
                施策0-6 止血: 記録0件のユーザーにだけ、プロフィールカードの直後に
                最初の1件を促すCTAを出す。DashboardSections の sections に混ぜると
                多段組(columns-2)や並べ替え・非表示の対象になってしまうため、pinned 内に
                プロフィールカードと並べて固定で描画する。
                */}
                {showFirstRecordCta && (
                <FirstRecordCtaCard
                  cohortWeek={cohort.cohortWeek}
                  daysSinceSignup={cohort.daysSinceSignup}
                />
                )}
                {/*
                施策D-4 ウィンバック: 直前の4週すべてで対戦していない人に、プロフィールカードの
                直後で記録の再開を促す。CTA 0-6 と同じ理由で pinned 内に固定で描画する
                (記録0件の人には出ないので、CTA 0-6 と同時には出ない)。
                環境の名前はマスタ(今日の環境)から出し、決め打ちしない。
                */}
                {winback && env && (
                <WinbackCard
                  lastWeek={winback.lastWeek}
                  emptyWeeks={winback.emptyWeeks}
                  environmentTitle={env.title}
                  environmentFrom={toJSTDateString(env.from_date)}
                  lastEnvironment={
                    winbackLastEnvironment
                      ? { id: winbackLastEnvironment.id, title: winbackLastEnvironment.title }
                      : null
                  }
                />
                )}
                {/*
                組み合わせパネル(環境ウィンドウ E-2 ＋ 対戦環境分析): 記録3件未満のユーザーには
                プロフィールカードの直後(CTA 0-6 の直後)に固定で並べ、価値を前倒しで見せる。
                3件以上のユーザーには pinned では出さず「対戦環境分析」セクション位置に出す。
                */}
                {combinedAtTop && (
                <EnvironmentWindowCard
                  userId={userId}
                  totalRecords={totalRecords ?? 0}
                  cohortWeek={cohort.cohortWeek}
                  daysSinceSignup={cohort.daysSinceSignup}
                />
                )}
            </div>
          }
          sections={sections}
          trailing={recentRecords}
        />
      </div>

      {/*
        記録0件のユーザーには、ホームを開いた直後にクイックスタートを前に出す。
        プロフィールカードの取得結果(user)に依存しない導線なので、pinned の外に置く。
      */}
      {showQuickStartModal && (
        <QuickStartModal
          cohortWeek={cohort.cohortWeek}
          daysSinceSignup={cohort.daysSinceSignup}
        />
      )}

      <Footer />
    </>
  );
}
