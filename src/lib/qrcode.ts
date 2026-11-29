/**
 * Pure TypeScript ISO/IEC 18004 QR Code (Byte mode, ECC Level L, Versions 1..10)
 * and Code-128B linear barcode generator. Zero external runtime dependencies.
 */

interface VersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocksGroup1: number;
  dataCodewordsGroup1: number;
  numBlocksGroup2: number;
  dataCodewordsGroup2: number;
  alignment: number[];
}

// ISO/IEC 18004 Table 9 & Table 13 — Level L specifications for Versions 1..10
const VERSIONS: VersionSpec[] = [
  {
    version: 1,
    size: 21,
    totalDataCodewords: 19,
    ecCodewordsPerBlock: 7,
    numBlocksGroup1: 1,
    dataCodewordsGroup1: 19,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [],
  },
  {
    version: 2,
    size: 25,
    totalDataCodewords: 34,
    ecCodewordsPerBlock: 10,
    numBlocksGroup1: 1,
    dataCodewordsGroup1: 34,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 18],
  },
  {
    version: 3,
    size: 29,
    totalDataCodewords: 55,
    ecCodewordsPerBlock: 15,
    numBlocksGroup1: 1,
    dataCodewordsGroup1: 55,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 22],
  },
  {
    version: 4,
    size: 33,
    totalDataCodewords: 80,
    ecCodewordsPerBlock: 20,
    numBlocksGroup1: 1,
    dataCodewordsGroup1: 80,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 26],
  },
  {
    version: 5,
    size: 37,
    totalDataCodewords: 108,
    ecCodewordsPerBlock: 26,
    numBlocksGroup1: 1,
    dataCodewordsGroup1: 108,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 30],
  },
  {
    version: 6,
    size: 41,
    totalDataCodewords: 136,
    ecCodewordsPerBlock: 18,
    numBlocksGroup1: 2,
    dataCodewordsGroup1: 68,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 34],
  },
  {
    version: 7,
    size: 45,
    totalDataCodewords: 156,
    ecCodewordsPerBlock: 20,
    numBlocksGroup1: 2,
    dataCodewordsGroup1: 78,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 22, 38],
  },
  {
    version: 8,
    size: 49,
    totalDataCodewords: 194,
    ecCodewordsPerBlock: 24,
    numBlocksGroup1: 2,
    dataCodewordsGroup1: 97,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 24, 42],
  },
  {
    version: 9,
    size: 53,
    totalDataCodewords: 232,
    ecCodewordsPerBlock: 30,
    numBlocksGroup1: 2,
    dataCodewordsGroup1: 116,
    numBlocksGroup2: 0,
    dataCodewordsGroup2: 0,
    alignment: [6, 26, 46],
  },
  {
    version: 10,
    size: 57,
    totalDataCodewords: 274,
    ecCodewordsPerBlock: 18,
    numBlocksGroup1: 2,
    dataCodewordsGroup1: 68,
    numBlocksGroup2: 2,
    dataCodewordsGroup2: 69,
    alignment: [6, 28, 50],
  },
];

// GF(256) with primitive polynomial 0x11d
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a]! + LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, root);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i]! ^ rem[0]!;
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      rem[j]! ^= gfMul(gen[j + 1]!, factor);
    }
  }
  return rem;
}

// Precomputed BCH format info for Level L (01) and mask patterns 0..7
const FORMAT_BITS_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];
// Precomputed 18-bit Golay version info for versions 7..10
const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

/**
 * Generates a boolean 2D matrix representing a scannable ISO QR Code for `text`.
 */
export function generateQrMatrix(text: string): boolean[][] {
  const utf8 = new TextEncoder().encode(text.slice(0, 270));
  const spec =
    VERSIONS.find((v) => {
      const overhead = v.version >= 10 ? 3 : 2;
      return v.totalDataCodewords >= utf8.length + overhead;
    }) ?? VERSIONS[VERSIONS.length - 1]!;

  const countBits = spec.version >= 10 ? 16 : 8;
  const maxLen = spec.totalDataCodewords - (spec.version >= 10 ? 3 : 2);
  const payload = utf8.length > maxLen ? utf8.slice(0, maxLen) : utf8;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(payload.length, countBits);
  for (const byte of payload) pushBits(byte, 8);

  const totalDataBits = spec.totalDataCodewords * 8;
  const terminator = Math.min(4, totalDataBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.totalDataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]!;
    dataBytes[i] = b;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.totalDataCodewords; i++, p++) {
    dataBytes[i] = pads[p % 2]!;
  }

  // Split into RS blocks and interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.numBlocksGroup1; b++) {
    const block = dataBytes.slice(offset, offset + spec.dataCodewordsGroup1);
    offset += spec.dataCodewordsGroup1;
    dataBlocks.push(block);
    ecBlocks.push(rsEncode(block, spec.ecCodewordsPerBlock));
  }
  for (let b = 0; b < spec.numBlocksGroup2; b++) {
    const block = dataBytes.slice(offset, offset + spec.dataCodewordsGroup2);
    offset += spec.dataCodewordsGroup2;
    dataBlocks.push(block);
    ecBlocks.push(rsEncode(block, spec.ecCodewordsPerBlock));
  }

  const totalBlocks = dataBlocks.length;
  const maxDataLen = Math.max(spec.dataCodewordsGroup1, spec.dataCodewordsGroup2);
  const finalCodewords: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < totalBlocks; b++) {
      if (i < dataBlocks[b]!.length) {
        finalCodewords.push(dataBlocks[b]![i]!);
      }
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < totalBlocks; b++) {
      finalCodewords.push(ecBlocks[b]![i]!);
    }
  }

  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r]![c] = val;
      isFunc[r]![c] = true;
    }
  };

  // Finder patterns + separators
  const drawFinder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(row + dr, col + dc, inside);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const align = spec.alignment;
  for (const ar of align) {
    for (const ac of align) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    if (i < 8) {
      setFunc(8, size - 1 - i, false);
      setFunc(size - 1 - i, 8, false);
    }
  }
  setFunc(size - 8, 8, true);

  // Version info area for versions >= 7
  if (spec.version >= 7) {
    const vBits = VERSION_INFO_BITS[spec.version] ?? 0;
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      setFunc(b, a, bit);
      setFunc(a, b, bit);
    }
  }

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  const totalBits = finalCodewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r]![c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((finalCodewords[bitIdx >> 3]! >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          // Apply mask 0: (r + c) % 2 === 0
          if ((r + c) % 2 === 0) dark = !dark;
          modules[r]![c] = dark;
        }
      }
    }
    upward = !upward;
  }

  // Write format info for Level L, Mask 0
  const fmt = FORMAT_BITS_L[0]!;
  const fmtCoordsA: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    const [r, c] = fmtCoordsA[i]!;
    modules[r]![c] = bit;
    if (i < 7) modules[size - 1 - i]![8] = bit;
    else modules[8]![size - 15 + i] = bit;
  }

  return modules;
}

// Code-128B pattern table (11-module bar/space weights encoded as bit strings)
const CODE128_PATTERNS: string[] = [
  "11011001100", "11001101100", "11001100110", "10010011000", "10010001100", "10001001100", "10011001000",
  "10011000100", "10001100100", "11001001000", "11001000100", "11000100100", "10110011100", "10011011100",
  "10011001110", "10111001100", "10011101100", "10011100110", "11001110010", "11001011100", "11001001110",
  "11011100100", "11001110100", "11101101110", "11101001100", "11100101100", "11100100110", "11101100100",
  "11100110100", "11100110010", "11011011000", "11011000110", "11000110110", "10100011000", "10001011000",
  "10001000110", "10110001000", "10001101000", "10001100010", "11010001000", "11000101000", "11000100010",
  "10110111000", "10110001110", "10001101110", "10111011000", "10111000110", "10001110110", "11101110110",
  "11010001110", "11000101110", "11011101000", "11011100010", "11011101110", "11101011000", "11101000110",
  "11100010110", "11101101000", "11101100010", "11100011010", "11101111010", "11001000010", "11110001010",
  "10100110000", "10100001100", "10010110000", "10010000110", "10000101100", "10000100110", "10110010000",
  "10110000100", "10011010000", "10011000010", "10000110100", "10000110010", "11000010010", "11001010000",
  "11110111010", "11000010100", "10001111010", "10100111100", "10010111100", "10010011110", "10111100100",
  "10011110100", "10011110010", "11110100100", "11110010100", "11110010010", "11011011110", "11011110110",
  "11110110110", "10101111000", "10100011110", "10001011110", "10111101000", "10111100010", "11110101000",
  "11110100010", "10111011110", "10111101110", "11101011110", "11110101110", "11010000100", "11010010000",
  "11010011100", "1100011101011",
];

/**
 * Generates a binary string of bars ("1") and spaces ("0") for a Code-128B barcode.
 */
export function generateCode128Bits(value: string): string {
  const clean = value.replace(/[^\x20-\x7E]/g, "").slice(0, 48) || "MINIGEST";
  let checksum = 104; // Start Code B
  let bits = CODE128_PATTERNS[104]!;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    checksum += code * (i + 1);
    bits += CODE128_PATTERNS[code]!;
  }
  bits += CODE128_PATTERNS[checksum % 103]!;
  bits += CODE128_PATTERNS[106]!; // Stop pattern
  return bits;
}
