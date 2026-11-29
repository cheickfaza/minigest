import { setRequestLocale } from "next-intl/server";

import { ReturnsManager } from "@/components/admin/returns-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminReturnsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [returnsList, sales, products] = await Promise.all([
    repo.listReturns(),
    repo.listSales(30),
    repo.listProducts(),
  ]);

  return <ReturnsManager returnsList={returnsList} sales={sales} products={products} />;
}
