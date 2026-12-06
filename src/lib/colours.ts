"use client";

import type { CustomColours } from "@/lib/schema";

/**
 * Colour palettes from the gift's own photographs. Each photo is sampled small in the
 * browser; pixels are grouped by hue, and every distinct, reasonably vivid hue becomes a
 * palette: a pale background, a readable accent and a deep ink, all of that hue.
 * More photos with more colours give more palettes to choose from.
 */

type HSL = { h: number; s: number; l: number };

function rgbToHsl(r: number, g: number, b: number): HSL {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function hslToHex({ h, s, l }: HSL): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

const HUE_NAMES: [number, string][] = [
  [15, "Coral"], [40, "Amber"], [65, "Honey"], [95, "Olive"], [150, "Leaf"], [185, "Lagoon"],
  [215, "Sky"], [250, "Indigo"], [285, "Violet"], [320, "Orchid"], [345, "Rose"], [360, "Coral"],
];
const nameFor = (h: number) => HUE_NAMES.find(([max]) => h <= max)?.[1] ?? "Colour";

async function sample(src: string): Promise<HSL[]> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 40;
  c.height = 40;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, 40, 40);
  const d = ctx.getImageData(0, 0, 40, 40).data;
  const out: HSL[] = [];
  for (let i = 0; i < d.length; i += 4) out.push(rgbToHsl(d[i], d[i + 1], d[i + 2]));
  return out;
}

/** Up to `max` palettes from the given image URLs (photos, or video posters). */
export async function palettesFromPhotos(srcs: string[], max = 6): Promise<CustomColours[]> {
  const pixels = (await Promise.all(srcs.slice(0, 12).map((s) => sample(s).catch(() => [])))).flat();
  // Vivid-enough, not near-black or near-white pixels, binned into 24 hue buckets weighted by saturation.
  const bins = Array.from({ length: 24 }, () => ({ w: 0, h: 0, s: 0 }));
  for (const p of pixels) {
    if (p.s < 0.18 || p.l < 0.12 || p.l > 0.9) continue;
    const b = bins[Math.floor(p.h / 15) % 24];
    const w = p.s * (1 - Math.abs(p.l - 0.5));
    b.w += w;
    b.h += p.h * w;
    b.s += p.s * w;
  }
  const ranked = bins
    .map((b) => ({ weight: b.w, h: b.w ? b.h / b.w : 0, s: b.w ? b.s / b.w : 0 }))
    .filter((b) => b.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  const total = ranked.reduce((t, b) => t + b.weight, 0);
  const picked: typeof ranked = [];
  for (const b of ranked) {
    if (b.weight / total < 0.03) break; // ignore specks
    if (picked.some((p) => Math.min(Math.abs(p.h - b.h), 360 - Math.abs(p.h - b.h)) < 28)) continue; // keep hues distinct
    picked.push(b);
    if (picked.length >= max) break;
  }
  const palettes = picked.map((b) => {
    const s = Math.min(0.75, Math.max(0.35, b.s));
    // HSL lightness isn't how bright a colour looks (cyan and yellow look far lighter than blue at
    // the same value), so darken the accent until white text on it passes WCAG AA (4.5:1).
    let l = 0.45;
    while (l > 0.2 && contrastWithWhite(hslToHex({ h: b.h, s, l })) < 4.5) l -= 0.02;
    return {
      bg: hslToHex({ h: b.h, s: Math.min(0.55, s), l: 0.955 }),
      accent: hslToHex({ h: b.h, s, l }),
      deep: hslToHex({ h: b.h, s: Math.min(0.5, s), l: 0.15 }),
      label: nameFor(b.h),
    };
  });
  // Photos with almost no colour (black and white, grey days) still get a palette: warm neutral.
  if (!palettes.length && pixels.length) palettes.push({ bg: "#f6f3ef", accent: "#5b5047", deep: "#1c1814", label: "Neutral" });
  return palettes;
}
