/**
 * Pure TypeScript auto-sized single-page PDF 1.4 writer.
 * Supports both single-canvas and seamlessly tiled ultra-high-resolution (up to 4x / 300 DPI)
 * Canvas JPEG embedding so huge trees export cleanly without hitting browser canvas limits.
 */

export interface PdfCanvasTile {
  /** Left offset in full-image pixels */
  xPx: number;
  /** Top offset in full-image pixels */
  yPx: number;
  /** Width of this tile in pixels */
  widthPx: number;
  /** Height of this tile in pixels */
  heightPx: number;
  /** Encoded JPEG bytes for this tile */
  jpegBytes: Uint8Array;
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const buffer = new ArrayBuffer(total);
  const merged = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/** Exact ISO 216 A3 Portrait dimensions in PDF points (297×420 mm = 841.89×1190.55 pt) */
export const A3_PORTRAIT_PT = {
  widthPt: 841.89,
  heightPt: 1190.55,
} as const;

/**
 * Generates an auto-sized (or fixed-size, e.g. ISO A3 Portrait) print-ready PDF blob composed
 * of 1 or more high-resolution JPEG tiles.
 * Maps 75 logical px = 1 inch so scale 2x = 150 DPI, 3x = 225 DPI, 4x = 300 DPI print quality.
 */
export function buildTiledAutoSizedPDFBlob(
  tiles: PdfCanvasTile[],
  totalPixelW: number,
  totalPixelH: number,
  renderScale = 3,
  fixedPageSizePt?: { widthPt: number; heightPt: number }
): Blob {
  if (tiles.length === 0 || totalPixelW <= 0 || totalPixelH <= 0) {
    throw new Error('لا توجد بيانات صالحة لتوليد ملف PDF.');
  }

  let pageW: number;
  let pageH: number;

  if (fixedPageSizePt && fixedPageSizePt.widthPt > 0 && fixedPageSizePt.heightPt > 0) {
    pageW = Number(fixedPageSizePt.widthPt.toFixed(2));
    pageH = Number(fixedPageSizePt.heightPt.toFixed(2));
  } else {
    // Keep consistent physical page dimensions (~75 logical px/inch) while scaling DPI up to 300 DPI at 4x
    const effectiveDpi = Math.max(150, 75 * renderScale);
    const ptPerPx = 72 / effectiveDpi;

    pageW = Math.max(420, Number((totalPixelW * ptPerPx).toFixed(2)));
    pageH = Math.max(420, Number((totalPixelH * ptPerPx).toFixed(2)));

    // PDF 1.4 maximum MediaBox coordinate is 14,400 pt (~508 cm)
    const MAX_PDF_PT = 13800;
    if (pageW > MAX_PDF_PT || pageH > MAX_PDF_PT) {
      const ratio = Math.min(MAX_PDF_PT / pageW, MAX_PDF_PT / pageH);
      pageW = Number((pageW * ratio).toFixed(2));
      pageH = Number((pageH * ratio).toFixed(2));
    }
  }

  const scaleX = pageW / totalPixelW;
  const scaleY = pageH / totalPixelH;

  // Build XObject resource dictionary & page content stream placing each tile seamlessly
  const xObjectRefs: string[] = [];
  const drawCommands: string[] = [];

  // Object IDs: 1=Catalog, 2=Pages, 3=Page, 4=ContentStream, 5..(5+N-1)=Tile Image XObjects
  const firstImageObjId = 5;

  tiles.forEach((tile, idx) => {
    const objId = firstImageObjId + idx;
    const imName = `/Im${idx}`;
    xObjectRefs.push(`${imName} ${objId} 0 R`);

    // Add microscopic 0.15pt bleed only on interior seams so PDF viewers never show hairline cracks
    const bleedR = tile.xPx + tile.widthPx < totalPixelW ? 0.15 : 0;
    const bleedB = tile.yPx + tile.heightPx < totalPixelH ? 0.15 : 0;

    const wPt = (tile.widthPx * scaleX + bleedR).toFixed(4);
    const hPt = (tile.heightPx * scaleY + bleedB).toFixed(4);
    const xPt = (tile.xPx * scaleX).toFixed(4);
    // PDF Y=0 is at the bottom of the page
    const yPt = (pageH - (tile.yPx + tile.heightPx) * scaleY - bleedB).toFixed(4);

    drawCommands.push(`q\n${wPt} 0 0 ${hPt} ${xPt} ${yPt} cm\n${imName} Do\nQ`);
  });

  const contentStream = `${drawCommands.join('\n')}\n`;
  const contentBytes = asciiBytes(contentStream);

  const parts: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 is free
  let currentOffset = 0;

  const push = (bytes: Uint8Array) => {
    parts.push(bytes);
    currentOffset += bytes.length;
  };

  // Header + binary comment bytes per PDF 1.4 spec
  push(asciiBytes('%PDF-1.4\n'));
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Object 1: Catalog
  offsets.push(currentOffset);
  push(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));

  // Object 2: Pages
  offsets.push(currentOffset);
  push(asciiBytes('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'));

  // Object 3: Page
  offsets.push(currentOffset);
  push(
    asciiBytes(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << ${xObjectRefs.join(' ')} >> >> /Contents 4 0 R >>\nendobj\n`
    )
  );

  // Object 4: Page Content Stream
  offsets.push(currentOffset);
  push(asciiBytes(`4 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`));
  push(contentBytes);
  push(asciiBytes('endstream\nendobj\n'));

  // Objects 5..N: Image XObjects (DCTDecode JPEG)
  tiles.forEach((tile, idx) => {
    const objId = firstImageObjId + idx;
    offsets.push(currentOffset);
    push(
      asciiBytes(
        `${objId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${tile.widthPx} /Height ${tile.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${tile.jpegBytes.length} >>\nstream\n`
      )
    );
    push(tile.jpegBytes);
    push(asciiBytes('\nendstream\nendobj\n'));
  });

  // Cross-reference table
  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${offsets.length}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  push(asciiBytes(xref));

  // Trailer
  push(
    asciiBytes(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    )
  );

  const pdfBytes = concatBytes(parts);
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

/**
 * Generates a print-ready PDF blob from a single canvas whose dimensions match the chart.
 */
export function buildAutoSizedPDFBlobFromCanvas(
  canvas: HTMLCanvasElement,
  renderScale = 2,
  jpegQuality = 0.96
): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
  const jpegBytes = dataUrlToUint8Array(dataUrl);
  return buildTiledAutoSizedPDFBlob(
    [
      {
        xPx: 0,
        yPx: 0,
        widthPx: canvas.width,
        heightPx: canvas.height,
        jpegBytes,
      },
    ],
    canvas.width,
    canvas.height,
    renderScale
  );
}

export interface PdfPageImage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

/**
 * Generates a multi-page ISO 216 A4 Landscape (297×210 mm = 841.89×595.28 pt) PDF 1.4 Blob.
 * Each page embeds one crisp 300 DPI JPEG image scaled cleanly to fill the A4 Landscape MediaBox.
 */
export function buildMultiPageA4LandscapePDFBlob(pages: PdfPageImage[]): Blob {
  if (pages.length === 0) {
    throw new Error('لا توجد صفحات صالحة لإنشاء كتيّب الطباعة.');
  }

  // Exact A4 Landscape dimensions in PDF points (72 pt/in)
  const A4_W_PT = 841.89;
  const A4_H_PT = 595.28;

  const parts: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 is free
  let currentOffset = 0;

  const push = (bytes: Uint8Array) => {
    parts.push(bytes);
    currentOffset += bytes.length;
  };

  // Header + binary comment bytes per PDF 1.4 spec
  push(asciiBytes('%PDF-1.4\n'));
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Object allocation plan:
  // 1 = Catalog
  // 2 = Pages
  // For page i (0..N-1):
  //   pageObjId    = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId   = 5 + i * 3
  const pageKidsRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

  // Object 1: Catalog
  offsets.push(currentOffset);
  push(asciiBytes('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));

  // Object 2: Pages
  offsets.push(currentOffset);
  push(
    asciiBytes(
      `2 0 obj\n<< /Type /Pages /Kids [${pageKidsRefs}] /Count ${pages.length} >>\nendobj\n`
    )
  );

  // Page triples
  pages.forEach((page, i) => {
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;

    const contentStream = `q\n${A4_W_PT.toFixed(2)} 0 0 ${A4_H_PT.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = asciiBytes(contentStream);

    // Page object
    offsets.push(currentOffset);
    push(
      asciiBytes(
        `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W_PT.toFixed(2)} ${A4_H_PT.toFixed(2)}] /Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
      )
    );

    // Content stream object
    offsets.push(currentOffset);
    push(asciiBytes(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`));
    push(contentBytes);
    push(asciiBytes('endstream\nendobj\n'));

    // Image XObject (DCTDecode JPEG)
    offsets.push(currentOffset);
    push(
      asciiBytes(
        `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
      )
    );
    push(page.jpegBytes);
    push(asciiBytes('\nendstream\nendobj\n'));
  });

  // Cross-reference table
  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${offsets.length}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  push(asciiBytes(xref));

  // Trailer
  push(
    asciiBytes(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    )
  );

  const pdfBytes = concatBytes(parts);
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

/**
 * Triggers a browser download for a generated PDF Blob.
 */
export function downloadPDFBlob(
  blob: Blob,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.pdf`
): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Downloads the rendered chart canvas as an auto-sized print-ready PDF file.
 */
export function downloadCanvasAsAutoSizedPDF(
  canvas: HTMLCanvasElement,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.pdf`,
  renderScale = 2,
  jpegQuality = 0.96
): void {
  const blob = buildAutoSizedPDFBlobFromCanvas(canvas, renderScale, jpegQuality);
  downloadPDFBlob(blob, filename);
}
