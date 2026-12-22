// 日次の利用シグナル（user_daily_activities）を送る共通処理。
//
// 元は DailyActivityBeacon の内部実装だったが、ルートからは判定できないシグナル
// （空状態CTAの表示・モーダルで開くフォーム）もコンポーネントから送る必要が出たため、
// 当日1回に間引く仕組みごとここへ切り出した。
// カテゴリ名は core-apiserver の entity.UserDailyActivityCategories と一致させること。

// サイトを開いたこと自体を表すカテゴリ。全ページで必ず送る。
export const ACTIVITY_VISIT = "visit";

// 端末・起動方法から決まるカテゴリ（ルート判定ではないため CATEGORY_RULES とは別扱い）。
export const ACTIVITY_STANDALONE = "standalone";
export const ACTIVITY_PUSH_CAPABLE = "push_capable";

// 初回記録ファネルのステップ（engagement-weekly-2026-09-14.md §5.6）。
// 「記録したか/しなかったか」の2値では、W0記録率が7コホート動かない理由を絞れないため、
// 登録 → visit → onboarding_cta → record_form → records の5段で落ちどころを見る。
export const ACTIVITY_ONBOARDING_CTA = "onboarding_cta";
export const ACTIVITY_RECORD_FORM = "record_form";
export const ACTIVITY_DECK_FORM = "deck_form";

// 記録フォーム(record_form)を開いてから保存するまでのどこで止まったか
// (engagement-weekly-2026-12-14.md §5.3。送るのは hooks/useRecordFormSteps)。
//   record_form_filled … 必須項目がそろい、保存を押せる状態になった
//   record_form_deck   … 使用デッキが選ばれていた(任意の項目なので脇の列として読む)
//   record_form_submit … 保存を押した
export const ACTIVITY_RECORD_FORM_FILLED = "record_form_filled";
export const ACTIVITY_RECORD_FORM_DECK = "record_form_deck";
export const ACTIVITY_RECORD_FORM_SUBMIT = "record_form_submit";

// D-4(ウィンバック)の効果測定(D4_WINBACK_PLAN.md §5.3)。
// 登録済みの人が戻ってきても UTM では数えられないため、「おかえりカードを見た日」と
// 「呼び戻しのリンクに着地した日」を残し、7日以内に記録したかを records と突き合わせる。
export const ACTIVITY_WINBACK_CARD = "winback_card";
export const ACTIVITY_WINBACK_LANDING = "winback_landing";

// 「始めた人の2週目」を上げる案(SECOND_WEEK_PLAN.md §4)の効果測定。
// 案内を見た日・案内から Myジムを登録した日・「次の対戦」カードを見た日を残し、
// 翌週も記録したかを records と突き合わせる(Myジムの登録日だけでは、パネルからの登録と
// 案内からの登録を見分けられないため)。
//   next_gym_prompt   … 案A「次はどこで対戦する？」を見た(記録の詳細画面・ホーム)
//   next_gym_register … 案Aから Myジムを登録した
//   next_battle_card  … 案B ホームの「次の対戦」を見た
export const ACTIVITY_NEXT_GYM_PROMPT = "next_gym_prompt";
export const ACTIVITY_NEXT_GYM_REGISTER = "next_gym_register";
export const ACTIVITY_NEXT_BATTLE_CARD = "next_battle_card";

// 勝ち越せなかった記録に出す「次に向けて」のカード(SECOND_WEEK_PLAN.md §6.5 案8)の効果測定。
//   next_step_card   … カードを見た
//   next_step_action … カードの中の入口(入賞デッキ・比較・次に試すことを書く)のどれかを押した
export const ACTIVITY_NEXT_STEP_CARD = "next_step_card";
export const ACTIVITY_NEXT_STEP_ACTION = "next_step_action";

// 呼び戻しの投稿に付ける utm_campaign の接頭辞。X の投稿文(x-post スキル)でもこの形を使う。
export const WINBACK_UTM_CAMPAIGN_PREFIX = "winback_";

// いまの URL が呼び戻しのリンクからの着地か(utm_campaign が winback_ で始まる)。
// ログインして元のページへ戻った直後は、戻り先の URL にクエリがそのまま残っている
// (utils/signInReturn が path+query を保つ)ので、ここで拾える。
export function isWinbackLanding(search: string): boolean {
  const campaign = new URLSearchParams(search).get("utm_campaign") ?? "";
  return campaign.startsWith(WINBACK_UTM_CAMPAIGN_PREFIX);
}

const KEY_PREFIX = "vsrec:daily-activity:";

// JSTの当日を "YYYY-MM-DD" で得る。端末のタイムゾーンに依存させない
// （サーバ側もJSTの当日で行を作るため、日付境界の解釈を揃える）。
function todayJST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
}

// 当日まだ送っていないカテゴリだけを1リクエストにまとめて送る。
//
// 素直に毎マウントで叩くとSPA遷移のたびにリクエストが飛ぶため、localStorageに
// カテゴリごとの最終送信日を持たせて間引き、実質「1ユーザー1日1リクエスト」に収める。
// （view数を正確に測りたくなったらこの間引きを外し、サーバ側の加算に任せる）
export async function sendDailyActivity(categories: string[]): Promise<void> {
  const today = todayJST();

  let pending: string[];
  try {
    pending = categories.filter((category) => {
      return localStorage.getItem(KEY_PREFIX + category) !== today;
    });
  } catch {
    // localStorage が使えない環境（プライベートウィンドウ等）では間引きを諦めて送る。
    // 計測が増えるぶんには集計側が日次で丸めるので害がない
    pending = categories;
  }

  if (pending.length === 0) {
    return;
  }

  try {
    const res = await fetch("/api/users/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categories: pending }),
      keepalive: true,
    });

    // 送信できたぶんだけ当日送信済みとして記録する。
    // 失敗時は何も書かないので、次のページ遷移で再試行される。
    if (res.ok) {
      try {
        pending.forEach((category) => localStorage.setItem(KEY_PREFIX + category, today));
      } catch {
        // 書けなくても計測そのものは済んでいるので無視する
      }
    }
  } catch {
    // 計測の失敗はUXに影響させない（トーストも出さずリトライもしない）
  }
}
