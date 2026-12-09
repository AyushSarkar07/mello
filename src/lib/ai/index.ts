import "server-only";
import {
  ContentSchema,
  defaultModules,
  DesignSchema,
  type Answers,
  type GiftContent,
  type PhotoRecord,
  type Theme,
} from "@/lib/schema";
import { DIRECTION_PALETTE, recommendDesign } from "@/lib/design";
import { rel } from "@/lib/relationship";
import { copySection, restoreKept, sectionLabel } from "@/lib/sections";
import { complete, extractJson, activeProvider } from "./providers";
import { BANNED_PHRASES, editSystemPrompt, editUserPrompt, generateSystemPrompt, generateUserPrompt, type PhotoBrief } from "./prompts";

export { activeProvider };
export { AiUnavailableError } from "./providers";

export function photoBriefs(photos: PhotoRecord[], pins: Record<string, number> = {}): PhotoBrief[] {
  return photos.map((p) => ({
    id: p.id,
    kind: p.mimeType.startsWith("video/") ? ("video" as const) : ("photo" as const),
    description: p.description,
    with_memory: pins[p.id] ?? null,
    orientation:
      p.width && p.height ? (p.width > p.height * 1.1 ? "landscape" : p.height > p.width * 1.1 ? "portrait" : "square") : "unknown",
  }));
}

/**
 * Validates model output and repairs the photo bookkeeping so the page can
 * never reference a photo that doesn't exist or silently drop one.
 */
export function normalizeContent(raw: unknown, photoIds: string[], fallback?: Partial<GiftContent>, pins: Record<string, number> = {}): GiftContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  // The model only proposes hidden/surprise; everything else in modules belongs to the creator.
  const modelModules = (r.modules && typeof r.modules === "object" ? r.modules : {}) as Record<string, unknown>;
  const merged = {
    ...r,
    design: r.design ?? fallback?.design,
    // With a fallback (AI output), the model may only propose hidden/surprise; everything else in
    // modules is the creator's. Without one (a manual save), modules are taken as sent.
    modules: fallback
      ? {
          ...defaultModules,
          ...(fallback.modules ?? {}),
          hidden: "hidden" in modelModules ? modelModules.hidden : (fallback.modules?.hidden ?? null),
          surprise: "surprise" in modelModules ? modelModules.surprise : (fallback.modules?.surprise ?? null),
        }
      : r.modules,
    focus: fallback?.focus ?? r.focus,
    kept: fallback?.kept ?? r.kept,
  };
  const parsed = ContentSchema.parse(merged);
  const known = new Set(photoIds);
  const seen = new Set<string>();
  const usedIds = new Set<string>();

  const chapters = parsed.chapters.map((c, i) => {
    let id = c.id.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || `chapter-${i + 1}`;
    while (usedIds.has(id)) id = `${id}-${i + 1}`;
    usedIds.add(id);
    const ids = c.photoIds.filter((pid) => known.has(pid) && !seen.has(pid));
    ids.forEach((pid) => seen.add(pid));
    return { ...c, id, photoIds: ids };
  });

  const loose = parsed.loose.filter((pid) => known.has(pid) && !seen.has(pid));
  loose.forEach((pid) => seen.add(pid));

  // A photo the creator put with a moment goes with the chapter that retells that moment, whatever the model did.
  for (const [pid, memory] of Object.entries(pins)) {
    if (!known.has(pid)) continue;
    const target = chapters.find((c) => c.memory === memory);
    if (!target || target.photoIds.includes(pid)) continue;
    for (const c of chapters) c.photoIds = c.photoIds.filter((x) => x !== pid);
    const at = loose.indexOf(pid);
    if (at >= 0) loose.splice(at, 1);
    target.photoIds.push(pid);
    seen.add(pid);
  }

  // Any photo the model forgot is shown with the other loose photos, never sprinkled into a random moment.
  for (const pid of photoIds) {
    if (seen.has(pid)) continue;
    loose.push(pid);
    seen.add(pid);
  }

  const captions: Record<string, string> = {};
  for (const pid of photoIds) captions[pid] = parsed.captions[pid] ?? "";
  const focus = Object.fromEntries(Object.entries(parsed.focus).filter(([k]) => known.has(k)));

  return { ...parsed, chapters, loose, captions, focus };
}

/* ---------------- quality checks on what the model wrote ---------------- */

function allText(c: GiftContent): string {
  const { design, theme, focus, kept, ...words } = c;
  void design;
  void theme;
  void focus;
  void kept;
  return JSON.stringify(words);
}

/** Problems worth one retry: generic phrases, years the creator never mentioned, repeated sentences. */
export function qualityProblems(c: GiftContent, answers: Answers): string[] {
  const text = allText(c).toLowerCase();
  const source = JSON.stringify(answers).toLowerCase();
  const problems: string[] = [];
  const banned = BANNED_PHRASES.filter((p) => text.includes(p) && !source.includes(p));
  if (banned.length) problems.push(`It used generic phrases: ${banned.map((b) => `"${b}"`).join(", ")}. Rewrite those lines plainly.`);
  const years = [...new Set(text.match(/\b(19|20)\d{2}\b/g) ?? [])].filter((y) => !source.includes(y));
  if (years.length) problems.push(`It mentions ${years.join(", ")}, which the creator never gave. Remove invented dates.`);
  const sentences = text
    .split(/[.!?]["\s]/)
    .map((s) => s.replace(/[^a-z ]/g, "").trim())
    .filter((s) => s.split(" ").length >= 6);
  const dup = sentences.find((s, i) => sentences.indexOf(s) !== i);
  if (dup) problems.push(`A sentence appears twice ("${dup.slice(0, 60)}…"). Every part must say something new.`);
  return problems;
}

async function runJson(
  system: string,
  user: string,
  photoIds: string[],
  opts: { answers: Answers; fallback?: Partial<GiftContent>; check?: boolean; deadline?: number; pins?: Record<string, number> },
): Promise<GiftContent> {
  let lastError: unknown;
  let prompt = user;
  let best: GiftContent | null = null;
  // Never start an attempt that can't finish before the function's time limit.
  const deadline = opts.deadline ?? Date.now() + 100_000;
  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (attempt > 0 && left < 25_000) break;
    try {
      const raw = await complete(system, prompt, Math.max(15_000, Math.min(90_000, left)));
      const content = normalizeContent(extractJson(raw), photoIds, opts.fallback, opts.pins);
      const problems = opts.check === false ? [] : qualityProblems(content, opts.answers);
      if (!problems.length || attempt === 2) return content;
      best = content;
      prompt = `${user}\n\nYour previous reply had problems:\n- ${problems.join("\n- ")}\nReply again with the full corrected JSON.`;
    } catch (e) {
      lastError = e;
      if (e instanceof Error && /API error (401|403)/.test(e.message)) break; // bad key: don't retry
      if (best) return best; // a usable draft beats an error
      prompt = `${user}\n\nYour previous reply could not be used (${e instanceof Error ? e.message.slice(0, 200) : "invalid"}). Reply again with valid JSON in the exact shape.`;
    }
  }
  if (best) return best;
  throw lastError instanceof Error ? lastError : new Error("AI generation failed");
}

export async function generateContent(answers: Answers, photos: PhotoRecord[]): Promise<GiftContent> {
  const suggestion = recommendDesign(answers, photos.length);
  if (activeProvider() === "fixture") return fixtureGenerate(answers, photos);
  const started = Date.now();
  const written = await runJson(generateSystemPrompt(), generateUserPrompt(answers, photoBriefs(photos, answers.photoMoments), suggestion), photos.map((p) => p.id), {
    answers,
    fallback: { design: suggestion },
    deadline: started + 170_000,
    pins: answers.photoMoments,
  });
  const content = await polishContent(written, answers, started + 240_000);
  return { ...content, design: DesignSchema.parse({ ...suggestion, ...content.design, reason: content.design.reason || suggestion.reason }) };
}

/* ---------------- the line edit: a second read for sentences that don't work ---------------- */

type Prose = {
  title: string;
  subtitle: string;
  opening: string;
  chapters: { id: string; heading: string; body: string }[];
  notes: { title: string; text: string }[];
  promise: { title: string; body: string; closingLine: string };
  closing: { heading: string; body: string };
};

const prose = (c: GiftContent): Prose => ({
  title: c.title,
  subtitle: c.subtitle,
  opening: c.opening,
  chapters: c.chapters.map((x) => ({ id: x.id, heading: x.heading, body: x.body })),
  notes: c.notes.map((n) => ({ title: n.title, text: n.text })),
  promise: { title: c.promise.title, body: c.promise.body, closingLine: c.promise.closingLine },
  closing: { heading: c.closing.heading, body: c.closing.body },
});

const POLISH_SYSTEM = `You are the line editor for a personal gift: words one person wrote to someone they love.
Read every sentence slowly, as the recipient will. Rewrite ONLY sentences that have one of these problems:
- It doesn't make literal sense, or its logic is muddled ("missed the ride and lost their breakfast, but you managed to pull off both").
- A joke that only works by claiming something that didn't happen in the memory it refers to.
- A mixed metaphor, a sentence that contradicts another one, or one that's hard to follow on first read.
- Filler or greeting-card wording ("I was thinking about how long we have known each other").
Fix each with the plainest sentence that keeps the meaning and the joke, in the same voice and tone.
Leave every other sentence exactly as it is, character for character. If nothing is wrong, change nothing.
Never add a fact, name, place, date, number, event or feeling the creator didn't give. Never remove a fact.
Keep paragraph breaks (\\n\\n) and line breaks (\\n). Plain text only, no dashes, no emoji.
Return ONLY JSON: {"text": <the same object, same keys, same ids>, "fixed": [short notes on what you changed]}`;

/** Facts we can check mechanically: numbers, years and capitalised names must already exist. */
function addsFacts(next: string, before: string, source: string): boolean {
  const known = `${before} ${source}`.toLowerCase();
  const nums = next.match(/\b\d+(?:[:.]\d+)?\b/g) ?? [];
  if (nums.some((n) => !known.includes(n.toLowerCase()))) return true;
  // Capitalised words mid-sentence are names or places; sentence-initial capitals are just grammar.
  const names = next.match(/(?<=[a-z,;] )[A-Z][a-z]{2,}/g) ?? [];
  return names.some((n) => !known.includes(n.toLowerCase()));
}

/**
 * A second, narrow pass that fixes sentences that don't work, and nothing else. Every field is
 * accepted only if it stays close in length, adds no new numbers or names, and doesn't make the
 * quality check worse. If the pass fails or runs out of time, the first draft stands.
 */
export async function polishContent(c: GiftContent, answers: Answers, deadline: number): Promise<GiftContent> {
  const left = deadline - Date.now();
  if (left < 12_000 || activeProvider() === "fixture") return c;
  const before = prose(c);
  const source = JSON.stringify(answers);
  try {
    const raw = await complete(
      POLISH_SYSTEM,
      `<what_the_creator_told_us>\n${JSON.stringify({ name: answers.recipientName, from: answers.fromName, memories: answers.memories.filter(Boolean), jokes: answers.jokes, message: answers.message, tone: answers.tones })}\n</what_the_creator_told_us>\n\n<gift_text>\n${JSON.stringify(before, null, 1)}\n</gift_text>`,
      Math.min(35_000, left - 3_000),
    );
    const parsed = extractJson(raw) as { text?: Partial<Prose>; fixed?: unknown };
    const t = parsed.text ?? {};
    let changed = 0;
    const take = (orig: string, next: unknown): string => {
      if (typeof next !== "string" || !next.trim() || next === orig) return orig;
      const ratio = next.length / Math.max(1, orig.length);
      if (orig.length > 40 && (ratio < 0.6 || ratio > 1.35)) return orig; // a rewrite, not a line edit
      if (addsFacts(next, orig, source)) return orig;
      changed++;
      return next.trim();
    };
    const out: GiftContent = {
      ...c,
      title: take(c.title, t.title),
      subtitle: take(c.subtitle, t.subtitle),
      opening: take(c.opening, t.opening),
      chapters: c.chapters.map((ch) => {
        const n = t.chapters?.find((x) => x?.id === ch.id);
        return n ? { ...ch, heading: take(ch.heading, n.heading), body: take(ch.body, n.body) } : ch;
      }),
      notes: c.notes.map((note, i) => {
        const n = t.notes?.[i];
        return n ? { ...note, title: take(note.title, n.title), text: take(note.text, n.text) } : note;
      }),
      promise: { ...c.promise, title: take(c.promise.title, t.promise?.title), body: take(c.promise.body, t.promise?.body), closingLine: take(c.promise.closingLine, t.promise?.closingLine) },
      closing: { ...c.closing, heading: take(c.closing.heading, t.closing?.heading), body: take(c.closing.body, t.closing?.body) },
    };
    if (qualityProblems(out, answers).length > qualityProblems(c, answers).length) return c;
    const validated = ContentSchema.safeParse(out);
    console.log(`polish: ${changed} field(s) changed`, Array.isArray(parsed.fixed) ? JSON.stringify(parsed.fixed).slice(0, 400) : "");
    return validated.success ? validated.data : c;
  } catch (e) {
    console.warn("polish skipped:", e instanceof Error ? e.message.slice(0, 120) : e);
    return c;
  }
}

const LOOK_WORDS = /\b(colou?r|look|style|dark|light|bright|font|type|theme|palette|pink|blue|green|gold)\b/i;

/**
 * An AI edit. With a target section, only that section can change. Without one, the whole gift
 * may change, but anything the creator kept, every friend's message, crops and the chosen
 * design stay exactly as they were.
 */
export async function editContent(args: {
  answers: Answers;
  photos: PhotoRecord[];
  content: GiftContent;
  instruction: string;
  section?: string | null;
}): Promise<GiftContent> {
  const prev = args.content;
  const ids = args.photos.map((p) => p.id);
  const out =
    activeProvider() === "fixture"
      ? fixtureEdit(prev, args.instruction, args.section ?? null)
      : await runJson(
          editSystemPrompt(),
          editUserPrompt({ ...args, photos: photoBriefs(args.photos), sectionLabel: args.section ? sectionLabel(args.section, prev) : null }),
          ids,
          { answers: args.answers, fallback: { design: prev.design, modules: prev.modules, focus: prev.focus, kept: prev.kept }, deadline: Date.now() + 200_000 },
        );

  if (args.section) {
    const next = copySection(prev, out, args.section);
    return normalizeContent(next, ids, prev);
  }
  const whole: GiftContent = {
    ...out,
    design: prev.design,
    theme: LOOK_WORDS.test(args.instruction) ? out.theme : prev.theme,
    modules: { ...prev.modules, hidden: out.modules.hidden, surprise: out.modules.surprise },
    focus: prev.focus,
  };
  return normalizeContent(restoreKept(whole, prev), ids, prev);
}

/* ------------------------------------------------------------------ */
/* No-AI draft: arranges the creator's own words. Clearly labelled.    */
/* ------------------------------------------------------------------ */

export function themeFor(answers: Answers, direction?: GiftContent["design"]["direction"]): Theme {
  const t = new Set(answers.tones);
  if (direction) return { palette: DIRECTION_PALETTE[direction], type: t.has("funny") || t.has("playful") ? "whimsical" : "classic", custom: null };
  const occ = `${answers.occasion} ${answers.relationship} ${answers.recipientRole}`.toLowerCase();
  if (t.has("romantic")) return { palette: "cherry", type: "classic", custom: null };
  if (t.has("funny") || t.has("playful")) return { palette: "marigold", type: "whimsical", custom: null };
  if (/farewell|goodbye|leaving|graduat/.test(occ)) return { palette: "sea", type: "modern", custom: null };
  const k = rel(answers);
  if (k === "parent" || k === "grandparent" || k === "relative" || /anniversar/.test(occ)) return { palette: "rose", type: "classic", custom: null };
  return { palette: "linen", type: "modern", custom: null };
}

const ORDINALS = ["One", "Two", "Three", "Four", "Five", "Six"];

/** No-AI version: the creator's own words, placed into the gift's parts as written. */
export function draftContent(answers: Answers, photos: PhotoRecord[]): GiftContent {
  const name = answers.recipientName.trim();
  const from = answers.fromName.trim();
  const design = recommendDesign(answers, photos.length);
  const memories = answers.memories.map((m, i) => ({ body: m.trim(), when: (answers.memoryWhen[i] ?? "").trim(), memory: i })).filter((m) => m.body);
  const bodies = memories.length ? memories : [{ body: answers.describe.trim() || answers.feeling.trim() || `This is for you, ${name}.`, when: "", memory: -1 }];
  const chapters = bodies.map((m, i) => ({
    id: `chapter-${i + 1}`,
    heading: memories.length ? `Moment ${ORDINALS[i] ?? i + 1}` : "You",
    body: m.body,
    when: m.when,
    memory: m.memory,
    photoIds: [] as string[],
    illustration: "heart" as const,
  }));
  // Photos the creator put with a moment stay with it; the rest are shown together, not sprinkled.
  const loose: string[] = [];
  for (const p of photos) {
    const ch = chapters.find((c) => c.memory >= 0 && c.memory === answers.photoMoments[p.id]);
    if (ch) ch.photoIds.push(p.id);
    else loose.push(p.id);
  }

  const captions: Record<string, string> = {};
  for (const p of photos) captions[p.id] = p.description.trim();

  const occasion = answers.occasion.trim();
  const notes = [
    answers.describe.trim() && { title: "How I'd describe you", text: answers.describe.trim(), playful: false },
    answers.feeling.trim() && { title: "What I hope you feel", text: answers.feeling.trim(), playful: false },
  ].filter(Boolean) as GiftContent["notes"];

  return {
    title: occasion ? `${name}, this is for your ${occasion.toLowerCase()}.` : `${name}, this is for you.`,
    subtitle: answers.milestone.trim() || "I made you something.",
    addressedTo: `Only for you, ${name}.`,
    greeting: `Dear ${name},`,
    opening: answers.message.trim() || answers.feeling.trim() || `I made this for you, ${name}.`,
    letterClosing: "Always,",
    signature: from,
    storyTitle: "A few of our moments",
    chapters,
    notesTitle: "A few little notes",
    notes,
    photosTitle: "Us",
    loose,
    captions,
    promise: { title: "", body: "", closingLine: "" },
    closing: {
      heading: occasion ? `Happy ${occasion.toLowerCase()}, ${name}.` : `For you, ${name}.`,
      body: "",
      signoff: "With love,",
    },
    theme: themeFor(answers, design.direction),
    design,
    modules: { ...defaultModules, hidden: answers.jokes.trim() ? { prompt: "Press and hold. You'll know.", text: answers.jokes.trim() } : null },
    focus: {},
    kept: [],
  };
}

/* ------------------------------------------------------------------ */
/* Test writer (AI_PROVIDER=fixture, never in production).             */
/* Deterministic, so end-to-end tests can exercise the real plumbing:  */
/* generation, scoped edits, kept sections and the merge rules.        */
/* ------------------------------------------------------------------ */

function fixtureGenerate(answers: Answers, photos: PhotoRecord[]): GiftContent {
  // Lets tests exercise the failure path: a recipient called "Fail Test" makes the writer fail.
  if (/fail test/i.test(answers.recipientName)) throw new Error("Test writer failure");
  const d = draftContent(answers, photos);
  return {
    ...d,
    title: `${answers.recipientName}, I made you something.`,
    opening: `${d.opening}\n\nThis is the second paragraph of the letter.`,
    notes: d.notes.length ? d.notes : [{ title: "A small thing", text: "You always notice when I'm quiet.", playful: false }],
    promise: { title: "What I want you to know", body: answers.feeling.trim() || "That I'm glad it's you.", closingLine: "Same time next year." },
    closing: { ...d.closing, body: "See you soon." },
  };
}

function fixtureEdit(prev: GiftContent, instruction: string, section: string | null): GiftContent {
  const tag = ` [${instruction.slice(0, 24)}]`;
  // Rewrites every text field, so tests can see exactly which sections the merge let through.
  return {
    ...prev,
    title: prev.title + tag,
    opening: prev.opening + tag,
    chapters: prev.chapters.map((c) => ({ ...c, body: c.body + tag })),
    notes: prev.notes.map((n) => ({ ...n, text: n.text + tag })),
    promise: { ...prev.promise, body: prev.promise.body + tag },
    closing: { ...prev.closing, heading: prev.closing.heading + tag },
    design: { ...prev.design, format: section ? prev.design.format : "letter" }, // must be ignored by the merge
  };
}
