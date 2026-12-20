export type RGB = [number, number, number];

export type PhoenixParams = {
  cRe: number;
  cIm: number;
  dRe: number;
  dIm: number;
  centerX: number;
  centerY: number;
  scale: number;
  maxIter: number;
  tone: number;
};

export const DEFAULT_PARAMS: PhoenixParams = {
  cRe: 0.5667,
  cIm: 0.0,
  dRe: -0.5,
  dIm: 0.0,
  centerX: 0.0,
  centerY: 0.0,
  scale: 1.3,
  maxIter: 400,
  tone: 0.42, // gamma curve control (lower = brighter/richer midtones)
};

const PALETTE: RGB[] = [
  [0x08, 0x00, 0x02],
  [0x2a, 0x00, 0x08],
  [0x52, 0x06, 0x16],
  [0x7a, 0x10, 0x28],
  [0xa8, 0x18, 0x3e],
  [0xd0, 0x28, 0x58],
  [0xf0, 0x48, 0x78],
  [0xff, 0x6e, 0x9a],
  [0xff, 0x9a, 0xbc],
  [0xff, 0xd0, 0xe2],
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function samplePalette(t: number): RGB {
  const clamped = Math.min(1, Math.max(0, t));
  const x = clamped * (PALETTE.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = PALETTE[i] ?? PALETTE[0];
  const b = PALETTE[Math.min(i + 1, PALETTE.length - 1)] ?? PALETTE[PALETTE.length - 1];
  if (!a || !b) {
    return [0x18, 0x00, 0x00];
  }
  return [
    Math.round(lerp(a[0], b[0], f)),
    Math.round(lerp(a[1], b[1], f)),
    Math.round(lerp(a[2], b[2], f)),
  ];
}

export type RenderHandle = {
  cancel: () => void;
};

export function renderPhoenix(
  canvas: HTMLCanvasElement,
  params: PhoenixParams,
  onDone?: () => void,
): RenderHandle {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context not available");

  const width = canvas.width;
  const height = canvas.height;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const { cRe, cIm, dRe, dIm, centerX, centerY, scale, maxIter, tone } = params;
  const escape = 4;
  const aspect = width / height;
  const gamma = Math.max(0.05, tone * 2); // 0..2, where 1 ~ sqrt

  let cancelled = false;

  const renderRow = (py: number): void => {
    const y0 = centerY + (py / height - 0.5) * 2 * scale;

    for (let px = 0; px < width; px++) {
      const x0 = centerX + (px / width - 0.5) * 2 * scale * aspect;

      let zx = x0;
      let zy = y0;
      let zxPrev = 0;
      let zyPrev = 0;

      let i = 0;
      while (zx * zx + zy * zy <= escape && i < maxIter) {
        const zx2 = zx * zx - zy * zy;
        const zy2 = 2 * zx * zy;
        const nextX = zx2 + cRe + dRe * zxPrev - dIm * zyPrev;
        const nextY = zy2 + cIm + dRe * zyPrev + dIm * zxPrev;
        zxPrev = zx;
        zyPrev = zy;
        zx = nextX;
        zy = nextY;
        i++;
      }

      const idx = (py * width + px) * 4;
      let r: number;
      let g: number;
      let b: number;

      if (i >= maxIter) {
        const inside = PALETTE[0] ?? [0x18, 0x00, 0x00];
        [r, g, b] = inside;
      } else {
        const mag = zx * zx + zy * zy;
        const smooth = i + 1 - Math.log2(Math.log2(Math.max(mag, 1.000001)));
        const t = Math.pow(smooth / maxIter, gamma);
        [r, g, b] = samplePalette(t);
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  };

  const chunkSize = 16;
  let py = 0;
  const step = (): void => {
    if (cancelled) return;
    const end = Math.min(py + chunkSize, height);
    for (; py < end; py++) {
      renderRow(py);
    }
    ctx.putImageData(img, 0, 0);
    if (py < height) {
      requestAnimationFrame(step);
    } else {
      onDone?.();
    }
  };

  requestAnimationFrame(step);

  return {
    cancel: () => {
      cancelled = true;
    },
  };
}
