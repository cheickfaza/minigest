import { setRequestLocale } from "next-intl/server";

import { StoresManager } from "@/components/admin/stores-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminStoresPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [stores, products, sales] = await Promise.all([
    repo.listStores(),
    repo.listProducts(),
    repo.listSales(100),
  ]);

  return <StoresManager stores={stores} products={products} sales={sales} />;
}
