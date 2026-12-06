import type { GiftContent } from "@/lib/schema";

/**
 * A gift is edited in sections. These helpers copy one section between versions, so an AI
 * change aimed at one part can never alter another, and parts the creator wrote or approved
 * ("kept") survive whole-gift rewrites untouched. Used by the server and the studio.
 */

export const SECTION_LABEL: Record<string, string> = {
  cover: "The cover",
  letter: "The letter",
  story: "The order of the moments",
  notes: "The little notes",
  captions: "The captions",
  promise: "What I want you to know",
  closing: "The last note",
  hidden: "The hidden message",
  surprise: "The surprise",
};

export function sectionLabel(key: string, c?: GiftContent): string {
  if (key.startsWith("chapter:")) {
    const id = key.slice(8);
    const i = c?.chapters.findIndex((x) => x.id === id) ?? -1;
    const ch = i >= 0 ? c!.chapters[i] : null;
    return ch ? `Moment ${i + 1}${ch.heading ? `: ${ch.heading}` : ""}` : "A moment";
  }
  return SECTION_LABEL[key] ?? key;
}

/** Every section key a gift currently has. */
export function sectionKeys(c: GiftContent): string[] {
  return ["cover", "letter", ...c.chapters.map((ch) => `chapter:${ch.id}`), "notes", "captions", "promise", "closing", "hidden", "surprise"];
}

/** Returns `base` with section `key` taken from `from`. */
export function copySection(base: GiftContent, from: GiftContent, key: string): GiftContent {
  switch (key) {
    case "cover":
      return { ...base, title: from.title, subtitle: from.subtitle, addressedTo: from.addressedTo };
    case "letter":
      return { ...base, greeting: from.greeting, opening: from.opening, letterClosing: from.letterClosing, signature: from.signature };
    case "story": {
      // Order and titles of the moments. Each moment keeps its own words unless it is the target.
      const byId = new Map(base.chapters.map((c) => [c.id, c]));
      const ordered = from.chapters.map((c) => byId.get(c.id)).filter((c): c is GiftContent["chapters"][number] => Boolean(c));
      const missing = base.chapters.filter((c) => !ordered.includes(c));
      return { ...base, storyTitle: from.storyTitle, chapters: [...ordered, ...missing] };
    }
    case "notes":
      return { ...base, notesTitle: from.notesTitle, notes: from.notes };
    case "captions":
      return { ...base, photosTitle: from.photosTitle, captions: { ...base.captions, ...pick(from.captions, Object.keys(base.captions)) } };
    case "promise":
      return { ...base, promise: from.promise };
    case "closing":
      return { ...base, closing: from.closing };
    case "hidden":
      return { ...base, modules: { ...base.modules, hidden: from.modules.hidden } };
    case "surprise":
      return { ...base, modules: { ...base.modules, surprise: from.modules.surprise } };
  }
  if (key.startsWith("chapter:")) {
    const id = key.slice(8);
    const src = from.chapters.find((c) => c.id === id);
    if (!src) return base;
    return {
      ...base,
      chapters: base.chapters.map((c) => (c.id === id ? { ...c, heading: src.heading, body: src.body, illustration: src.illustration, when: src.when } : c)),
    };
  }
  if (key.startsWith("caption:")) {
    const pid = key.slice(8);
    return { ...base, captions: { ...base.captions, [pid]: from.captions[pid] ?? base.captions[pid] ?? "" } };
  }
  return base;
}

/** Puts every kept section of `prev` back into `next`. */
export function restoreKept(next: GiftContent, prev: GiftContent): GiftContent {
  let out = next;
  for (const key of prev.kept ?? []) {
    if (key.startsWith("chapter:") && !next.chapters.some((c) => c.id === key.slice(8))) {
      // The rewrite dropped a kept moment: bring it back at the end rather than lose the creator's words.
      const ch = prev.chapters.find((c) => c.id === key.slice(8));
      if (ch) out = { ...out, chapters: [...out.chapters, ch] };
      continue;
    }
    out = copySection(out, prev, key);
  }
  return { ...out, kept: prev.kept ?? [] };
}

/** Which sections differ between two versions (for "what changed" feedback). */
export function changedSections(a: GiftContent, b: GiftContent): string[] {
  const keys = new Set([...sectionKeys(a), ...sectionKeys(b), "story"]);
  return [...keys].filter((k) => JSON.stringify(slice(a, k)) !== JSON.stringify(slice(b, k)));
}

function slice(c: GiftContent, key: string): unknown {
  switch (key) {
    case "cover":
      return [c.title, c.subtitle, c.addressedTo];
    case "letter":
      return [c.greeting, c.opening, c.letterClosing, c.signature];
    case "story":
      return [c.storyTitle, c.chapters.map((x) => x.id)];
    case "notes":
      return [c.notesTitle, c.notes];
    case "captions":
      return [c.photosTitle, c.captions];
    case "promise":
      return c.promise;
    case "closing":
      return c.closing;
    case "hidden":
      return c.modules.hidden;
    case "surprise":
      return c.modules.surprise;
  }
  const ch = c.chapters.find((x) => x.id === key.slice(8));
  return ch ? [ch.heading, ch.body, ch.when, ch.illustration] : null;
}

function pick(o: Record<string, string>, keys: string[]) {
  const out: Record<string, string> = {};
  for (const k of keys) if (k in o) out[k] = o[k];
  return out;
}
