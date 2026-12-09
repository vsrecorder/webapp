import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkUserExistence } from "./userExistence";

/*
 * Firebase の認証ユーザを消してよいかの判断材料。不可逆な削除につながるので、
 * absent は「3 回とも core-apiserver の JSON の 404」のときだけ返すことを確かめる。
 */

const fetchMock = vi.fn();

const jsonResponse = (status: number) =>
  new Response(JSON.stringify({}), {
    status,
    headers: { "content-type": "application/json" },
  });

const htmlNotFound = () =>
  new Response("<html>Not Found</html>", {
    status: 404,
    headers: { "content-type": "text/html" },
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VSRECORDER_UPSTREAM_ORIGIN", "http://core-apiserver.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

// 確認の間の待ち(1 秒)を進めながら結果を待つ
const run = async (uid: string) => {
  const promise = checkUserExistence(uid);
  await vi.advanceTimersByTimeAsync(5000);
  return promise;
};

describe("checkUserExistence", () => {
  it("3 回とも JSON の 404 なら absent", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(404));

    expect(await run("uid-1")).toBe("absent");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe("http://core-apiserver.test/api/v1beta/users/uid-1");
  });

  it("途中で 200 が返れば、そこで exists", async () => {
    fetchMock
      .mockImplementationOnce(async () => jsonResponse(404))
      .mockImplementationOnce(async () => jsonResponse(200));

    expect(await run("uid-1")).toBe("exists");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("HTML の 404(プロキシのエラーページ)が混じったら unknown", async () => {
    fetchMock
      .mockImplementationOnce(async () => jsonResponse(404))
      .mockImplementationOnce(async () => htmlNotFound())
      .mockImplementationOnce(async () => jsonResponse(404));

    expect(await run("uid-1")).toBe("unknown");
  });

  it("疎通に失敗した回があれば unknown(残りの回は確かめる)", async () => {
    fetchMock
      .mockImplementationOnce(async () => {
        throw new TypeError("fetch failed");
      })
      .mockImplementation(async () => jsonResponse(404));

    expect(await run("uid-1")).toBe("unknown");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("5xx が混じったら unknown", async () => {
    fetchMock
      .mockImplementationOnce(async () => jsonResponse(503))
      .mockImplementation(async () => jsonResponse(404));

    expect(await run("uid-1")).toBe("unknown");
  });
});
