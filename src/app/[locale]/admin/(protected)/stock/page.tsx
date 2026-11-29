import { setRequestLocale } from "next-intl/server";

import { StockManager } from "@/components/admin/stock-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminStockPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [products, movements] = await Promise.all([repo.listProducts(), repo.listStockMovements(80)]);

  return <StockManager products={products} movements={movements} />;
}
