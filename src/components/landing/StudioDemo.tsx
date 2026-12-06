"use client";

import { useState } from "react";

/**
 * A small, honest demonstration of the studio: these rewrites are pre-written for this
 * example (labelled as such). In the real studio they're written live from your words.
 */
const VERSIONS: Record<string, { label: string; text: string }> = {
  original: {
    label: "As written",
    text: "When you joined, you asked why our standup took forty minutes. Nobody had an answer. By your second month it took twelve, and nobody could remember how it used to be.",
  },
  me: {
    label: "More like me",
    text: "You asked why standup took forty minutes. None of us knew. Two months later it took twelve. Honestly, we've forgotten the old way.",
  },
  funny: {
    label: "Funnier",
    text: "You asked why standup took forty minutes. We had no answer, mostly because we were still in standup. By month two it took twelve, and three of us got our afternoons back.",
  },
  short: {
    label: "Shorter",
    text: "You asked one question and our standup went from forty minutes to twelve.",
  },
};

export default function StudioDemo() {
  const [v, setV] = useState("original");
  const [kept, setKept] = useState(false);
  const [n, setN] = useState(0);
  const text = VERSIONS[v].text;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
      <div className="relative rounded-[3px] bg-[#fbfaf7] px-7 py-9 shadow-[0_30px_60px_-34px_rgb(44_22_32/.4)] sm:px-12 sm:py-12">
        <p className="hand text-[2.2rem] text-accent">Anika,</p>
        <p key={n} className="develop mt-5 font-[family-name:var(--font-letter)] text-[1.18rem] leading-[1.75] text-ink sm:text-[1.3rem]">
          {text}
        </p>
        <p className="mt-6 font-[family-name:var(--font-letter)] text-[1.18rem] leading-[1.75] text-ink-soft sm:text-[1.3rem]">
          You also brought the good biscuits. We are not sure the team survives that part.
        </p>
        <span className={`absolute right-4 top-4 rounded-full px-2.5 py-1 text-[0.72rem] font-semibold transition ${kept ? "bg-ink text-paper" : "border border-ink/15 text-muted"}`}>
          {kept ? "Kept ✓" : "Selected"}
        </span>
      </div>

      <div className="flex flex-col justify-center">
        <p className="kicker text-muted">Ask for a change</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["me", "funny", "short"] as const).map((k) => (
            <button
              key={k}
              type="button"
              disabled={kept}
              onClick={() => {
                setV(k);
                setN((x) => x + 1);
              }}
              aria-pressed={v === k}
              className="chip disabled:opacity-40"
            >
              {VERSIONS[k].label}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            onClick={() => {
              setV("original");
              setN((x) => x + 1);
            }}
            disabled={v === "original" || kept}
          >
            Undo
          </button>
        </div>
        <label className="mt-6 flex items-center gap-3 text-[0.98rem]">
          <input type="checkbox" role="switch" className="h-5 w-5 accent-[var(--accent)]" checked={kept} onChange={(e) => setKept(e.target.checked)} />
          <span>
            Keep this paragraph exactly as it is
            <span className="block text-sm text-muted">Changes to the whole gift will leave it alone.</span>
          </span>
        </label>
        <p className="mt-6 text-xs text-muted">Pre-written for this example. In the studio, changes are written from your own answers.</p>
      </div>
    </div>
  );
}
