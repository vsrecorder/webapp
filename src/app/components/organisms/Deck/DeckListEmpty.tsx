"use client";

import NextLink from "next/link";

import { Button, Link, Skeleton } from "@heroui/react";
import { LuArchive, LuChevronRight, LuPlus } from "react-icons/lu";

import KizunaMark from "@app/components/atoms/Kizuna/KizunaMark";
import TextSkeleton from "@app/components/atoms/TextSkeleton";

/*
 * デッキ一覧が0件のときの表示。実体(Decks)と骨格(DeckListPageSkeleton)で共有する。
 *
 * 骨格では、案内の中身を見えない形で敷いて同じ大きさの箱にする。文をそのまま見せないのは、
 * 前に開いたあとにデッキを登録していると、0件だと誤って伝えることになるため。
 */

// 骨格のときだけ、中身を同じ大きさの箱に置き換える。中にあるリンクやボタンは inert で触れなくする
function Block({
  skeleton,
  className,
  children,
}: {
  skeleton: boolean;
  // 箱の角丸。幅を決める必要があるときもここに足す
  className: string;
  children: React.ReactNode;
}) {
  if (!skeleton) return <div className={className}>{children}</div>;

  return (
    <Skeleton aria-hidden className={className}>
      <div inert>{children}</div>
    </Skeleton>
  );
}

// 利用中が0件。onRegister は「デッキを登録する」を押したとき
export function DeckListEmptyInUse({
  skeleton = false,
  onRegister,
}: {
  skeleton?: boolean;
  onRegister?: () => void;
}) {
  return (
    /*
     * デッキが1つも無いときの案内は1画面に収める。
     * この状態ではフローティング(＋/トップへ戻る)も隠れ、下に続くカードも無いので、
     * 縦に余ると画面下の空白へスクロールできるだけの画面になる(templates/Decks が
     * 収まるときは overflow を止める)。以前は py-10・段落2つ・2行の手順で約730pxあり、
     * iPhone 14 の Safari(可視高 664px)でも1.5画面ぶん溢れていた。
     * 余白と文字を詰め、灯と見出しを横に並べ、手順は1行ずつにして約400pxに収める。
     */
    <div className="flex w-full flex-col items-center justify-center gap-3 px-2.5 py-2 short:gap-2 short:py-1">
      {/* きずな訴求：デッキ登録を「対戦記録の管理」ではなく「デッキとのきずなを育てる第一歩」
          として動機づける。きずなLv.は過去の記録から算出されるため、早く始めるほど深くなる——
          という一点を、灯（KizunaMark）の視覚言語で伝え、詳細は /kizuna のLPへ送る。 */}
      <Block skeleton={skeleton} className="w-full max-w-sm rounded-2xl">
        <div className="w-full overflow-hidden rounded-2xl border border-amber-300/50 bg-linear-to-br from-amber-50 to-rose-50 dark:border-amber-400/20 dark:from-amber-950/40 dark:to-rose-950/30">
          <div className="flex flex-col items-center gap-2.5 px-3 py-3.5 text-center">
            {/* 背の低い画面(short: 可視高600px以下)ではバッジと下の導入の一文を畳み、
                iPhone SE の Safari(可視高約553px)でも案内全体が1画面に収まるようにする */}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-[0.6875rem] font-bold tracking-wider text-amber-700 dark:text-amber-300 short:hidden">
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500" />
              新機能「きずな」β版公開中
            </span>

            {/* 灯と見出しは縦積みだと約110px取るので、横に並べて見出し2行ぶん(約44px)に収める */}
            <div className="flex items-center gap-2.5">
              <KizunaMark
                size={36}
                className="shrink-0 drop-shadow-[0_0_14px_rgba(251,191,36,0.55)]"
              />
              <p className="text-left text-base font-black leading-snug text-foreground">
                最初のデッキと
                <br />
                きずなを育てよう
              </p>
            </div>

            {/* 「早く始めるほど深くなる」は別枠の帯にせず、同じ段落の中で強調して高さを抑える */}
            <p className="text-xs leading-relaxed text-default-600 dark:text-default-400">
              <span className="short:hidden">
                負けても握り続けた回数、組み直した夜、連れて行った大会。
              </span>
              <br />
              勝率では測れないデッキとの歩みが「きずなLv.」になります。
              <br />
              <span className="font-bold text-amber-800 dark:text-amber-200">
                1日でも早く始めるほど、深くなります。
              </span>
            </p>

            <NextLink
              href="/kizuna"
              className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700 transition-opacity hover:opacity-80 dark:text-amber-300"
            >
              きずなについて詳しく
              <LuChevronRight className="text-sm" />
            </NextLink>
          </div>
        </div>
      </Block>

      {/* 登録手順。見出し＋説明の2段だと1項目で約70px取るので、番号＋1文の1段にする。
          以前は「右下の「＋」ボタン」も案内していたが、デッキが1つも無い間はその
          フローティングを出さない(templates/Decks)ため、下のボタンだけを指す。 */}
      <div className="flex w-full max-w-sm flex-col gap-1.5">
        <p className="text-center text-[0.6875rem] font-bold uppercase tracking-wider text-default-400">
          {skeleton ? <TextSkeleton>デッキの登録方法</TextSkeleton> : "デッキの登録方法"}
        </p>
        <Block skeleton={skeleton} className="rounded-xl">
          <div className="flex items-center gap-2.5 rounded-xl bg-default-100 px-3 py-2">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-bold text-white">
              1
            </div>
            <p className="text-xs leading-snug text-default-600">
              <Link
                isExternal
                href="https://www.pokemon-card.com/deck/"
                className="text-xs text-primary"
                underline="always"
              >
                トレーナーズウェブサイト
              </Link>
              でデッキを作り、デッキコードを取得する
            </p>
          </div>
        </Block>
        <Block skeleton={skeleton} className="rounded-xl">
          <div className="flex items-center gap-2.5 rounded-xl bg-default-100 px-3 py-2">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-bold text-white">
              2
            </div>
            <p className="text-xs leading-snug text-default-600">
              下の
              <span className="font-bold text-foreground">「デッキを登録する」</span>
              から、デッキ名とデッキコードを貼り付ける
            </p>
          </div>
        </Block>
      </div>

      <Block skeleton={skeleton} className="rounded-full">
        <Button
          color="primary"
          size="md"
          radius="full"
          startContent={<LuPlus className="w-4 h-4" />}
          onPress={onRegister}
          className="font-bold shadow-md"
        >
          デッキを登録する
        </Button>
      </Block>
    </div>
  );
}

// アーカイブ済みが0件
export function DeckListEmptyArchived({ skeleton = false }: { skeleton?: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 gap-3">
      <Block skeleton={skeleton} className="rounded-full">
        <div className="p-4 rounded-full bg-default-100">
          <LuArchive className="w-10 h-10 text-default-400" />
        </div>
      </Block>
      <p className="font-bold text-default-500">
        {skeleton ? (
          <TextSkeleton>アーカイブ済みのデッキはありません</TextSkeleton>
        ) : (
          "アーカイブ済みのデッキはありません"
        )}
      </p>
    </div>
  );
}
