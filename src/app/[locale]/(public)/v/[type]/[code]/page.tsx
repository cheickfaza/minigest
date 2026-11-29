import { setRequestLocale } from "next-intl/server";

import { LiveQrCertificate } from "@/components/public/live-qr-certificate";
import {
  buildDocumentQrUrl,
  buildProductQrUrl,
  buildReceiptQrUrl,
  buildReturnQrUrl,
  formatMoneyCents,
  parseJsonArray,
  type ReturnLineItem,
  type SaleLineItem,
} from "@/lib/commerce";
import type { PdfQrProductCard } from "@/lib/pdf-export";
import { commerceRepository } from "@/server/commerce";

export const dynamic = "force-dynamic";

export default async function PublicQrVerificationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; type: string; code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, type, code: rawCode } = await params;
  const query = await searchParams;
  setRequestLocale(locale);

  const code = decodeURIComponent(rawCode);
  const isFr = locale === "fr";
  const repo = await commerceRepository();

  const getParam = (key: string): string => {
    const val = query[key];
    return typeof val === "string" ? val : Array.isArray(val) ? (val[0] ?? "") : "";
  };

  // 1. PRODUCT QR VERIFICATION (/v/p/[sku-or-barcode])
  if (type === "p") {
    const dbProduct = await repo.findProductByBarcodeOrSku(code);
    const name = dbProduct?.name ?? (getParam("n") || code);
    const priceCents = dbProduct?.salePriceCents ?? (Number.parseInt(getParam("p"), 10) || 0);
    const barcode = dbProduct?.barcode ?? (getParam("b") || code);
    const stock = dbProduct?.stockQuantity ?? (Number.parseInt(getParam("s"), 10) || 0);
    const category = dbProduct?.category ?? (getParam("c") || (isFr ? "Catalogue Boutique" : "Store Catalog"));
    const sku = dbProduct?.sku ?? code;

    const liveUrl = buildProductQrUrl(
      { sku, name, barcode, salePriceCents: priceCents, stockQuantity: stock, category },
      locale,
    );

    const card: PdfQrProductCard = {
      sku,
      name,
      barcode,
      category,
      priceFormatted: formatMoneyCents(priceCents, locale),
      qrUrl: liveUrl,
    };

    return (
      <LiveQrCertificate
        locale={locale}
        kind="product"
        code={sku}
        title={name}
        subtitle={
          isFr
            ? `Référence ${sku} • Code-barres EAN ${barcode} • Stock disponible : ${stock}`
            : `SKU ${sku} • EAN Barcode ${barcode} • Available stock: ${stock}`
        }
        totalFormatted={formatMoneyCents(priceCents, locale)}
        liveUrl={liveUrl}
        products={[card]}
      />
    );
  }

  // 2. POS RECEIPT QR VERIFICATION (/v/r/[receiptNumber])
  if (type === "r") {
    const allSales = await repo.listSales(200);
    const dbSale = allSales.find((s) => s.receiptNumber.toLowerCase() === code.toLowerCase());

    const totalCents = dbSale?.totalCents ?? (Number.parseInt(getParam("t"), 10) || 0);
    const paymentMethod = dbSale?.paymentMethod ?? (getParam("m") || "card");
    const customerName = dbSale?.customerName ?? (getParam("c") || (isFr ? "Client Boutique" : "Store Customer"));
    const createdAtFormatted = dbSale ? new Date(dbSale.createdAt).toLocaleString(locale) : new Date().toLocaleDateString(locale);

    const dbItems = dbSale ? parseJsonArray<SaleLineItem>(dbSale.itemsJson) : [];
    const fallbackItemsSummary = getParam("i");

    const products: PdfQrProductCard[] =
      dbItems.length > 0
        ? dbItems.map((item) => {
            const pUrl = buildProductQrUrl(
              {
                sku: item.sku,
                name: item.name,
                barcode: item.barcode,
                salePriceCents: item.unitPriceCents,
                stockQuantity: item.quantity,
              },
              locale,
            );
            return {
              sku: item.sku,
              name: item.name,
              barcode: item.barcode,
              quantity: item.quantity,
              priceFormatted: formatMoneyCents(item.lineTotalCents, locale),
              qrUrl: pUrl,
            };
          })
        : (fallbackItemsSummary ? fallbackItemsSummary.split(" | ") : [code]).map((part, idx) => ({
            sku: `${code}-${idx + 1}`,
            name: part,
            barcode: code,
            priceFormatted: formatMoneyCents(totalCents, locale),
            qrUrl: `${buildDocumentQrUrl("RECEIPT", code, (totalCents / 100).toFixed(2), part, locale)}`,
          }));

    const liveUrl = buildReceiptQrUrl(
      { receiptNumber: code, totalCents, paymentMethod, customerName },
      dbItems.length > 0 ? dbItems : products.map((p) => ({ name: p.name, quantity: p.quantity ?? 1 })),
      locale,
    );

    return (
      <LiveQrCertificate
        locale={locale}
        kind="receipt"
        code={code}
        title={isFr ? `Reçu Officiel ${code}` : `Official Receipt ${code}`}
        subtitle={
          isFr
            ? `Ticket de caisse certifié • ${products.length} produit(s) concerné(s)`
            : `Verified POS receipt • ${products.length} concerned product(s)`
        }
        totalFormatted={formatMoneyCents(totalCents, locale)}
        paymentMethod={paymentMethod}
        customerName={customerName}
        createdAtFormatted={createdAtFormatted}
        liveUrl={liveUrl}
        products={products}
      />
    );
  }

  // 3. RETURN / CREDIT NOTE QR VERIFICATION (/v/ret/[returnNumber])
  if (type === "ret") {
    const allReturns = await repo.listReturns();
    const dbRet = allReturns.find((r) => r.returnNumber.toLowerCase() === code.toLowerCase());
    const refundCents = dbRet?.refundAmountCents ?? (Number.parseInt(getParam("t"), 10) || 0);
    const receiptRef = dbRet?.receiptNumber ?? (getParam("r") || "");
    const dbItems = dbRet ? parseJsonArray<ReturnLineItem>(dbRet.itemsJson) : [];
    const fallbackSummary = getParam("i");

    const products: PdfQrProductCard[] =
      dbItems.length > 0
        ? dbItems.map((item, idx) => ({
            sku: `RET-${idx + 1}`,
            name: item.name,
            barcode: code,
            quantity: item.quantity,
            priceFormatted: formatMoneyCents(item.refundUnitCents * item.quantity, locale),
            qrUrl: buildDocumentQrUrl("RETURN", code, (item.refundUnitCents / 100).toFixed(2), item.name, locale),
          }))
        : [
            {
              sku: code,
              name: fallbackSummary || (isFr ? "Article retourné" : "Returned product"),
              barcode: receiptRef || code,
              priceFormatted: formatMoneyCents(refundCents, locale),
              qrUrl: buildDocumentQrUrl("RETURN", code, (refundCents / 100).toFixed(2), fallbackSummary, locale),
            },
          ];

    const liveUrl = buildReturnQrUrl(
      { returnNumber: code, receiptNumber: receiptRef, refundAmountCents: refundCents },
      dbItems.length > 0 ? dbItems : [{ name: fallbackSummary || code, quantity: 1 }],
      locale,
    );

    return (
      <LiveQrCertificate
        locale={locale}
        kind="return"
        code={code}
        title={isFr ? `Avoir / Retour ${code}` : `Return Credit ${code}`}
        subtitle={
          isFr
            ? `Remboursement rattaché au ticket ${receiptRef}`
            : `Refund linked to receipt ${receiptRef}`
        }
        totalFormatted={formatMoneyCents(refundCents, locale)}
        liveUrl={liveUrl}
        products={products}
      />
    );
  }

  // 4. CUSTOM INVOICE / DOCUMENT QR (/v/doc/[ref])
  const docKind = getParam("k") || "FACTURE";
  const amountStr = getParam("a") || "0.00";
  const infoStr = getParam("i") || code;
  const liveUrl = buildDocumentQrUrl(docKind, code, amountStr, infoStr, locale);

  return (
    <LiveQrCertificate
      locale={locale}
      kind="document"
      code={code}
      title={`${docKind.toUpperCase()} — ${code}`}
      subtitle={infoStr}
      totalFormatted={`${amountStr} €`}
      liveUrl={liveUrl}
      products={[
        {
          sku: code,
          name: infoStr,
          barcode: code,
          priceFormatted: `${amountStr} €`,
          qrUrl: liveUrl,
        },
      ]}
    />
  );
}
