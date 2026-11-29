import { setRequestLocale } from "next-intl/server";

import { AuditViewer } from "@/components/admin/audit-viewer";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [logs, stores] = await Promise.all([repo.listAuditLogs(120), repo.listStores()]);

  return <AuditViewer logs={logs} stores={stores} />;
}
