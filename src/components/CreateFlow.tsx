"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Wordmark from "@/components/Wordmark";
import YourGifts from "@/components/YourGifts";
import PhotoUploader from "@/components/PhotoUploader";
import { aiChange, api, ApiError, rememberGift, tokenFor } from "@/lib/client";
import { emptyAnswers, TONES, type Answers, type StudioGift } from "@/lib/schema";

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
const role = (a: Answers) => `${a.recipientRole} ${a.relationship}`.toLowerCase();
const isParent = (a: Answers) => /\b(mum|mom|dad|parent|grand)/.test(role(a));
const isPartner = (a: Answers) => /partner|girlfriend|boyfriend|wife|husband|fianc/.test(role(a));
const personal = (a: Answers) => a.mode === "personal";

function milestoneAsk(a: Answers): { ask: string; hint: string; placeholder: string } {
  const o = occ(a);
  if (/birthday/.test(o)) return { ask: `Which birthday is it?`, hint: "Only if it's one worth mentioning.", placeholder: "Her 30th" };
  if (/anniversar/.test(o))
    return { ask: isParent(a) ? "How many years?" : "How long have you been together?", hint: "We'll only use the number you give.", placeholder: isParent(a) ? "Thirty years" : "Four years in March" };
  if (/farewell|leaving|goodbye/.test(o)) return { ask: `Where is ${them(a)} off to?`, hint: "A new job, a new city, a new chapter.", placeholder: "A new job in Berlin" };
  if (/propos/.test(o)) return { ask: "How will they open it?", hint: "This stays between us. It helps the ending land.", placeholder: "On the roof, I'll be right behind her" };
  if (/thank/.test(o)) return { ask: "What are you thanking them for?", hint: "The big thing, or the small one.", placeholder: "Getting me through final year" };
  return { ask: "What made you want to make this now?", hint: "There's usually a reason.", placeholder: "She's had a hard month" };
}

function memoryHint(a: Answers): string {
  if (isParent(a)) return "Small and specific: something they did that you only understood later, a kitchen, a car journey, a phrase they always say.";
  if (isPartner(a)) return "Small and specific: the date that went wrong, the thing they do when they think nobody's looking, the moment you knew.";
  if (/colleague|boss|team|mentor/.test(role(a))) return "Small and specific: a meeting they saved, a habit everyone noticed, the day you realised they were good.";
  return "Small and specific: the night you still bring up, the trip that went wrong, something ordinary you think about.";
}

const STEPS: Step[] = [
  {
    id: "role",
    kind: "choice",
    key: "recipientRole",
    options: () => ["My partner", "My best friend", "My mum", "My dad", "My sibling", "A friend", "A colleague"],
    ask: () => "Who are we making this for?",
    hint: () => "Tap one, or say it your way.",
    placeholder: () => "My grandmother",
    autoNext: true,
  },
  { id: "name", kind: "line", key: "recipientName", ask: () => "What do you call them?", hint: () => "Their name, or the nickname only you use.", placeholder: () => "Riya", max: 60 },
  {
    id: "occasion",
    kind: "choice",
    key: "occasion",
    options: (a) => (isPartner(a) ? ["Birthday", "Anniversary", "Proposal", "Just because"] : isParent(a) ? ["Birthday", "Anniversary", "Thank you", "Just because"] : ["Birthday", "Farewell", "Friendship", "Thank you", "Just because"]),
    ask: (a) => `What's the occasion for ${them(a)}?`,
    hint: () => "Or describe it in your own words.",
    placeholder: () => "Her first marathon",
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
    when: (a) => a.occasion.trim().length > 0,
  },
  { id: "mode", kind: "mode", ask: (a) => `How much do you want to tell me about ${them(a)}?`, hint: () => "Both make a complete gift. You can add more later." },
  {
    id: "relationship",
    kind: "line",
    key: "relationship",
    ask: (a) => `How did you and ${them(a)} end up in each other's lives?`,
    hint: () => "A line is enough.",
    placeholder: () => "Roommates in first year, never really moved out",
    optional: true,
    max: 160,
    when: personal,
  },
  {
    id: "describe",
    kind: "line",
    key: "describe",
    ask: (a) => `If I were about to meet ${them(a)}, how would you describe them?`,
    hint: () => "Not their CV. Three words, or a sentence.",
    placeholder: () => "Loud, kind, always late",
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
    ask: () => "Anything only the two of you would get?",
    hint: () => "An inside joke, a nickname, a phrase. It might end up hidden somewhere for them to find.",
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
    placeholder: (a) => (isParent(a) ? "I never say thank you properly, so…" : "I never say this enough, so…"),
    optional: true,
    max: 1500,
  },
  {
    id: "feeling",
    kind: "long",
    key: "feeling",
    ask: (a) => `How do you want ${them(a)} to feel when they've read it?`,
    hint: () => "Seen, laughed at, missed, proud.",
    placeholder: () => "Like the main character, for once",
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
    when: (a) => personal(a) && /birthday|anniversar/.test(occ(a)),
  },
  { id: "from", kind: "line", key: "fromName", ask: () => "Last one. How should it be signed?", hint: () => "Your name, or what they call you.", placeholder: () => "Kabir", optional: true, max: 60 },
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
        setAnswers({ ...emptyAnswers, recipientRole: who });
        setStepId("name");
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
    latest.current = { ...latest.current, [k]: v };
    setAnswers((a) => ({ ...a, [k]: v }));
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

  async function toPhotos() {
    setError(null);
    setSaving(true);
    try {
      if (giftId && token) {
        setGift(await api(`/api/gifts/${giftId}`, token, { method: "PATCH", body: JSON.stringify({ answers }) }));
      } else {
        const res = await fetch("/api/gifts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers }) });
        const data = (await res.json().catch(() => ({}))) as { id?: string; editToken?: string; error?: string };
        if (!res.ok || !data.id || !data.editToken) throw new Error(data.error || "We couldn't start your gift. Please try again.");
        rememberGift({ id: data.id, editToken: data.editToken, recipientName: answers.recipientName, createdAt: new Date().toISOString() });
        setGiftId(data.id);
      }
      setStage("photos");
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
      <div className="mx-auto mt-4 w-full max-w-5xl px-5 sm:px-10" aria-hidden="true">
        <div className="h-[3px] overflow-hidden rounded-full bg-line/70">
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
        {restored !== "no" && stage === "ask" && <Question key={step.id} step={step} answers={answers} set={set} onNext={next} />}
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
              Drop in as many as you like. A few words about each one helps us place it beside the right moment. No photos is fine too.
            </p>
            <div className="mt-10">{gift && token ? <PhotoUploader gift={gift} token={token} onChange={setGift} /> : <p className="text-muted">Saving your answers first…</p>}</div>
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
              <button type="button" className="btn btn-ink" onClick={() => setStage("create")} disabled={!gift}>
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

function Question({ step, answers, set, onNext }: { step: Step; answers: Answers; set: <K extends keyof Answers>(k: K, v: Answers[K]) => void; onNext: (force?: boolean) => void }) {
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
              Someone else? Say it your way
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

        {step.kind === "memories" && <Memories answers={answers} set={set} firstRef={first} />}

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

function Memories({ answers, set, firstRef }: { answers: Answers; set: <K extends keyof Answers>(k: K, v: Answers[K]) => void; firstRef: React.RefObject<(HTMLInputElement & HTMLTextAreaElement) | null> }) {
  const min = answers.mode === "personal" ? 3 : 1;
  const filled = answers.memories.filter((m) => m.trim()).length;
  const length = Math.min(5, Math.max(min, answers.memories.length));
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
          </div>
        </div>
      ))}
      {list.length < 5 && (
        <button type="button" className="btn btn-quiet pl-10 text-sm" onClick={() => set("memories", [...list, ""])}>
          + Another moment
        </button>
      )}
      {filled === 0 && <p className="pl-10 text-sm text-muted">No moments is fine: the writing stays honest and general rather than inventing any.</p>}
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
