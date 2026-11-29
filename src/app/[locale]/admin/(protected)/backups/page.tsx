import { setRequestLocale } from "next-intl/server";

import { BackupsManager } from "@/components/admin/backups-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminBackupsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const backups = await repo.listBackups();

  return <BackupsManager backups={backups} />;
}
