import { defaultModules, type GiftContent } from "@/lib/schema";
import type { StoryPhoto } from "@/components/GiftStory";

/** Made-up example gifts for the landing page and /example. Not real people. */

const img = (file: string, width: number, height: number): StoryPhoto => ({ src: `/assets/img/${file}`, width, height });

/** Licensed stand-in photographs (Wikimedia Commons), listed in /credits.html. */
export const examplePhotos: Record<string, StoryPhoto> = {
  platform: img("photo-f38671517-960.jpg", 960, 720),
  beach: img("photo-f41980739.jpg", 1280, 857),
  cups: img("photo-f203365014.jpg", 1280, 853),
  lights: img("photo-f24925565.jpg", 1280, 960),
  cake: img("photo-f23334231.jpg", 1280, 870),
  flowers: img("photo-f148558316-960.jpg", 960, 720),
  rose: img("photo-f40532604-1280.jpg", 1280, 876),
  sparkler: img("photo-f58814361-1280.jpg", 1280, 853),
};

const base = { modules: defaultModules, focus: {}, kept: [] as string[] };

/** Scrapbook, playful: a best friend's birthday. */
const riya: GiftContent = {
  ...base,
  title: "Riya, you are twenty-six and still late to everything.",
  subtitle: "So I made you something. A little dramatic, very honest, entirely yours.",
  addressedTo: "Only for you, Captain.",
  greeting: "Hi Captain,",
  opening:
    "I tried to write this in a card and ran out of card. So here is a whole website instead, which is the most dramatic thing I have ever done for anyone.\n\nYou are the only person who would find that both embarrassing and exactly right. That is most of why I did it.",
  letterClosing: "Your partner in lateness,",
  signature: "Kabir",
  storyTitle: "Evidence, in no particular order",
  chapters: [
    { memory: -1, id: "the-bus", heading: "The 7:40 bus", body: "You ran for it with one shoe half on and a paratha in your hand, and the driver waited. He never waited for anyone.", photoIds: ["platform"], illustration: "travel", when: "" },
    { memory: -1, id: "pondicherry", heading: "Pondicherry, minus the plan", body: "We lost the plan in the first hour and ate the same crêpe three nights in a row. Best trip either of us has taken.", photoIds: ["beach", "cups"], illustration: "nature", when: "" },
    { memory: -1, id: "sundays", heading: "Sunday calls", body: "Forty minutes about your landlord, every single week. I would not miss one.", photoIds: ["lights", "cake"], illustration: "call", when: "" },
  ],
  notesTitle: "Things I never say out loud",
  notes: [
    { title: "Why Captain", text: "Because you have never once known where we are, and you lead anyway. Somehow we always get there.", playful: true },
    { title: "Your laugh", text: "It is too loud for every room it is in. I would not change the volume at all.", playful: false },
    { title: "A small promise", text: "Next trip, I make the plan. You can lose it in the first hour. That is tradition now.", playful: false },
  ],
  photosTitle: "Us, mostly blurry",
  loose: [],
  captions: {
    platform: "Ten minutes after the 7:40 left.",
    beach: "Day one, before the plan went missing.",
    cups: "Two coffees, one for me.",
    lights: "The lights you tied to the railing.",
    cake: "Last year. Late again.",
    flowers: "Flowers you swore you'd keep alive.",
  },
  promise: {
    title: "The serious bit",
    body: "You made a strange city feel like home in the first week. I don't think you know you did that.",
    closingLine: "Ordinary days are better with you in them.",
  },
  closing: { heading: "Happy birthday, Riya.", body: "I'll be at your door at eight.\nWhich means you'll be ready at nine.", signoff: "See you at nine," },
  theme: { palette: "rose", type: "whimsical", custom: null },
  design: { format: "scrapbook", direction: "playful", reason: "Inside jokes and lots of photos: a scrapbook." },
  modules: { ...defaultModules, hidden: { prompt: "Press and hold if you remember the crêpe.", text: "Nutella and banana. Three nights. The man started making it when he saw us coming." } },
};

/** Timeline, classic: parents' thirtieth anniversary. */
const parents: GiftContent = {
  ...base,
  title: "Thirty years, Ma and Papa.",
  subtitle: "From the two of us, who were not there for the first few.",
  addressedTo: "For Ma and Papa",
  greeting: "Dear Ma and Papa,",
  opening:
    "We asked you once how you knew. Papa said Ma laughed at his joke about the bus conductor, and nobody had ever laughed at that joke. Ma said she was being polite.\n\nThirty years later, she still laughs at it. We think that is the whole answer.",
  letterClosing: "With all our love,",
  signature: "Meera and Arjun",
  storyTitle: "How it went",
  chapters: [
    { memory: -1, id: "wedding", heading: "A wedding in the rain", body: "It rained on the day, and Nani said that meant luck. Papa says it meant wet shoes.", photoIds: ["flowers"], illustration: "rings", when: "1995" },
    { memory: -1, id: "first-flat", heading: "The flat on the third floor", body: "One room, a balcony, and a fridge that hummed louder than the radio. You still talk about that balcony.", photoIds: ["lights"], illustration: "home", when: "1998" },
    { memory: -1, id: "us", heading: "Then there were four", body: "Two children, one of whom never slept. We won't say which.", photoIds: ["cake"], illustration: "cake", when: "2001" },
    { memory: -1, id: "chai", heading: "Chai at six", body: "Every evening, the same two cups, the same chairs on the same balcony, even after we moved.", photoIds: ["cups"], illustration: "food", when: "Every day since" },
  ],
  notesTitle: "",
  notes: [],
  photosTitle: "",
  loose: [],
  captions: { flowers: "Nani's flowers, still in the album.", lights: "The balcony, every Diwali.", cake: "Someone's birthday. Someone's cake on the floor.", cups: "Six o'clock." },
  promise: {
    title: "What we want you to know",
    body: "Everything we know about being kind to someone, we learned at that table, watching you two argue about salt and then make each other tea.",
    closingLine: "Thank you for showing us what it looks like.",
  },
  closing: { heading: "Happy anniversary.", body: "Dinner on Saturday. You are not allowed to cook.", signoff: "Your children," },
  theme: { palette: "linen", type: "classic", custom: null },
  design: { format: "timeline", direction: "classic", reason: "Thirty years read best in order." },
};

/** Letter, editorial: a colleague's farewell. */
const anika: GiftContent = {
  ...base,
  title: "Anika, the third floor will be much quieter without you.",
  subtitle: "A letter from the team, mostly written by me, approved by everyone.",
  addressedTo: "For Anika, on her last day",
  greeting: "Anika,",
  opening:
    "When you joined, you asked why our standup took forty minutes. Nobody had an answer. By your second month it took twelve, and nobody could remember how it used to be.\n\nThat is what you do. You notice the thing everyone has stopped noticing, and you fix it without making anyone feel slow.\n\nYou also brought the good biscuits. We are not sure the team survives that part.\n\nWe will miss the way you said \"small question\" before asking the biggest question in the room. We will miss your terrible playlist, though we will deny it.\n\nGo and be brilliant somewhere new. They have no idea what is coming.",
  letterClosing: "With a lot of respect,",
  signature: "Dev, for the team",
  storyTitle: "Things we'll tell the new people",
  chapters: [
    { memory: -1, id: "standup", heading: "The twelve-minute standup", body: "She asked one question and saved us an hour a week.", photoIds: ["cups"], illustration: "letter", when: "Month two" },
    { memory: -1, id: "launch", heading: "Launch night", body: "The release broke at 11pm. She ordered pizza first, then fixed it.", photoIds: ["platform"], illustration: "night", when: "March" },
  ],
  notesTitle: "",
  notes: [{ title: "Your desk plant", text: "It is coming to the new office with you. We checked. It's yours.", playful: true }],
  photosTitle: "",
  loose: [],
  captions: { cups: "The good biscuits were just out of shot.", platform: "Commute buddy, eleven months." },
  promise: { title: "", body: "", closingLine: "" },
  closing: { heading: "Keep in touch.", body: "You know where the biscuits are.", signoff: "From all of us," },
  theme: { palette: "cherry", type: "modern", custom: null },
  design: { format: "letter", direction: "editorial", reason: "A farewell is mostly about what you want to say." },
};

/** Reveal, cinematic: a proposal. */
const zoya: GiftContent = {
  ...base,
  title: "Zoya, I have one question.",
  subtitle: "But first, a few things you should hear.",
  addressedTo: "Open this one slowly.",
  greeting: "Zo,",
  opening:
    "Four years ago you told me sparklers were for children, then held one until it burned your fingers.\n\nThat is you, completely. You pretend not to care about the small things, and then you are the last one holding on.\n\nI have tried to say this out loud several times. I keep making a joke instead. So I wrote it down.",
  letterClosing: "Yours, obviously,",
  signature: "Sam",
  storyTitle: "Before the question",
  chapters: [
    { memory: -1, id: "sparkler", heading: "New Year, the roof", body: "You said sparklers were for children. You held yours the longest.", photoIds: ["sparkler"], illustration: "night", when: "" },
    { memory: -1, id: "sea", heading: "The cold sea", body: "You walked straight in in October and called me a coward from the water. I was a coward.", photoIds: ["beach"], illustration: "nature", when: "" },
    { memory: -1, id: "roses", heading: "The roses", body: "You keep every one I buy until it's dry and brown, and you pretend that's an accident.", photoIds: ["rose"], illustration: "heart", when: "" },
  ],
  notesTitle: "Three things I'm sure of",
  notes: [
    { title: "You are funnier than me", text: "I have accepted it. Please stop reminding our friends.", playful: true },
    { title: "Sunday mornings", text: "Coffee, your feet on my side of the sofa, nothing planned. I want all of them.", playful: false },
    { title: "The cold sea", text: "Next October, I'm getting in first.", playful: false },
  ],
  photosTitle: "Us",
  loose: [],
  captions: { sparkler: "Burnt fingers, no regrets.", beach: "October. You, braver.", rose: "Number forty-something." },
  promise: { title: "", body: "", closingLine: "" },
  closing: { heading: "So.", body: "Will you marry me?", signoff: "I'm right behind you," },
  theme: { palette: "cherry", type: "classic", custom: null },
  design: { format: "reveal", direction: "cinematic", reason: "A proposal deserves to be opened slowly." },
  modules: { ...defaultModules, surprise: { text: "Turn around." } },
};

export type Example = { key: string; label: string; recipientName: string; occasionLine: string; content: GiftContent };

export const EXAMPLES: Example[] = [
  { key: "riya", label: "A birthday scrapbook", recipientName: "Riya", occasionLine: "Birthday · for Riya", content: riya },
  { key: "zoya", label: "A proposal", recipientName: "Zoya", occasionLine: "For Zoya", content: zoya },
  { key: "parents", label: "Thirty years", recipientName: "Ma and Papa", occasionLine: "Anniversary · for Ma and Papa", content: parents },
  { key: "anika", label: "A farewell letter", recipientName: "Anika", occasionLine: "Farewell · for Anika", content: anika },
];

/** Kept for older imports. */
export const exampleContent = riya;
