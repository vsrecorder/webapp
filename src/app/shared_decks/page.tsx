import TemplateSharedDecksClosed from "@app/components/templates/SharedDecksClosed";

// みんなの公開デッキの一覧があった URL。提供の終了(2026-12-25)の案内だけを出す。
// 提供の終了を知らせるアプリ内通知のリンク先でもあるので、このページは 200 で返す。
// タブの見出しと「索引させない」の指定は、同じ階層の layout.tsx にある。
export default function Page() {
  return <TemplateSharedDecksClosed />;
}
