/**
 * Pure TypeScript ISO/IEC 18004 QR Code Generator (Byte Mode, Single-Block Versions 1–5)
 * Generates scannable QR matrices offline with zero external API calls.
 */

interface QRVersionSpec {
  version: number;
  size: number;
  ecLevel: 'L' | 'M';
  ecBits: number; // L=01 (1), M=00 (0)
  dataCodewords: number;
  ecCodewords: number;
  maxBytes: number;
  alignCenter: number | null;
}

// Single-block ISO/IEC 18004 specs (Versions 1..5)
const VERSION_SPECS: QRVersionSpec[] = [
  { version: 1, size: 21, ecLevel: 'M', ecBits: 0, dataCodewords: 16, ecCodewords: 10, maxBytes: 14, alignCenter: null },
  { version: 2, size: 25, ecLevel: 'M', ecBits: 0, dataCodewords: 28, ecCodewords: 16, maxBytes: 26, alignCenter: 18 },
  { version: 3, size: 29, ecLevel: 'M', ecBits: 0, dataCodewords: 44, ecCodewords: 26, maxBytes: 42, alignCenter: 22 },
  { version: 4, size: 33, ecLevel: 'L', ecBits: 1, dataCodewords: 80, ecCodewords: 20, maxBytes: 78, alignCenter: 26 },
  { version: 5, size: 37, ecLevel: 'L', ecBits: 1, dataCodewords: 108, ecCodewords: 26, maxBytes: 106, alignCenter: 30 },
];

// GF(256) log/exp tables with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    // shift left
    for (let j = 0; j < ecCount - 1; j++) {
      rem[j] = rem[j + 1];
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function computeFormatBits(ecBits: number, maskId: number): number {
  const data = (ecBits << 3) | maskId;
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit--) {
    if (rem & (1 << bit)) {
      rem ^= 0x537 << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeDataCodewords(bytes: Uint8Array, spec: QRVersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  // Character count (8 bits for versions 1-9)
  pushBits(bytes.length, 8);
  // Payload bytes
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const maxBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zeros)
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  // Convert to bytes
  const codewords = new Uint8Array(spec.dataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bits[i + j];
    }
    codewords[byteIdx++] = b;
  }

  // Alternating pad bytes 0xEC, 0x11
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.dataCodewords) {
    codewords[byteIdx++] = padBytes[padIdx % 2];
    padIdx++;
  }

  return codewords;
}

function placeFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  topRow: number,
  leftCol: number
) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = topRow + dr;
      const c = leftCol + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      modules[r][c] = inOuter && (isBorder || isCenter);
      isFunction[r][c] = true;
    }
  }
}

function placeAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number
) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerRow + dr;
      const c = centerCol + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[r][c] = dist === 2 || dist === 0;
      isFunction[r][c] = true;
    }
  }
}

function applyFormatInfo(modules: boolean[][], ecBits: number, maskId: number) {
  const size = modules.length;
  const bits = computeFormatBits(ecBits, maskId);
  const getBit = (idx: number) => ((bits >> idx) & 1) === 1;

  // Copy 1: around top-left finder
  const row8Cols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) {
    modules[8][row8Cols[i]] = getBit(14 - i);
  }
  const col8Rows = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    modules[col8Rows[i]][8] = getBit(6 - i);
  }

  // Copy 2: bottom-left and top-right
  for (let i = 0; i < 7; i++) {
    modules[size - 1 - i][8] = getBit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    modules[8][size - 8 + i] = getBit(7 - i);
  }
}

function maskBit(maskId: number, row: number, col: number): boolean {
  switch (maskId) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default: return false;
  }
}

function computePenalty(modules: boolean[][]): number {
  const n = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in rows/cols
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === modules[r - 1][c]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else {
        run = 1;
      }
    }
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) dark++;
    }
  }
  const ratio = (dark * 100) / (n * n);
  const k = Math.floor(Math.abs(ratio - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Generates an N x N boolean QR code matrix (true = dark module, false = light module).
 */
export function generateQRMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS.find((s) => bytes.length <= s.maxBytes) || VERSION_SPECS[VERSION_SPECS.length - 1];
  const clampedBytes = bytes.slice(0, spec.maxBytes);

  const dataCw = encodeDataCodewords(clampedBytes, spec);
  const ecCw = rsComputeRemainder(dataCw, spec.ecCodewords);

  const allCodewords = new Uint8Array(dataCw.length + ecCw.length);
  allCodewords.set(dataCw, 0);
  allCodewords.set(ecCw, dataCw.length);

  const size = spec.size;
  const baseModules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  // Finder patterns + separators
  placeFinderPattern(baseModules, isFunction, 0, 0);
  placeFinderPattern(baseModules, isFunction, 0, size - 7);
  placeFinderPattern(baseModules, isFunction, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    baseModules[6][i] = dark;
    isFunction[6][i] = true;
    baseModules[i][6] = dark;
    isFunction[i][6] = true;
  }

  // Alignment pattern (Versions 2..5)
  if (spec.alignCenter !== null) {
    placeAlignmentPattern(baseModules, isFunction, spec.alignCenter, spec.alignCenter);
  }

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
    isFunction[size - 1 - i][8] = true;
  }

  // Fixed dark module
  baseModules[size - 8][8] = true;
  isFunction[size - 8][8] = true;

  // Place data & EC bits in standard upward/downward zigzag
  let bitIndex = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip vertical timing column
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset++) {
        const col = right - colOffset;
        if (!isFunction[row][col]) {
          let bit = false;
          if (bitIndex < totalBits) {
            const cw = allCodewords[bitIndex >> 3];
            bit = ((cw >> (7 - (bitIndex & 7))) & 1) === 1;
            bitIndex++;
          }
          baseModules[row][col] = bit;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 mask patterns and select the lowest-penalty mask
  let bestPenalty = Infinity;
  let bestMatrix: boolean[][] = baseModules;

  for (let maskId = 0; maskId < 8; maskId++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!isFunction[r][c] && maskBit(maskId, r, c) ? !val : val))
    );
    applyFormatInfo(candidate, spec.ecBits, maskId);
    const p = computePenalty(candidate);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMatrix = candidate;
    }
  }

  return bestMatrix;
}

/**
 * Draws a crisp QR code with quiet zone onto an HTML5 Canvas 2D context.
 */
export function drawQRCodeOnCanvas(
  ctx: CanvasRenderingContext2D,
  matrix: boolean[][],
  x: number,
  y: number,
  size: number,
  darkColor = '#0f172a',
  lightColor = '#ffffff'
): void {
  const count = matrix.length;
  const quietModules = 2;
  const totalModules = count + quietModules * 2;
  const cell = size / totalModules;

  ctx.save();
  ctx.fillStyle = lightColor;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        const px = x + (c + quietModules) * cell;
        const py = y + (r + quietModules) * cell;
        // Slight +0.15 overlap prevents subpixel anti-alias hairlines
        ctx.fillRect(px, py, cell + 0.15, cell + 0.15);
      }
    }
  }
  ctx.restore();
}

/**
 * Renders a crisp vector QR code as an SVG <g> snippet using a single merged <path>.
 */
export function renderQRCodeSVG(
  matrix: boolean[][],
  x: number,
  y: number,
  size: number,
  darkColor = '#0f172a',
  lightColor = '#ffffff'
): string {
  const count = matrix.length;
  const quietModules = 2;
  const totalModules = count + quietModules * 2;
  const cell = size / totalModules;

  const pathParts: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        const px = (x + (c + quietModules) * cell).toFixed(2);
        const py = (y + (r + quietModules) * cell).toFixed(2);
        const s = (cell + 0.08).toFixed(2);
        pathParts.push(`M${px} ${py}h${s}v${s}h-${s}z`);
      }
    }
  }

  return `<g>
    <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${size.toFixed(2)}" height="${size.toFixed(2)}" rx="8" fill="${lightColor}" />
    <path d="${pathParts.join('')}" fill="${darkColor}" />
  </g>`;
}
