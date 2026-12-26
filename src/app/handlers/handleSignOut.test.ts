// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

import { handleSignOut } from "@app/handlers/handleSignOut";
import { MATCH_DRAFTS_KEY, emptyMatchForm, saveMatchDraft } from "@app/utils/matchDraft";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("next-auth/react", () => ({ signOut }));
vi.mock("@app/hooks/usePushSubscription", () => ({ detachPushSubscriptionOnSignOut: vi.fn() }));
vi.mock("@firebase/client", () => ({ firebaseClientAuth: { signOut: vi.fn() } }));

afterEach(() => window.localStorage.clear());

it("ログアウトすると、書きかけの対戦を端末に残さない", async () => {
  saveMatchDraft("r1", { ...emptyMatchForm(), memo: "a" });
  expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).not.toBeNull();

  // 画面が切り替わる(ページごと移る)前に消えていること
  signOut.mockImplementation(() => {
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
  });
  await handleSignOut();

  expect(signOut).toHaveBeenCalledTimes(1);
});
