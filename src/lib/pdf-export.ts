/**
 * Pure TypeScript Vector PDF 1.4 Generator dedicated strictly to QR Codes and
 * their concerned products (Product QR labels, Multi-product QR sheets, or POS Receipt QR).
 * Generates a real downloadable `.pdf` file with crisp vector QR matrices & Code-128 barcodes.
 */

import { generateCode128Bits, generateQrMatrix } from "./qrcode";

export interface PdfQrProductCard {
  sku: string;
  name: string;
  barcode: string;
  priceFormatted: string;
  category?: string;
  quantity?: number;
  qrUrl: string;
}

export interface PdfQrDocumentOptions {
  filename: string;
  title: string;
  subtitle?: string;
  reference?: string;
  totalFormatted?: string;
  mainQrUrl?: string;
  products: PdfQrProductCard[];
}

/**
 * Normalizes UTF-8 French strings into WinAnsi (ISO-8859-1 / Windows-1252) octets
 * escaped for PDF literal strings `(...)`.
 */
function toPdfText(input: string): string {
  const clean = input
    .replace(/€/g, " EUR")
    .replace(/[•·]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/…/g, "...");

  let out = "";
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    if (code === 40 || code === 41 || code === 92) {
      out += `\\${clean[i]}`;
    } else if (code >= 32 && code <= 126) {
      out += clean[i];
    } else if (code >= 160 && code <= 255) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      out += " ";
    }
  }
  return out;
}

function drawVectorQr(cmds: string[], qrValue: string, x: number, yTop: number, boxSize: number) {
  const matrix = generateQrMatrix(qrValue);
  const n = matrix.length;
  const quiet = 2;
  const totalModules = n + quiet * 2;
  const cell = boxSize / totalModules;

  // White background with subtle border
  cmds.push("1 1 1 rg");
  cmds.push("0.82 0.85 0.90 RG 0.8 w");
  cmds.push(`${x.toFixed(2)} ${(yTop - boxSize).toFixed(2)} ${boxSize.toFixed(2)} ${boxSize.toFixed(2)} re B`);

  // Dark QR modules
  cmds.push("0.06 0.09 0.16 rg");
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r]![c]) {
        const mx = x + (c + quiet) * cell;
        const my = yTop - (r + quiet + 1) * cell;
        cmds.push(`${mx.toFixed(2)} ${my.toFixed(2)} ${(cell + 0.08).toFixed(2)} ${(cell + 0.08).toFixed(2)} re f`);
      }
    }
  }
}

function drawVectorBarcode(cmds: string[], barcodeValue: string, x: number, yTop: number, width: number, height: number) {
  const bits = generateCode128Bits(barcodeValue);
  const quiet = 6;
  const totalBits = bits.length + quiet * 2;
  const barW = width / totalBits;

  cmds.push("0.06 0.09 0.16 rg");
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === "1") {
      const start = i;
      let count = 0;
      while (i < bits.length && bits[i] === "1") {
        count++;
        i++;
      }
      const bx = x + (start + quiet) * barW;
      const bw = count * barW;
      cmds.push(`${bx.toFixed(2)} ${(yTop - height).toFixed(2)} ${bw.toFixed(2)} ${height.toFixed(2)} re f`);
    } else {
      i++;
    }
  }
}

/**
 * Generates a raw PDF-1.4 Uint8Array containing ONLY the QR Code(s) and concerned product(s).
 */
export function buildQrProductsPdfBytes(options: PdfQrDocumentOptions): Uint8Array {
  const pageWidth = 595.28; // A4 width in pt
  const pageHeight = 841.89; // A4 height in pt
  const margin = 36;

  // Paginate products (up to 4 product QR cards per page, or receipt layout)
  const items = options.products;
  const perPage = options.mainQrUrl ? 6 : 4;
  const pageChunks: PdfQrProductCard[][] = [];
  for (let i = 0; i < Math.max(1, items.length); i += perPage) {
    pageChunks.push(items.slice(i, i + perPage));
  }

  const pageStreams: string[] = [];

  pageChunks.forEach((chunk, pageIndex) => {
    const cmds: string[] = [];

    // Top minimalist header band (strictly QR & concerned products metadata)
    cmds.push("0.18 0.22 0.56 rg");
    cmds.push(`${margin} ${pageHeight - 78} ${pageWidth - margin * 2} 46 re f`);

    cmds.push("1 1 1 rg");
    cmds.push("BT /F2 13 Tf");
    cmds.push(`${margin + 14} ${pageHeight - 53} Td (${toPdfText(options.title)}) Tj ET`);

    if (options.subtitle) {
      cmds.push("0.85 0.88 0.98 rg");
      cmds.push("BT /F1 8.5 Tf");
      cmds.push(`${margin + 14} ${pageHeight - 67} Td (${toPdfText(options.subtitle)}) Tj ET`);
    }

    if (options.reference) {
      cmds.push("1 1 1 rg");
      cmds.push("BT /F3 10 Tf");
      cmds.push(`${pageWidth - margin - 145} ${pageHeight - 54} Td (${toPdfText(options.reference)}) Tj ET`);
    }

    let cursorY = pageHeight - 96;

    // If this document has a main QR Code (e.g., POS Receipt, Return, or Invoice with its concerned products)
    if (options.mainQrUrl && pageIndex === 0) {
      const heroHeight = 165;
      cmds.push("0.98 0.985 1 rg");
      cmds.push("0.80 0.84 0.92 RG 1 w");
      cmds.push(`${margin} ${cursorY - heroHeight} ${pageWidth - margin * 2} ${heroHeight} re B`);

      // Draw large scannable live QR code on the left
      drawVectorQr(cmds, options.mainQrUrl, margin + 16, cursorY - 14, 136);

      // Right side: Document summary + live URL + total
      const textX = margin + 170;
      cmds.push("0.18 0.22 0.56 rg");
      cmds.push("BT /F2 11 Tf");
      cmds.push(`${textX} ${cursorY - 28} Td (${toPdfText("QR CODE VIVANT - VERIFICATION MOBILE DIRECTE")}) Tj ET`);

      cmds.push("0.35 0.39 0.48 rg");
      cmds.push("BT /F1 8.5 Tf");
      cmds.push(
        `${textX} ${cursorY - 43} Td (${toPdfText("Scannez ce QR Code avec n'importe quel smartphone pour ouvrir la fiche certifiee :")}) Tj ET`,
      );

      cmds.push("0.12 0.16 0.35 rg");
      cmds.push("BT /F3 7.5 Tf");
      cmds.push(`${textX} ${cursorY - 57} Td (${toPdfText(options.mainQrUrl.slice(0, 74))}) Tj ET`);

      if (options.reference) {
        drawVectorBarcode(cmds, options.reference, textX, cursorY - 68, 185, 28);
        cmds.push("0.20 0.24 0.32 rg");
        cmds.push("BT /F3 8 Tf");
        cmds.push(`${textX + 42} ${cursorY - 106} Td (${toPdfText(options.reference)}) Tj ET`);
      }

      if (options.totalFormatted) {
        cmds.push("0.08 0.11 0.20 rg");
        cmds.push("BT /F2 14 Tf");
        cmds.push(`${textX} ${cursorY - 134} Td (${toPdfText(`TOTAL : ${options.totalFormatted}`)}) Tj ET`);
      }

      cmds.push("0.30 0.35 0.45 rg");
      cmds.push("BT /F2 9 Tf");
      cmds.push(
        `${textX} ${cursorY - 151} Td (${toPdfText(`Produits concernes (${items.length}) :`)}) Tj ET`,
      );

      cursorY -= heroHeight + 16;

      // Render each concerned product row with its own mini QR code
      for (const prod of chunk) {
        const rowH = 74;
        cmds.push("1 1 1 rg");
        cmds.push("0.85 0.88 0.93 RG 0.8 w");
        cmds.push(`${margin} ${cursorY - rowH} ${pageWidth - margin * 2} ${rowH} re B`);

        drawVectorQr(cmds, prod.qrUrl, margin + 10, cursorY - 7, 60);

        const px = margin + 82;
        cmds.push("0.07 0.10 0.18 rg");
        cmds.push("BT /F2 11 Tf");
        const qtyPrefix = prod.quantity !== undefined ? `${prod.quantity} x ` : "";
        cmds.push(`${px} ${cursorY - 22} Td (${toPdfText(`${qtyPrefix}${prod.name}`)}) Tj ET`);

        cmds.push("0.35 0.40 0.50 rg");
        cmds.push("BT /F3 8.5 Tf");
        cmds.push(
          `${px} ${cursorY - 37} Td (${toPdfText(`SKU: ${prod.sku}   |   EAN: ${prod.barcode}${prod.category ? `   |   ${prod.category}` : ""}`)}) Tj ET`,
        );

        cmds.push("0.22 0.27 0.58 rg");
        cmds.push("BT /F3 7 Tf");
        cmds.push(`${px} ${cursorY - 52} Td (${toPdfText(prod.qrUrl.slice(0, 78))}) Tj ET`);

        // Price on the right
        cmds.push("0.12 0.16 0.45 rg");
        cmds.push("BT /F2 13 Tf");
        cmds.push(`${pageWidth - margin - 110} ${cursorY - 30} Td (${toPdfText(prod.priceFormatted)}) Tj ET`);

        drawVectorBarcode(cmds, prod.barcode, pageWidth - margin - 135, cursorY - 38, 120, 20);

        cursorY -= rowH + 10;
      }
    } else {
      // Product QR Cards layout (large luxury QR + Barcode cards for the concerned products)
      for (const prod of chunk) {
        const cardH = 158;
        cmds.push("1 1 1 rg");
        cmds.push("0.78 0.82 0.90 RG 1 w");
        cmds.push(`${margin} ${cursorY - cardH} ${pageWidth - margin * 2} ${cardH} re B`);

        // Left accent stripe
        cmds.push("0.22 0.27 0.65 rg");
        cmds.push(`${margin} ${cursorY - cardH} 6 ${cardH} re f`);

        // Large High-Contrast Vector QR Code
        drawVectorQr(cmds, prod.qrUrl, margin + 18, cursorY - 13, 132);

        // Product details on the right
        const tx = margin + 166;
        cmds.push("0.22 0.27 0.65 rg");
        cmds.push("BT /F3 8.5 Tf");
        cmds.push(
          `${tx} ${cursorY - 24} Td (${toPdfText(`SKU: ${prod.sku}${prod.category ? `  |  CATEGORIE: ${prod.category.toUpperCase()}` : ""}`)}) Tj ET`,
        );

        cmds.push("0.06 0.09 0.16 rg");
        cmds.push("BT /F2 14 Tf");
        cmds.push(`${tx} ${cursorY - 45} Td (${toPdfText(prod.name.slice(0, 48))}) Tj ET`);

        // Price pill
        cmds.push("0.94 0.96 1 rg");
        cmds.push(`${tx} ${cursorY - 76} 135 22 re f`);
        cmds.push("0.15 0.20 0.55 rg");
        cmds.push("BT /F2 13 Tf");
        cmds.push(`${tx + 10} ${cursorY - 70} Td (${toPdfText(`PRIX : ${prod.priceFormatted}`)}) Tj ET`);

        // Vector Code-128 Barcode
        drawVectorBarcode(cmds, prod.barcode, tx, cursorY - 86, 210, 32);
        cmds.push("0.15 0.18 0.25 rg");
        cmds.push("BT /F3 8.5 Tf");
        cmds.push(`${tx + 48} ${cursorY - 129} Td (${toPdfText(`EAN / CODE : ${prod.barcode}`)}) Tj ET`);

        // Live Scannable URL footer inside card
        cmds.push("0.38 0.43 0.52 rg");
        cmds.push("BT /F1 7.5 Tf");
        cmds.push(
          `${tx} ${cursorY - 145} Td (${toPdfText(`QR Vivant : ${prod.qrUrl.slice(0, 68)}`)}) Tj ET`,
        );

        cursorY -= cardH + 14;
      }
    }

    // Minimalist footer
    cmds.push("0.45 0.48 0.55 rg");
    cmds.push("BT /F1 8 Tf");
    cmds.push(
      `${margin} 18 Td (${toPdfText(`MiniGest QR Certifie  |  Page ${pageIndex + 1}/${pageChunks.length}  |  Scannable par tout smartphone`)}) Tj ET`,
    );

    pageStreams.push(cmds.join("\n"));
  });

  // Assemble PDF 1.4 objects
  // Object 1: Catalog
  // Object 2: Pages
  // Object 3: Font F1 (Helvetica)
  // Object 4: Font F2 (Helvetica-Bold)
  // Object 5: Font F3 (Courier-Bold)
  // Objects 6..(6 + 2*N - 1): Page + Content stream pairs
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pageStreams.length; i++) {
    pageObjIds.push(6 + i * 2);
  }

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj`,
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj",
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj",
  );
  objects.push(
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>\nendobj",
  );

  pageStreams.forEach((stream, idx) => {
    const pageId = 6 + idx * 2;
    const contentId = pageId + 1;
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>\nendobj`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`,
    );
  });

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]!).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/**
 * Triggers a direct browser download of the generated `.pdf` file containing
 * strictly the QR Code(s) and the concerned product(s).
 */
export function downloadQrProductsPdf(options: PdfQrDocumentOptions): void {
  const bytes = buildQrProductsPdfBytes(options);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = options.filename.endsWith(".pdf") ? options.filename : `${options.filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
