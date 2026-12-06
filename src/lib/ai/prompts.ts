import { DIRECTIONS, FORMATS, PALETTES, TYPE_MOODS, type Answers, type GiftContent } from "@/lib/schema";

export type PhotoBrief = { id: string; kind: "photo" | "video"; description: string; orientation: "portrait" | "landscape" | "square" | "unknown" };

/** Phrases that make personal writing sound generic. Checked again after the model replies. */
export const BANNED_PHRASES = [
  "through every moment",
  "forever and always",
  "some memories last a lifetime",
  "you mean the world",
  "mean the world to me",
  "journey",
  "tapestry",
  "testament",
  "cherish every moment",
  "words cannot express",
  "can't put into words",
  "cannot put into words",
  "here's to many more",
  "in a world where",
  "a beacon",
  "truly special",
  "unforgettable",
  "heart of gold",
  "light up the room",
  "lights up the room",
  "my rock",
  "partner in crime",
  "endless love",
  "forever grateful",
];

const VOICE = `
VOICE
- Write as the creator, speaking to the recipient ("you"), in first person ("I", "we").
- Sound like one specific person wrote this after thinking about the recipient for a while: plain words, concrete
  detail, varied sentence length, restraint. A dry, understated line often says more than an emotional paragraph.
- Match the tone they asked for. Funny means actually funny: teasing, specific, light. Not sentimental with one joke.
- Use their own phrases, nicknames and jokes where they fit. Keep their spelling of names.
- Write for the relationship. A parent is not a partner; a colleague is not a best friend. Never make a friendship
  or family gift sound romantic.
- Never use these, or anything like them: ${BANNED_PHRASES.map((p) => `"${p}"`).join(", ")}. No emoji, no hashtags.
- Do not open every section the same way. Do not end sections with a moral. Never repeat a sentence anywhere.

FACTS (the most important rule)
- Use ONLY what the creator told us: names, places, dates, events, objects, numbers, quotes, jokes.
- Never invent a place, date, year, conversation, experience, inside joke, gift, food, song, trip, pet, event, or a
  feeling the creator did not express. Do not put words in the creator's mouth they did not give you.
- When there is little to go on, write less and stay honest and general. Short and true beats long and invented.
- A photo with no description gets a caption that does not claim where, when or what happened.
`.trim();

const SHAPE = `
Return ONLY one JSON object, no prose, no code fences:
{
  "plan": {                 // think first; this part is never shown
    "relationship": string, // who they are to each other, in your words
    "occasion": string,
    "tone": string,
    "themes": string[],     // 1 to 3 things that recur across what they told you
    "structure": "chronological" | "favourite-memories" | "letter-with-photos" | "inside-jokes" | "things-to-say" | "phases",
    "arc": string           // one sentence: how the gift moves from start to finish
  },
  "design": {
    "format": ${FORMATS.map((f) => `"${f}"`).join(" | ")},
    "direction": ${DIRECTIONS.map((d) => `"${d}"`).join(" | ")},
    "reason": string        // one plain sentence to the creator, referring to what they told you
  },
  "title": string,          // the cover line, to them. Max ~14 words. Not "A Website For X".
  "subtitle": string,       // one line under it. Max ~20 words
  "addressedTo": string,    // handwritten on the envelope or cover, e.g. "Only for you, <nickname>." Max ~6 words
  "greeting": string,       // "Hi <nickname>," or "Dear <name>,"
  "opening": string,        // the letter: paragraphs separated by \\n\\n (see FORMAT for length)
  "letterClosing": string,  // e.g. "Always," "See you soon,"
  "signature": string,      // the creator's name or what the recipient calls them; empty if unknown
  "storyTitle": string,     // heading over the moments, max ~7 words
  "chapters": [             // one per memory the creator gave, ordered to tell the story
    { "id": string,         // short kebab-case, unique
      "heading": string,    // 2 to 5 words
      "body": string,       // 1 to 3 sentences retelling that memory using only its facts
      "when": string,       // ONLY the time the creator gave for it ("2019", "first week of college"); otherwise ""
      "illustration": "heart" | "night" | "call" | "rings" | "travel" | "food" | "home" | "music" | "cake" | "nature" | "letter" | "camera",
      "photoIds": string[] }
  ],
  "notesTitle": string,
  "notes": [ { "title": string, "text": string, "playful": boolean } ],   // 0 to 3, see FORMAT
  "photosTitle": string,
  "captions": { [photoId: string]: string },  // every photo, max ~9 words each, all different
  "promise": { "title": string, "body": string, "closingLine": string },  // the one serious part; empty strings if nothing serious was given
  "closing": { "heading": string, "body": string, "signoff": string },   // the last note; heading max ~6 words, body 1 to 3 lines split by \\n; signoff is a short phrase like "See you at nine," never the creator's name (the signature is added separately)
  "modules": {
    "hidden": { "prompt": string, "text": string } | null,   // only if they gave an inside joke or nickname worth hiding: prompt like "Press and hold if you remember the bus", text reveals it
    "surprise": { "text": string } | null                   // only if what they want to say has one line worth saving for the very end
  },
  "theme": { "palette": ${PALETTES.map((p) => `"${p}"`).join(" | ")}, "type": ${TYPE_MOODS.map((t) => `"${t}"`).join(" | ")} }
}

STRUCTURE AND DESIGN (choose from the content, not by habit)
- chronological or phases -> format "timeline" (only when there is a real order: dates, years, or a clear before and after)
- letter-with-photos or things-to-say -> format "letter" (when what they want to say matters more than events)
- favourite-memories or inside-jokes with several photos -> format "scrapbook"
- a surprise, a proposal, a birthday to open -> format "reveal"
- direction: editorial = clean, modern, grown-up; nostalgic = old friends, the past, film photos; cinematic = romance,
  big photographs, quiet; playful = jokes, bright, young; classic = parents, family, timeless, gentle;
  minimal = understated, grown-up, few words; zine = loud friendships, inside jokes, chaotic energy; dreamy = soft romance, long distance, wistful.
  A playful friendship gift should not look like a romantic anniversary; a parents' anniversary should not look like
  a Gen-Z friendship page.

FORMAT
- letter: the letter is the heart. 4 to 7 paragraphs. 2 to 4 short chapters. 0 to 2 notes.
- scrapbook: letter 2 to 3 short paragraphs. Chapters short and punchy. 3 notes. Captions with personality.
- timeline: letter 2 to 3 paragraphs. Chapters in time order, each with "when" if given. 0 to 2 notes.
- reveal: letter 2 to 4 paragraphs. 3 notes.

PHOTOS
- Every photo id appears in exactly one chapter's photoIds and has a caption. Use only the ids given.
- Some items are short videos (kind "video"). Treat them like photos; caption them without describing motion or sound you can't know.
- Match photos to the memory their description fits. Spread the rest evenly. Portrait photos pair well together.

TEXT
- Plain text only. No HTML, markdown, asterisks or emoji. Avoid dashes; use commas and full stops.
`.trim();

export function generateSystemPrompt(): string {
  return `You help someone make a personal website as a gift for a person they care about.
You read what they told you, find the story in it, choose how it should be structured and how it should look,
and write every part of it.

${VOICE}

${SHAPE}`;
}

export function generateUserPrompt(answers: Answers, photos: PhotoBrief[], suggestion: { format: string; direction: string }): string {
  const a = answers;
  const memories = a.memories
    .map((m, i) => ({ memory: m.trim(), when: (a.memoryWhen[i] ?? "").trim() || null }))
    .filter((m) => m.memory);
  return `Here is everything the creator told us. It is the only source of facts.

<creator_answers>
${JSON.stringify(
  {
    who_it_is_for: a.recipientRole || null,
    their_name: a.recipientName,
    creator_name: a.fromName || null,
    relationship: a.relationship || null,
    occasion: a.occasion || null,
    occasion_detail: a.milestone || null,
    occasion_date: a.occasionDate || null,
    describe_them: a.describe || null,
    memories,
    inside_jokes_and_nicknames: a.jokes || null,
    how_they_should_feel: a.feeling || null,
    what_i_want_to_say: a.message || null,
    tone: a.tones.length ? a.tones : ["heartfelt"],
  },
  null,
  2,
)}
</creator_answers>

<photos>
${JSON.stringify(photos, null, 2)}
</photos>

A simple rule-based guess at the design is format "${suggestion.format}", direction "${suggestion.direction}". Use it unless the content clearly suits another.
${memories.length === 0 ? "They gave no specific memories. Write 2 short chapters that stay general and honest: who they are to each other and what the creator wants them to know. Do not make up events." : ""}
${a.mode === "quick" ? "They used the quick path, so there is less detail. Keep it shorter rather than padding it out." : ""}
Write the gift now. JSON only.`;
}

export function editSystemPrompt(): string {
  return `You are editing a personal gift website that was already written. The creator asks for a change in plain language.

EDITING RULES
- Apply the instruction and change only what it is about. Keep every other field exactly as it is, word for word.
- If a target section is given, change only that section. Other sections will be discarded anyway.
- "Keep the first paragraph but rewrite the rest" means the first paragraph stays character for character.
- Reordering ("put X after Y") moves whole chapters without rewriting them. Keep chapter ids.
- Never remove a memory, fact or photo unless asked. Never add facts the creator did not give.
- "Make it sound more like me": use the creator's own wording from their answers, plainer and less polished.
- "Not romantic": remove romantic framing completely, whatever the relationship words say.

${VOICE}

${SHAPE}`;
}

export function editUserPrompt(args: {
  answers: Answers;
  photos: PhotoBrief[];
  content: GiftContent;
  instruction: string;
  section?: string | null;
  sectionLabel?: string | null;
}): string {
  const { kept, focus, ...visible } = args.content;
  void kept;
  void focus;
  return `<creator_answers>
${JSON.stringify(args.answers, null, 2)}
</creator_answers>

<photos>
${JSON.stringify(args.photos, null, 2)}
</photos>

<current_gift>
${JSON.stringify(visible, null, 2)}
</current_gift>

${args.section ? `<target_section>${args.section}${args.sectionLabel ? ` (${args.sectionLabel})` : ""}</target_section>\n` : ""}<instruction>
${args.instruction}
</instruction>

Return the complete gift JSON in the same shape, including "plan" and "design".`;
}
