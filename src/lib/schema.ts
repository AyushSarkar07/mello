import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Questionnaire                                                       */
/* ------------------------------------------------------------------ */

export const TONES = ["heartfelt", "funny", "nostalgic", "playful", "romantic"] as const;
export type Tone = (typeof TONES)[number];

const text = (max: number) => z.string().trim().max(max);

export const AnswersSchema = z.object({
  recipientRole: text(80), // "my girlfriend", "my best friend"
  recipientName: text(60).min(1, "Tell us their name"),
  relationship: text(160),
  occasion: text(80),
  occasionDate: text(40), // ISO date string or empty
  describe: text(400),
  memories: z.array(text(800)).max(5),
  jokes: text(800),
  feeling: text(400),
  message: text(1500),
  tones: z.array(z.enum(TONES)).max(5),
  fromName: text(60),
  /** quick: the essentials only. personal: more memories, jokes and details. */
  mode: z.enum(["quick", "personal"]).catch("quick").default("quick"),
  /** Occasion-specific detail, e.g. "her 30th", "ten years", "moving to Berlin". */
  milestone: text(160).default(""),
  /** Optional "when" for each memory, used by the timeline. Same order as memories. */
  memoryWhen: z.array(text(40)).max(5).default([]),
  /** Which one: "Nani, mum's mum", "Elder sister", "Wife". Refines recipientRole. */
  recipientDetail: text(80).default(""),
  /** How to refer to them. Empty means: follow the relationship word. */
  pronoun: z.enum(["she", "he", "they", ""]).catch("").default(""),
  /** Photos the creator put with a moment: photo id -> index in memories. Unlisted photos are loose. */
  photoMoments: z.record(z.string().max(40), z.number().int().min(0).max(4)).catch({}).default({}),
});
export type Answers = z.infer<typeof AnswersSchema>;

export const emptyAnswers: Answers = {
  recipientRole: "",
  recipientName: "",
  relationship: "",
  occasion: "",
  occasionDate: "",
  describe: "",
  memories: ["", "", ""],
  jokes: "",
  feeling: "",
  message: "",
  tones: [],
  fromName: "",
  mode: "quick",
  milestone: "",
  memoryWhen: [],
  recipientDetail: "",
  pronoun: "",
  photoMoments: {},
};

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

/** Colour families. The first six are hand-tuned; the rest are derived from three base colours. */
export const PALETTES = [
  "cherry", "linen", "dusk", "sea", "marigold", "rose",
  "lavender", "forest", "ocean", "sunset", "peach", "mint", "berry", "sand", "mono", "citrus",
  "custom",
] as const;
export type Palette = (typeof PALETTES)[number];

export const TYPE_MOODS = ["classic", "modern", "whimsical"] as const;
export type TypeMood = (typeof TYPE_MOODS)[number];

/* ------------------------------------------------------------------ */
/* Creative system: three independent layers                           */
/* ------------------------------------------------------------------ */

/** How the gift is structured. */
export const FORMATS = ["letter", "scrapbook", "timeline", "reveal"] as const;
export type Format = (typeof FORMATS)[number];

/** How the gift looks: a whole visual system (type, image treatment, composition), not a colour. */
export const DIRECTIONS = ["editorial", "nostalgic", "cinematic", "playful", "classic", "minimal", "zine", "dreamy"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const DesignSchema = z.object({
  format: z.enum(FORMATS).catch("reveal"),
  direction: z.enum(DIRECTIONS).catch("classic"),
  /** Why this was recommended, in one plain sentence. */
  reason: text(240).catch(""),
});
export type Design = z.infer<typeof DesignSchema>;
export const defaultDesign: Design = { format: "reveal", direction: "classic", reason: "" };

/** Optional interactive elements: each one does something, none is decoration. */
export const ModulesSchema = z.object({
  /** Open an envelope before the gift (the Reveal format always has one). */
  envelope: z.boolean().catch(false),
  /** A message they press and hold to read. */
  hidden: z.object({ prompt: text(120), text: text(700) }).nullable().catch(null),
  /** Photographs stay covered until tapped. */
  photoReveal: z.boolean().catch(false),
  /** A last message that only opens once they've reached the end. */
  surprise: z.object({ text: text(900) }).nullable().catch(null),
  /** Messages from friends and family, added by the creator. */
  people: z.array(z.object({ name: text(60), text: text(600) })).max(12).catch([]),
  /** One song that plays softly once they open the gift. */
  music: z.object({ photoId: z.string().uuid(), title: text(120) }).nullable().catch(null).default(null),
});
export type Modules = z.infer<typeof ModulesSchema>;
export const defaultModules: Modules = { envelope: false, hidden: null, photoReveal: false, surprise: null, people: [], music: null };

/** Section keys the creator can protect from AI rewrites. */
export type SectionKey = "cover" | "letter" | "notes" | "captions" | "promise" | "closing" | "hidden" | "surprise" | `chapter:${string}`;

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

/** A palette made from the gift's own photographs: three base colours, the rest derived. */
export const CustomColoursSchema = z.object({ bg: hex, accent: hex, deep: hex, label: z.string().max(40).catch("") });
export type CustomColours = z.infer<typeof CustomColoursSchema>;

export const ThemeSchema = z.object({
  palette: z.enum(PALETTES).catch("cherry"),
  type: z.enum(TYPE_MOODS).catch("classic"),
  custom: CustomColoursSchema.nullable().catch(null).default(null),
});
export type Theme = z.infer<typeof ThemeSchema>;

/* ------------------------------------------------------------------ */
/* Generated content                                                   */
/* ------------------------------------------------------------------ */

/** Small line drawings a moment can carry (drawn in GiftStory, never by the model). */
export const ILLUSTRATIONS = ["heart", "night", "call", "rings", "travel", "food", "home", "music", "cake", "nature", "letter", "camera"] as const;
export type Illustration = (typeof ILLUSTRATIONS)[number];

export const ChapterSchema = z.object({
  id: z.string().min(1).max(40),
  heading: text(120),
  body: text(2400),
  photoIds: z.array(z.string()).max(40),
  illustration: z.enum(ILLUSTRATIONS).catch("heart").default("heart"),
  /** When it happened, only if the creator said so ("2019", "First year"). Used by the timeline. */
  when: text(60).catch("").default(""),
  /** Which of the creator's memories this retells (its index), or -1. Keeps their photos with it. */
  memory: z.number().int().min(-1).max(9).catch(-1).default(-1),
});
export type Chapter = z.infer<typeof ChapterSchema>;

export const NoteSchema = z.object({
  title: text(90),
  text: text(700),
  playful: z.boolean().catch(false).default(false),
});
export type Note = z.infer<typeof NoteSchema>;

/**
 * A gift reads like a letter in an envelope (the shape of a hand-made gift site):
 * envelope -> letter -> moments -> little notes -> photographs -> what I want you to know -> last note.
 * Fields added after the first version default to empty, so older gifts still open.
 */
export const ContentSchema = z.object({
  /** The envelope's heading. */
  title: text(120).min(1),
  /** One line under the envelope's heading. */
  subtitle: text(240),
  /** Handwritten on the envelope, e.g. "Only for you, Captain." */
  addressedTo: text(120).default(""),
  /** The letter: a handwritten greeting, the body, a closing line and a signature. */
  greeting: text(120).default(""),
  opening: text(2400),
  letterClosing: text(80).default(""),
  signature: text(60).default(""),
  /** Moments: short, each with a small drawing and the photographs that belong to it. */
  storyTitle: text(120).default(""),
  chapters: z.array(ChapterSchema).min(1).max(8),
  /** Little notes that unfold when tapped. */
  notesTitle: text(120).default(""),
  notes: z.array(NoteSchema).max(4).default([]),
  photosTitle: text(120).default(""),
  /** Photos that belong to no particular moment. Shown together, never sprinkled across moments. */
  loose: z.array(z.string()).max(40).catch([]).default([]),
  captions: z.record(z.string(), text(280)),
  /** The serious part, on the dark band. */
  promise: z
    .object({ title: text(120), body: text(2000), closingLine: text(200) })
    .default({ title: "", body: "", closingLine: "" }),
  /** The last note, a screen of its own. */
  closing: z.object({
    heading: text(120),
    body: text(3000),
    signoff: text(120),
  }),
  theme: ThemeSchema,
  design: DesignSchema.default(defaultDesign),
  modules: ModulesSchema.default(defaultModules),
  /** Where each photo's subject is, as "x% y%", so crops never cut it off. */
  focus: z.record(z.string(), z.string().regex(/^\d{1,3}% \d{1,3}%$/)).catch({}).default({}),
  /** Sections the creator wrote or approved; AI changes to the whole gift leave them alone. */
  kept: z.array(z.string().max(60)).max(60).catch([]).default([]),
});
export type GiftContent = z.infer<typeof ContentSchema>;

/* ------------------------------------------------------------------ */
/* Stored records                                                      */
/* ------------------------------------------------------------------ */

export type ContentSource = "ai" | "draft";

export interface GiftRecord {
  id: string;
  slug: string;
  editToken: string;
  recipientName: string;
  occasion: string;
  relationship: string;
  answers: Answers;
  content: GiftContent | null;
  contentSource: ContentSource | null;
  published: boolean;
  revealAt: string | null; // ISO
  passcodeHash: string | null;
  /** Wrong passcode guesses in a row, and when guessing may resume. */
  unlockFailures?: number;
  unlockLockedUntil?: string | null;
  /** One-way hash of the creator's network address, for the hourly creation limit. */
  creatorKey?: string | null;
  /** Last time the recipient opened it or the creator visited the studio (retention clock). */
  lastOpenedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoRecord {
  id: string;
  giftId: string;
  storagePath: string;
  originalName: string;
  mimeType: string;
  description: string;
  displayOrder: number;
  aiCaption: string;
  width: number | null;
  height: number | null;
  createdAt: string;
}

/** What the creator's studio receives. Never sent to recipients. */
export interface StudioGift {
  id: string;
  slug: string;
  recipientName: string;
  answers: Answers;
  content: GiftContent | null;
  contentSource: ContentSource | null;
  published: boolean;
  revealAt: string | null;
  hasPasscode: boolean;
  /** The studio's link to the background music, if any. */
  musicSrc: string | null;
  photos: { id: string; description: string; displayOrder: number; width: number | null; height: number | null; src: string; kind: "image" | "video"; poster: string | null }[];
}

/** What a recipient's browser receives. Contains no answers or metadata. */
export interface PublicPhoto {
  id: string;
  src: string;
  width: number | null;
  height: number | null;
}
