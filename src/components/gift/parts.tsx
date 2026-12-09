"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { GiftContent, Note } from "@/lib/schema";
import { Heart, Ornament, Seal } from "@/components/GiftArt";
import { Section, lines, paras, reduced, useGift, type StoryPhoto } from "./context";

/* ------------------------------------------------------------------ */
/* Photographs                                                          */
/* ------------------------------------------------------------------ */

export function ratioOf(p?: StoryPhoto, fallback = "4 / 5") {
  return p?.width && p?.height ? `${p.width} / ${p.height}` : fallback;
}

/**
 * A video that plays silently, looping, only while it's on screen (so a page of clips never
 * plays them all at once). Tapping opens it with sound in the viewer.
 */
function InlineVideo({ src, poster, focus }: { src: string; poster?: string; focus: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined" || reduced()) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  if (failed && poster) {
    // This browser can't play the format (e.g. an iPhone HEVC clip on some Android phones): show the still.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={poster} alt="" className="g-photo" style={{ objectPosition: focus }} />;
  }
  return (
    <video
      ref={ref}
      src={`${src}#t=0.1`}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      className="g-photo"
      style={{ objectPosition: focus }}
      onError={() => setFailed(true)}
      aria-hidden="true"
    />
  );
}

/**
 * One photograph or video. Honours the creator's focus point so crops keep the subject, opens
 * the viewer on tap, and (with the photo-reveal module) stays covered until the recipient taps it.
 */
export function Photo({
  id,
  className = "",
  aspect,
  eager = false,
  label,
  frame = true,
  style,
}: {
  id: string;
  className?: string;
  aspect?: string;
  eager?: boolean;
  label?: string;
  frame?: boolean;
  style?: CSSProperties;
}) {
  const g = useGift();
  const p = g.photos[id];
  const covered = g.c.modules.photoReveal && g.mode === "recipient";
  const [shown, setShown] = useState(!covered);
  if (!p) return null;
  const caption = g.c.captions[id];
  const focus = g.c.focus[id] ?? "50% 50%";
  const video = p.kind === "video";

  return (
    <button
      type="button"
      onClick={() => (shown ? g.openPhoto(id) : setShown(true))}
      aria-label={shown ? `Open ${video ? "video" : "photo"}${caption ? `: ${caption}` : ""}` : `Tap to reveal this ${video ? "video" : "photo"}`}
      className={`${frame ? "g-frame" : "relative overflow-hidden"} block w-full cursor-zoom-in text-left [-webkit-tap-highlight-color:transparent] ${className}`}
      style={{ aspectRatio: aspect ?? ratioOf(p), ...style }}
    >
      {p.src && video ? (
        <InlineVideo src={p.src} poster={p.poster} focus={focus} />
      ) : p.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.src} alt={caption || ""} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} className="g-photo" style={{ objectPosition: focus }} />
      ) : (
        <span className="block h-full w-full" style={{ background: p.placeholder }} />
      )}
      {video && shown && (
        <span className="g-video-mark" aria-hidden="true">
          <svg viewBox="0 0 16 16" className="ml-0.5 size-3">
            <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
          </svg>
        </span>
      )}
      {covered && (
        <span className="veil" data-gone={shown} aria-hidden={shown}>
          <span className="text-center">
            <Heart className="mx-auto mb-2 w-5 opacity-80" />
            <span className="g-label !text-current">{label ?? "Tap to reveal"}</span>
          </span>
        </span>
      )}
    </button>
  );
}

/** Every photo in the gift, in story order (used by the viewer): each moment's, then the loose ones. */
export function allPhotoIds(c: GiftContent, photos: Record<string, StoryPhoto>) {
  return [...c.chapters.flatMap((ch) => ch.photoIds), ...(c.loose ?? [])].filter((id) => photos[id]);
}

/** Photos that belong to no particular moment. */
export function loosePhotoIds(c: GiftContent, photos: Record<string, StoryPhoto>) {
  return (c.loose ?? []).filter((id) => photos[id]);
}

export function Lightbox({ ids, photos, captions, focusId, onClose }: { ids: string[]; photos: Record<string, StoryPhoto>; captions: Record<string, string>; focusId: string | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const count = ids.length;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (focusId) {
      // Syncing the viewer to the photo that was tapped (an external event), not derived state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIndex(Math.max(0, ids.indexOf(focusId)));
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [focusId, ids]);

  const step = useCallback((d: number) => setIndex((i) => (i + d + count) % count), [count]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    el.addEventListener("close", onClose);
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("close", onClose);
      el.removeEventListener("keydown", onKey);
    };
  }, [step, onClose]);

  const touch = useRef<{ x: number; y: number } | null>(null);
  const currentId = focusId ? ids[index] : null;
  const current = currentId ? photos[currentId] : null;

  return (
    <dialog
      ref={dialog}
      className="g-lightbox"
      aria-label={currentId ? `Photo ${index + 1} of ${count}` : "Photo viewer"}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
    >
      {current && currentId && (
        <div
          className="flex h-full flex-col"
          onPointerDown={(e) => (touch.current = { x: e.clientX, y: e.clientY })}
          onPointerUp={(e) => {
            const t = touch.current;
            touch.current = null;
            if (!t) return;
            const dx = e.clientX - t.x;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - t.y)) step(dx < 0 ? 1 : -1);
          }}
        >
          <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
            <p className="text-sm tracking-wide opacity-70" aria-live="polite">
              {index + 1} of {count}
            </p>
            <button type="button" onClick={() => dialog.current?.close()} className="g-btn min-h-11 px-4 shadow-[0_0_0_1px_rgba(255,255,255,0.3)_inset] hover:bg-white/10" autoFocus>
              Close
            </button>
          </div>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-20"
            onClick={(e) => {
              if (e.target === e.currentTarget) dialog.current?.close();
            }}
          >
            {current.src && current.kind === "video" ? (
              <video key={currentId} src={current.src} poster={current.poster} controls autoPlay playsInline className="photo-in max-h-full max-w-full rounded-[2px] bg-black shadow-2xl" />
            ) : current.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={currentId} src={current.src} alt={captions[currentId] || ""} draggable={false} className="photo-in max-h-full max-w-full select-none rounded-[2px] object-contain shadow-2xl" />
            ) : null}
            {count > 1 && (
              <>
                <ArrowButton dir="prev" onClick={() => step(-1)} />
                <ArrowButton dir="next" onClick={() => step(1)} />
              </>
            )}
          </div>
          <p className="hand px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-2xl text-[var(--g-band-accent)]">{captions[currentId]}</p>
        </div>
      )}
    </dialog>
  );
}

function ArrowButton({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === "prev" ? "Previous photo" : "Next photo"}
      className={`absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/35 backdrop-blur-sm transition hover:bg-black/55 active:scale-95 sm:size-12 ${dir === "prev" ? "left-2 sm:left-5" : "right-2 sm:right-5"}`}
    >
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
        <path d={dir === "prev" ? "M10 3.5L5.5 8l4.5 4.5" : "M6 3.5L10.5 8 6 12.5"} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

const TILTS = [-1.6, 1.2, -0.8, 1.8, -1.2, 0.9];

/**
 * The layout for a set of photographs, chosen by how many there are, so one photo is a
 * centrepiece rather than a lonely column, and two are a pair, not a gap.
 *   1: a single centred piece   2: a staggered pair   3: one large and two beside it
 *   4: a staggered two-by-two   5+: a masonry wall
 */
function CountLayout({ ids, render, max = "max-w-5xl" }: { ids: string[]; render: (id: string, i: number, big: boolean, fill?: boolean) => ReactNode; max?: string }) {
  const n = ids.length;
  if (n === 1) return <div className="g-reveal mx-auto w-full max-w-md sm:max-w-2xl">{render(ids[0], 0, true)}</div>;
  if (n === 2)
    return (
      <div className="mx-auto grid max-w-3xl grid-cols-2 items-start gap-4 sm:gap-10">
        {ids.map((id, i) => (
          <div key={id} className={`g-reveal ${i === 1 ? "mt-10 sm:mt-20" : ""}`} style={{ transitionDelay: `${i * 120}ms` }}>
            {render(id, i, false)}
          </div>
        ))}
      </div>
    );
  if (n === 3)
    return (
      <div className={`mx-auto grid ${max} grid-cols-2 items-start gap-4 sm:grid-cols-[1.4fr_1fr] sm:items-stretch sm:gap-8`}>
        {/* the large one stretches to the height of the two beside it */}
        <div className="g-reveal col-span-2 sm:col-span-1 sm:row-span-2">{render(ids[0], 0, true, true)}</div>
        {ids.slice(1).map((id, k) => (
          <div key={id} className="g-reveal" style={{ transitionDelay: `${(k + 1) * 120}ms` }}>
            {render(id, k + 1, false)}
          </div>
        ))}
      </div>
    );
  if (n === 4)
    return (
      <div className="mx-auto grid max-w-4xl grid-cols-2 items-start gap-4 sm:gap-8">
        {ids.map((id, i) => (
          <div key={id} className={`g-reveal ${i % 2 === 1 ? "mt-8 sm:mt-16" : ""}`} style={{ transitionDelay: `${(i % 2) * 120}ms` }}>
            {render(id, i, false)}
          </div>
        ))}
      </div>
    );
  return (
    <ul className={`mx-auto ${max} columns-2 gap-4 sm:columns-3 sm:gap-8`}>
      {ids.map((id, i) => (
        <li key={id} className="g-reveal mb-6 break-inside-avoid sm:mb-10" style={{ transitionDelay: `${(i % 3) * 90}ms` }}>
          {render(id, i, false)}
        </li>
      ))}
    </ul>
  );
}

/** Photographs that weren't placed elsewhere. Composition depends on the direction and the count. */
export function Gallery({ ids: all, title, numeral }: { ids: string[]; title?: string; numeral?: string }) {
  const g = useGift();
  const ids = all.filter((id) => g.photos[id]?.src || g.photos[id]?.placeholder);
  if (!ids.length) return null;
  const cap = (id: string) => g.c.captions[id];

  if (g.dir === "cinematic") {
    return (
      <Section id="captions" as="section" label="Photographs" className="py-10">
        {title && <SectionHeading numeral={numeral} title={title} />}
        <div className="space-y-2 sm:space-y-3">
          {ids.map((id, i) => (
            <figure key={id} className="g-reveal relative">
              <Photo id={id} aspect={g.photos[id]?.height && g.photos[id]!.height! > (g.photos[id]?.width ?? 0) ? "4 / 5" : "16 / 10"} className="mx-auto !rounded-none sm:max-h-[88svh]" frame={false} eager={i < 1} />
              {cap(id) && (
                <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-6 pb-6 pt-20 text-center font-[family-name:var(--font-serif)] text-[1.35rem] italic text-white/90 sm:text-[1.7rem]">
                  {cap(id)}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      </Section>
    );
  }

  // Clean frames with captions underneath: editorial and minimal number them, dreamy floats them.
  if (g.dir === "editorial" || g.dir === "minimal" || g.dir === "dreamy") {
    const numbered = g.dir !== "dreamy";
    return (
      <Section id="captions" as="section" label="Photographs" className="px-5 py-20 sm:px-10 sm:py-28">
        {title && <SectionHeading numeral={numeral} title={title} align={numbered ? "left" : "center"} />}
        <CountLayout
          ids={ids}
          max="max-w-6xl"
          render={(id, i, big, fill) => (
            <figure className={fill ? "sm:flex sm:h-full sm:flex-col" : ""}>
              <Photo id={id} aspect={big ? undefined : "4 / 5"} eager={i < 2} className={fill ? "sm:min-h-0 sm:flex-1 sm:!aspect-auto" : ""} />
              {cap(id) && (
                <figcaption className={`g-cap mt-3 ${numbered ? "flex gap-3" : "text-center"}`}>
                  {numbered && <span className="tabular-nums text-[var(--g-accent)]">{String(i + 1).padStart(2, "0")}</span>}
                  <span>{cap(id)}</span>
                </figcaption>
              )}
            </figure>
          )}
        />
      </Section>
    );
  }

  // Playful, zine and nostalgic: a pile of prints tossed on the table, each one straightens when touched.
  if ((g.dir === "playful" || g.dir === "zine" || g.dir === "nostalgic") && ids.length >= 3) {
    return (
      <Section id="captions" as="section" label="Photographs" className="overflow-hidden px-4 py-20 sm:px-6 sm:py-28">
        {title && <SectionHeading numeral={numeral} title={title} />}
        <ul className="mx-auto flex max-w-5xl flex-wrap items-start justify-center gap-y-2 px-2 sm:gap-y-0">
          {ids.map((id, i) => (
            <li
              key={id}
              className="g-reveal pile-item -mx-2 w-[52%] sm:-mx-4 sm:w-[30%]"
              style={{ transitionDelay: `${(i % 4) * 80}ms`, marginTop: `${PILE_DROP[i % PILE_DROP.length]}rem`, zIndex: i % 3 === 1 ? 2 : 1, ["--pile-tilt" as string]: `${PILE_TILT[i % PILE_TILT.length]}deg` }}
            >
              <Polaroid id={id} index={i} className="pile-print" />
            </li>
          ))}
        </ul>
      </Section>
    );
  }

  // Classic, and small sets elsewhere: polaroids, pinned at an angle.
  return (
    <Section id="captions" as="section" label="Photographs" className="px-4 py-20 sm:px-6 sm:py-28">
      {title && <SectionHeading numeral={numeral} title={title} />}
      <CountLayout ids={ids} render={(id, i) => <Polaroid id={id} index={i} />} />
    </Section>
  );
}

const PILE_TILT = [-7, 5, -3, 8, -5, 3, -8, 6];
const PILE_DROP = [0, 2.2, 0.6, 1.4, 0, 2.6, 0.8];
const FAN = [
  { rotate: -7, x: "-14%", y: "4%" },
  { rotate: 5, x: "14%", y: "0%" },
  { rotate: -2, x: "0%", y: "10%" },
  { rotate: 9, x: "20%", y: "14%" },
];

/**
 * A moment's own photographs, fanned out like prints in a hand: one is a single print,
 * more overlap at angles. Tapping one brings it to the front.
 */
export function PhotoFan({ ids, index = 0 }: { ids: string[]; index?: number }) {
  const g = useGift();
  const shown = ids.filter((id) => g.photos[id]).slice(0, 4);
  const [front, setFront] = useState<string | null>(null);
  if (!shown.length) return null;
  if (shown.length === 1) return <Polaroid id={shown[0]} index={index} className="mx-auto w-[86%]" />;
  return (
    <div className="relative mx-auto w-[78%] pb-[18%]" style={{ minHeight: "16rem" }}>
      {shown.map((id, k) => {
        const f = FAN[k];
        const top = front ? id === front : k === shown.length - 1;
        return (
          // The photo inside is already a button (it opens the viewer); touching a print also brings it to the front.
          <div
            key={id}
            onPointerDownCapture={() => setFront(id)}
            onFocusCapture={() => setFront(id)}
            className={`fan-print block w-full ${k === 0 ? "relative" : "absolute inset-x-0 top-0"}`}
            style={{ zIndex: top ? 10 : k + 1, transform: `translate(${f.x}, ${f.y}) rotate(calc(${f.rotate}deg * var(--g-tilt, 1)))` }}
          >
            <Polaroid id={id} index={index + k} className="!rotate-0" />
          </div>
        );
      })}
    </div>
  );
}

/** One photograph as a soft wash of colour behind a section: background, never the subject. */
export function PhotoWash({ id, strength = "soft" }: { id?: string; strength?: "soft" | "band" }) {
  const g = useGift();
  const p = id ? g.photos[id] : null;
  const src = p ? (p.kind === "video" ? p.poster : p.src) : null;
  if (!src) return null;
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${strength === "band" ? "-z-10" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className={`h-full w-full scale-110 object-cover ${strength === "band" ? "opacity-25 mix-blend-luminosity blur-[2px]" : "opacity-[0.16] blur-[10px] saturate-[1.2]"}`}
        style={{ objectPosition: (id && g.c.focus[id]) || "50% 50%" }}
      />
      {strength === "soft" && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--g-bg)_15%,transparent_75%)]" />}
    </div>
  );
}

export function Polaroid({ id, index, className = "" }: { id: string; index: number; className?: string }) {
  const g = useGift();
  const p = g.photos[id];
  if (!p) return null;
  return (
    <div className={`polaroid polaroid-frame relative ${className}`} style={{ rotate: `calc(${TILTS[index % TILTS.length]}deg * var(--g-tilt))` }}>
      {index % 3 !== 1 && <span aria-hidden="true" className={`tape -top-2.5 z-10 ${index % 2 ? "right-4 rotate-[6deg]" : "left-1/2 -translate-x-1/2 -rotate-[3deg]"}`} />}
      <div className="relative">
        <Photo id={id} eager={index < 2} className="!rounded-none" />
        {g.dir === "nostalgic" && g.c.chapters.find((ch) => ch.photoIds.includes(id))?.when && (
          <span className="stamp" aria-hidden="true">
            {g.c.chapters.find((ch) => ch.photoIds.includes(id))?.when}
          </span>
        )}
      </div>
      <p className="g-cap min-h-[2.6rem] px-1 py-2.5 text-center !not-italic sm:py-3">{g.c.captions[id] || " "}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Headings                                                            */
/* ------------------------------------------------------------------ */

export function SectionHeading({ numeral, title, id, light = false, align = "center" }: { numeral?: string; title: string; id?: string; light?: boolean; align?: "center" | "left" }) {
  const g = useGift();
  const left = align === "left";
  return (
    <header className={`g-reveal mb-10 sm:mb-14 ${left ? "mx-auto max-w-6xl" : "text-center"}`}>
      {numeral && (
        <p className={`mb-3 g-label ${light ? "!text-[var(--g-band-accent)]" : ""}`} aria-hidden="true">
          {g.dir === "editorial" ? `— ${numeral}` : numeral}
        </p>
      )}
      <h2
        id={id}
        className={`g-heading text-balance ${left ? "max-w-[16ch] text-[2.6rem] sm:text-[4.2rem]" : "mx-auto max-w-[18ch] text-[2.35rem] sm:text-5xl"} ${light ? "!text-[var(--g-band-ink)]" : ""}`}
      >
        {title}
      </h2>
      {g.dir === "classic" && <Ornament className={light ? "text-[var(--g-band-accent)] opacity-70" : "text-[var(--g-accent)] opacity-40"} />}
      {g.dir === "editorial" && !light && <div className="mt-6 h-px w-full bg-[var(--g-ink)] opacity-80" />}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* The letter                                                          */
/* ------------------------------------------------------------------ */

export function Signature({ className = "" }: { className?: string }) {
  const g = useGift();
  const s = g.c.signature?.trim();
  if (!s) return null;
  return <p className={`g-hand inline-block -rotate-3 text-[2.9rem] ${className}`}>{s}</p>;
}

/** The letter as a sheet of paper (Reveal, Scrapbook, Timeline). */
export function LetterCard({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const g = useGift();
  const c = g.c;
  return (
    <Section id="letter" as="section" label="Letter" className={`px-4 py-16 sm:px-6 sm:py-24 ${className}`}>
      <article
        id="letter"
        tabIndex={-1}
        className={`g-reveal g-card paper relative mx-auto ${compact ? "max-w-[33rem]" : "max-w-[37rem]"} px-6 pb-12 pt-12 outline-none sm:px-14 sm:pb-16 sm:pt-16`}
        style={g.dir === "playful" ? { rotate: "-0.6deg" } : undefined}
      >
        {g.dir === "classic" && <div aria-hidden="true" className="pointer-events-none absolute inset-2.5 rounded-[2px] border border-[var(--g-line)] sm:inset-3.5" />}
        {g.format === "scrapbook" && <span aria-hidden="true" className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-2" />}
        {c.greeting && <p className="g-hand text-[2.1rem]">{c.greeting}</p>}
        <div className="g-body mt-7 space-y-6 text-[1.1rem] sm:text-[1.2rem]">
          {paras(c.opening).map((p, i) => (
            <p key={i} className="text-pretty">
              {p}
            </p>
          ))}
        </div>
        {(c.letterClosing || c.signature) && (
          <div className="mt-10">
            {c.letterClosing && <p className="g-body italic text-[var(--g-soft)]">{c.letterClosing}</p>}
            <Signature className="mt-1" />
          </div>
        )}
      </article>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

const NOTE_TILT = [-1.4, 1, -0.6, 1.2];
const NOTE_BG = ["var(--g-paper)", "var(--g-tint-2)", "var(--g-tint)", "var(--g-paper)"];

/** Notes that unfold when tapped. */
export function Notes({ numeral }: { numeral?: string }) {
  const g = useGift();
  const notes = g.c.notes ?? [];
  if (!notes.length) return null;
  return (
    <Section id="notes" as="section" label="Notes" className="px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading numeral={numeral} title={g.c.notesTitle || "A few little notes"} />
      <ul className={`mx-auto grid max-w-5xl gap-8 sm:items-start sm:gap-7 ${notes.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {notes.map((note, i) => (
          <NoteCard key={i} note={note} index={i} />
        ))}
      </ul>
    </Section>
  );
}

function NoteCard({ note, index }: { note: Note; index: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="note g-reveal relative transition-transform duration-500" data-open={open} style={{ transitionDelay: `${index * 90}ms`, rotate: `calc(${NOTE_TILT[index % 4]}deg * var(--g-tilt))` }}>
      <span aria-hidden="true" className={`tape -top-2.5 z-10 ${index % 2 ? "right-8 rotate-[5deg]" : "left-8 -rotate-[4deg]"}`} />
      <div className="g-card relative overflow-hidden" style={{ backgroundColor: NOTE_BG[index % 4] }}>
        <h3>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            onClick={() => setOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-4 px-6 pb-6 pt-8 text-left [-webkit-tap-highlight-color:transparent] active:scale-[0.99] sm:px-7"
          >
            <span className="flex-1">
              <span className="g-heading block text-[1.6rem] leading-tight">{note.title}</span>
              <span className="g-hand mt-1.5 block text-lg text-[var(--g-soft)]" aria-hidden={open}>
                {open ? " " : "tap to open"}
              </span>
            </span>
            <span className="note-fold grid size-9 shrink-0 place-items-center rounded-full border border-[var(--g-line)] text-[var(--g-accent)]" aria-hidden="true">
              <svg viewBox="0 0 16 16" className="size-3.5">
                <path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
        </h3>
        <div id={`${id}-body`} className="note-body" inert={!open}>
          <div>
            <div className="note-inner px-6 pb-8 sm:px-7">
              <div aria-hidden="true" className="mb-5 border-t border-dashed border-[var(--g-line)]" />
              <p className="g-body text-pretty text-[1.08rem]">{note.text}</p>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* The serious part, friends' messages, the hidden message             */
/* ------------------------------------------------------------------ */

export function PromiseBand({ numeral }: { numeral?: string }) {
  const g = useGift();
  const p = g.c.promise ?? { title: "", body: "", closingLine: "" };
  if (!p.title && !p.body) return null;
  return (
    <Section id="promise" as="section" label={p.title || "What I want you to know"} className="relative isolate overflow-hidden bg-[var(--g-band)] px-6 py-24 text-[var(--g-band-ink)] sm:py-32">
      {g.dir !== "minimal" && g.dir !== "editorial" && <PhotoWash id={allPhotoIds(g.c, g.photos).filter((id) => g.photos[id]?.src || g.photos[id]?.poster).at(-1)} strength="band" />}
      {g.dir === "classic" && (
        <svg aria-hidden="true" viewBox="0 0 1440 40" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-6 w-full text-[var(--g-bg)] sm:h-10">
          <path d="M0 0h1440v8C1100 40 340 40 0 8Z" fill="currentColor" />
        </svg>
      )}
      <SectionHeading numeral={numeral} title={p.title || "What I want you to know"} light />
      <div className="g-reveal g-body mx-auto max-w-[34rem] space-y-6 text-[1.12rem] opacity-90 sm:text-[1.22rem]">
        {paras(p.body).map((x, i) => (
          <p key={i} className="text-pretty">
            {x}
          </p>
        ))}
      </div>
      {p.closingLine && (
        <p className="g-reveal g-title mx-auto mt-12 max-w-[22ch] text-balance text-center text-[1.9rem] italic leading-snug !text-[var(--g-band-accent)] sm:text-[2.4rem]">
          {p.closingLine}
        </p>
      )}
    </Section>
  );
}

/** Messages from friends and family. */
export function People() {
  const g = useGift();
  const people = g.c.modules.people.filter((p) => p.text.trim());
  if (!people.length) return null;
  return (
    <Section id="people" as="section" label="Messages from people who love you" className="px-4 py-20 sm:px-6 sm:py-28">
      <SectionHeading title={people.length === 1 ? `And a word from ${people[0].name || "someone"}` : "A few more people wanted to say something"} />
      <ul className={`mx-auto grid max-w-5xl gap-6 ${people.length > 1 ? "sm:grid-cols-2" : "max-w-xl"}`}>
        {people.map((p, i) => (
          <li key={i} className="g-reveal g-card p-6 sm:p-8" style={{ rotate: `calc(${NOTE_TILT[i % 4] * 0.6}deg * var(--g-tilt))`, transitionDelay: `${(i % 2) * 90}ms` }}>
            <p className="g-body text-pretty text-[1.08rem]">{p.text}</p>
            <p className="g-hand mt-4 text-[1.7rem]">{p.name || "Someone who loves you"}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** A message they press and hold to read. */
export function HiddenMessage() {
  const g = useGift();
  const h = g.c.modules.hidden;
  const [open, setOpen] = useState(g.mode === "preview");
  const [progress, setProgress] = useState(0);
  const timer = useRef<number | null>(null);
  const HOLD = 900;
  useEffect(() => () => void (timer.current && cancelAnimationFrame(timer.current)), []);
  if (!h || !h.text.trim()) return null;

  const start = () => {
    if (open) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / HOLD);
      setProgress(p);
      if (p >= 1) {
        setOpen(true);
        navigator.vibrate?.(12);
      } else timer.current = requestAnimationFrame(tick);
    };
    timer.current = requestAnimationFrame(tick);
  };
  const stop = () => {
    if (timer.current) cancelAnimationFrame(timer.current);
    if (!open) setProgress(0);
  };
  const C = 2 * Math.PI * 26;

  return (
    <Section id="hidden" as="section" label="A hidden message" className="px-4 py-16 sm:py-24">
      <div className="g-reveal g-card mx-auto max-w-md px-6 py-10 text-center sm:px-10">
        <p className="g-heading text-[1.7rem]">{h.prompt || "Press and hold"}</p>
        {!open && (
          <button
            type="button"
            className="relative mx-auto mt-6 grid size-24 select-none place-items-center rounded-full [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpen(true);
              }
            }}
            aria-label="Press and hold to read the hidden message"
          >
            <svg viewBox="0 0 60 60" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="30" cy="30" r="26" fill="none" stroke="var(--g-line)" strokeWidth="2" />
              <circle cx="30" cy="30" r="26" fill="none" stroke="var(--g-accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} className="hold-ring" />
            </svg>
            <Heart className="w-7 text-[var(--g-accent)]" />
          </button>
        )}
        <div className="hidden-msg" data-open={open} inert={!open}>
          <div>
            <p className="g-body mt-6 text-pretty text-[1.15rem]">{h.text}</p>
          </div>
        </div>
        {!open && <p className="g-label mt-4">Press and hold</p>}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* The end                                                             */
/* ------------------------------------------------------------------ */

export function Closing({ onReadAgain, children }: { onReadAgain: () => void; children?: ReactNode }) {
  const g = useGift();
  const c = g.c;
  return (
    <Section id="closing" as="section" label="The last note" className="relative flex min-h-[100svh] items-center justify-center px-4 py-24 sm:px-6">
      {g.dir !== "editorial" && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 70% at 50% 45%, color-mix(in oklab, var(--g-tint) 85%, transparent), transparent 70%)" }} />
      )}
      <div className={`g-reveal relative mx-auto max-w-xl ${g.dir === "editorial" ? "text-left" : "text-center"}`}>
        {g.dir !== "editorial" && <Heart className="mx-auto mb-8 w-5 text-[var(--g-accent)]" />}
        <h2 className={`g-title leading-none ${g.dir === "editorial" ? "text-[3.4rem] sm:text-[6rem]" : "text-[2.8rem] italic sm:text-6xl"}`}>{c.closing.heading || `For you, ${g.name}.`}</h2>
        {lines(c.closing.body).map((l, i) => (
          <p key={i} className={`g-body mt-6 max-w-[30ch] text-pretty text-[1.15rem] sm:text-[1.28rem] ${g.dir === "editorial" ? "" : "mx-auto"}`}>
            {l}
          </p>
        ))}
        {g.dir === "classic" && <Ornament className="text-[var(--g-accent)] opacity-40" />}
        {/* Never print the name twice when the sign-off line is just the signature. */}
        {c.closing.signoff && c.closing.signoff.trim().replace(/[,.]$/, "") !== (c.signature ?? "").trim() && <p className="g-body mt-8 italic text-[var(--g-soft)]">{c.closing.signoff}</p>}
        <Signature className="mt-1" />
        <KeepActions onReadAgain={onReadAgain} />
        {children}
      </div>
    </Section>
  );
}

/** A last message that only opens once they've reached the end. */
export function Surprise({ reached }: { reached: boolean }) {
  const g = useGift();
  const s = g.c.modules.surprise;
  const [open, setOpen] = useState(false);
  if (!s || !s.text.trim()) return null;
  const ready = reached || g.mode === "preview";
  return (
    <Section id="surprise" as="section" label="One more thing" className="px-4 pb-24">
      <div className="mx-auto max-w-md text-center">
        {!open ? (
          <button type="button" className="g-btn g-btn-quiet w-full" disabled={!ready} onClick={() => setOpen(true)} aria-describedby="surprise-hint">
            {ready ? "There's one more thing. Open it." : "One more thing (keep reading)"}
          </button>
        ) : (
          <div className="unseal g-card px-6 py-10 sm:px-10">
            <p className="g-label">One more thing</p>
            <p className="g-title mt-5 text-balance text-[1.9rem] leading-snug sm:text-[2.3rem]">{s.text}</p>
          </div>
        )}
        {!open && !ready && (
          <p id="surprise-hint" className="g-cap mt-3">
            It opens when you get to the end.
          </p>
        )}
      </div>
    </Section>
  );
}

/* ---------------- "Keep this": a card they can save ---------------- */

function cssVar(el: HTMLElement, name: string) {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

async function drawKeepsake(host: HTMLElement, c: GiftContent, name: string): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const bg = cssVar(host, "--g-bg") || "#fbf6ee";
  const paper = cssVar(host, "--g-paper") || "#fffcf7";
  const accent = cssVar(host, "--g-accent") || "#6b1d2a";
  const deep = cssVar(host, "--g-deep") || "#4a1320";
  const soft = cssVar(host, "--g-soft") || "#6c5053";
  const display = cssVar(host, "--g-f-display") || "Georgia";
  const hand = cssVar(host, "--font-hand") || "cursive";
  const body = cssVar(host, "--g-f-body") || "Georgia";
  await document.fonts?.ready;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = paper;
  ctx.shadowColor = "rgba(40,12,20,0.18)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillRect(90, 110, W - 180, H - 220);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.2;
  ctx.strokeRect(112, 132, W - 224, H - 264);
  ctx.globalAlpha = 1;

  const wrap = (text: string, font: string, color: string, y: number, maxW: number, lh: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    let row = "";
    for (const w of text.split(/\s+/)) {
      const test = row ? `${row} ${w}` : w;
      if (ctx.measureText(test).width > maxW && row) {
        ctx.fillText(row, W / 2, y);
        row = w;
        y += lh;
      } else row = test;
    }
    if (row) ctx.fillText(row, W / 2, y);
    return y + lh;
  };

  let y = 340;
  y = wrap(c.closing.heading || `For you, ${name}.`, `italic 500 96px ${display}`, deep, y, W - 300, 104);
  const line = c.promise?.closingLine || lines(c.closing.body)[0] || c.subtitle;
  if (line) y = wrap(line, `400 40px ${body}`, soft, y + 40, W - 320, 58);
  ctx.save();
  ctx.translate(W / 2, y + 40);
  ctx.scale(2.2, 2.2);
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.8;
  ctx.fill(new Path2D("M0 9.6c-.2 0-.3 0-.4-.1-2.4-2-4.6-3.9-4.6-6.2 0-1.5 1.1-2.7 2.5-2.7 1 0 1.8.5 2.5 1.4.7-.9 1.5-1.4 2.5-1.4 1.4 0 2.5 1.2 2.5 2.7 0 2.3-2.2 4.2-4.6 6.2-.1.1-.2.1-.4.1Z"));
  ctx.restore();
  if (c.signature) {
    ctx.save();
    ctx.translate(W / 2, H - 270);
    ctx.rotate(-0.05);
    ctx.font = `600 104px ${hand}`;
    ctx.fillStyle = accent;
    ctx.textAlign = "center";
    ctx.fillText(c.signature, 0, 0);
    ctx.restore();
  }
  return canvas;
}

function KeepActions({ onReadAgain }: { onReadAgain: () => void }) {
  const g = useGift();
  const host = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = `for-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "you"}.png`;

  async function keep() {
    if (busy || !host.current) return;
    setBusy(true);
    try {
      const canvas = await drawKeepsake(host.current, g.c, g.name);
      setPreview(canvas.toDataURL("image/png"));
      dialog.current?.showModal();
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!preview) return;
    const a = document.createElement("a");
    a.href = preview;
    a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <div ref={host}>
      <div className={`mt-12 flex flex-col gap-4 ${g.dir === "editorial" ? "items-start" : "items-center"}`}>
        <button type="button" onClick={keep} className="g-btn g-btn-primary" aria-busy={busy}>
          Keep a card of this
        </button>
        <button type="button" onClick={onReadAgain} className="g-label underline decoration-[var(--g-line)] underline-offset-4 hover:decoration-current">
          Read it again from the start
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="keep-title"
        className="m-auto w-[min(92vw,26rem)] rounded-md border-0 bg-[var(--g-bg)] p-0 text-[var(--g-ink)] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="p-5 sm:p-6">
          <h2 id="keep-title" className="g-heading text-center text-2xl">
            A little card for you
          </h2>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} width={1080} height={1350} alt={g.c.closing.heading} className="mx-auto mt-4 block h-auto max-h-[58svh] w-auto max-w-full rounded-[2px] shadow-lg" />
          )}
          <p className="mt-4 text-center text-sm leading-relaxed text-[var(--g-soft)]">Save it, or press and hold the picture to keep it on your phone.</p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row-reverse">
            <button type="button" className="g-btn g-btn-primary flex-1" onClick={save}>
              Save the card
            </button>
            <button type="button" className="g-btn g-btn-quiet flex-1" onClick={() => dialog.current?.close()} autoFocus>
              Close
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Covers                                                              */
/* ------------------------------------------------------------------ */

/** The envelope. Used by the Reveal format and by the envelope module on other formats. */
export function Envelope({ open }: { open: boolean }) {
  const g = useGift();
  return (
    <div className="envelope" data-open={open}>
      <div className="env-back" />
      <div className="env-letter paper">
        <span className="g-title text-[2rem] italic !text-[var(--g-accent)] opacity-80">{g.name}</span>
      </div>
      <div className="env-front">
        <svg viewBox="0 0 150 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d="M0 100 L75 50 L150 100" fill="none" stroke="var(--g-deep)" strokeOpacity=".2" strokeWidth=".5" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="env-flap" />
      <Seal letter={g.name.charAt(0).toUpperCase()} className="env-seal" />
      {g.c.addressedTo && <p className="env-address font-[family-name:var(--font-hand)] text-[1.55rem] sm:text-[1.8rem]">{g.c.addressedTo}</p>}
    </div>
  );
}

/** Cinematic covers sit on the first photograph. */
export function CoverBackdrop() {
  const g = useGift();
  const first = allPhotoIds(g.c, g.photos).find((id) => g.photos[id]?.kind !== "video" || g.photos[id]?.poster);
  const p = first ? g.photos[first] : null;
  if (!p?.src || !first) return null;
  if (g.dir === "dreamy" || g.dir === "nostalgic" || g.dir === "playful" || g.dir === "classic") return <PhotoWash id={first} />;
  if (g.dir !== "cinematic") return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.kind === "video" ? p.poster : p.src} alt="" className="g-photo h-full w-full scale-105 object-cover opacity-55 [animation:g-fade_2.4s_ease_both]" style={{ objectPosition: (first && g.c.focus[first]) || "50% 50%" }} />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(0_0_0/.35),transparent_35%,rgb(0_0_0/.75))]" />
    </div>
  );
}

export function OpenButton({ open, onOpen, label }: { open: boolean; onOpen: () => void; label: string }) {
  const g = useGift();
  if (g.mode !== "recipient") return <div className="h-[3.25rem]" />;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={open}
      aria-controls="gift-story"
      className={`g-btn g-btn-primary min-w-44 transition-opacity ${open ? "pointer-events-none opacity-0" : ""}`}
      tabIndex={open ? -1 : 0}
    >
      {label}
    </button>
  );
}

export { reduced };
