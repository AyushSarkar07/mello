"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Wordmark from "@/components/Wordmark";
import YourGifts from "@/components/YourGifts";
import PhotoUploader from "@/components/PhotoUploader";
import { aiChange, api, ApiError, rememberGift, tokenFor } from "@/lib/client";
import { shrinkPhoto } from "@/lib/shrink";
import { emptyAnswers, TONES, type Answers, type StudioGift } from "@/lib/schema";
import { guessPronoun, isFestival, isPlural, pron, pronounOf, rel, type Pronoun, type Rel } from "@/lib/relationship";

/* ------------------------------------------------------------------ */
/* The conversation                                                    */
/* ------------------------------------------------------------------ */

type Kind = "choice" | "line" | "long" | "date" | "memories" | "tones" | "mode";

type Step = {
  id: string;
  kind: Kind;
  /** Which answer this step writes. */
  key?: keyof Answers;
  ask: (a: Answers) => string;
  hint: (a: Answers) => string;
  placeholder?: (a: Answers) => string;
  options?: (a: Answers) => string[];
  optional?: boolean;
  /** Only asked when this is true. */
  when?: (a: Answers) => boolean;
  /** Picking a chip moves on by itself. */
  autoNext?: boolean;
  max?: number;
};

const them = (a: Answers) => a.recipientName.trim() || "them";
const occ = (a: Answers) => a.occasion.toLowerCase();
const isParent = (a: Answers) => rel(a) === "parent" || rel(a) === "grandparent";
const isPartner = (a: Answers) => rel(a) === "partner";
const personal = (a: Answers) => a.mode === "personal";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "has" or "have", for the name they gave ("Nani and Nana have…"). */
const has = (a: Answers) => (isPlural(a) ? "have" : "has");

/* ------------------------------------------------------------------ */
/* "Which one?" Grandparents have two sides, siblings are older or     */
/* younger, and the answer also tells us she, he or they.              */
/* ------------------------------------------------------------------ */

type Detail = { label: string; pronoun: Pronoun };
const DETAILS: Partial<Record<Rel, { ask: string; hint: string; options: Detail[] }>> = {
  grandparent: {
    ask: "Which grandparent?",
    hint: "Mum's side or dad's side. Or say it your way: Grandma, Ajji, Thatha.",
    options: [
      { label: "Nani (mum's mum)", pronoun: "she" },
      { label: "Nana (mum's dad)", pronoun: "he" },
      { label: "Dadi (dad's mum)", pronoun: "she" },
      { label: "Dadu (dad's dad)", pronoun: "he" },
      { label: "Nani and Nana", pronoun: "they" },
      { label: "Dadi and Dadu", pronoun: "they" },
    ],
  },
  sibling: {
    ask: "Which sibling?",
    hint: "Older or younger changes how it's written.",
    options: [
      { label: "Elder sister", pronoun: "she" },
      { label: "Younger sister", pronoun: "she" },
      { label: "Elder brother", pronoun: "he" },
      { label: "Younger brother", pronoun: "he" },
      { label: "Twin", pronoun: "they" },
    ],
  },
  partner: {
    ask: "And they're your…",
    hint: "So the words fit. Or say it your way.",
    options: [
      { label: "Girlfriend", pronoun: "she" },
      { label: "Boyfriend", pronoun: "he" },
      { label: "Wife", pronoun: "she" },
      { label: "Husband", pronoun: "he" },
      { label: "Fiancée", pronoun: "she" },
      { label: "Fiancé", pronoun: "he" },
    ],
  },
  child: {
    ask: "Son or daughter?",
    hint: "Or say it your way.",
    options: [
      { label: "Daughter", pronoun: "she" },
      { label: "Son", pronoun: "he" },
    ],
  },
  relative: {
    ask: "Which relative?",
    hint: "Or say it your way: Masi, Tauji, Aunty Meera.",
    options: [
      { label: "Mausi (mum's sister)", pronoun: "she" },
      { label: "Mamaji (mum's brother)", pronoun: "he" },
      { label: "Bua (dad's sister)", pronoun: "she" },
      { label: "Chacha (dad's brother)", pronoun: "he" },
      { label: "Cousin", pronoun: "they" },
    ],
  },
};
/** Ones the role already pins down ("my nani", "my elder sister", "my wife") skip the question. */
const SPECIFIC = /\b(nani|nana|nanu|dadi|dadu|dada|dadaji|nanaji|maternal|paternal|mum's|mom's|dad's|mother's|father's|elder|older|younger|little|big|twin|didi|bhaiya|bhai|sister|brother|girlfriend|boyfriend|wife|husband|fianc\w*|son|daughter|aunt|aunty|auntie|uncle|mausi|masi|mami|mamaji|bua|chacha|chachi|tau|tauji|tai|cousin|niece|nephew|in-law)\b/;
function detailFor(a: Answers) {
  const d = DETAILS[rel({ recipientRole: a.recipientRole })];
  if (!d) return null;
  const guess = guessPronoun({ recipientRole: a.recipientRole });
  // "My grandmother" still needs a side, but only the grandmothers make sense.
  return guess === "they" ? d : { ...d, options: d.options.filter((o) => o.pronoun === guess) };
}
const needsDetail = (a: Answers) => Boolean(detailFor(a)) && !SPECIFIC.test(a.recipientRole.toLowerCase()) && !isPlural({ recipientRole: a.recipientRole });
const detailPronoun = (a: Answers, label: string): Pronoun | "" => detailFor(a)?.options.find((o) => o.label === label)?.pronoun ?? "";

/* ------------------------------------------------------------------ */

function milestoneAsk(a: Answers): { ask: string; hint: string; placeholder: string } {
  const o = occ(a);
  const p = pron(a);
  const k = rel(a);
  if (/birthday/.test(o)) {
    const age = k === "grandparent" ? "80th" : k === "parent" ? "60th" : k === "child" ? "18th" : "30th";
    return { ask: "Which birthday is it?", hint: "Only if it's one worth mentioning.", placeholder: p.subj === "they" ? `The ${age}` : `${cap(p.poss)} ${age}` };
  }
  if (/work anniversar/.test(o)) return { ask: `How long has ${them(a)} been there?`, hint: "We'll only use the number you give.", placeholder: "Five years this June" };
  if (/anniversar/.test(o)) {
    if (k === "parent" || k === "grandparent") return { ask: "How many years are they celebrating?", hint: "We'll only use the number you give.", placeholder: "Fifty years" };
    if (k === "partner") return { ask: "How long have you been together?", hint: "We'll only use the number you give.", placeholder: "Four years in March" };
    return { ask: "How many years is it?", hint: "We'll only use the number you give.", placeholder: "Ten years" };
  }
  if (/farewell|leaving|goodbye|moving/.test(o)) return { ask: `Where is ${them(a)} off to?`, hint: "A new job, a new city, a new chapter.", placeholder: "A new job in Berlin" };
  if (/propos/.test(o)) return { ask: `How will ${p.subj} open it?`, hint: "This stays between us. It helps the ending land.", placeholder: `On the roof, I'll be right behind ${p.obj}` };
  if (/thank/.test(o)) return { ask: `What are you thanking ${them(a)} for?`, hint: "The big thing, or the small one.", placeholder: isParent(a) ? "Everything, but mostly the last year" : "Getting me through final year" };
  if (/graduat/.test(o)) return { ask: `What is ${them(a)} graduating from?`, hint: "The course, the school, the years it took.", placeholder: "Engineering, finally" };
  if (/promot|new job|new role/.test(o)) return { ask: "What's the new role?", hint: "We'll use it as you write it.", placeholder: "Head of Design" };
  if (/retire/.test(o)) return { ask: `How long did ${them(a)} work there?`, hint: "We'll only use what you give.", placeholder: "Thirty-two years at the bank" };
  return { ask: "What made you want to make this now?", hint: "There's usually a reason.", placeholder: `${cap(p.has)} had a hard month` };
}

function occasionOptions(a: Answers): string[] {
  const p = pron(a);
  const many = isPlural(a);
  switch (rel(a)) {
    case "partner":
      return ["Birthday", "Anniversary", "Valentine's Day", "Proposal", "Just because"];
    case "parent":
      if (many) return ["Their anniversary", "Thank you", "Retirement", "Just because"];
      return ["Birthday", ...(p.subj === "he" ? ["Father's Day"] : p.subj === "she" ? ["Mother's Day"] : []), "Parents' anniversary", "Retirement", "Thank you", "Just because"];
    case "grandparent":
      if (many) return ["Their anniversary", "Thank you", "Just because"];
      return ["Birthday", "Thank you", "Grandparents' anniversary", "Just because"];
    case "sibling":
      return ["Birthday", "Raksha Bandhan", "Bhai Dooj", "Wedding", "Farewell", "Just because"];
    case "child":
      return ["Birthday", "Graduation", "Moving out", "Wedding", "Just because"];
    case "relative":
      return ["Birthday", "Wedding", "Thank you", "Just because"];
    case "colleague":
      return ["Farewell", "Thank you", "Birthday", "Promotion", "Work anniversary", "Retirement"];
    default:
      return ["Birthday", "Farewell", "Friendship Day", "Wedding", "Thank you", "Just because"];
  }
}

/** The "you two" question, asked the way it makes sense for this bond. Nobody asks how you met your mum. */
function bondAsk(a: Answers): { ask: string; hint: string; placeholder: string } {
  const p = pron(a);
  const n = them(a);
  switch (rel(a)) {
    case "partner":
      return { ask: "How did you two meet?", hint: "The real version, not the one you tell at parties. A line is enough.", placeholder: "A friend's terrible birthday party, 2019" };
    case "parent":
      return { ask: `What ${has(a)} ${n} always done for you?`, hint: `The thing you've never quite thanked ${p.obj} for. A line is enough.`, placeholder: "Waited up for me, every single night" };
    case "grandparent":
      return { ask: `What was it like at ${n}'s place?`, hint: "The food, the smells, the rules that only applied there.", placeholder: "Pickle drying in the sun, cartoons after lunch" };
    case "sibling":
      return { ask: "What were you two like growing up?", hint: "Allies, rivals, both. A line is enough.", placeholder: "Fought over the remote, covered for each other always" };
    case "child":
      return { ask: `What has it been like watching ${n} grow up?`, hint: "A line is enough.", placeholder: "Too fast, mostly" };
    case "relative":
      return { ask: `What's ${n} like to you?`, hint: "The aunt who spoils you, the uncle who calls every Sunday. A line is enough.", placeholder: "The one I call before I call my parents" };
    case "colleague":
      return { ask: `How did you end up working with ${n}?`, hint: "A line is enough.", placeholder: "Same team, same broken coffee machine" };
    default:
      return { ask: `How did you and ${n} become friends?`, hint: "A line is enough.", placeholder: "Roommates in first year, never really moved out" };
  }
}

function describePlaceholder(a: Answers): string {
  switch (rel(a)) {
    case "parent":
      return "Strict, secretly soft, feeds everyone";
    case "grandparent":
      return "Sharp, stubborn, always has sweets";
    case "partner":
      return "Calm, nosy, terrible at directions";
    case "child":
      return "Curious, stubborn, funnier than me";
    case "colleague":
      return "Unflappable, generous, owns every whiteboard";
    default:
      return "Loud, kind, always late";
  }
}

function memoryHint(a: Answers): string {
  switch (rel(a)) {
    case "parent":
    case "grandparent":
    case "relative":
      return "Small and specific: something they did that you only understood later, a kitchen, a car journey, a phrase they always say.";
    case "partner":
      return "Small and specific: the date that went wrong, the thing they do when they think nobody's looking, the moment you knew.";
    case "sibling":
      return "Small and specific: a fight you still argue about, the time they covered for you, a holiday everyone remembers differently.";
    case "child":
      return "Small and specific: a first, a bedtime question, the day they surprised you.";
    case "colleague":
      return "Small and specific: a meeting they saved, a habit everyone noticed, the day you realised they were good.";
    default:
      return "Small and specific: the night you still bring up, the trip that went wrong, something ordinary you think about.";
  }
}

function namePlaceholder(a: Answers): string {
  const p = pronounOf(a);
  // "Nani (mum's mum)" -> "Nani"; "Nani and Nana" stays as it is.
  const fromDetail = a.recipientDetail.replace(/\s*\(.*\)\s*/, "").trim();
  switch (rel(a)) {
    case "parent":
      return isPlural(a) ? "Mum and Dad" : p === "he" ? "Papa" : p === "she" ? "Maa" : "Ma";
    case "grandparent":
    case "relative":
      return fromDetail && fromDetail !== "Cousin" ? fromDetail : p === "he" ? "Dadu" : "Nani";
    case "sibling":
      return /elder/i.test(a.recipientDetail) ? (p === "he" ? "Bhaiya" : "Didi") : p === "he" ? "Arjun" : "Riya";
    case "child":
    case "partner":
      return p === "he" ? "Arjun" : "Riya";
    default:
      return p === "he" ? "Kabir" : "Riya";
  }
}

function signPlaceholder(a: Answers): string {
  switch (rel(a)) {
    case "parent":
      return "Your favourite child";
    case "grandparent":
      return "Your favourite grandchild";
    case "sibling":
      return "Your better sibling";
    case "child":
      return "Mum";
    default:
      return "Kabir";
  }
}

const STEPS: Step[] = [
  {
    id: "role",
    kind: "choice",
    key: "recipientRole",
    options: () => ["My partner", "My best friend", "My mum", "My dad", "My parents", "My sibling", "My grandparent", "My child", "A relative", "A friend", "A colleague"],
    ask: () => "Who are we making this for?",
    hint: () => "Tap one, or say it your way.",
    placeholder: () => "My grandmother",
    autoNext: true,
  },
  {
    id: "which",
    kind: "choice",
    key: "recipientDetail",
    options: (a) => detailFor(a)?.options.map((o) => o.label) ?? [],
    ask: (a) => detailFor(a)?.ask ?? "Which one?",
    hint: (a) => detailFor(a)?.hint ?? "Or say it your way.",
    placeholder: () => "Say it your way",
    autoNext: true,
    optional: true,
    when: needsDetail,
  },
  {
    id: "name",
    kind: "line",
    key: "recipientName",
    ask: (a) => `What do you call ${pron(a).obj}?`,
    hint: (a) =>
      rel(a) === "parent" || rel(a) === "grandparent" || rel(a) === "relative"
        ? "Whatever you actually say at home, or a name."
        : isPlural(a)
          ? "Their names, the way you'd say them together."
          : `${cap(pron(a).poss)} name, or the nickname only you use.`,
    placeholder: namePlaceholder,
    max: 60,
  },
  {
    id: "occasion",
    kind: "choice",
    key: "occasion",
    options: occasionOptions,
    ask: (a) => `What's the occasion for ${them(a)}?`,
    hint: () => "Or describe it in your own words.",
    placeholder: (a) => `${cap(pron(a).poss)} first marathon`,
    autoNext: true,
  },
  {
    id: "milestone",
    kind: "line",
    key: "milestone",
    ask: (a) => milestoneAsk(a).ask,
    hint: (a) => milestoneAsk(a).hint,
    placeholder: (a) => milestoneAsk(a).placeholder,
    optional: true,
    max: 160,
    // Raksha Bandhan or Mother's Day needs no "which one?".
    when: (a) => a.occasion.trim().length > 0 && !isFestival(a.occasion),
  },
  { id: "mode", kind: "mode", ask: (a) => `How much do you want to tell me about ${them(a)}?`, hint: () => "Both make a complete gift. You can add more later." },
  {
    id: "relationship",
    kind: "line",
    key: "relationship",
    ask: (a) => bondAsk(a).ask,
    hint: (a) => bondAsk(a).hint,
    placeholder: (a) => bondAsk(a).placeholder,
    optional: true,
    max: 160,
    when: personal,
  },
  {
    id: "describe",
    kind: "line",
    key: "describe",
    ask: (a) => `If I were about to meet ${them(a)}, how would you describe ${pron(a).obj}?`,
    hint: (a) => `Not ${pron(a).poss} CV. Three words, or a sentence.`,
    placeholder: describePlaceholder,
    optional: true,
    max: 400,
    when: personal,
  },
  {
    id: "memories",
    kind: "memories",
    ask: (a) => (personal(a) ? `Tell me a few moments with ${them(a)}.` : `Tell me one moment with ${them(a)}.`),
    hint: memoryHint,
  },
  {
    id: "jokes",
    kind: "long",
    key: "jokes",
    ask: (a) => (rel(a) === "colleague" ? "Anything only your team would get?" : isPlural(a) ? "Anything only your family would get?" : "Anything only the two of you would get?"),
    hint: (a) => `An inside joke, a nickname, a phrase. It might end up hidden somewhere for ${pron(a).obj} to find.`,
    placeholder: () => "The 'one minute' thing",
    optional: true,
    max: 800,
    when: personal,
  },
  {
    id: "message",
    kind: "long",
    key: "message",
    ask: (a) => `What do you want ${them(a)} to know?`,
    hint: () => "Write it however it comes out. Your words are kept; they're only shaped gently.",
    placeholder: (a) => (isParent(a) || rel(a) === "relative" ? "I never say thank you properly, so…" : rel(a) === "child" ? "I don't say it enough, but I'm proud of you…" : "I never say this enough, so…"),
    optional: true,
    max: 1500,
  },
  {
    id: "feeling",
    kind: "long",
    key: "feeling",
    ask: (a) => `How do you want ${them(a)} to feel once ${pron(a).has} read it?`,
    hint: () => "Seen, laughed at, missed, proud.",
    placeholder: (a) => (isParent(a) ? "Like all of it was worth it" : "Like the main character, for once"),
    optional: true,
    max: 400,
    when: personal,
  },
  { id: "tones", kind: "tones", key: "tones", ask: () => "And the feel of it?", hint: () => "Pick one or mix a few. We'll design around it." },
  {
    id: "date",
    kind: "date",
    key: "occasionDate",
    ask: () => "When is it?",
    hint: () => "Only if you'd like it to stay locked until the day. You can set the exact time later.",
    optional: true,
    when: (a) => personal(a) && (/birthday|anniversar|wedding|propos/.test(occ(a)) || isFestival(a.occasion)),
  },
  {
    id: "from",
    kind: "line",
    key: "fromName",
    ask: () => "Last one. How should it be signed?",
    hint: (a) => `Your name, or what ${pron(a).subj} call${pron(a).s} you.`,
    placeholder: signPlaceholder,
    optional: true,
    max: 60,
  },
];

const TONE_LABEL: Record<(typeof TONES)[number], string> = {
  heartfelt: "Heartfelt",
  funny: "Funny",
  nostalgic: "Nostalgic",
  playful: "Playful",
  romantic: "Romantic",
};

const DRAFT_KEY = "keepsake.draft.v2";
type Stage = "ask" | "review" | "photos" | "create";
type Draft = { answers: Answers; stepId: string; stage: Stage; giftId: string | null };

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function saveDraft(d: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* private mode: the draft lives for this tab only */
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */

export default function CreateFlow() {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(emptyAnswers);
  const [stepId, setStepId] = useState(STEPS[0].id);
  const [stage, setStage] = useState<Stage>("ask");
  const [giftId, setGiftId] = useState<string | null>(null);
  const [gift, setGift] = useState<StudioGift | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [restored, setRestored] = useState<"no" | "yes" | "resumed">("no");
  const [returnToReview, setReturnToReview] = useState(false);

  // Restore an unfinished draft.
  useEffect(() => {
    const d = loadDraft();
    /* eslint-disable react-hooks/set-state-in-effect */
    // A draft only counts once something was answered; otherwise a fresh link (?for=) wins.
    if (d && d.answers && (d.answers.recipientRole || d.answers.recipientName)) {
      setAnswers({ ...emptyAnswers, ...d.answers });
      setStepId(STEPS.some((s) => s.id === d.stepId) ? d.stepId : STEPS[0].id);
      setStage(d.stage === "create" ? "photos" : d.stage);
      setGiftId(d.giftId && tokenFor(d.giftId) ? d.giftId : null);
      setRestored(d.answers.recipientName ? "resumed" : "yes");
    } else {
      // Arrived from "Who would you make one for?" on the landing page.
      const who = new URLSearchParams(window.location.search).get("for");
      if (who && who.length <= 80) {
        const a = { ...emptyAnswers, recipientRole: who };
        setAnswers(a);
        setStepId(needsDetail(a) ? "which" : "name");
      }
      setRestored("yes");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (restored !== "no" && stage !== "create" && (answers.recipientRole || answers.recipientName)) saveDraft({ answers, stepId, stage, giftId });
  }, [answers, stepId, stage, giftId, restored]);

  useEffect(() => {
    if (!giftId) return;
    const token = tokenFor(giftId);
    if (!token) return;
    api(`/api/gifts/${giftId}`, token)
      .then(setGift)
      .catch(() => setGiftId(null));
  }, [giftId]);

  const token = giftId ? tokenFor(giftId) : null;
  // The latest answers, readable synchronously (a chip tap sets and advances in one gesture).
  const latest = useRef<Answers>(emptyAnswers);
  useEffect(() => {
    latest.current = answers;
  }, [answers]);
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => {
    const prev = latest.current;
    let patch: Partial<Answers> = { [k]: v };
    // A new "who" makes the old "which one" and pronoun wrong.
    if (k === "recipientRole" && v !== prev.recipientRole) patch = { ...patch, recipientDetail: "", pronoun: "" };
    // A tapped "Nani (mum's mum)" says she; typed words are read by guessPronoun instead.
    if (k === "recipientDetail") patch = { ...patch, pronoun: detailPronoun(prev, String(v)) === "they" ? "" : detailPronoun(prev, String(v)) };
    latest.current = { ...prev, ...patch };
    setAnswers((a) => ({ ...a, ...patch }));
  };
  const activeFor = (a: Answers) => STEPS.filter((s) => !s.when || s.when(a));
  const active = useMemo(() => activeFor(answers), [answers]);
  const index = Math.max(0, active.findIndex((s) => s.id === stepId));
  const step = active[index] ?? active[0];

  function go(to: number, list = active) {
    setError(null);
    if (to >= list.length) return void setStage("review");
    setStepId(list[Math.max(0, to)].id);
  }

  /** force: a chip was just tapped, so the answer exists even if this render hasn't seen it yet. */
  function next(force = false) {
    const a = latest.current;
    if (!force && !canContinue(step, a)) return;
    if (returnToReview) {
      setReturnToReview(false);
      return void setStage("review");
    }
    const list = activeFor(a);
    go(list.findIndex((x) => x.id === step.id) + 1, list);
  }

  /** Saves the answers so far, starting the gift on the server if needed. Photos need a gift to belong to. */
  async function ensureGift(): Promise<{ id: string; token: string; gift: StudioGift }> {
    const a = latest.current;
    if (giftId && token) {
      const g = await api<StudioGift>(`/api/gifts/${giftId}`, token, { method: "PATCH", body: JSON.stringify({ answers: a }) });
      setGift(g);
      return { id: giftId, token, gift: g };
    }
    const res = await fetch("/api/gifts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers: a }) });
    const data = (await res.json().catch(() => ({}))) as { id?: string; editToken?: string; error?: string };
    if (!res.ok || !data.id || !data.editToken) throw new Error(data.error || "We couldn't start your gift. Please try again.");
    rememberGift({ id: data.id, editToken: data.editToken, recipientName: a.recipientName, createdAt: new Date().toISOString() });
    const g = await api<StudioGift>(`/api/gifts/${data.id}`, data.editToken);
    setGiftId(data.id);
    setGift(g);
    return { id: data.id, token: data.editToken, gift: g };
  }

  async function toPhotos() {
    setError(null);
    setSaving(true);
    try {
      await ensureGift();
      setStage("photos");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't save your answers.");
    } finally {
      setSaving(false);
    }
  }

  /** Photos added inside a moment: uploaded now and kept with that moment. */
  const [momentBusy, setMomentBusy] = useState<number | null>(null);
  const [momentError, setMomentError] = useState<string | null>(null);
  async function addMomentPhotos(moment: number, files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name));
    setMomentError(files.length > images.length ? "Videos can be added on the photos step, a little later." : null);
    if (!images.length) return;
    setMomentBusy(moment);
    try {
      const g0 = await ensureGift();
      let g = g0.gift;
      const pins = { ...latest.current.photoMoments };
      for (const f of images.slice(0, 6)) {
        const form = new FormData();
        form.append("photos", await shrinkPhoto(f));
        const before = new Set(g.photos.map((p) => p.id));
        const res = await api<{ gift: StudioGift; rejected: { name: string; reason: string }[] }>(`/api/gifts/${g0.id}/photos`, g0.token, { method: "POST", body: form });
        if (res.rejected.length) setMomentError(`${res.rejected[0].name} ${res.rejected[0].reason}.`);
        g = res.gift;
        for (const p of g.photos) if (!before.has(p.id)) pins[p.id] = moment;
      }
      setGift(g);
      set("photoMoments", pins);
    } catch (e) {
      setMomentError(e instanceof Error ? e.message : "That photo didn't upload. Try again?");
    } finally {
      setMomentBusy(null);
    }
  }
  async function removeMomentPhoto(pid: string) {
    if (!giftId || !token) return;
    try {
      setGift(await api(`/api/gifts/${giftId}/photos/${pid}`, token, { method: "DELETE" }));
      const pins = { ...latest.current.photoMoments };
      delete pins[pid];
      set("photoMoments", pins);
    } catch {
      setMomentError("Couldn't remove that photo.");
    }
  }
  const pinPhoto = (pid: string, moment: number | null) => {
    const pins = { ...latest.current.photoMoments };
    if (moment === null) delete pins[pid];
    else pins[pid] = moment;
    set("photoMoments", pins);
  };

  /** The photo links may have changed on the photos step: save them before writing. */
  async function toCreate() {
    setError(null);
    setSaving(true);
    try {
      await ensureGift();
      setStage("create");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't save your answers.");
    } finally {
      setSaving(false);
    }
  }

  if (stage === "create" && giftId && token) {
    return (
      <Creating
        giftId={giftId}
        token={token}
        answers={answers}
        gift={gift}
        onDone={() => {
          clearDraft();
          router.push(`/studio/${giftId}?new=1`);
        }}
        onBack={() => setStage("photos")}
      />
    );
  }

  const progress = stage === "ask" ? (index + 0.5) / (active.length + 2) : stage === "review" ? (active.length + 0.5) / (active.length + 2) : 1;

  return (
    <main className="create-shell flex min-h-svh flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 pt-5 sm:px-10 sm:pt-7">
        <Wordmark />
        <div className="flex items-center gap-4">
          <YourGifts />
        </div>
      </header>
      <div className="mx-auto mt-4 w-full max-w-5xl px-5 sm:px-10">
        <p className="mb-2 text-xs text-muted" aria-live="polite">
          {stage === "ask" ? `Question ${index + 1} of ${active.length}` : stage === "review" ? "Check your answers" : "Last step: photos"}
        </p>
        <div className="h-[3px] overflow-hidden rounded-full bg-line/70" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${Math.max(progress, 0.04) * 100}%`, transitionTimingFunction: "var(--ease-out)" }} />
        </div>
      </div>

      <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 pb-8 pt-10 sm:px-10 sm:pt-16">
        {restored === "resumed" && stage === "ask" && index > 0 && (
          <p className="mb-8 flex flex-wrap items-center gap-x-3 text-sm text-muted" role="status">
            <span>Picked up where you left off.</span>
            <button
              type="button"
              className="underline underline-offset-4 hover:text-accent"
              onClick={() => {
                clearDraft();
                setAnswers(emptyAnswers);
                setStepId(STEPS[0].id);
                setGiftId(null);
                setRestored("yes");
              }}
            >
              Start over
            </button>
          </p>
        )}

        {/* Wait for the saved draft (or ?for=) before showing a question, so nothing flashes and jumps. */}
        {restored !== "no" && stage === "ask" && <Question
            key={step.id}
            step={step}
            answers={answers}
            set={set}
            onNext={next}
            photos={{ list: gift?.photos ?? [], busy: momentBusy, error: momentError, add: addMomentPhotos, remove: removeMomentPhoto }}
          />}
        {stage === "review" && (
          <Review
            answers={answers}
            steps={active}
            onEdit={(id) => {
              setStepId(id);
              setReturnToReview(true);
              setStage("ask");
            }}
            onPersonal={() => {
              set("mode", "personal");
              setStepId("relationship");
              setStage("ask");
            }}
          />
        )}
        {stage === "photos" && (
          <div className="q-in">
            <p className="hand text-[1.7rem] text-accent">nearly there</p>
            <h1 className="serif mt-1 text-[clamp(2.6rem,6.5vw,5rem)]">Now the pictures that belong in {them(answers)}&rsquo;s story.</h1>
            <p className="mt-4 max-w-xl text-[1.1rem] leading-relaxed text-ink-soft">
              Drop in as many as you like. A few words about each one helps us place it beside the right moment. No photos is fine too: you can add or swap them later, before you send it.
            </p>
            <div className="mt-10">{gift && token ? <PhotoUploader gift={gift} token={token} onChange={setGift} moments={answers.memories} pins={answers.photoMoments} onPin={pinPhoto} /> : <p className="text-muted">Saving your answers first…</p>}</div>
          </div>
        )}

        {error && (
          <p className="mt-6 text-sm text-warn" role="alert">
            {error}
          </p>
        )}

        <div className="sticky bottom-0 -mx-5 mt-auto flex items-center justify-between gap-4 border-t border-line/60 bg-paper/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-14">
          {stage === "ask" && (
            <>
              {index === 0 && !returnToReview ? (
                <span />
              ) : (
                <button type="button" className="btn btn-quiet" onClick={() => (returnToReview ? (setReturnToReview(false), setStage("review")) : go(index - 1))}>
                  ← {returnToReview ? "Back to summary" : "Back"}
                </button>
              )}
              {step.kind !== "mode" && !(step.autoNext && !hasValue(step, answers)) && (
                <button type="button" className="btn btn-ink" onClick={() => next()} disabled={!canContinue(step, answers)}>
                  {returnToReview ? "Save" : step.optional && !hasValue(step, answers) ? "Skip" : "Continue"}
                </button>
              )}
            </>
          )}
          {stage === "review" && (
            <>
              <button type="button" className="btn btn-quiet" onClick={() => setStage("ask")}>
                ← Back
              </button>
              <button type="button" className="btn btn-ink" onClick={toPhotos} disabled={saving}>
                {saving ? "Saving…" : "Looks right. Add photos"}
              </button>
            </>
          )}
          {stage === "photos" && (
            <>
              <button type="button" className="btn btn-quiet" onClick={() => setStage("review")}>
                ← Back
              </button>
              <button type="button" className="btn btn-ink" onClick={toCreate} disabled={!gift || saving}>
                {gift?.photos.length ? `Make it with ${gift.photos.length} photo${gift.photos.length === 1 ? "" : "s"}` : "Make it without photos"}
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function hasValue(s: Step, a: Answers): boolean {
  if (s.kind === "memories") return a.memories.some((m) => m.trim());
  if (s.kind === "tones") return a.tones.length > 0;
  if (s.kind === "mode") return true;
  return s.key ? String(a[s.key]).trim().length > 0 : false;
}

function canContinue(s: Step, a: Answers): boolean {
  if (s.optional || s.kind === "tones" || s.kind === "mode") return true;
  if (s.kind === "memories") return true; // encouraged, not forced: without them the writing stays general and honest
  return hasValue(s, a);
}

/* ------------------------------------------------------------------ */

type MomentPhotos = { list: StudioGift["photos"]; busy: number | null; error: string | null; add: (moment: number, files: File[]) => void; remove: (photoId: string) => void };

function Question({
  step,
  answers,
  set,
  onNext,
  photos,
}: {
  step: Step;
  answers: Answers;
  set: <K extends keyof Answers>(k: K, v: Answers[K]) => void;
  onNext: (force?: boolean) => void;
  photos: MomentPhotos;
}) {
  const first = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    // Don't pop the keyboard over chip questions on phones.
    if (step.kind === "choice" && window.matchMedia("(pointer: coarse)").matches) return;
    first.current?.focus({ preventScroll: true });
  }, [step.kind]);
  const enter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !(e.nativeEvent as KeyboardEvent).isComposing) {
      e.preventDefault();
      onNext();
    }
  };
  const key = step.key as keyof Answers;
  const value = key ? String(answers[key] ?? "") : "";

  return (
    <div className="q-in">
      <h1 className="serif max-w-[18ch] text-balance text-[clamp(2.6rem,6.5vw,5rem)]">{step.ask(answers)}</h1>
      <p className="mt-4 max-w-xl text-[1.08rem] leading-relaxed text-ink-soft">
        {step.hint(answers)}
        {step.optional && <span className="text-muted"> Optional.</span>}
      </p>

      <div className="mt-10 max-w-2xl">
        {step.kind === "choice" && step.options && (
          <>
            <div className="flex flex-wrap gap-2">
              {step.options(answers).map((o) => (
                <button
                  key={o}
                  type="button"
                  className="chip"
                  aria-pressed={value === o}
                  onClick={() => {
                    set(key, o as never);
                    if (step.autoNext) window.setTimeout(() => onNext(true), 220);
                  }}
                >
                  {o}
                </button>
              ))}
            </div>
            <label className="mt-9 block text-sm text-muted" htmlFor={`free-${step.id}`}>
              {step.id === "role" ? "Someone else? Say it your way" : step.id === "occasion" ? "Something else? Say it your way" : "Or say it your way"}
            </label>
            <input
              id={`free-${step.id}`}
              ref={first}
              className="field mt-1"
              value={step.options(answers).includes(value) ? "" : value}
              onChange={(e) => set(key, e.target.value as never)}
              onKeyDown={enter}
              placeholder={step.placeholder?.(answers)}
              maxLength={80}
              aria-label={step.ask(answers)}
            />
          </>
        )}

        {step.kind === "line" && (
          <input
            ref={first}
            className="field text-[1.6rem]"
            value={value}
            onChange={(e) => set(key, e.target.value as never)}
            onKeyDown={enter}
            placeholder={step.placeholder?.(answers)}
            maxLength={step.max ?? 160}
            aria-label={step.ask(answers)}
          />
        )}

        {step.id === "name" && !isPlural(answers) && (
          <fieldset className="mt-8">
            <legend className="text-sm text-muted">When I write about {answers.recipientName.trim() || "them"}, I&rsquo;ll say</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["she", "he", "they"] as const).map((p) => (
                <button key={p} type="button" className="chip" aria-pressed={pronounOf(answers) === p} onClick={() => set("pronoun", p)}>
                  {p === "she" ? "She / her" : p === "he" ? "He / him" : "They / them"}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {step.kind === "date" && (
          <input ref={first} type="date" className="field max-w-xs" value={answers.occasionDate} onChange={(e) => set("occasionDate", e.target.value)} onKeyDown={enter} aria-label="Date of the occasion" />
        )}

        {step.kind === "long" && (
          <textarea
            ref={first}
            className="field"
            rows={3}
            value={value}
            onChange={(e) => set(key, e.target.value as never)}
            placeholder={step.placeholder?.(answers)}
            maxLength={step.max ?? 800}
            aria-label={step.ask(answers)}
          />
        )}

        {step.kind === "memories" && <Memories answers={answers} set={set} firstRef={first} photos={photos} />}

        {step.kind === "tones" && (
          <div className="flex flex-wrap gap-2">
            {TONES.map((t) => {
              const on = answers.tones.includes(t);
              if (t === "romantic" && !isPartner(answers) && !on) return null; // never suggest romance for a parent or a friend
              return (
                <button key={t} type="button" className="chip text-[1.02rem]" aria-pressed={on} onClick={() => set("tones", on ? answers.tones.filter((x) => x !== t) : [...answers.tones, t])}>
                  {TONE_LABEL[t]}
                </button>
              );
            })}
          </div>
        )}

        {step.kind === "mode" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["quick", "Quick", "About three minutes. One moment, what you want to say, and how it should feel."],
                ["personal", "Make it personal", "About ten minutes. More moments, inside jokes, how you met. Worth it for the big ones."],
              ] as const
            ).map(([m, title, line]) => (
              <button
                key={m}
                type="button"
                aria-pressed={answers.mode === m}
                onClick={() => {
                  set("mode", m);
                  window.setTimeout(() => onNext(true), 200);
                }}
                className="group rounded-2xl border border-line bg-card/60 p-6 text-left transition hover:border-ink aria-pressed:border-ink aria-pressed:bg-card"
              >
                <span className="serif block text-[2rem]">{title}</span>
                <span className="mt-2 block text-[0.98rem] leading-relaxed text-ink-soft">{line}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Memories({
  answers,
  set,
  firstRef,
  photos,
}: {
  answers: Answers;
  set: <K extends keyof Answers>(k: K, v: Answers[K]) => void;
  firstRef: React.RefObject<(HTMLInputElement & HTMLTextAreaElement) | null>;
  photos: MomentPhotos;
}) {
  const min = answers.mode === "personal" ? 3 : 1;
  const filled = answers.memories.filter((m) => m.trim()).length;
  // Show only as many boxes as are filled (or the minimum); "+ Another moment" opens one more.
  const lastFilled = answers.memories.reduce((n, m, i) => (m.trim() ? i + 1 : n), 0);
  const [shown, setShown] = useState(() => Math.max(min, lastFilled));
  const length = Math.min(5, Math.max(min, lastFilled, shown));
  const list = Array.from({ length }, (_, i) => answers.memories[i] ?? "");
  const whens = Array.from({ length }, (_, i) => answers.memoryWhen[i] ?? "");
  const update = (i: number, v: string) => set("memories", list.map((m, j) => (j === i ? v : m)));
  const updateWhen = (i: number, v: string) => set("memoryWhen", whens.map((m, j) => (j === i ? v : m)));
  const prompts = ["The first one that comes to mind…", "A time it all went wrong (and was fine)…", "Something ordinary you think about…", "Another one…", "One more…"];

  return (
    <div className="space-y-8">
      {list.map((m, i) => (
        <div key={i} className="flex gap-4">
          <span className="serif w-6 shrink-0 pt-1 text-[1.8rem] text-accent">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <textarea
              ref={i === 0 ? firstRef : undefined}
              className="field"
              rows={3}
              value={m}
              onChange={(e) => update(i, e.target.value)}
              placeholder={prompts[i]}
              maxLength={800}
              aria-label={`Moment ${i + 1}`}
            />
            {answers.mode === "personal" && m.trim() && (
              <input
                className="field mt-2 max-w-xs text-[0.98rem]"
                value={whens[i]}
                onChange={(e) => updateWhen(i, e.target.value)}
                placeholder="When? (optional, e.g. 2019)"
                maxLength={40}
                aria-label={`When moment ${i + 1} happened`}
              />
            )}
            {m.trim() && <MomentPhotoRow moment={i} answers={answers} photos={photos} />}
          </div>
        </div>
      ))}
      {photos.error && (
        <p className="pl-10 text-sm text-warn" role="alert">
          {photos.error}
        </p>
      )}
      {list.length < 5 && (
        <button type="button" className="btn btn-quiet pl-10 text-sm" onClick={() => setShown(list.length + 1)}>
          + Another moment
        </button>
      )}
      {filled === 0 && <p className="pl-10 text-sm text-muted">No moments is fine: the writing stays honest and general rather than inventing any.</p>}
    </div>
  );
}

/** The photos that go with one moment, and a way to add more right there. */
function MomentPhotoRow({ moment, answers, photos }: { moment: number; answers: Answers; photos: MomentPhotos }) {
  const input = useRef<HTMLInputElement>(null);
  const mine = photos.list.filter((p) => answers.photoMoments[p.id] === moment);
  const busy = photos.busy === moment;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {mine.map((p, k) => (
        <span key={p.id} className="pop-in group relative h-16 w-14 overflow-hidden rounded-md border-2 border-white shadow-sm" style={{ rotate: `${[-4, 3, -2, 5][k % 4]}deg` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={(p.kind === "video" ? p.poster : p.src) ?? ""} alt="" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => photos.remove(p.id)}
            className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-paper/90 text-[0.65rem] shadow-sm hover:bg-warn hover:text-paper"
            aria-label={`Remove photo ${k + 1} from moment ${moment + 1}`}
          >
            ✕
          </button>
        </span>
      ))}
      <button type="button" className="chip text-sm" onClick={() => input.current?.click()} disabled={photos.busy !== null}>
        {busy ? "Adding…" : mine.length ? "+ Another photo" : "+ Add a photo of this"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        className="sr-only"
        aria-label={`Add photos for moment ${moment + 1}`}
        onChange={(e) => {
          if (e.target.files?.length) photos.add(moment, Array.from(e.target.files));
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Review: everything they said, each part one tap from editing         */
/* ------------------------------------------------------------------ */

function Review({ answers, steps, onEdit, onPersonal }: { answers: Answers; steps: Step[]; onEdit: (id: string) => void; onPersonal: () => void }) {
  const rows = steps
    .filter((s) => s.kind !== "mode")
    .map((s) => {
      let v = "";
      if (s.kind === "memories") v = answers.memories.filter((m) => m.trim()).map((m, i) => `${i + 1}. ${m.trim()}`).join("\n");
      else if (s.kind === "tones") v = answers.tones.map((t) => TONE_LABEL[t]).join(", ");
      else if (s.key) v = String(answers[s.key] ?? "").trim();
      return { id: s.id, q: s.ask(answers), v };
    });
  return (
    <div className="q-in">
      <p className="hand text-[1.7rem] text-accent">before I write it</p>
      <h1 className="serif mt-1 max-w-[16ch] text-[clamp(2.6rem,6.5vw,5rem)]">Here&rsquo;s what you told me about {them(answers)}.</h1>
      <p className="mt-4 max-w-xl text-[1.08rem] leading-relaxed text-ink-soft">This is everything the writing will use. Nothing else gets made up.</p>
      <dl className="mt-10 max-w-3xl divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <div key={r.id} className="grid gap-1 py-4 sm:grid-cols-[16rem_1fr_auto] sm:gap-6">
            <dt className="text-sm text-muted">{r.q}</dt>
            <dd className={`whitespace-pre-line text-[1.02rem] ${r.v ? "" : "text-muted"}`}>{r.v || "Skipped"}</dd>
            <dd>
              <button type="button" className="text-sm font-semibold text-accent underline-offset-4 hover:underline" onClick={() => onEdit(r.id)} aria-label={`Edit: ${r.q}`}>
                Edit
              </button>
            </dd>
          </div>
        ))}
      </dl>
      {answers.mode === "quick" && (
        <p className="mt-6 text-[0.98rem] text-ink-soft">
          Want it richer?{" "}
          <button type="button" className="font-semibold text-accent underline underline-offset-4" onClick={onPersonal}>
            Answer a few more questions
          </button>
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Writing: honest progress, built from their own material             */
/* ------------------------------------------------------------------ */

function Creating({ giftId, token, answers, gift, onDone, onBack }: { giftId: string; token: string; answers: Answers; gift: StudioGift | null; onDone: () => void; onBack: () => void }) {
  const [state, setState] = useState<"working" | "done" | "no-ai" | "failed">("working");
  const [message, setMessage] = useState("");
  const [seconds, setSeconds] = useState(0);
  const started = useRef(false);
  const photos = useMemo(() => [...(gift?.photos ?? [])].sort((a, b) => a.displayOrder - b.displayOrder), [gift]);
  const fragments = useMemo(() => [answers.describe, ...answers.memories, answers.jokes, answers.message].map((t) => t.trim()).filter(Boolean).slice(0, 5), [answers]);

  async function run(allowDraft = false) {
    setState("working");
    setSeconds(0);
    try {
      await aiChange(`/api/gifts/${giftId}/generate`, token, giftId, { allowDraft }, (now) => Boolean(now.content));
      setState("done");
      window.setTimeout(onDone, 900);
    } catch (e) {
      if (e instanceof ApiError && e.code === "ai_unavailable") setState("no-ai");
      else {
        setMessage(e instanceof Error ? e.message : "Something went wrong.");
        setState("failed");
      }
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state !== "working") return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);

  const name = answers.recipientName.trim();

  return (
    <main className="relative flex min-h-svh flex-1 flex-col items-center justify-center overflow-hidden bg-ink px-6 text-paper">
      {/* Their own photographs, slowly, behind the work. */}
      {photos.length > 0 && state === "working" && (
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 gap-2 opacity-[0.16] sm:grid-cols-5" aria-hidden="true">
          {photos.slice(0, 10).map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={(p.kind === "video" ? p.poster : p.src) ?? ""} alt="" className="h-full w-full object-cover grayscale" style={{ animation: `q-in 1.2s var(--ease-out) ${i * 0.15}s both` }} />
          ))}
        </div>
      )}

      {state === "working" || state === "done" ? (
        <div className="relative w-full max-w-xl" role="status" aria-live="polite">
          <p className="hand text-[1.7rem] text-rose-light">for {name}</p>
          <h1 className="serif mt-4 text-[clamp(2.6rem,7vw,4.6rem)] leading-[0.98]">{state === "done" ? "It's ready." : "Writing it now."}</h1>
          <ol className="mt-10 space-y-4 text-[1.02rem]">
            <Stage done label="Your answers" detail={`${fragments.length ? `${answers.memories.filter((m) => m.trim()).length} moment${answers.memories.filter((m) => m.trim()).length === 1 ? "" : "s"}, ` : ""}saved`} />
            <Stage done label="Your photographs" detail={photos.length ? `${photos.length} uploaded` : "none, and that's fine"} />
            <Stage done={state === "done"} label="Writing and designing" detail={state === "done" ? "done" : `${seconds}s · usually under a minute`} />
          </ol>
          {fragments.length > 0 && state === "working" && (
            <blockquote className="mt-12 border-l border-paper/25 pl-5 text-[1.05rem] italic leading-relaxed text-paper/60">
              &ldquo;{fragments[Math.floor(seconds / 6) % fragments.length].slice(0, 160)}
              {fragments[Math.floor(seconds / 6) % fragments.length].length > 160 ? "…" : ""}&rdquo;
            </blockquote>
          )}
        </div>
      ) : state === "no-ai" ? (
        <div className="relative max-w-lg rise text-center">
          <h1 className="serif text-[2.8rem]">The writer isn&apos;t connected here.</h1>
          <p className="mt-5 text-[1.08rem] leading-relaxed text-paper/75">
            This copy of Mello has no AI key, so it can&apos;t write the story. It can lay out your own words exactly as you wrote them, and you can edit everything by hand.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn bg-paper text-ink hover:bg-accent hover:text-paper" onClick={() => run(true)}>
              Use my own words
            </button>
            <button type="button" className="btn btn-quiet text-paper/70" onClick={onBack}>
              ← Back
            </button>
          </div>
        </div>
      ) : (
        <div className="relative max-w-lg rise text-center" role="alert">
          <h1 className="serif text-[2.8rem]">That didn&apos;t work.</h1>
          <p className="mt-5 text-[1.08rem] text-paper/75">{message}</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn bg-paper text-ink hover:bg-accent hover:text-paper" onClick={() => run()}>
              Try again
            </button>
            <button type="button" className="btn btn-quiet text-paper/70" onClick={() => run(true)}>
              Use my own words instead
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function Stage({ done, label, detail }: { done: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-center gap-4">
      <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${done ? "border-rose-light bg-rose-light text-ink" : "border-paper/40"}`} aria-hidden="true">
        {done ? (
          <svg viewBox="0 0 16 16" className="size-3.5">
            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <span className="size-2 animate-pulse rounded-full bg-rose-light" />
        )}
      </span>
      <span className="flex-1">{label}</span>
      <span className="text-sm tabular-nums text-paper/55">{detail}</span>
    </li>
  );
}
