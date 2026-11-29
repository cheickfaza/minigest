"use client";

import { CheckCircle2, Download, ExternalLink, PackageCheck, QrCode, Receipt, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarcodeSvg, QrCodeSvg } from "@/components/ui/qr-barcode";
import { Link } from "@/i18n/navigation";
import { downloadQrProductsPdf, type PdfQrProductCard } from "@/lib/pdf-export";

export interface LiveQrCertificateProps {
  locale: string;
  kind: "product" | "receipt" | "return" | "document";
  code: string;
  title: string;
  subtitle: string;
  totalFormatted?: string;
  paymentMethod?: string;
  customerName?: string;
  createdAtFormatted?: string;
  liveUrl: string;
  products: PdfQrProductCard[];
}

export function LiveQrCertificate({
  locale,
  kind,
  code,
  title,
  subtitle,
  totalFormatted,
  paymentMethod,
  customerName,
  createdAtFormatted,
  liveUrl,
  products,
}: LiveQrCertificateProps) {
  const isFr = locale === "fr";

  const handleDownloadPdf = () => {
    downloadQrProductsPdf({
      filename: `minigest-qr-${code}.pdf`,
      title,
      subtitle,
      reference: code,
      totalFormatted,
      mainQrUrl: kind === "product" ? undefined : liveUrl,
      products,
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      {/* Top Verified Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/40 bg-success-soft/50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-success text-white shadow-xs">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </span>
          <div>
            <p className="text-xs font-bold tracking-wider text-success uppercase">
              {isFr ? "QR Code Vivant Authentifié • MiniGest" : "Authenticated Live QR • MiniGest"}
            </p>
            <p className="text-xs text-muted-foreground">
              {isFr
                ? "Référence vérifiée en direct — Fiche officielle & produits concernés"
                : "Live verified reference — Official record & concerned products"}
            </p>
          </div>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={handleDownloadPdf}>
          <Download aria-hidden="true" className="size-4" />
          {isFr ? "Télécharger PDF (QR & Produits)" : "Download PDF (QR & Products)"}
        </Button>
      </div>

      {/* Main Certificate Card */}
      <Card className="overflow-hidden border-border-strong shadow-lg">
        <CardHeader className="border-b border-border bg-surface-muted/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="primary" className="font-mono text-xs">
              {kind === "product" ? (
                <>
                  <PackageCheck aria-hidden="true" className="size-3.5" />
                  {isFr ? "PRODUIT CERTIFIÉ" : "VERIFIED PRODUCT"}
                </>
              ) : (
                <>
                  <Receipt aria-hidden="true" className="size-3.5" />
                  {code}
                </>
              )}
            </Badge>
            {createdAtFormatted ? (
              <span className="text-xs text-muted-foreground">{createdAtFormatted}</span>
            ) : null}
          </div>

          <CardTitle className="mt-2 text-xl font-bold text-foreground">{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {/* QR Code & Barcode Hero Section */}
          <div className="flex flex-col items-center justify-between gap-5 rounded-2xl border border-border bg-white p-5 text-slate-950 sm:flex-row">
            <div className="flex flex-col items-center sm:items-start">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                {isFr ? "QR Code Actif & Vérifié" : "Active & Verified QR Code"}
              </span>
              <p className="mt-2 font-mono text-sm font-bold text-slate-900">{code}</p>
              {customerName ? (
                <p className="text-xs text-slate-600">
                  {isFr ? "Client :" : "Customer:"} <strong>{customerName}</strong>
                </p>
              ) : null}
              {paymentMethod ? (
                <p className="text-xs text-slate-600">
                  {isFr ? "Règlement :" : "Payment:"} <strong className="uppercase">{paymentMethod}</strong>
                </p>
              ) : null}

              <div className="mt-3">
                <BarcodeSvg
                  value={kind === "product" ? (products[0]?.barcode ?? code) : code}
                  height={38}
                  className="border-slate-200"
                />
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <QrCodeSvg value={liveUrl} size={148} />
              <span className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
                <QrCode aria-hidden="true" className="size-3" />
                minigest-ruby.vercel.app
              </span>
            </div>
          </div>

          {/* Strictly the Concerned Products */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                {isFr
                  ? `Produits concernés (${products.length})`
                  : `Concerned Products (${products.length})`}
              </h3>
              {totalFormatted ? (
                <span className="text-base font-extrabold text-primary tabular-nums">
                  Total : {totalFormatted}
                </span>
              ) : null}
            </div>

            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {products.map((prod, idx) => (
                <li
                  key={`${prod.sku}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-4 p-4"
                >
                  <div className="flex items-center gap-3.5">
                    <QrCodeSvg value={prod.qrUrl} size={56} className="shrink-0" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">{prod.sku}</span>
                        {prod.category ? <Badge tone="neutral">{prod.category}</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-sm font-bold text-foreground">
                        {prod.quantity !== undefined ? `${prod.quantity} × ` : ""}
                        {prod.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">EAN : {prod.barcode}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-foreground tabular-nums">{prod.priceFormatted}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Actions footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button type="button" variant="primary" onClick={handleDownloadPdf}>
              <Download aria-hidden="true" />
              {isFr ? "Exporter PDF (QR Code & Produits uniquement)" : "Export PDF (QR Code & Products Only)"}
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href="/">
                <ExternalLink aria-hidden="true" className="size-3.5" />
                {isFr ? "Portail Boutique MiniGest" : "MiniGest Store Portal"}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
