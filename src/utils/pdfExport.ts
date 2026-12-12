/**
 * Pure TypeScript auto-sized single-page PDF 1.4 writer.
 * Embeds a high-resolution Canvas JPEG directly with exact page dimensions matching the chart.
 */

function base64ToUint8Array(base64: string): Uint8Array {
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

/**
 * Generates a print-ready PDF blob whose page dimensions automatically match the chart's aspect ratio.
 */
export function buildAutoSizedPDFBlobFromCanvas(canvas: HTMLCanvasElement): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const base64 = dataUrl.split(',')[1];
  const jpegBytes = base64ToUint8Array(base64);

  const imgW = canvas.width;
  const imgH = canvas.height;

  // Map pixels at 150 DPI to PDF points (72 pt / inch) while staying within PDF 1.4 limits (14400 pt)
  const ptPerPx = 72 / 150;
  let pageW = Math.max(420, Math.round(imgW * ptPerPx));
  let pageH = Math.max(420, Math.round(imgH * ptPerPx));

  const MAX_PDF_PT = 13800;
  if (pageW > MAX_PDF_PT || pageH > MAX_PDF_PT) {
    const ratio = Math.min(MAX_PDF_PT / pageW, MAX_PDF_PT / pageH);
    pageW = Math.round(pageW * ratio);
    pageH = Math.round(pageH * ratio);
  }

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = asciiBytes(contentStream);

  const parts: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 is free
  let currentOffset = 0;

  const push = (bytes: Uint8Array) => {
    parts.push(bytes);
    currentOffset += bytes.length;
  };

  // Header (with binary comment bytes per PDF spec)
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
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    )
  );

  // Object 4: Image XObject (DCTDecode JPEG)
  offsets.push(currentOffset);
  push(
    asciiBytes(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    )
  );
  push(jpegBytes);
  push(asciiBytes('\nendstream\nendobj\n'));

  // Object 5: Page Content Stream
  offsets.push(currentOffset);
  push(asciiBytes(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`));
  push(contentBytes);
  push(asciiBytes('endstream\nendobj\n'));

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
 * Downloads the rendered chart canvas as an auto-sized print-ready PDF file.
 */
export function downloadCanvasAsAutoSizedPDF(
  canvas: HTMLCanvasElement,
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.pdf`
): void {
  const blob = buildAutoSizedPDFBlobFromCanvas(canvas);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
