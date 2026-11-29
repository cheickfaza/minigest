import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AdminShell } from "@/components/admin/admin-shell";
import { CommerceProvider } from "@/components/admin/commerce-context";
import { getAdminSession } from "@/server/auth/guard";
import { commerceRepository } from "@/server/commerce";
import { leadRepository } from "@/server/leads";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    title: t("adminTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function ProtectedAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getAdminSession();
  if (!session) redirect(`/${locale}/admin/login`);

  const [leadRepo, commRepo] = await Promise.all([leadRepository(), commerceRepository()]);
  const [stats, stores, products] = await Promise.all([
    leadRepo.stats(),
    commRepo.listStores(),
    commRepo.listProducts(),
  ]);

  const lowStockCount = products.filter((p) => p.stockQuantity <= p.minStockThreshold).length;

  return (
    <CommerceProvider stores={stores}>
      <AdminShell adminEmail={session.email} pendingCount={stats.pending} lowStockCount={lowStockCount}>
        {children}
      </AdminShell>
    </CommerceProvider>
  );
}
