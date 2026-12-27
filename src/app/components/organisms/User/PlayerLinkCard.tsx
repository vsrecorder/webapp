"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardBody, Button, useDisclosure } from "@heroui/react";
import { LuTriangleAlert, LuIdCard } from "react-icons/lu";

import PanelHeading from "@app/components/atoms/PanelHeading";
import LinkPlayerIdModal from "@app/components/organisms/User/Modal/LinkPlayerIdModal";
import { isPlayerLinkLocked, isValidPlayerId } from "@app/utils/playerId";
import { UserPlayerType } from "@app/types/user_player";
import { savePlayerLinkedCache, usePlayerLinkedHint } from "@app/utils/playerLinkCache";
import { triggerPlayerLinkChanged } from "@app/utils/playerLinkEvents";
import { formatJSTDateNumeric } from "@app/utils/date";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import { noteServerSnapshot } from "@app/utils/serverSnapshot";

type Props = {
  // サーバ(ページ)が取って渡した連携状態。null は未連携、undefined はサーバで取れなかった
  // (カードが自分で取る。機能を止めているときもこちら)
  initial?: UserPlayerType | null;
  // それを取った時刻(ミリ秒)。取りたてでなければ、マウント直後に裏で取り直す
  initialFetchedAt?: number | null;
};

type FetchResult = { data: UserPlayerType | null; known: boolean; disabled: boolean };

async function fetchUserPlayer(): Promise<FetchResult> {
  const r = await fetch("/api/usersplayers", { cache: "no-store" });
  if (r.status === 503) {
    // 機能停止中は連携の有無が分からない
    return { data: null, known: false, disabled: true };
  }

  return {
    data: r.ok ? ((await r.json()) as UserPlayerType | null) : null,
    known: r.ok,
    disabled: false,
  };
}

export default function PlayerLinkCard({ initial, initialFetchedAt = null }: Props) {
  // サーバが渡した連携状態があれば、最初の描画から中身を出す(骨格を挟むと、ページを読み直す
  // たびにカードが一瞬骨格に戻ってちらつく。utils/userPageServer)
  const seeded = initial !== undefined;
  const [userPlayer, setUserPlayer] = useState<UserPlayerType | null>(initial ?? null);
  const [isLoading, setIsLoading] = useState(!seeded);
  const [isFeatureDisabled, setIsFeatureDisabled] = useState(false);
  // 前回の連携状態(スケルトンの高さを決めるためだけに使う)
  const linkedHint = usePlayerLinkedHint();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  /*
   * マウント時に一度だけ取る(取得中の初期値は上の useState で立てている)。
   *
   * サーバが渡した連携状態があるときは、それが取りたてなら取らない。取りたてでなければ
   * (「戻る」でルータキャッシュの描画結果が使い回されたとき)、出している中身のまま裏で取り直す。
   * 取り直しが失敗したときは、出している中身を残す(骨格や「未連携」に化けさせない)。
   */
  const fetched = useRef(false);
  useEffect(() => {
    const fresh = noteServerSnapshot("player_link", initialFetchedAt);
    if (fetched.current) return;
    fetched.current = true;

    if (seeded) {
      // サーバが取れた連携状態を、次の骨格の高さのために覚えておく(下の取得と同じ扱い)
      savePlayerLinkedCache(initial != null);
      if (fresh) return;
    }

    // 取り消しは付けない(開発時の StrictMode は effect を2回走らせるが、2回目は上の ref で
    // 抜けるので、1回目の取得を取り消すと結果を受け取る者がいなくなる)
    fetchUserPlayer()
      .then(({ data, known, disabled }) => {
        if (disabled) {
          setIsFeatureDisabled(true);
        } else if (known || !seeded) {
          setUserPlayer(data);
        }
        setIsLoading(false);
        // 機能停止中は連携の有無が分からないので、キャッシュは触らない
        if (known) savePlayerLinkedCache(data != null);
      })
      .catch(() => setIsLoading(false));
  }, [seeded, initial, initialFetchedAt]);

  // ダッシュボードの「連携する」リンク(?link_player=1)から遷移してきた場合はモーダルを自動で開く
  useEffect(() => {
    if (isLoading || isFeatureDisabled) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("link_player") !== "1") return;

    if (!isPlayerLinkLocked(userPlayer)) onOpen();

    params.delete("link_player");
    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, [isLoading, isFeatureDisabled, userPlayer, onOpen]);

  // 読み込み中のスケルトン。実カードは「見出し行(アイコン + ラベル)＋本文＋ボタン」の3段構成なので、
  // 同じ骨格・同じ余白で組む。各ブロックの高さはブラウザで実測した行ボックスに合わせてある。
  // 本文は未連携・機能停止中が text-xs の1行(16px)、連携済みはプレイヤーIDのチップ(32px)で
  // 16px 変わるため、前回の連携状態(linkedHint)で出し分ける。
  if (isLoading) {
    return (
      <Card className="shadow-md">
        <CardBody className="p-4 flex flex-col gap-3">
          {/* 見出し行(アイコン 16px + text-[0.5625rem] のラベル。行の高さはアイコンで決まる) */}
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 shrink-0 rounded-md bg-default-100 animate-pulse" />
            <div className="h-2.5 w-32 rounded-full bg-default-100 animate-pulse" />
          </div>
          {linkedHint ? (
            /* プレイヤーIDのチップ(px-3 py-2 + text-xs の1行 = 32px) */
            <div className="w-full h-8 rounded-xl bg-default-100 animate-pulse" />
          ) : (
            /* 「まだ連携されていません」(text-xs の1行 = 16px) */
            <div className="h-4 flex items-center">
              <div className="h-3 w-33 rounded-full bg-default-100 animate-pulse" />
            </div>
          )}
          {/* Button size="sm"(h-8 = 32px, rounded-small = 8px) */}
          <div className="w-full h-8 rounded-lg bg-default-100 animate-pulse" />
        </CardBody>
      </Card>
    );
  }

  if (isFeatureDisabled) {
    return (
      <Card className="shadow-md">
        <CardBody className="p-4 flex flex-col gap-3">
          <PanelHeading icon={LuIdCard}>プレイヤーズクラブ連携</PanelHeading>
          <span className="text-xs text-default-500">
            現在、この機能は一時的に停止しております。
          </span>
        </CardBody>
      </Card>
    );
  }

  const isLocked = isPlayerLinkLocked(userPlayer);
  // 形を確かめる前に登録された、形の合わないプレイヤーID(桁の打ち間違い・別のIDの貼り付け)。
  // シティリーグの入賞と結び付かないので、知らせてすぐ入れ直せるようにする
  const isMalformed = userPlayer != null && !isValidPlayerId(userPlayer.player_id);

  return (
    <>
      <Card className="shadow-md">
        <CardBody className="p-4 flex flex-col gap-3">
          <PanelHeading icon={LuIdCard}>プレイヤーズクラブ連携</PanelHeading>

          {userPlayer ? (
            <span className="px-3 py-2 rounded-xl bg-default-100 text-xs font-mono text-default-600 break-all">
              プレイヤーID:{userPlayer.player_id}
            </span>
          ) : (
            <span className="text-xs text-default-500">まだ連携されていません</span>
          )}

          {isMalformed && (
            <div className="flex items-start gap-2 text-xs text-warning-600 bg-warning-50 rounded-xl p-3">
              <LuTriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                登録されているプレイヤーIDの形が正しくありません(プレイヤーIDは
                <span className="font-bold">半角数字10桁</span>
                です)。このままではシティリーグの入賞と結び付かないので、入れ直してください。
              </span>
            </div>
          )}

          {isLocked && userPlayer && (
            <div className="flex items-start justify-center gap-2 text-xs text-warning-600 bg-warning-50 rounded-xl pt-3 pb-3">
              <LuTriangleAlert className="w-4 h-4 shrink-0" />
              <span>
                次に変更できるのは{" "}
                <span className="font-bold">
                  {formatJSTDateNumeric(userPlayer.locked_until)}
                </span>{" "}
                以降です。
              </span>
            </div>
          )}

          <Button
            color="primary"
            variant="solid"
            size="sm"
            isDisabled={isLocked}
            onPress={onOpen}
            className="font-bold"
          >
            {userPlayer ? "プレイヤーIDを変更" : "プレイヤーIDを連携"}
          </Button>
        </CardBody>
      </Card>

      <LinkPlayerIdModal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onLinked={(linked) => {
          setUserPlayer(linked);
          savePlayerLinkedCache(linked != null);
          // 同じページの称号カードは独立に連携状態を取っているので、取り直してもらう
          triggerPlayerLinkChanged();
          // 先読みしたホーム(ユーザ情報パネルの連携の案内・称号)には連携前の描画が残っているので捨てる
          refreshPrefetchedPages();
        }}
      />
    </>
  );
}
