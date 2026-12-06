import type { CSSProperties } from "react";
import type { Answers, Design, Direction, Format, Palette, Theme } from "@/lib/schema";

/**
 * The creative system's registry. Formats decide structure, directions decide the visual
 * system, and modules add interactions. Adding a format or direction means adding an entry
 * here, a branch in GiftStory and (for directions) a block of CSS tokens.
 */

export const FORMAT_INFO: Record<Format, { label: string; line: string; bestFor: string }> = {
  letter: {
    label: "The Letter",
    line: "A long letter, set like a beautiful book, with photographs in the margins.",
    bestFor: "When the words matter most: farewells, thank-yous, things you never say.",
  },
  scrapbook: {
    label: "The Scrapbook",
    line: "Photographs, notes and captions layered like pages you'd keep in a drawer.",
    bestFor: "Lots of photos, inside jokes, friendships.",
  },
  timeline: {
    label: "The Timeline",
    line: "Your story in order, from the first moment to now.",
    bestFor: "Anniversaries, long friendships, years together.",
  },
  reveal: {
    label: "The Reveal",
    line: "A sealed envelope they open, then the letter, the moments and a last surprise.",
    bestFor: "Birthdays, proposals, anything with a moment of surprise.",
  },
};

export const DIRECTION_INFO: Record<Direction, { label: string; line: string; swatch: [string, string, string] }> = {
  editorial: { label: "Editorial", line: "Big type, clean margins, like a magazine feature.", swatch: ["#f6f2ee", "#151214", "#b43c66"] },
  nostalgic: { label: "Nostalgic", line: "Typewriter, film warmth, polaroids and tape.", swatch: ["#efe4d2", "#3b2a1e", "#c2662d"] },
  cinematic: { label: "Cinematic", line: "Dark, full-screen photographs, slow and quiet.", swatch: ["#120b0e", "#f3e6ea", "#e07a9c"] },
  playful: { label: "Playful", line: "Bright, bold and a little silly. Stickers welcome.", swatch: ["#ffe36e", "#1d1a3a", "#ff5c8a"] },
  classic: { label: "Classic", line: "Elegant serif, soft paper, quiet ornaments.", swatch: ["#fdf1f6", "#2c1620", "#b43c66"] },
  minimal: { label: "Minimal", line: "White space, clean sans, nothing extra.", swatch: ["#fafaf8", "#111111", "#b43c66"] },
  zine: { label: "Zine", line: "Photocopied, cut out, loud. Black and white with one colour.", swatch: ["#f2efe8", "#0d0d0d", "#e8452c"] },
  dreamy: { label: "Dreamy", line: "Soft light, glowing photos, slow italics.", swatch: ["#f6ecf6", "#3a2a48", "#b77fc9"] },
};

/** Each direction's default colour family; the creator can still change colours in the studio. */
export const DIRECTION_PALETTE: Record<Direction, Palette> = {
  editorial: "cherry",
  nostalgic: "marigold",
  cinematic: "cherry",
  playful: "rose",
  classic: "cherry",
  minimal: "mono",
  zine: "sunset",
  dreamy: "lavender",
};

/** Every palette, with three swatch colours for pickers (background, accent, deep). */
export const PALETTE_INFO: Record<Exclude<Palette, "custom">, { label: string; swatch: [string, string, string] }> = {
  cherry: { label: "Cherry", swatch: ["#fdf1f6", "#b43c66", "#2c1620"] },
  linen: { label: "Linen", swatch: ["#fbf6ee", "#6b1d2a", "#f3c9a9"] },
  dusk: { label: "Dusk", swatch: ["#f2f3f8", "#2f4b7c", "#1b2a44"] },
  sea: { label: "Sea", swatch: ["#f1f6f3", "#2c6e60", "#163d35"] },
  marigold: { label: "Marigold", swatch: ["#fdf6e7", "#9a520f", "#f2c97a"] },
  rose: { label: "Rose", swatch: ["#fbf3f1", "#a3344a", "#5a1a26"] },
  lavender: { label: "Lavender", swatch: ["#f5f1fa", "#7a4fa8", "#2e1f45"] },
  forest: { label: "Forest", swatch: ["#f1f4ee", "#3f6b3a", "#1d2f1c"] },
  ocean: { label: "Ocean", swatch: ["#eef5f9", "#1f6f9a", "#0f2a3d"] },
  sunset: { label: "Sunset", swatch: ["#fdf1ea", "#d2532c", "#3d1a10"] },
  peach: { label: "Peach", swatch: ["#fff3ec", "#b4553d", "#4a241a"] },
  mint: { label: "Mint", swatch: ["#effaf5", "#2f9a74", "#123b2d"] },
  berry: { label: "Berry", swatch: ["#fbf0f5", "#8e2e66", "#2e0f22"] },
  sand: { label: "Sand", swatch: ["#f7f1e6", "#8a6a3b", "#2f2415"] },
  mono: { label: "Mono", swatch: ["#f7f7f5", "#3d3d3d", "#111111"] },
  citrus: { label: "Citrus", swatch: ["#fbfbe9", "#8a8f14", "#2b2d07"] },
};

/** Palettes built from three base colours, the rest derived in CSS (.pal-derived). */
export const DERIVED_PALETTES = new Set<Palette>(["lavender", "forest", "ocean", "sunset", "peach", "mint", "berry", "sand", "mono", "citrus", "custom"]);

/** Inline colour variables for a custom palette (from the gift's photos). */
export function themeStyle(theme: Theme): CSSProperties | undefined {
  if (theme.palette !== "custom" || !theme.custom) return undefined;
  return { ["--c-bg" as string]: theme.custom.bg, ["--c-accent" as string]: theme.custom.accent, ["--c-deep" as string]: theme.custom.deep };
}

export function themeClass(theme: Theme): string {
  return `palette-${theme.palette}${DERIVED_PALETTES.has(theme.palette) ? " pal-derived" : ""}`;
}

const has = (s: string, re: RegExp) => re.test(s.toLowerCase());

/**
 * A recommendation from the creator's answers alone. Used when there is no AI, and as the
 * fallback when the model's choice is missing. Every reason refers to something they told us.
 */
export function recommendDesign(a: Answers, photoCount: number): Design {
  const occ = `${a.occasion} ${a.milestone}`.toLowerCase();
  const who = `${a.recipientRole} ${a.relationship}`.toLowerCase();
  const tones = new Set(a.tones);
  const memories = a.memories.filter((m) => m.trim()).length;
  const dated = a.memoryWhen.filter((w) => w.trim()).length;
  const jokes = a.jokes.trim().length > 0;
  const parent = has(who, /\b(mum|mom|mother|dad|father|parent|grand)/);
  const friend = has(who, /friend|roommate|sister|brother|sibling|cousin/);

  if (has(occ, /propos/)) {
    return { format: "reveal", direction: photoCount >= 3 ? "cinematic" : "classic", reason: "A proposal deserves a moment of opening, so it starts sealed." };
  }
  if (has(occ, /anniversar/) || dated >= 2) {
    return {
      format: "timeline",
      direction: parent ? "classic" : tones.has("nostalgic") ? "nostalgic" : photoCount >= 4 ? "cinematic" : "editorial",
      reason: dated >= 2 ? "You told us when your moments happened, so they read best in order." : "Years together read best as a story told in order.",
    };
  }
  if (has(occ, /farewell|goodbye|leaving|retire|thank/) || has(who, /colleague|boss|teacher|mentor|manager/)) {
    return { format: "letter", direction: "editorial", reason: "This one is mostly about what you want to say, so the letter leads." };
  }
  if ((friend || tones.has("funny") || tones.has("playful") || jokes) && (photoCount >= 4 || jokes)) {
    return {
      format: "scrapbook",
      direction: tones.has("nostalgic") ? "nostalgic" : "playful",
      reason: jokes ? "You've got inside jokes and photos, which is exactly what a scrapbook is for." : "Lots of photos and a light tone suit a scrapbook.",
    };
  }
  if (tones.has("nostalgic") && photoCount >= 3) {
    return { format: "scrapbook", direction: "nostalgic", reason: "Nostalgic, with photographs: it should feel like an old album." };
  }
  if (memories <= 1 && a.message.trim().length > 200) {
    return { format: "letter", direction: parent ? "classic" : "editorial", reason: "You wrote a lot to say and few moments, so the letter leads." };
  }
  if (has(occ, /birthday/)) {
    return { format: "reveal", direction: tones.has("romantic") ? "classic" : photoCount >= 4 ? "playful" : "classic", reason: "A birthday is a gift to open, so it starts sealed." };
  }
  return { format: "reveal", direction: "classic", reason: "A sealed envelope, a letter and your moments: the simplest way to give it." };
}
