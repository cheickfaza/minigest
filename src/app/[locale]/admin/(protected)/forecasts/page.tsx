import { setRequestLocale } from "next-intl/server";

import { ForecastsView } from "@/components/admin/forecasts-view";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function AdminForecastsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const repo = await commerceRepository();
  const forecast = await repo.computeForecasts();

  return <ForecastsView forecast={forecast} />;
}
