import { setRequestLocale } from "next-intl/server";

import { UsersManager } from "@/components/admin/users-manager";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const [users, stores] = await Promise.all([repo.listStaffUsers(), repo.listStores()]);

  return <UsersManager users={users} stores={stores} />;
}
