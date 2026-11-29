import { setRequestLocale } from "next-intl/server";

import { PosTerminal } from "@/components/admin/pos-terminal";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminPosPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [products, sales] = await Promise.all([repo.listProducts(), repo.listSales(40)]);

  return <PosTerminal products={products} initialSales={sales} />;
}
