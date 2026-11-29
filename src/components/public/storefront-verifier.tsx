"use client";

import { ArrowRight, Download, QrCode, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QrCodeSvg } from "@/components/ui/qr-barcode";
import { buildProductQrUrl, formatMoneyCents } from "@/lib/commerce";
import { downloadQrProductsPdf } from "@/lib/pdf-export";
import type { Product } from "@/server/db/schema";

export function StorefrontVerifier({
  locale,
  products,
}: {
  locale: string;
  products: Product[];
}) {
  const router = useRouter();
  const isFr = locale === "fr";
  const [lookupCode, setLookupCode] = useState("");

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupCode.trim();
    if (!clean) return;
    if (clean.toUpperCase().startsWith("POS-")) {
      router.push(`/${locale}/v/r/${encodeURIComponent(clean)}`);
    } else if (clean.toUpperCase().startsWith("RET-")) {
      router.push(`/${locale}/v/ret/${encodeURIComponent(clean)}`);
    } else {
      router.push(`/${locale}/v/p/${encodeURIComponent(clean)}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Reference / QR Code Verifier Bar */}
      <Card className="border-primary/30 bg-primary-soft/20">
        <CardContent className="py-4">
          <form onSubmit={handleVerify} className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <QrCode aria-hidden="true" className="size-5 text-primary" />
              <span>
                {isFr
                  ? "Vérifier un QR Code, un Produit (SKU/EAN) ou un Reçu Caisse :"
                  : "Verify a QR Code, Product (SKU/EAN), or POS Receipt:"}
              </span>
            </div>
            <div className="relative min-w-[220px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder={
                  isFr
                    ? "Saisissez une référence produit, code-barres EAN ou N° de reçu POS-…"
                    : "Enter product SKU, EAN barcode, or receipt number POS-…"
                }
                className="bg-surface ps-9 font-mono text-xs sm:text-sm"
              />
            </div>
            <Button type="submit" variant="primary" size="sm">
              {isFr ? "Ouvrir la fiche QR" : "Open Live QR"}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Live Storefront Product Cards with Scannable QR Codes (when owner has added products) */}
      {products.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {isFr
                  ? `Catalogue de la Boutique & QR Codes Vivants (${products.length})`
                  : `Store Catalog & Live QR Codes (${products.length})`}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isFr
                  ? "Scannez le QR Code de n'importe quel produit avec un smartphone pour ouvrir sa fiche officielle ou téléchargez son PDF."
                  : "Scan any product's QR Code with a smartphone to open its official sheet or download its PDF."}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                downloadQrProductsPdf({
                  filename: "catalogue-qr-produits-boutique.pdf",
                  title: `CATALOGUE QR CODES BOUTIQUE (${products.length} PRODUITS)`,
                  subtitle: "QR Codes vivants scannables par tout smartphone - Uniquement les produits concernes",
                  reference: `${products.length} PRODUITS`,
                  products: products.map((p) => ({
                    sku: p.sku,
                    name: p.name,
                    barcode: p.barcode,
                    category: p.category,
                    priceFormatted: formatMoneyCents(p.salePriceCents, locale),
                    qrUrl: buildProductQrUrl(p, locale),
                  })),
                });
              }}
            >
              <Download aria-hidden="true" className="size-3.5 text-primary" />
              {isFr ? "Télécharger PDF Catalogue QR" : "Download Catalog QR PDF"}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.slice(0, 6).map((prod) => {
              const liveUrl = buildProductQrUrl(prod, locale);
              return (
                <Card key={prod.id} className="transition-all hover:border-primary/50 hover:shadow-md">
                  <CardContent className="flex items-center justify-between gap-3 py-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-primary">{prod.sku}</span>
                        <Badge tone={prod.stockQuantity > 0 ? "success" : "danger"}>
                          {prod.stockQuantity > 0
                            ? `${prod.stockQuantity} ${prod.unit}`
                            : isFr
                              ? "Rupture"
                              : "Out of stock"}
                        </Badge>
                      </div>
                      <h3 className="truncate text-sm font-bold text-foreground">{prod.name}</h3>
                      <p className="text-base font-extrabold text-primary tabular-nums">
                        {formatMoneyCents(prod.salePriceCents, locale)}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          downloadQrProductsPdf({
                            filename: `qr-produit-${prod.sku}.pdf`,
                            title: `FICHE QR PRODUIT - ${prod.name}`,
                            subtitle: `SKU: ${prod.sku} | EAN: ${prod.barcode}`,
                            reference: prod.sku,
                            products: [
                              {
                                sku: prod.sku,
                                name: prod.name,
                                barcode: prod.barcode,
                                category: prod.category,
                                priceFormatted: formatMoneyCents(prod.salePriceCents, locale),
                                qrUrl: liveUrl,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary hover:underline"
                      >
                        <Download aria-hidden="true" className="size-3" />
                        {isFr ? "PDF QR & Produit" : "QR & Product PDF"}
                      </button>
                    </div>
                    <a href={liveUrl} target="_blank" rel="noreferrer" title={liveUrl} className="shrink-0">
                      <QrCodeSvg value={liveUrl} size={76} />
                    </a>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
