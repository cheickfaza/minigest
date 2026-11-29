import { setRequestLocale } from "next-intl/server";

import { SuppliersManager } from "@/components/admin/suppliers-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminSuppliersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [suppliers, purchases, products] = await Promise.all([
    repo.listSuppliers(),
    repo.listSupplierPurchases(),
    repo.listProducts(),
  ]);

  return <SuppliersManager suppliers={suppliers} purchases={purchases} products={products} />;
}
