import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueIndexList from "@app/components/organisms/Cityleague/CityleagueIndexList";

import {
  CITYLEAGUE_SHOPS_TITLE,
  CityleagueShopPrefectureGroup,
  cityleagueShopLocalAddress,
  cityleagueShopDisplayName,
  cityleagueShopPath,
  cityleagueShopPrefectureAnchor,
} from "@app/utils/cityleagueShop";

type Props = {
  groups: CityleagueShopPrefectureGroup[];
  description: string;
};

/*
 * 店舗(会場)の索引(/cityleague_results/shops)。結果のあるシティリーグを開催した店舗を、
 * 都道府県ごとに並べる。店舗ごとのページへの入口で、全ページのフッターからここへ 1 回で来られる。
 *
 * 中身はサーバで描く。先頭の索引から都道府県へ飛べる。
 */
export default function TemplateCityleagueShopList({ groups, description }: Props) {
  const shopCount = groups.reduce((sum, group) => sum + group.shops.length, 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
      <CityleagueHubHeader
        backHref="/cityleague_results"
        backLabel="シティリーグ結果"
        eyebrow="SHOP"
        title={CITYLEAGUE_SHOPS_TITLE}
        subtitle={description}
        count={shopCount}
        countLabel="シティリーグを開催した店舗・会場"
      />

      {groups.length > 0 ? (
        <>
          {/* 都道府県の索引。47 ぶん並ぶので、目的の都道府県へ飛べるようにする */}
          <nav aria-label="都道府県から選ぶ" className="flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <a
                key={group.prefectureId}
                href={`#${cityleagueShopPrefectureAnchor(group.prefectureId)}`}
                className="rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
              >
                {group.prefectureName}
                <span className="pl-1 font-normal text-default-400">{group.shops.length}</span>
              </a>
            ))}
          </nav>

          {groups.map((group) => (
            // scroll-mt: 固定ヘッダーのぶん、飛んだ先の見出しが隠れないようにする
            <section
              key={group.prefectureId}
              id={cityleagueShopPrefectureAnchor(group.prefectureId)}
              className="flex scroll-mt-20 flex-col gap-1.5 lg:scroll-mt-32"
            >
              <h2 className="px-0.5 font-bold text-small text-default-700">
                {group.prefectureName}
                <span className="pl-1.5 font-normal text-tiny text-default-400">
                  {group.shops.length}店舗・{group.eventCount.toLocaleString("ja-JP")}大会
                </span>
              </h2>

              <CityleagueIndexList
                countUnit="大会"
                items={group.shops.map((shop) => ({
                  href: cityleagueShopPath(shop.shop_id),
                  title: cityleagueShopDisplayName(shop),
                  // 都道府県は見出しにあるので、行では繰り返さない
                  subtitle: cityleagueShopLocalAddress(shop) || undefined,
                  count: shop.event_count,
                }))}
              />
            </section>
          ))}
        </>
      ) : (
        <p className="rounded-2xl border border-default-100 bg-content1 px-4 py-6 text-center text-small text-default-500">
          掲載できる店舗がありません。
        </p>
      )}
    </div>
  );
}
