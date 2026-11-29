import { setRequestLocale } from "next-intl/server";

import { ProductsCatalog } from "@/components/admin/products-catalog";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [products, suppliers] = await Promise.all([repo.listProducts(), repo.listSuppliers()]);

  return <ProductsCatalog products={products} suppliers={suppliers} />;
}
