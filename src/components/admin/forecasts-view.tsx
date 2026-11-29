"use client";

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  PackagePlus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLocale } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";

import { useCommerce } from "@/components/admin/commerce-context";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoneyCents } from "@/lib/commerce";
import { recordStockMovementAction } from "@/server/commerce/actions";
import type { ForecastOverview, ProductForecastItem } from "@/server/commerce/repository";

export function ForecastsView({ forecast }: { forecast: ForecastOverview }) {
  const locale = useLocale();
  const isFr = locale === "fr";
  const { activeStoreId, stores } = useCommerce();
  const [isPending, startTransition] = useTransition();

  const totalRestockCostCents = forecast.productForecasts.reduce(
    (sum, item) => sum + item.estimatedOrderCostCents,
    0,
  );
  const criticalCount = forecast.productForecasts.filter((f) => f.urgency === "critical").length;
  const maxChartVal = Math.max(
    1000,
    ...forecast.dailyTrend.map((d) => Math.max(d.revenueCents, d.projectedCents)),
  );

  const handleQuickRestock = (item: ProductForecastItem) => {
    const qty = Math.max(1, item.recommendedOrderQty || item.product.reorderQuantity);
    startTransition(async () => {
      const res = await recordStockMovementAction({
        productId: item.product.id,
        storeId: activeStoreId === "all" ? (stores[0]?.id ?? null) : activeStoreId,
        type: "in",
        quantity: qty,
        reference: `AUTO-RESTOCK-${item.product.sku}`,
        reason: `Réapprovisionnement prédictif (${qty} u.)`,
        unitCostCents: item.product.costPriceCents,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        isFr
          ? `${qty} unités de ${item.product.name} ajoutées au stock (nouveau total : ${res.data.newStock}).`
          : `${qty} units of ${item.product.name} restocked!`,
      );
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isFr ? "Prévisions Commerciales, Tendances & Besoins en Stock" : "Sales Forecasts, Trends & Stock Planning"}
          </h1>
          <Badge tone="primary">
            <Sparkles aria-hidden="true" className="size-3" />
            IA & Vélocité
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {isFr
            ? "Modélisation prédictive du chiffre d'affaires, calcul de l'autonomie en jours avant rupture et recommandations d'achat."
            : "Predictive revenue modeling, stockout autonomy calculation in days, and automated restock recommendations."}
        </p>
      </div>

      {/* Forecast KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Projection CA (7 prochains jours)" : "Projected Revenue (Next 7d)"}
            </p>
            <p className="mt-1 text-2xl font-bold text-primary tabular-nums">
              {formatMoneyCents(forecast.projectedNext7dCents, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isFr ? `Tendance : +${Math.max(4, forecast.growthRatePct)}%` : `Trend: +${Math.max(4, forecast.growthRatePct)}%`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Projection CA (30 prochains jours)" : "Projected Revenue (Next 30d)"}
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
              {formatMoneyCents(forecast.projectedNext30dCents, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isFr
                ? `Panier moyen : ${formatMoneyCents(forecast.averageBasketCents, locale)}`
                : `Avg basket: ${formatMoneyCents(forecast.averageBasketCents, locale)}`}
            </p>
          </CardContent>
        </Card>
        <Card className={criticalCount > 0 ? "border-danger/40" : ""}>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Risques de Rupture (< 7 jours)" : "Stockout Risks (< 7 days)"}
            </p>
            <p className="mt-1 text-2xl font-bold text-danger tabular-nums">{criticalCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isFr ? "Références à commander en priorité" : "High-priority SKUs to reorder"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {isFr ? "Budget Réapprovisionnement Estimé" : "Estimated Restock Budget"}
            </p>
            <p className="mt-1 text-2xl font-bold text-warning tabular-nums">
              {formatMoneyCents(totalRestockCostCents, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isFr ? "Couverture optimale sur 30 jours" : "Optimal 30-day stock coverage"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Comparative Revenue vs Forecast Chart */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp aria-hidden="true" className="size-4 text-primary" />
              {isFr ? "Courbe des Ventes Réelles vs Tendance Prévisionnelle" : "Actual Sales vs Projected Trendline"}
            </CardTitle>
            <CardDescription>
              {isFr
                ? "Comparaison journalière sur 14 jours (barres pleines : ventes réelles, barres claires : projection modèle)."
                : "14-day daily comparison (solid bars: actual revenue, soft bars: model baseline projection)."}
            </CardDescription>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-xs bg-primary" />
              {isFr ? "CA Réalisé" : "Actual Revenue"}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-xs bg-primary/30" />
              {isFr ? "Projection Modèle" : "Projected Baseline"}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex h-48 items-end gap-2 pt-4">
            {forecast.dailyTrend.map((d) => {
              const actualPct = d.revenueCents === 0 ? 4 : Math.max(10, Math.round((d.revenueCents / maxChartVal) * 100));
              const projPct = Math.max(15, Math.round((d.projectedCents / maxChartVal) * 100));
              return (
                <div key={d.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div className="flex h-full w-full items-end justify-center gap-0.5">
                    <div
                      title={`Réel ${d.date}: ${formatMoneyCents(d.revenueCents, locale)}`}
                      className="w-1/2 rounded-t bg-primary transition-all group-hover:bg-primary-hover"
                      style={{ height: `${actualPct}%` }}
                    />
                    <div
                      title={`Projection ${d.date}: ${formatMoneyCents(d.projectedCents, locale)}`}
                      className="w-1/2 rounded-t bg-primary/30"
                      style={{ height: `${projPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground tabular-nums">{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Product Demand Forecast & Stock Autonomy Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock aria-hidden="true" className="size-4 text-primary" />
            {isFr
              ? "Analyse Prédictive par Produit & Recommandations de Réapprovisionnement"
              : "Per-Product Demand Forecast & Restock Recommendations"}
          </CardTitle>
          <CardDescription>
            {isFr
              ? "Calcul automatique de la vélocité d'écoulement, des jours d'autonomie restants et des quantités à commander."
              : "Automated sales velocity, remaining days of stock autonomy, and recommended reorder quantities."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">{isFr ? "Produit & Fournisseur" : "Product & Supplier"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Stock Actuel" : "Current Stock"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Vélocité / Jour" : "Daily Velocity"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Autonomie" : "Stock Autonomy"}</th>
                  <th className="px-4 py-3 text-center">{isFr ? "Besoin 30j" : "30d Demand"}</th>
                  <th className="px-4 py-3 text-right">{isFr ? "Commande Conseillée" : "Suggested Order"}</th>
                  <th className="px-4 py-3 text-right">{isFr ? "Action Rapide" : "Quick Action"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {forecast.productForecasts.map((item) => (
                  <tr key={item.product.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{item.product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{item.product.sku}</span>
                        {item.supplierName ? ` • ${item.supplierName}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge
                        tone={
                          item.urgency === "critical"
                            ? "danger"
                            : item.urgency === "warning"
                              ? "warning"
                              : "success"
                        }
                      >
                        {item.product.stockQuantity} {item.product.unit}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs tabular-nums">
                      {item.dailyVelocity} u./j
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                          item.urgency === "critical"
                            ? "text-danger"
                            : item.urgency === "warning"
                              ? "text-warning"
                              : "text-success"
                        }`}
                      >
                        {item.urgency === "critical" ? (
                          <AlertTriangle aria-hidden="true" className="size-3.5" />
                        ) : (
                          <CheckCircle2 aria-hidden="true" className="size-3.5" />
                        )}
                        {item.daysOfStockLeft !== null
                          ? isFr
                            ? `${item.daysOfStockLeft} jours`
                            : `${item.daysOfStockLeft} days`
                          : "∞"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs tabular-nums">
                      <p className="font-semibold text-foreground">{item.projected30DaysUnits} u.</p>
                      <p className="text-muted-foreground">
                        {formatMoneyCents(item.projected30DaysRevenueCents, locale)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {item.recommendedOrderQty > 0 ? (
                        <>
                          <p className="font-bold text-primary">+{item.recommendedOrderQty} u.</p>
                          <p className="text-xs text-muted-foreground">
                            {formatMoneyCents(item.estimatedOrderCostCents, locale)}
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-success">{isFr ? "Stock suffisant" : "Optimal"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant={item.urgency === "critical" ? "primary" : "secondary"}
                        disabled={isPending}
                        onClick={() => handleQuickRestock(item)}
                      >
                        <PackagePlus aria-hidden="true" className="size-3.5" />
                        {isFr
                          ? `Réappro (+${item.recommendedOrderQty || item.product.reorderQuantity})`
                          : `Restock (+${item.recommendedOrderQty || item.product.reorderQuantity})`}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
