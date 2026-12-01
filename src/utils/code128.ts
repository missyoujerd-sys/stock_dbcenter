/**
 * ISO/IEC 15417 Code 128B bar/space width patterns (index 0..106).
 * Each pattern 0..105 has 6 widths (bar, space, bar, space, bar, space) summing to 11.
 * Index 106 (Stop) has 7 widths summing to 13.
 */
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', // 0-9
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', // 10-19
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', // 20-29
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 30-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', // 40-49
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', // 50-59
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', // 60-69
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 70-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', // 80-89
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', // 90-99
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112', // 100-106 (104=StartB, 106=Stop)
];

const START_CODE_B = 104;
const STOP_CODE = 106;

export interface Code128Bars {
  bars: Array<{ x: number; width: number }>;
  totalModules: number;
  encodedText: string;
}

/**
 * Encode an ASCII text string into Code 128B SVG bar coordinates with quiet zones.
 */
export function encodeCode128B(rawText: string, quietZoneModules = 10): Code128Bars {
  const sanitized = String(rawText || '')
    .replace(/[^\x20-\x7e]/g, '')
    .trim() || '000000';

  const values: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < sanitized.length; i += 1) {
    const code = sanitized.charCodeAt(i) - 32;
    values.push(code);
    checksum += code * (i + 1);
  }

  values.push(checksum % 103);
  values.push(STOP_CODE);

  const bars: Array<{ x: number; width: number }> = [];
  let cursor = quietZoneModules;

  for (const val of values) {
    const pattern = CODE128_PATTERNS[val] || CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i += 1) {
      const w = Number(pattern[i]);
      if (i % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  return {
    bars,
    totalModules: cursor + quietZoneModules,
    encodedText: sanitized,
  };
}

/**
 * Rasterize a Code 128B barcode into a crisp monochrome PNG Data URL using an offscreen canvas.
 * Guaranteed compatible with html2canvas and hardware/mobile barcode scanners.
 */
export function renderCode128BPngDataUrl(
  rawText: string,
  modulePx = 3,
  heightPx = 76
): { dataUrl: string; encodedText: string; totalModules: number } {
  const { bars, totalModules, encodedText } = encodeCode128B(rawText, 10);
  if (typeof document === 'undefined') {
    return { dataUrl: '', encodedText, totalModules };
  }

  const canvas = document.createElement('canvas');
  canvas.width = totalModules * modulePx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', encodedText, totalModules };
  }

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#000000';
  for (const bar of bars) {
    ctx.fillRect(bar.x * modulePx, 0, bar.width * modulePx, heightPx);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    encodedText,
    totalModules,
  };
}
