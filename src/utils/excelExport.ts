/**
 * Pure TypeScript OOXML (.xlsx) Generator for «مشجرة البوحسون التفاعلية»
 * Produces a genuine, richly styled, RTL Arabic Excel workbook optimized for elders' review
 * and A4 Landscape printing (auto-fit 1 page wide, repeating headers, subtle generation shading).
 */

import { FamilyMember } from '../types/family';
import { parseSpouseNames } from './treeImageGenerator';
import { getArabicIssueDateLatin, formatArabicMembers } from './exportHelpers';

export interface ExcelExportOptions {
  /** 'all' or a specific root member ID for branch-scoped export */
  rootMemberId?: string;
  /** Optional gender filter matching the modal selection */
  genderFilter?: 'all' | 'male' | 'female';
  /** Include spouses column values (always included in Excel table, respects existing data read-only) */
  scopeLabel?: string;
}

interface ExcelRowRecord {
  generation: number;
  depth: number;
  fullName: string;
  genderLabel: string;
  statusLabel: string;
  fatherName: string;
  motherName: string;
  spousesText: string;
  childrenCount: number;
  childrenNamesText: string;
}

// ══════════════════════════════════════════════════════════════════════════════
// MINIMAL STANDARDS-COMPLIANT ZIP WRITER (STORE / METHOD 0 — ISO/IEC 29500-2)
// ══════════════════════════════════════════════════════════════════════════════

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

interface ZipEntryInput {
  path: string;
  content: string;
}

function buildZipBlob(entries: ZipEntryInput[], mimeType: string): Blob {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.path);
    const dataBytes = encodeUtf8(entry.content);
    const checksum = crc32(dataBytes);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true); // compressed size
    lv.setUint32(22, dataBytes.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // method: STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk number start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts = [...localParts, ...centralParts, eocd];
  let totalLen = 0;
  for (const p of allParts) totalLen += p.length;
  const outBuf = new ArrayBuffer(totalLen);
  const out = new Uint8Array(outBuf);
  let pos = 0;
  for (const p of allParts) {
    out.set(p, pos);
    pos += p.length;
  }

  return new Blob([out], { type: mimeType });
}

// ══════════════════════════════════════════════════════════════════════════════
// XML & DATA FORMATTING HELPERS
// ══════════════════════════════════════════════════════════════════════════════

function escapeXml(str: string): string {
  // Strip illegal XML 1.0 control characters while preserving \t, \n, \r
  const cleaned = str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIndex1Based: number): string {
  let n = colIndex1Based;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * Extracts a clean Arabic given name (preserving compound names like عبد الله / عبد العزيز)
 * by stopping before patronymics (" بن " / " بنت ").
 */
function getArabicGivenName(fullName: string): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return '';
  const match = trimmed.split(/\s+(?:بن|بنت|ابن)\s+/);
  if (match[0] && match[0].trim().length > 0) {
    return match[0].trim();
  }
  return trimmed;
}

/**
 * Parses a female member's `children_summary` text into clean individual child names.
 */
function parseChildrenSummary(summary?: string): string[] {
  if (!summary || !summary.trim()) return [];
  return summary
    .split(/[،,؛;/|\n•]+/)
    .map((s) => s.replace(/^[\d٠-٩]+[\s.\-):]+/, '').trim())
    .filter((s) => s.length > 0 && s !== '-' && s !== '—' && s !== 'لا يوجد');
}

function getArabicIssueDate(): string {
  try {
    return new Date().toLocaleDateString('ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function parseBirthYear(birthDate?: string): number {
  if (!birthDate) return 9999;
  const match = birthDate.match(/\d{4}/);
  return match ? Number(match[0]) : 9999;
}

/**
 * Builds ordered rows (hierarchical DFS order AND generation-sorted order) from read-only member data.
 */
function buildExcelRecords(
  allMembers: FamilyMember[],
  options: ExcelExportOptions
): {
  hierarchicalRows: ExcelRowRecord[];
  generationRows: ExcelRowRecord[];
  scopeDisplayName: string;
} {
  const fullMap = new Map<string, FamilyMember>();
  const fullChildrenByFather = new Map<string, FamilyMember[]>();

  allMembers.forEach((m) => {
    fullMap.set(m.id, m);
    if (m.father_id) {
      const list = fullChildrenByFather.get(m.father_id) || [];
      list.push(m);
      fullChildrenByFather.set(m.father_id, list);
    }
  });

  // Sort siblings consistently: birth year ascending, then males/original order
  fullChildrenByFather.forEach((list) => {
    list.sort((a, b) => {
      const ya = parseBirthYear(a.birth_date);
      const yb = parseBirthYear(b.birth_date);
      if (ya !== yb) return ya - yb;
      return a.full_name.localeCompare(b.full_name, 'ar');
    });
  });

  // Determine roots for selected scope
  const rootId = options.rootMemberId && options.rootMemberId !== 'all' ? options.rootMemberId : null;
  let roots: FamilyMember[] = [];
  let scopeDisplayName = options.scopeLabel || 'الشجرة كاملة';

  if (rootId && fullMap.has(rootId)) {
    const r = fullMap.get(rootId)!;
    roots = [r];
    scopeDisplayName = `فرع ${r.full_name}`;
  } else {
    roots = allMembers.filter((m) => !m.father_id || !fullMap.has(m.father_id));
    if (roots.length === 0 && allMembers.length > 0) {
      roots = [allMembers[0]];
    }
  }

  const genderFilter = options.genderFilter || 'all';

  const toRecord = (member: FamilyMember, depth: number): ExcelRowRecord => {
    const father = member.father_id ? fullMap.get(member.father_id) : null;
    const isMale = member.gender === 'male';

    // Mother lookup: explicit optional property if ever present, or sole recorded wife of father
    const explicitMother =
      (member as unknown as { mother_name?: string; mother?: string }).mother_name ||
      (member as unknown as { mother?: string }).mother ||
      '';
    let motherName = explicitMother.trim();
    if (!motherName && father) {
      const fatherSpouses = parseSpouseNames(father.spouse_info);
      if (fatherSpouses.length === 1) {
        motherName = fatherSpouses[0];
      }
    }

    const spouses = parseSpouseNames(member.spouse_info);
    const spousesText = spouses.length > 0 ? spouses.join('\n') : '—';

    // Direct children in tree (patrilineal) or children_summary for daughters
    const directChildren = fullChildrenByFather.get(member.id) || [];
    let childrenNames: string[] = [];
    if (directChildren.length > 0) {
      childrenNames = directChildren.map((c) => getArabicGivenName(c.full_name));
    } else if (member.children_summary) {
      childrenNames = parseChildrenSummary(member.children_summary);
    }

    const statusLabel = member.is_living
      ? isMale
        ? 'حي يُرزق (حفظه الله)'
        : 'حيّة تُرزق (حفظها الله)'
      : isMale
        ? 'رحمه الله'
        : 'رحمها الله';

    const generation = member.generation || depth + 1;

    return {
      generation,
      depth,
      fullName: member.full_name.trim(),
      genderLabel: isMale ? 'ذكر' : 'أنثى',
      statusLabel,
      fatherName: father ? father.full_name.trim() : 'الجد المؤسس',
      motherName: motherName || '—',
      spousesText,
      childrenCount: childrenNames.length,
      childrenNamesText: childrenNames.length > 0 ? childrenNames.join('، ') : '—',
    };
  };

  // Depth-First hierarchical traversal so families & descendants stay grouped sequentially
  const hierarchicalRows: ExcelRowRecord[] = [];
  const visited = new Set<string>();

  const traverseDFS = (member: FamilyMember, depth: number) => {
    if (visited.has(member.id)) return;
    visited.add(member.id);

    const matchesGender = genderFilter === 'all' || member.gender === genderFilter;
    if (matchesGender) {
      hierarchicalRows.push(toRecord(member, depth));
    }

    const children = fullChildrenByFather.get(member.id) || [];
    for (const child of children) {
      traverseDFS(child, depth + 1);
    }
  };

  roots.forEach((r) => traverseDFS(r, 0));

  // If scope is 'all', ensure any unlinked member is never accidentally dropped
  if (!rootId) {
    allMembers.forEach((m) => {
      if (!visited.has(m.id)) {
        traverseDFS(m, Math.max(0, (m.generation || 1) - 1));
      }
    });
  }

  // Secondary sheet order: grouped strictly by Generation (1 -> 2 -> 3 ...), preserving lineage order within each generation
  const generationRows = [...hierarchicalRows].sort((a, b) => {
    if (a.generation !== b.generation) return a.generation - b.generation;
    return 0; // JS Array.sort is stable, preserving family branch sequence within each generation
  });

  return { hierarchicalRows, generationRows, scopeDisplayName };
}

// ══════════════════════════════════════════════════════════════════════════════
// OOXML STYLESHEET & WORKSHEET XML BUILDERS
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Style indices in xl/styles.xml:
 *  0: Default
 *  1: Title banner (16pt bold navy, soft sky-ivory fill, centered)
 *  2: Subtitle / meta strip (10.5pt slate, soft neutral fill, centered)
 *  3: Table header (12pt bold white, deep navy #0C4A6E fill, centered, wrap, medium bottom border)
 *
 *  Generation pastel bands (6 bands: Gen 1..6 cycling):
 *   Band k (0..5) has 3 variants:
 *     - Base center style:   4 + k * 3     (11.5pt regular, centered, wrap, thin border)
 *     - Name bold right:     4 + k * 3 + 1 (12pt bold, right-aligned, wrap, thin border)
 *     - Body right regular:  4 + k * 3 + 2 (11.5pt regular, right-aligned, wrap, thin border)
 *  Total styles = 4 + 6 * 3 = 22 styles (indices 0..21)
 */
const GENERATION_FILL_HEX = [
  'FFFEF9E7', // Gen 1: Warm royal ivory-gold tint
  'FFF0F9FF', // Gen 2: Soft sky tint
  'FFFFFFFF', // Gen 3: Pure clean white
  'FFF0FDF4', // Gen 4: Gentle mint tint
  'FFFAF6EE', // Gen 5: Warm parchment sand
  'FFF8FAFC', // Gen 6+: Subtle cool slate
];

function buildStylesXml(): string {
  // Fills: 0=none, 1=gray125 (required by Excel), 2=title, 3=subtitle, 4=header, 5..10=gen bands
  const fillsXml = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0C4A6E"/><bgColor indexed="64"/></patternFill></fill>',
    ...GENERATION_FILL_HEX.map(
      (hex) =>
        `<fill><patternFill patternType="solid"><fgColor rgb="${hex}"/><bgColor indexed="64"/></patternFill></fill>`
    ),
  ];

  // Fonts:
  // 0: 11.5pt regular dark slate (body)
  // 1: 16pt bold navy (title)
  // 2: 10.5pt regular slate (subtitle)
  // 3: 12pt bold white (table header)
  // 4: 12pt bold charcoal (member full name — high legibility for elders)
  const fontsXml = [
    '<font><sz val="11.5"/><color rgb="FF1E293B"/><name val="Arial"/></font>',
    '<font><b/><sz val="16"/><color rgb="FF0C4A6E"/><name val="Arial"/></font>',
    '<font><sz val="10.5"/><color rgb="FF475569"/><name val="Arial"/></font>',
    '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>',
    '<font><b/><sz val="12"/><color rgb="FF0F172A"/><name val="Arial"/></font>',
  ];

  // Borders:
  // 0: empty (required)
  // 1: thin slate grid around data cells
  // 2: header border (medium dark bottom + thin sides)
  // 3: title/subtitle soft outer border
  const bordersXml = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>',
    '<border><left style="thin"><color rgb="FF0369A1"/></left><right style="thin"><color rgb="FF0369A1"/></right><top style="thin"><color rgb="FF0C4A6E"/></top><bottom style="medium"><color rgb="FF082F49"/></bottom><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFBAE6FD"/></left><right style="thin"><color rgb="FFBAE6FD"/></right><top style="thin"><color rgb="FFBAE6FD"/></top><bottom style="thin"><color rgb="FFBAE6FD"/></bottom><diagonal/></border>',
  ];

  const xfs: string[] = [
    // 0: default
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    // 1: title banner
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>',
    // 2: subtitle strip
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2"/></xf>',
    // 3: table column header
    '<xf numFmtId="0" fontId="3" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>',
  ];

  for (let band = 0; band < GENERATION_FILL_HEX.length; band++) {
    const fillId = 5 + band;
    // Center regular (generation, gender, status, children count)
    xfs.push(
      `<xf numFmtId="0" fontId="0" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>`
    );
    // Bold right (full name)
    xfs.push(
      `<xf numFmtId="0" fontId="4" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>`
    );
    // Regular right (father, mother, spouses, children names)
    xfs.push(
      `<xf numFmtId="0" fontId="0" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf>`
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<fonts count="${fontsXml.length}">${fontsXml.join('')}</fonts>`,
    `<fills count="${fillsXml.length}">${fillsXml.join('')}</fills>`,
    `<borders count="${bordersXml.length}">${bordersXml.join('')}</borders>`,
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`,
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('');
}

function inlineStrCell(ref: string, value: string, styleIdx: number): string {
  return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numberCell(ref: string, value: number, styleIdx: number): string {
  return `<c r="${ref}" t="n" s="${styleIdx}"><v>${value}</v></c>`;
}

function estimateRowHeight(row: ExcelRowRecord, displayName: string): number {
  const nameLines = Math.max(1, Math.ceil(displayName.length / 30));
  const spouseLines = row.spousesText
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 26)), 0);
  const childrenLines = Math.max(1, Math.ceil(row.childrenNamesText.length / 34));
  const fatherLines = Math.max(1, Math.ceil(row.fatherName.length / 25));
  const motherLines = Math.max(1, Math.ceil(row.motherName.length / 23));

  const maxLines = Math.max(1, nameLines, spouseLines, childrenLines, fatherLines, motherLines);
  return Math.min(180, Math.max(26, maxLines * 18 + 10));
}

const EXCEL_HEADERS = [
  'الجيل',
  'الاسم الكامل',
  'الجنس',
  'الحالة',
  'الأب',
  'الأم',
  'الزوج / الزوجات',
  'عدد الأبناء',
  'أسماء الأبناء',
];

const COLUMN_WIDTHS = [13, 38, 11, 22, 29, 26, 30, 13, 40];

function buildWorksheetXml(
  rows: ExcelRowRecord[],
  sheetSubtitle: string,
  scopeDisplayName: string,
  indentHierarchy: boolean
): string {
  const issueDate = getArabicIssueDateLatin();
  const titleText = `مشجرة البوحسون التفاعلية — ${sheetSubtitle}`;
  const metaText = `النطاق: ${scopeDisplayName}   |   إجمالي الأفراد: ${formatArabicMembers(rows.length)}   |   تاريخ التصدير: ${issueDate}   |   smhb.sa/BH`;

  const colsXml = COLUMN_WIDTHS.map(
    (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`
  ).join('');

  const sheetRowsXml: string[] = [];

  // Row 1: Title Banner (merged A1:I1)
  const titlePlaceholders = Array.from({ length: EXCEL_HEADERS.length - 1 }, (_, i) => `<c r="${colLetter(i + 2)}1" s="1"/>`).join('');
  sheetRowsXml.push(
    `<row r="1" ht="36" customHeight="1">${inlineStrCell('A1', titleText, 1)}${titlePlaceholders}</row>`
  );

  // Row 2: Subtitle & metadata (merged A2:I2)
  const metaPlaceholders = Array.from({ length: EXCEL_HEADERS.length - 1 }, (_, i) => `<c r="${colLetter(i + 2)}2" s="2"/>`).join('');
  sheetRowsXml.push(
    `<row r="2" ht="24" customHeight="1">${inlineStrCell('A2', metaText, 2)}${metaPlaceholders}</row>`
  );

  // Row 3: Subtle breathing spacer
  sheetRowsXml.push(`<row r="3" ht="8" customHeight="1"/>`);

  // Row 4: Table Header
  const headerCells = EXCEL_HEADERS.map((h, i) =>
    inlineStrCell(`${colLetter(i + 1)}4`, h, 3)
  ).join('');
  sheetRowsXml.push(`<row r="4" ht="30" customHeight="1">${headerCells}</row>`);

  // Rows 5+: Member records
  rows.forEach((rec, idx) => {
    const rNum = 5 + idx;
    const band = Math.max(0, (rec.generation - 1) % GENERATION_FILL_HEX.length);
    const centerStyle = 4 + band * 3;
    const nameStyle = 4 + band * 3 + 1;
    const rightStyle = 4 + band * 3 + 2;

    const displayName =
      indentHierarchy && rec.depth > 0
        ? `${'   '.repeat(Math.min(rec.depth, 6))}↳ ${rec.fullName}`
        : rec.fullName;

    const rowHeight = estimateRowHeight(rec, displayName);

    const cells = [
      inlineStrCell(`A${rNum}`, `الجيل ${rec.generation}`, centerStyle),
      inlineStrCell(`B${rNum}`, displayName, nameStyle),
      inlineStrCell(`C${rNum}`, rec.genderLabel, centerStyle),
      inlineStrCell(`D${rNum}`, rec.statusLabel, centerStyle),
      inlineStrCell(`E${rNum}`, rec.fatherName, rightStyle),
      inlineStrCell(`F${rNum}`, rec.motherName, rightStyle),
      inlineStrCell(`G${rNum}`, rec.spousesText, rightStyle),
      numberCell(`H${rNum}`, rec.childrenCount, centerStyle),
      inlineStrCell(`I${rNum}`, rec.childrenNamesText, rightStyle),
    ].join('');

    sheetRowsXml.push(`<row r="${rNum}" ht="${rowHeight}" customHeight="1">${cells}</row>`);
  });

  const lastRowNum = Math.max(4, 4 + rows.length);

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>',
    `<dimension ref="A1:I${lastRowNum}"/>`,
    '<sheetViews>',
    '  <sheetView rightToLeft="1" tabSelected="1" workbookViewId="0">',
    '    <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>',
    '  </sheetView>',
    '</sheetViews>',
    '<sheetFormatPr defaultRowHeight="24"/>',
    `<cols>${colsXml}</cols>`,
    `<sheetData>${sheetRowsXml.join('')}</sheetData>`,
    `<autoFilter ref="A4:I${lastRowNum}"/>`,
    '<mergeCells count="2"><mergeCell ref="A1:I1"/><mergeCell ref="A2:I2"/></mergeCells>',
    '<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.5" header="0.2" footer="0.25"/>',
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>',
    '<headerFooter><oddFooter>&amp;Rمشجرة البوحسون التفاعلية · smhb.sa/BH&amp;Lصفحة &amp;P من &amp;N</oddFooter></headerFooter>',
    '</worksheet>',
  ].join('');
}

// ══════════════════════════════════════════════════════════════════════════════
// PUBLIC API: GENERATE & DOWNLOAD .XLSX WORKBOOK
// ══════════════════════════════════════════════════════════════════════════════

export function generateFamilyExcelBlob(
  members: FamilyMember[],
  options: ExcelExportOptions = {}
): { blob: Blob; totalRows: number } {
  const { hierarchicalRows, generationRows, scopeDisplayName } = buildExcelRecords(members, options);

  const sheet1Name = 'سجل المشجرة المتسلسل';
  const sheet2Name = 'مرتب حسب الأجيال';

  const sheet1Xml = buildWorksheetXml(
    hierarchicalRows,
    'سجل المشجرة المتسلسل (حسب العوائل والذرية)',
    scopeDisplayName,
    true
  );

  // Sheet 2 should not have tabSelected="1" (only sheet 1 is selected initially)
  const sheet2Xml = buildWorksheetXml(
    generationRows,
    'سجل الأفراد مرتباً حسب الأجيال',
    scopeDisplayName,
    false
  ).replace('tabSelected="1" ', '');

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    '</Types>',
  ].join('');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>',
  ].join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',
    `<sheet name="${escapeXml(sheet1Name)}" sheetId="1" r:id="rId1"/>`,
    `<sheet name="${escapeXml(sheet2Name)}" sheetId="2" r:id="rId2"/>`,
    '</sheets>',
    '<definedNames>',
    `<definedName name="_xlnm.Print_Titles" localSheetId="0">'${escapeXml(sheet1Name)}'!$1:$4</definedName>`,
    `<definedName name="_xlnm.Print_Titles" localSheetId="1">'${escapeXml(sheet2Name)}'!$1:$4</definedName>`,
    '</definedNames>',
    '</workbook>',
  ].join('');

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>',
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '</Relationships>',
  ].join('');

  const stylesXml = buildStylesXml();

  const blob = buildZipBlob(
    [
      { path: '[Content_Types].xml', content: contentTypesXml },
      { path: '_rels/.rels', content: rootRelsXml },
      { path: 'xl/workbook.xml', content: workbookXml },
      { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
      { path: 'xl/styles.xml', content: stylesXml },
      { path: 'xl/worksheets/sheet1.xml', content: sheet1Xml },
      { path: 'xl/worksheets/sheet2.xml', content: sheet2Xml },
    ],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );

  return { blob, totalRows: hierarchicalRows.length };
}

/**
 * Generates and downloads a print-ready RTL Arabic Excel (.xlsx) workbook.
 */
export function downloadFamilyExcel(
  members: FamilyMember[],
  options: ExcelExportOptions = {},
  filename = `albuhasson_family_register_${new Date().toISOString().slice(0, 10)}.xlsx`
): { totalRows: number } {
  const { blob, totalRows } = generateFamilyExcelBlob(members, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { totalRows };
}
