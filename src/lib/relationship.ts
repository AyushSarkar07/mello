import type { Answers } from "@/lib/schema";

/**
 * Who the gift is for, read once and shared by the interview, the design picker,
 * the no-AI draft and the writer. Built from "who is it for" plus the follow-up
 * ("Nani, mum's mum", "Elder sister"), never from the free-text answers about the bond.
 */

export type Rel = "partner" | "parent" | "grandparent" | "sibling" | "child" | "relative" | "colleague" | "friend";
export type Pronoun = "she" | "he" | "they";

type WhoAnswers = Pick<Answers, "recipientRole"> & Partial<Pick<Answers, "recipientDetail" | "pronoun">>;

export const who = (a: WhoAnswers) => `${a.recipientRole} ${a.recipientDetail ?? ""}`.toLowerCase().replace(/\s+/g, " ").trim();

const GRAND = /grand|\b(nani|nana|nanu|nanaji|naniji|dadi|dadu|dadaji|dadiji|granny|gran|grandma|grandpa|grandad|ajji|ajja|thatha|paati|ammamma|nanamma)\b/;
const PARENT = /\b(mum|mom|mummy|mommy|mother|maa?|amma|ammi|aai|dad|daddy|father|papa|pappa|baba|appa|abba|parents?|step-?(mum|mom|dad|mother|father))\b/;
const PARTNER = /partner|girlfriend|boyfriend|\bgf\b|\bbf\b|wife|husband|spouse|fianc|\bcrush\b|other half/;
const SIBLING = /sibling|sister|brother|\bsis\b|\bbro\b|didi|bhai(ya)?|behen|\btwin\b/;
const CHILD = /\b(son|daughter|kid|kids|child|children)\b/;
const RELATIVE = /\b(aunt|aunty|auntie|uncle|cousin|niece|nephew|mamaji|mama ji|mami|mausi|masi|chacha|chachi|bua|tau|tai|in-law|in law)\b/;
const COLLEAGUE = /colleague|boss|manager|\bteam\b|mentor|teacher|professor|co-?founder|co-?worker|intern|senior|junior/;

export function rel(a: WhoAnswers): Rel {
  const r = who(a);
  // Order matters: "grandmother" contains "mother". Bare "mama" is left alone: a mum in English, an uncle in Hindi.
  if (GRAND.test(r)) return "grandparent";
  if (RELATIVE.test(r)) return "relative";
  if (PARENT.test(r)) return "parent";
  if (PARTNER.test(r)) return "partner";
  if (SIBLING.test(r)) return "sibling";
  if (CHILD.test(r)) return "child";
  if (COLLEAGUE.test(r)) return "colleague";
  return "friend";
}

/** More than one person ("Mum and Dad", "my grandparents", "Nani and Nana"). */
export function isPlural(a: WhoAnswers & Partial<Pick<Answers, "recipientName">>): boolean {
  const r = who(a);
  if (/\b(parents|grandparents|both|everyone|team|family|kids|children)\b/.test(r)) return true;
  return /\s(and|&)\s/.test(` ${r} `) || /\s(and|&)\s/.test(` ${(a.recipientName ?? "").toLowerCase()} `);
}

const SHE = /\b(stepmum|stepmom|stepmother|mum|mom|mummy|mommy|mother|maa?|amma|ammi|aai|grandma|grandmother|granny|gran|nani|naniji|dadi|dadiji|ajji|paati|ammamma|nanamma|sister|sis|didi|behen|wife|girlfriend|gf|daughter|aunt|aunty|auntie|niece|mami|mausi|masi|chachi|bua|tai|she)\b/;
const HE = /\b(stepdad|stepfather|dad|daddy|father|papa|pappa|baba|appa|abba|grandpa|grandfather|grandad|nana|nanaji|nanu|dadu|dadaji|ajja|thatha|brother|bro|bhai|bhaiya|husband|boyfriend|bf|son|uncle|nephew|mamaji|chacha|tau|he)\b/;

/** What the relationship words imply, before the creator says otherwise. */
export function guessPronoun(a: WhoAnswers): Pronoun {
  if (isPlural(a)) return "they";
  // "Mamaji (mum's brother)": the bracket names the side, not the person.
  const r = who(a).replace(/\([^)]*\)/g, " ");
  const she = SHE.test(r);
  const he = HE.test(r);
  if (she && !he) return "she";
  if (he && !she) return "he";
  return "they";
}

export function pronounOf(a: WhoAnswers): Pronoun {
  if (isPlural(a)) return "they";
  return a.pronoun || guessPronoun(a);
}

export function pron(a: WhoAnswers) {
  const p = pronounOf(a);
  if (p === "she") return { subj: "she", obj: "her", poss: "her", has: "she's", is: "she's", s: "s" };
  if (p === "he") return { subj: "he", obj: "him", poss: "his", has: "he's", is: "he's", s: "s" };
  return { subj: "they", obj: "them", poss: "their", has: "they've", is: "they're", s: "" };
}

/** A plain description for the writer: "my grandmother (mum's mother, Nani)". */
export function describeWho(a: WhoAnswers): string {
  const role = a.recipientRole.trim();
  const detail = (a.recipientDetail ?? "").trim();
  return detail ? `${role} (${detail})` : role;
}

/** Fixed-date occasions where "which one is it?" makes no sense. */
export const isFestival = (occasion: string) => /valentine|raksha|rakhi|bhai dooj|mother'?s day|father'?s day|parents'? day|friendship day|diwali|eid|christmas|holi|new year|teacher'?s day/i.test(occasion);
