"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CustomColours, Direction, Palette, TypeMood } from "@/lib/schema";
import { themeClass, themeStyle } from "@/lib/design";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function RevealGate({ revealAt, name, occasionLine, palette, type, direction = "classic", custom = null }: { revealAt: string; name: string; occasionLine: string; palette: Palette; type: TypeMood; direction?: Direction; custom?: CustomColours | null }) {
  const router = useRouter();
  const target = new Date(revealAt).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= target) {
        window.clearInterval(t);
        window.setTimeout(() => router.refresh(), 600);
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [target, router]);

  const left = now === null ? null : parts(target - now);
  // Formatted only in the browser, so it uses the recipient's own time zone and matches hydration.
  const when =
    now === null ? null : new Date(revealAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

  return (
    <div style={themeStyle({ palette, type, custom })} className={`gift grain ${themeClass({ palette, type, custom })} type-${type} dir-${direction} flex min-h-svh flex-col items-center justify-center px-6 text-center`}>
      <h1 className="g-title text-[clamp(3rem,13vw,7.5rem)]">Not yet, {name}.</h1>
      <p className="g-kicker mt-5">{occasionLine}</p>
      <p className="letter fade mt-6 max-w-sm italic" style={{ color: "var(--g-soft)", animationDelay: "0.5s" }}>
        Something is waiting for you.{when && ` It opens on ${when}.`}
      </p>
      <div className="fade mt-12 flex gap-6 tabular-nums sm:gap-10" style={{ animationDelay: "0.8s" }} aria-live="off">
        {(["d", "h", "m", "s"] as const).map((k) => (
          <div key={k} className="min-w-[3.2rem]">
            <p className="g-heading text-[clamp(2.4rem,9vw,4.4rem)]">{left ? String(left[k]).padStart(2, "0") : "··"}</p>
            <p className="g-kicker mt-1">{{ d: "days", h: "hours", m: "minutes", s: "seconds" }[k]}</p>
          </div>
        ))}
      </div>
      <p className="g-cap mt-14">Keep this link. It will open by itself when it&apos;s time.</p>
    </div>
  );
}

export function PasscodeGate({ slug, name, palette, type, direction = "classic", custom = null }: { slug: string; name: string; palette: Palette; type: TypeMood; direction?: Direction; custom?: CustomColours | null }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/g/${slug}/unlock`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passcode: code }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(d.error || "That didn't work.");
        setBusy(false);
        return;
      }
      router.refresh();
    } catch {
      setErr("Couldn't connect. Try again.");
      setBusy(false);
    }
  }

  return (
    <div style={themeStyle({ palette, type, custom })} className={`gift grain ${themeClass({ palette, type, custom })} type-${type} dir-${direction} flex min-h-svh flex-col items-center justify-center px-6 text-center`}>
      <h1 className="g-title text-[clamp(2.8rem,11vw,6rem)]">Just between us.</h1>
      <p className="g-kicker mt-5">For {name}</p>
      <p className="letter fade mt-6 max-w-sm italic" style={{ color: "var(--g-soft)", animationDelay: "0.4s" }}>
        Whoever made this asked for a passcode. They&apos;ll have told you, or you&apos;ll know. Capitals don&apos;t matter.
      </p>
      <form onSubmit={submit} className="fade mt-10 flex w-full max-w-xs flex-col items-center gap-4" style={{ animationDelay: "0.7s" }}>
        <input
          className="w-full border-0 border-b bg-transparent py-2 text-center text-[1.4rem] outline-none"
          style={{ borderColor: "var(--g-ink)", color: "var(--g-ink)", fontFamily: "var(--font-letter)" }}
          type="password"
          autoComplete="off"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Passcode"
          aria-label="Passcode"
          autoFocus
        />
        <button type="submit" className="btn" style={{ background: "var(--g-ink)", color: "var(--g-bg)" }} disabled={busy}>
          {busy ? "Opening…" : "Open"}
        </button>
        {err && (
          <p className="text-sm" style={{ color: "var(--g-accent)" }} role="alert">
            {err}
          </p>
        )}
      </form>
    </div>
  );
}
