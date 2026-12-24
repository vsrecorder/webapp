"use client";

import { useRef, useState, useEffect } from "react";

import { SetStateAction, Dispatch } from "react";

import { useRouter } from "next/navigation";

import {
  ModalContent,
  ModalHeader,
  ModalBody,
  useDisclosure,
  Button,
  Card,
  CardBody,
  addToast,
} from "@heroui/react";
import { DropdownTrigger, DropdownMenu, DropdownItem } from "@heroui/dropdown";

import {
  LuEllipsisVertical,
  LuExternalLink,
  LuTrash2,
  LuLayers,
  LuShare2,
} from "react-icons/lu";

import { Dropdown } from "@app/components/atoms/AppDropdown";
import { Modal } from "@app/components/atoms/AppModal";
import RecordHero from "@app/components/organisms/Record/Hero/RecordHero";
import BoardPanel from "@app/components/organisms/Record/BoardPanel";
import RecordSettingList from "@app/components/organisms/Record/RecordSettingList";
import Matches from "@app/components/organisms/Match/Matches";
import UsedDeckById from "@app/components/organisms/Deck/UsedDeckById";

import DeleteRecordModal from "@app/components/organisms/Record/Modal/DeleteRecordModal";
import ShareRecordModal from "@app/components/organisms/Record/Modal/ShareRecordModal";

import { MatchGetResponseType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";
import { OfficialEventGetByIdResponseType } from "@app/types/official_event";
import { TonamelEventGetByIdResponseType } from "@app/types/tonamel_event";
import { UnofficialEventGetByIdResponseType } from "@app/types/unofficial_event";
import { DeckGetByIdResponseType } from "@app/types/deck";

import { summarizeMatches } from "@app/utils/matchStats";
import { prefetchRecordSkeletonHint } from "@app/utils/recordSkeletonHint";
import { deckAnchorId } from "@app/utils/deckModalReopen";
import { saveReturnAnchorTop, writeReturnTarget } from "@app/utils/returnTarget";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import { useRecordMatches } from "@app/hooks/useRecordMatches";
import { useRecordNextStep } from "@app/hooks/useRecordNextStep";
import { useRecordNextTries } from "@app/hooks/useRecordNextTries";
import { useModalEntered } from "@app/hooks/useModalEntered";
import { closingPassthroughClassNames } from "@app/utils/modal";

// シェアのポスト文組み立てに必要なイベント・デッキ情報の取得

async function fetchOfficialEventForShare(
  id: number,
): Promise<OfficialEventGetByIdResponseType> {
  const res = await fetch(`/api/official_events/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

async function fetchTonamelEventForShare(
  id: string,
): Promise<TonamelEventGetByIdResponseType> {
  const res = await fetch(`/api/tonamel_events/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

async function fetchUnofficialEventForShare(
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

async function fetchDeckForShare(id: string): Promise<DeckGetByIdResponseType> {
  const res = await fetch(`/api/decks/${id}`, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
}

// コンポーネント

/*
 * 前回の「次に試すこと」と、対戦の下に出る案内(「次はどこで対戦する？」「次に向けて」)を、
 * 記録詳細ページへ移る前に取っておく。モーダルには出さない。
 * 詳細ページのカードを、骨格の時点から出すためのもの(骨格の手がかりとして覚える)。
 */
function DetailPrefetch({
  record,
  matches,
}: {
  record: RecordGetByIdResponseType;
  // 対戦一覧。取得前・取得失敗は null
  matches: MatchGetResponseType[] | null;
}) {
  useRecordNextTries({
    recordId: record.id,
    deckId: record.deck_id,
    eventDate: record.event_date,
  });
  useRecordNextStep(record, matches);

  return null;
}

type Props = {
  record: RecordGetByIdResponseType;
  setRecord: Dispatch<SetStateAction<RecordGetByIdResponseType | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  // 親モーダル（デッキの記録一覧モーダル）の中で開く場合 true。
  // 親モーダルのバックドロップと重なって暗さが累積するのを防ぐため、
  // このモーダル側のバックドロップを透明にする。
  nestedInModal?: boolean;
};

export default function DisplayRecordModal({
  record,
  setRecord,
  isOpen,
  onOpenChange,
  onClose,
  nestedInModal = false,
}: Props) {
  const router = useRouter();

  const {
    isOpen: isOpenForDeleteRecordModal,
    onOpen: onOpenForDeleteRecordModal,
    onOpenChange: onOpenChangeForDeleteRecordModal,
  } = useDisclosure();

  const {
    isOpen: isOpenForShareModal,
    onOpen: onOpenForShareModal,
    onOpenChange: onOpenChangeForShareModal,
    onClose: onCloseForShareModal,
  } = useDisclosure();

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // 記録の設定(レギュレーション / タグ / 戦績集計)を触っている最中かどうか。
  // 変更シートを開いている間と、切り替えAPIの実行中が該当する。
  // この間に閉じられると、シートごと消えたり、更新結果(集計対象外バナーの出現/消失)や
  // 失敗トーストを確認できないまま画面から消えてしまうため、閉じる操作を受け付けない。
  const [isSettingBusy, setIsSettingBusy] = useState(false);

  // 戦績パネルの裏面(貢献度)の表示状態。シェア画像は画面外に別の RecordHero を
  // 描画して撮るため、画面と同じ面を撮れるよう状態はここで持ちシェア側にも渡す。
  const [showSynergy, setShowSynergy] = useState(false);
  // シェアモーダルでポスト文を組み立てるための取得済みデータ
  const [shareOfficialEvent, setShareOfficialEvent] =
    useState<OfficialEventGetByIdResponseType | null>(null);
  const [shareTonamelEvent, setShareTonamelEvent] =
    useState<TonamelEventGetByIdResponseType | null>(null);
  const [shareUnofficialEvent, setShareUnofficialEvent] =
    useState<UnofficialEventGetByIdResponseType | null>(null);
  const [shareDeck, setShareDeck] = useState<DeckGetByIdResponseType | null>(null);

  // 対戦一覧を親で一元管理し、ヒーローの戦績と対戦結果表示で共有する。
  // 取得に失敗したときは空配列にせず failed で伝える(0件と混ぜない)
  const {
    matches,
    setMatches,
    loading: loadingMatches,
    failed: matchesFailed,
    isRetrying: retryingMatches,
    retry: retryMatches,
  } = useRecordMatches(record.id);
  const stats = summarizeMatches(matches ?? []);

  useEffect(() => {
    if (!record) return;

    let officialEvent: OfficialEventGetByIdResponseType | null = null;
    let tonamelEvent: TonamelEventGetByIdResponseType | null = null;
    let unofficialEvent: UnofficialEventGetByIdResponseType | null = null;
    let deck: DeckGetByIdResponseType | null = null;

    const tasks: Promise<void>[] = [];

    if (record.official_event_id !== 0) {
      tasks.push(
        fetchOfficialEventForShare(record.official_event_id)
          .then((d) => {
            officialEvent = d;
          })
          .catch(() => {}),
      );
    } else if (record.tonamel_event_id !== "") {
      tasks.push(
        fetchTonamelEventForShare(record.tonamel_event_id)
          .then((d) => {
            tonamelEvent = d;
          })
          .catch(() => {}),
      );
    } else if (record.unofficial_event_id !== "") {
      tasks.push(
        fetchUnofficialEventForShare(record.unofficial_event_id)
          .then((d) => {
            unofficialEvent = d;
          })
          .catch(() => {}),
      );
    }

    if (record.deck_id) {
      tasks.push(
        fetchDeckForShare(record.deck_id)
          .then((d) => {
            deck = d;
          })
          .catch(() => {}),
      );
    }

    Promise.all(tasks).then(() => {
      setShareOfficialEvent(officialEvent);
      setShareTonamelEvent(tonamelEvent);
      setShareUnofficialEvent(unofficialEvent);
      setShareDeck(deck);
    });
  }, [record]);

  const attachHeader = useModalDragToClose(onClose, { disabled: isSettingBusy });

  // 入場アニメーションが着地するまで true にならない。着地前に実データの差し替え
  // (大きなコミット)が走るとシートの動きが止まるため、それまで重い子には
  // スケルトンを出し続けさせる(取得自体はマウント直後から並行して走る)。
  const entered = useModalEntered(isOpen);

  // Escキーなど HeroUI 側からの閉じる要求も、設定の操作中は無視する。
  const handleOpenChange = () => {
    if (isSettingBusy) return;
    onOpenChange();
  };

  // シェアのデッキ画像(2枚目)をキャプチャするための実DOM参照
  const deckCardRef = useRef<HTMLDivElement>(null);

  /*
   * シェアモーダルを開く。対戦一覧を取得できていないときは開かない。
   * シェア画像は対戦結果を含めて撮るため、揃うまで「シェアする」が押せないまま
   * 待ち続けることになる(取り直しは上の対戦結果パネルから行う)。
   */
  const openShareModal = () => {
    if (matchesFailed) {
      addToast({
        title: "対戦結果を読み込めていません",
        description: "対戦結果を再読み込みしてからシェアしてください",
        color: "warning",
        timeout: 5000,
      });
      return;
    }
    onOpenForShareModal();
  };

  return (
    <>
      <ShareRecordModal
        record={record}
        setRecord={setRecord}
        stats={stats}
        showSynergy={showSynergy}
        matches={matches}
        officialEvent={shareOfficialEvent}
        tonamelEvent={shareTonamelEvent}
        unofficialEvent={shareUnofficialEvent}
        deck={shareDeck}
        deckCardRef={deckCardRef}
        isOpen={isOpenForShareModal}
        onOpenChange={onOpenChangeForShareModal}
        onClose={onCloseForShareModal}
      />

      <DeleteRecordModal
        record={record}
        setRecord={setRecord}
        isOpen={isOpenForDeleteRecordModal}
        onOpenChange={onOpenChangeForDeleteRecordModal}
      />

      <Modal
        isOpen={isOpen}
        onClose={() => {}}
        onOpenChange={handleOpenChange}
        size="md"
        placement="bottom"
        hideCloseButton
        backdrop={nestedInModal ? "transparent" : "opaque"}
        isDismissable={false}
        isKeyboardDismissDisabled={isSettingBusy}
        className="z-20 h-[calc(100dvh-104px)] max-h-[calc(100dvh-104px)] mt-26 my-0 rounded-b-none overscroll-contain"
        classNames={{
          base: "sm:max-w-full lg:max-w-2xl",
          ...closingPassthroughClassNames(isOpen),
        }}
      >
        <ModalContent>
          {() => (
            <>
              {/* ドロップダウン表示中の背景オーバーレイ（記録ページの3点メニューと同様のぼかし）
                  ※ HeroUI の Modal は wrapper/backdrop が z-50 固定のため、Modal の外側に
                  置くと常にモーダル本体の裏に隠れてしまう。ここでは position:relative な
                  ダイアログ本体（base）の直下に absolute で重ね、本体内でのみ完結させる。 */}
              {isDropdownOpen && (
                <div
                  className="absolute inset-0 z-40 bg-black/40 backdrop-blur-[1px] transition-opacity duration-200"
                  onClick={() => setIsDropdownOpen(false)}
                  // メニュー表示中のオーバーレイ上のドラッグでモーダルごと閉じないようにする
                  // (タップでメニューを閉じる操作だけにする。useModalDragToClose の除外属性)
                  data-sheet-drag="ignore"
                />
              )}

              {/* スワイプ検知 */}
              <ModalHeader
                ref={attachHeader}
                className={`px-3 py-3 flex flex-col gap-1 touch-none ${
                  isSettingBusy ? "cursor-not-allowed" : "cursor-grab"
                }`}
              >
                {/* スワイプバー */}
                <div className="mx-auto h-1 w-32 mb-1.5 rounded-full bg-default-300" />

                {/* 両端配置 */}
                <div className="flex items-center justify-between w-full">
                  <div>記録情報</div>

                  {/* 右側の操作: シェア(独立アイコン) + 3点メニュー
                      (マウス主体の端末で AppModal が右上に出す × との間隔は AppModal 側が確保する) */}
                  <div className="flex items-center gap-1 -translate-y-3">
                    {/* シェア: プライマリ色で強調した独立アイコン(3点メニューから分離) */}
                    <Button
                      isIconOnly
                      size="sm"
                      radius="full"
                      className="bg-primary/10 text-primary"
                      aria-label="この記録をシェアする"
                      onPress={() => openShareModal()}
                    >
                      <LuShare2 className="text-lg" />
                    </Button>

                    {/* 3点メニュー(詳細・編集ページ / 削除) */}
                    <Dropdown
                      isOpen={isDropdownOpen}
                      onOpenChange={setIsDropdownOpen}
                      // HeroUI 側の「メニュー外押下で閉じる」を無効化する。
                      // これを有効にしたままだと、押下時にオーバーレイが先に消えてしまい、
                      // 直後のクリックが背後の要素に着弾してしまう。
                      // クローズはオーバーレイの onClick に一本化し、クリックをオーバーレイに消費させる。
                      shouldCloseOnInteractOutside={() => false}
                    >
                      <DropdownTrigger>
                        <Button
                          isIconOnly
                          variant="light"
                          size="sm"
                          className="text-default-500"
                          aria-label="メニューを開く"
                        >
                          <LuEllipsisVertical className="text-xl" />
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label="記録の操作">
                        <DropdownItem
                          key="detail"
                          startContent={<LuExternalLink />}
                          onPress={() => {
                            const eventType =
                              record.official_event_id !== 0
                                ? "official"
                                : record.tonamel_event_id !== ""
                                  ? "tonamel"
                                  : "unofficial";
                            // 戻ってきたときにこのモーダルを開き直すための対象。今表示している一覧
                            // (このモーダルの持ち主)には受け取らせない(writeReturnTarget)。
                            // 受け取るとその場で開き直してフラグを消し、詳細ページへ何も渡らない
                            writeReturnTarget("reopenModalEventType", eventType);
                            writeReturnTarget("reopenModalRecordId", record.id);
                            // 戻ったときに元の位置(このカードがあった画面上の高さ)へ戻すため
                            saveReturnAnchorTop(`record-card-${record.id}`);
                            // デッキの記録一覧モーダル内から開いた場合は、戻り遷移で
                            // デッキモーダル＋記録一覧モーダルを再開するため deck.id も保存する。
                            const activeDeckId = sessionStorage.getItem(
                              "activeDeckRecordsModalDeckId",
                            );
                            if (activeDeckId) {
                              saveReturnAnchorTop(deckAnchorId(activeDeckId));
                              writeReturnTarget(
                                "reopenDeckModalDeckId",
                                activeDeckId,
                              );
                              // この経路は記録一覧モーダルまで開き直す
                              // （デッキモーダルの「詳細」「記録する」経路では立てない）
                              writeReturnTarget(
                                "reopenDeckModalWithRecords",
                                "1",
                              );
                              // アーカイブ状態も引き継ぐ（戻り時のタブ切り替え用）
                              const activeArchived = sessionStorage.getItem(
                                "activeDeckRecordsModalArchived",
                              );
                              if (activeArchived) {
                                writeReturnTarget(
                                  "reopenDeckModalArchived",
                                  activeArchived,
                                );
                              }
                            }
                            // 対戦一覧などが届く前に押されたら、足りない手がかりを取りに行く
                            prefetchRecordSkeletonHint(record.id);
                            router.push(`/records/${record.id}`);
                          }}
                        >
                          詳細・編集ページを開く
                        </DropdownItem>
                        <DropdownItem
                          key="delete"
                          startContent={<LuTrash2 />}
                          color="danger"
                          className="text-danger"
                          onPress={() => onOpenForDeleteRecordModal()}
                        >
                          この記録を削除する
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </div>
                </div>
              </ModalHeader>

              <DetailPrefetch record={record} matches={matchesFailed ? null : matches} />

              <ModalBody className="px-1 pb-6 gap-4 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none">
                {/* ヒーロー：イベント情報＋戦績(勝率リング・勝敗)＋使用デッキ＋対戦結果＋集計対象外バナー */}
                <div className="px-1">
                  <RecordHero
                    record={record}
                    setRecord={setRecord}
                    stats={stats}
                    loadingStats={loadingMatches}
                    statsError={matchesFailed}
                    holdSkeleton={!entered}
                    showSynergy={showSynergy}
                    onToggleSynergy={() => setShowSynergy((prev) => !prev)}
                    matchesSlot={
                      <Matches
                        record={record}
                        matches={matches}
                        setMatches={setMatches}
                        loading={loadingMatches}
                        error={matchesFailed}
                        onRetry={retryMatches}
                        isRetrying={retryingMatches}
                        enableCreateMatchModalButton={false}
                        enableUpdateMatchModalButton={false}
                        flat={true}
                      />
                    }
                  />
                </div>

                {/* ボード：デッキ情報(見るもの)と、設定(変えるもの)をカードで分ける。
                    デッキ情報はヒーロー内の「使用デッキ」(デッキ名とスプライト)に対して、
                    中身(デッキコード・カード一覧)を見るための区画なので名前で区別する。
                    モーダルは画面の高さが端末に固定されているため、設定はコントロールを
                    開いたままにせず、現在値だけの行にして変更はシートで行う。

                    使用デッキが未登録のときは区画ごと出さない(記録詳細ページと同じ)。
                    見る中身がまだ無く、ヒーローの「使用デッキ(未登録)」と二重になるため。
                    登録は3点メニューの「詳細・編集ページを開く」から行う。 */}
                <div className="flex flex-col gap-4 px-1">
                  {record.deck_id && (
                    <Card shadow="sm" className="w-full overflow-hidden">
                      <CardBody className="p-0">
                        <BoardPanel icon={<LuLayers />} label="デッキ情報">
                          <div ref={deckCardRef}>
                            <UsedDeckById
                              record={record}
                              setRecord={setRecord}
                              enableUpdateUsedDeckModal={false}
                              enableCardList={true}
                              holdSkeleton={!entered}
                            />
                          </div>
                        </BoardPanel>
                      </CardBody>
                    </Card>
                  )}

                  <RecordSettingList
                    record={record}
                    setRecord={setRecord}
                    onBlockCloseChange={setIsSettingBusy}
                  />
                </div>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
