export type RGB = [number, number, number];

export type PaletteName =
  | "phoenix"
  | "ember"
  | "ocean"
  | "emerald"
  | "violet"
  | "gold";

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
  palette: PaletteName;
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
  palette: "phoenix",
};

export const PALETTES: Record<PaletteName, RGB[]> = {
  phoenix: [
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
  ],
  ember: [
    [0x0a, 0x00, 0x00],
    [0x2a, 0x06, 0x00],
    [0x5a, 0x10, 0x00],
    [0x8c, 0x1e, 0x00],
    [0xc4, 0x3a, 0x00],
    [0xf0, 0x62, 0x00],
    [0xff, 0x8c, 0x1a],
    [0xff, 0xb4, 0x40],
    [0xff, 0xdc, 0x86],
    [0xff, 0xf6, 0xd8],
  ],
  ocean: [
    [0x00, 0x02, 0x10],
    [0x00, 0x10, 0x2a],
    [0x00, 0x24, 0x4a],
    [0x00, 0x40, 0x70],
    [0x00, 0x66, 0x96],
    [0x00, 0x92, 0xb8],
    [0x20, 0xb8, 0xd8],
    [0x66, 0xd8, 0xf0],
    [0xb0, 0xee, 0xff],
    [0xe8, 0xfc, 0xff],
  ],
  emerald: [
    [0x00, 0x08, 0x02],
    [0x00, 0x1e, 0x0a],
    [0x00, 0x38, 0x14],
    [0x00, 0x5a, 0x24],
    [0x00, 0x82, 0x38],
    [0x18, 0xaa, 0x50],
    [0x40, 0xd0, 0x70],
    [0x7a, 0xea, 0x9a],
    [0xc0, 0xf8, 0xd0],
    [0xf0, 0xff, 0xf6],
  ],
  violet: [
    [0x06, 0x00, 0x10],
    [0x16, 0x00, 0x2a],
    [0x2c, 0x00, 0x4a],
    [0x48, 0x0a, 0x72],
    [0x68, 0x1a, 0x98],
    [0x8e, 0x34, 0xbe],
    [0xb4, 0x58, 0xdc],
    [0xd4, 0x86, 0xf0],
    [0xee, 0xba, 0xff],
    [0xfa, 0xe8, 0xff],
  ],
  gold: [
    [0x08, 0x04, 0x00],
    [0x24, 0x14, 0x00],
    [0x44, 0x2a, 0x00],
    [0x6a, 0x44, 0x00],
    [0x96, 0x64, 0x08],
    [0xc2, 0x8a, 0x18],
    [0xe4, 0xb2, 0x30],
    [0xf6, 0xd4, 0x5a],
    [0xff, 0xec, 0x98],
    [0xff, 0xfa, 0xdc],
  ],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function samplePalette(palette: RGB[], t: number): RGB {
  const clamped = Math.min(1, Math.max(0, t));
  const x = clamped * (palette.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = palette[i] ?? palette[0];
  const b = palette[Math.min(i + 1, palette.length - 1)] ?? palette[palette.length - 1];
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

  const { cRe, cIm, dRe, dIm, centerX, centerY, scale, maxIter, tone, palette } = params;
  const colors = PALETTES[palette] ?? PALETTES.phoenix;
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
        const inside = colors[0] ?? [0x08, 0x00, 0x02];
        [r, g, b] = inside;
      } else {
        const mag = zx * zx + zy * zy;
        const smooth = i + 1 - Math.log2(Math.log2(Math.max(mag, 1.000001)));
        const t = Math.pow(smooth / maxIter, gamma);
        [r, g, b] = samplePalette(colors, t);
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
