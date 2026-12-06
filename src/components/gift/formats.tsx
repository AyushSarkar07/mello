"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, MomentArt } from "@/components/GiftArt";
import { Section, ROMAN, WORDS, paras, useGift } from "./context";
import {
  CoverBackdrop,
  Envelope,
  Gallery,
  HiddenMessage,
  LetterCard,
  Notes,
  OpenButton,
  People,
  Photo,
  Polaroid,
  PromiseBand,
  Signature,
  SectionHeading,
  allPhotoIds,
} from "./parts";

/* ------------------------------------------------------------------ */
/* Covers                                                              */
/* ------------------------------------------------------------------ */

type CoverProps = { open: boolean; onOpen: () => void; occasionLine?: string };

export function EnvelopeCover({ open, onOpen, occasionLine }: CoverProps) {
  const g = useGift();
  return (
    <Section id="cover" as="section" label="Cover" className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-4 pb-12 pt-10 sm:px-6">
      <CoverBackdrop />
      <p className="fade-up relative mb-auto pb-6 g-title text-[1.9rem] italic !text-[var(--g-accent)] sm:text-[2.2rem]">{g.name}</p>
      <div className="relative mb-9 mt-[14%] sm:mt-20">
        <Envelope open={open && g.mode === "recipient"} />
      </div>
      <div className="fade-up relative max-w-md text-center [animation-delay:80ms]">
        {occasionLine && <p className="g-cap mb-3 !text-[1rem]">{occasionLine}</p>}
        <h1 className="g-title text-balance text-[2.2rem] sm:text-[2.9rem]">{g.c.title}</h1>
        {g.c.subtitle && <p className="g-body mx-auto mt-4 max-w-[32ch] text-pretty text-[1.02rem] text-[var(--g-soft)]">{g.c.subtitle}</p>}
        <div className="mt-8 h-[3.25rem]">
          <OpenButton open={open} onOpen={onOpen} label="Open it" />
        </div>
      </div>
      <div className="mt-auto" />
    </Section>
  );
}

/** The Letter: type-led, like the first page of a book. */
function LetterCover({ open, onOpen, occasionLine }: CoverProps) {
  const g = useGift();
  const editorial = g.dir === "editorial";
  return (
    <Section id="cover" as="section" label="Cover" className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-5 pb-10 pt-8 sm:px-12 sm:pb-14 sm:pt-12">
      <CoverBackdrop />
      <div className="fade-up relative flex items-baseline justify-between gap-4">
        <p className="g-label">{occasionLine}</p>
        <p className="g-label hidden sm:block">A letter</p>
      </div>
      <div className="relative">
        <p className="fade-up g-hand text-[2.2rem] sm:text-[2.8rem]">{g.c.addressedTo || `For ${g.name}`}</p>
        <h1
          className={`fade-up g-title mt-4 text-balance [animation-delay:120ms] ${editorial ? "max-w-[14ch] text-[3.3rem] sm:text-[clamp(4.5rem,9vw,8.5rem)]" : "max-w-[18ch] text-[2.8rem] sm:text-[4.6rem]"}`}
        >
          {g.c.title}
        </h1>
        {g.c.subtitle && <p className="fade-up g-body mt-6 max-w-[38ch] text-pretty text-[1.1rem] text-[var(--g-soft)] [animation-delay:100ms] sm:text-[1.25rem]">{g.c.subtitle}</p>}
      </div>
      <div className="fade-up relative flex items-end justify-between gap-6 [animation-delay:160ms]">
        <OpenButton open={open} onOpen={onOpen} label="Begin reading" />
        {editorial && <div className="hidden h-px flex-1 translate-y-[-1.6rem] bg-[var(--g-ink)] sm:block" />}
      </div>
    </Section>
  );
}

/** The Scrapbook: a collage of their photographs with the title as a label. */
function ScrapbookCover({ open, onOpen, occasionLine }: CoverProps) {
  const g = useGift();
  const ids = allPhotoIds(g.c, g.photos).slice(0, 4);
  const spots = [
    "left-[2%] top-[4%] w-[52%] -rotate-[5deg] sm:left-[6%] sm:w-[34%]",
    "right-[2%] top-[14%] w-[46%] rotate-[4deg] sm:right-[8%] sm:top-[6%] sm:w-[30%]",
    "hidden sm:block left-[14%] bottom-[4%] w-[26%] rotate-[3deg]",
    "hidden sm:block right-[16%] bottom-[6%] w-[28%] -rotate-[4deg]",
  ];
  return (
    <Section id="cover" as="section" label="Cover" className="relative flex min-h-[100svh] flex-col items-center justify-end overflow-hidden px-4 pb-14 pt-12 sm:justify-center sm:py-12">
      <CoverBackdrop />
      {g.dir !== "cinematic" && (
        <div aria-hidden="true" className="absolute inset-0">
          {ids.map((id, i) => (
            <div key={id} className={`fade-up absolute ${spots[i]}`} style={{ animationDelay: `${i * 60}ms` }}>
              <Polaroid id={id} index={i} className="pointer-events-none" />
            </div>
          ))}
        </div>
      )}
      <div className="fade-up relative z-10 max-w-md text-center [animation-delay:120ms]">
        <div className="g-card paper relative px-7 py-8 sm:px-10" style={{ rotate: "calc(-1.5deg * var(--g-tilt))" }}>
          <span aria-hidden="true" className="tape -top-3 left-1/2 -translate-x-1/2 rotate-2" />
          {occasionLine && <p className="g-label">{occasionLine}</p>}
          <h1 className="g-title mt-3 text-balance text-[2.3rem] sm:text-[3rem]">{g.c.title}</h1>
          {g.c.subtitle && <p className="g-body mx-auto mt-3 max-w-[30ch] text-pretty text-[1rem] text-[var(--g-soft)]">{g.c.subtitle}</p>}
        </div>
        <div className="mt-8 h-[3.25rem]">
          <OpenButton open={open} onOpen={onOpen} label="Open the scrapbook" />
        </div>
      </div>
    </Section>
  );
}

/** The Timeline: their name and the shape of the story ahead. */
function TimelineCover({ open, onOpen, occasionLine }: CoverProps) {
  const g = useGift();
  const marks = g.c.chapters.map((ch, i) => ch.when || ROMAN[i]);
  return (
    <Section id="cover" as="section" label="Cover" className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden px-5 py-14 sm:px-12">
      <CoverBackdrop />
      <div className="relative mx-auto w-full max-w-5xl">
        {occasionLine && <p className="fade-up g-label">{occasionLine}</p>}
        <h1 className="fade-up g-title mt-5 max-w-[16ch] text-balance text-[2.9rem] [animation-delay:120ms] sm:text-[clamp(3.6rem,7vw,6.4rem)]">{g.c.title}</h1>
        {g.c.subtitle && <p className="fade-up g-body mt-6 max-w-[40ch] text-pretty text-[1.1rem] text-[var(--g-soft)] [animation-delay:100ms]">{g.c.subtitle}</p>}
        <ol className="fade-up relative mt-14 flex items-start justify-between gap-2 [animation-delay:120ms]" aria-label={`${marks.length} chapters`}>
          <span aria-hidden="true" className="absolute left-0 right-0 top-[7px] h-px bg-[var(--g-line)]" />
          {marks.map((m, i) => (
            <li key={i} className="relative flex min-w-0 flex-col items-center gap-3 first:items-start last:items-end">
              <span className="size-[15px] rounded-full border-2 border-[var(--g-accent)] bg-[var(--g-bg)]" />
              <span className="g-label max-w-[9ch] truncate !normal-case">{m}</span>
            </li>
          ))}
        </ol>
        <div className="fade-up mt-12 [animation-delay:160ms]">
          <OpenButton open={open} onOpen={onOpen} label="Start at the beginning" />
        </div>
      </div>
    </Section>
  );
}

export function FormatCover(props: CoverProps) {
  const g = useGift();
  switch (g.format) {
    case "letter":
      return <LetterCover {...props} />;
    case "scrapbook":
      return <ScrapbookCover {...props} />;
    case "timeline":
      return <TimelineCover {...props} />;
    default:
      return <EnvelopeCover {...props} />;
  }
}

/* ------------------------------------------------------------------ */
/* Bodies                                                              */
/* ------------------------------------------------------------------ */

/** Reveal: the letter, illustrated moments, notes, photographs, the serious part. */
export function RevealBody() {
  const g = useGift();
  const c = g.c;
  let n = 0;
  const num = () => ROMAN[n++];
  return (
    <>
      <LetterCard />
      <Section id="story" as="section" label="Moments" className="relative px-4 py-20 sm:px-6 sm:py-28">
        <SectionHeading numeral={num()} title={c.storyTitle || "A few of our moments"} />
        <ol className={`relative mx-auto grid max-w-5xl gap-14 sm:gap-8 ${c.chapters.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <span aria-hidden="true" className="absolute bottom-24 left-[2.75rem] top-11 border-l border-dashed border-[var(--g-line)] sm:bottom-auto sm:left-[16.66%] sm:right-[16.66%] sm:top-[3.25rem] sm:border-l-0 sm:border-t" />
          {c.chapters.map((ch, i) => (
            <Section
              key={ch.id}
              id={`chapter:${ch.id}`}
              as="li"
              className="g-reveal relative grid grid-cols-[5.5rem_1fr] items-start gap-5 sm:grid-cols-1 sm:justify-items-center sm:gap-6 sm:text-center"
            >
              <div className="relative grid size-[5.5rem] place-items-center rounded-full bg-[var(--g-tint)] p-4 text-[var(--g-accent)] shadow-[0_0_0_6px_var(--g-bg),0_0_0_7px_var(--g-line)] sm:size-[6.5rem] sm:p-5">
                <MomentArt kind={ch.illustration ?? "heart"} />
              </div>
              <div className="pt-2 sm:pt-0">
                <p className="g-hand text-xl text-[var(--g-soft)]">{ch.when || WORDS[i] || i + 1}</p>
                <h3 className="g-heading mt-1.5 text-[1.7rem]">{ch.heading}</h3>
                <div className="g-body mt-2 max-w-[30ch] space-y-3 text-pretty text-[1rem] text-[var(--g-soft)] sm:mx-auto">
                  {paras(ch.body).map((p, k) => (
                    <p key={k}>{p}</p>
                  ))}
                </div>
              </div>
            </Section>
          ))}
        </ol>
      </Section>
      <Notes numeral={c.notes.length ? num() : undefined} />
      <Gallery ids={allPhotoIds(c, g.photos)} title={c.photosTitle || "Us"} numeral={num()} />
      <HiddenMessage />
      <PromiseBand numeral={num()} />
      <People />
    </>
  );
}

/** The Letter: the letter is the body, photographs sit between its paragraphs. */
export function LetterBody() {
  const g = useGift();
  const c = g.c;
  const editorial = g.dir === "editorial";
  const photoIds = allPhotoIds(c, g.photos);
  const ps = paras(c.opening);
  // One photograph after the first paragraph, then one after every second paragraph.
  const slots = new Map<number, string[]>();
  let next = 0;
  for (let i = 0; i < ps.length && next < photoIds.length; i++) {
    if (i === 0 || i % 2 === 1) {
      const take = i === 0 ? 1 : Math.min(2, photoIds.length - next);
      slots.set(i, photoIds.slice(next, next + take));
      next += take;
    }
  }
  const rest = photoIds.slice(next);

  return (
    <>
      <Section id="letter" as="section" label="Letter" className="px-5 pb-10 pt-20 sm:px-10 sm:pt-28">
        <article id="letter" tabIndex={-1} className="mx-auto max-w-[40rem] outline-none">
          {c.greeting && <p className="g-reveal g-hand text-[2.4rem]">{c.greeting}</p>}
          <div className="g-body mt-8 text-[1.15rem] sm:text-[1.28rem]">
            {ps.map((p, i) => (
              <div key={i}>
                <p className={`g-reveal text-pretty ${i === 0 && editorial ? "first-letter:float-left first-letter:mr-2 first-letter:font-[family-name:var(--font-serif)] first-letter:text-[4.6em] first-letter:leading-[0.8] first-letter:text-[var(--g-accent)]" : ""} ${i ? "mt-7" : ""}`}>
                  {p}
                </p>
                {slots.get(i) && (
                  <figure className={`g-reveal my-12 ${slots.get(i)!.length > 1 ? "grid grid-cols-2 gap-3 sm:-mx-16 sm:gap-5" : "sm:-mx-24"}`}>
                    {slots.get(i)!.map((id) => (
                      <div key={id}>
                        <Photo id={id} aspect={slots.get(i)!.length > 1 ? "4 / 5" : undefined} />
                        {c.captions[id] && <figcaption className="g-cap mt-2.5">{c.captions[id]}</figcaption>}
                      </div>
                    ))}
                  </figure>
                )}
              </div>
            ))}
          </div>
          {(c.letterClosing || c.signature) && (
            <div className="g-reveal mt-12">
              {c.letterClosing && <p className="g-body italic text-[var(--g-soft)]">{c.letterClosing}</p>}
              <Signature className="mt-1" />
            </div>
          )}
        </article>
      </Section>

      <Section id="story" as="section" label="Moments" className="px-5 py-20 sm:px-10">
        <div className="mx-auto max-w-[40rem]">
          <p className="g-reveal g-label">{c.storyTitle || "Things I remember"}</p>
          <ol className="mt-6 divide-y divide-[var(--g-line)] border-y border-[var(--g-line)]">
            {c.chapters.map((ch, i) => (
              <Section key={ch.id} id={`chapter:${ch.id}`} as="li" className="g-reveal grid gap-1 py-7 sm:grid-cols-[7rem_1fr] sm:gap-6">
                <p className="g-label pt-1.5">{ch.when || `No. ${i + 1}`}</p>
                <div>
                  <h3 className="g-heading text-[1.6rem]">{ch.heading}</h3>
                  <p className="g-body mt-2 text-pretty text-[1.05rem] text-[var(--g-soft)]">{ch.body}</p>
                </div>
              </Section>
            ))}
          </ol>
        </div>
      </Section>

      {c.notes.length > 0 && (
        <Section id="notes" as="section" label="P.S." className="px-5 pb-16 sm:px-10">
          <div className="mx-auto max-w-[40rem] space-y-6">
            {c.notes.map((note, i) => (
              <p key={i} className="g-reveal g-body text-pretty text-[1.08rem]">
                <span className="g-hand mr-2 text-[1.6rem]">P.{"S.".repeat(i + 1)}</span>
                <strong className="font-semibold">{note.title}.</strong> {note.text}
              </p>
            ))}
          </div>
        </Section>
      )}

      <Gallery ids={rest} title={rest.length ? c.photosTitle || "And a few more" : undefined} />
      <HiddenMessage />
      <PromiseBand />
      <People />
    </>
  );
}

/** The Scrapbook: one page per memory, photographs layered with the words. */
export function ScrapbookBody() {
  const g = useGift();
  const c = g.c;
  const placed = new Set<string>();
  return (
    <>
      <LetterCard compact />
      <Section id="story" as="section" label="Pages" className="px-4 py-12 sm:px-8 sm:py-20">
        <SectionHeading title={c.storyTitle || "Pages from us"} />
        <div className="mx-auto max-w-5xl space-y-20 sm:space-y-28">
          {c.chapters.map((ch, i) => {
            const ids = ch.photoIds.filter((id) => g.photos[id]).slice(0, 2);
            ids.forEach((id) => placed.add(id));
            const flip = i % 2 === 1;
            return (
              <Section key={ch.id} id={`chapter:${ch.id}`} as="article" className={`g-reveal grid items-center gap-10 sm:grid-cols-2 sm:gap-14`}>
                <div className={`relative ${flip ? "sm:order-2" : ""} ${ids.length ? "min-h-[18rem]" : ""}`}>
                  {ids.map((id, k) => (
                    <div
                      key={id}
                      className={k === 0 ? `relative z-10 ${ids.length > 1 ? "w-[74%]" : "mx-auto w-[86%]"}` : "absolute -top-8 right-0 z-20 w-[46%]"}
                    >
                      <Polaroid id={id} index={i + k} />
                    </div>
                  ))}
                  {!ids.length && (
                    <div className="grid aspect-square w-40 place-items-center rounded-full bg-[var(--g-tint)] p-8 text-[var(--g-accent)] sm:mx-auto">
                      <MomentArt kind={ch.illustration ?? "heart"} />
                    </div>
                  )}
                </div>
                <div className={`${flip ? "sm:order-1" : ""}`}>
                  <div className="g-card paper relative px-6 py-7 sm:px-8" style={{ rotate: `calc(${flip ? 1 : -1}deg * var(--g-tilt))` }}>
                    <span aria-hidden="true" className={`tape -top-3 ${flip ? "right-6 rotate-3" : "left-6 -rotate-3"}`} />
                    <p className="g-hand text-[1.5rem]">{ch.when || `page ${WORDS[i] ?? i + 1}`}</p>
                    <h3 className="g-heading mt-1 text-[2rem] sm:text-[2.3rem]">{ch.heading}</h3>
                    <p className="g-body mt-3 text-pretty text-[1.05rem]">{ch.body}</p>
                  </div>
                </div>
              </Section>
            );
          })}
        </div>
      </Section>
      <StickyNotes />
      <HiddenMessage />
      <Gallery ids={allPhotoIds(c, g.photos).filter((id) => !placed.has(id))} title={c.photosTitle || "The rest of the roll"} />
      <People />
      <PromiseBand />
    </>
  );
}

/** Scrapbook notes: square sticky notes that flip over. */
function StickyNotes() {
  const g = useGift();
  const notes = g.c.notes ?? [];
  if (!notes.length) return null;
  return (
    <Section id="notes" as="section" label="Notes" className="px-4 py-16 sm:py-24">
      <SectionHeading title={g.c.notesTitle || "Stuck to the fridge"} />
      <ul className="mx-auto grid max-w-4xl grid-cols-1 gap-8 sm:grid-cols-3">
        {notes.map((n, i) => (
          <Sticky key={i} title={n.title} text={n.text} index={i} />
        ))}
      </ul>
    </Section>
  );
}

const STICKY = ["var(--g-tint)", "color-mix(in oklab, var(--g-peach) 55%, var(--g-paper))", "var(--g-tint-2)"];

function Sticky({ title, text, index }: { title: string; text: string; index: number }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <li className="g-reveal [perspective:900px]" style={{ transitionDelay: `${index * 90}ms` }}>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-pressed={flipped}
        aria-label={flipped ? `${title}: ${text}` : `${title}. Tap to turn over.`}
        className="relative block aspect-square w-full transition-transform duration-700 [transform-style:preserve-3d] [-webkit-tap-highlight-color:transparent]"
        style={{ transform: `rotate(calc(${[-2, 1.5, -1][index % 3]}deg * var(--g-tilt))) rotateY(${flipped ? 180 : 0}deg)`, transitionTimingFunction: "var(--ease-out)" }}
      >
        <span className="g-card absolute inset-0 flex flex-col justify-between p-6 text-left [backface-visibility:hidden]" style={{ background: STICKY[index % 3] }}>
          <span className="g-heading text-[1.8rem] leading-tight">{title}</span>
          <span className="g-hand text-lg text-[var(--g-soft)]">turn me over</span>
        </span>
        <span className="g-card absolute inset-0 flex items-center p-6 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]" style={{ background: STICKY[index % 3] }}>
          <span className="g-body text-pretty text-[1.02rem]">{text}</span>
        </span>
      </button>
    </li>
  );
}

/** The Timeline: chapters in order along a line that fills as they read. */
export function TimelineBody() {
  const g = useGift();
  const c = g.c;
  const list = useRef<HTMLOListElement>(null);
  const [reached, setReached] = useState(0);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const onIn = () => setReached(el.querySelectorAll(".tl-item.is-in").length);
    el.addEventListener("g-in", onIn);
    onIn();
    return () => el.removeEventListener("g-in", onIn);
  }, []);
  const pct = c.chapters.length ? Math.min(100, (reached / c.chapters.length) * 100) : 0;
  const cinematic = g.dir === "cinematic";

  return (
    <>
      <LetterCard compact />
      <Section id="story" as="section" label="The timeline" className="px-5 py-16 sm:px-10 sm:py-24">
        <SectionHeading title={c.storyTitle || "How it happened"} />
        <ol ref={list} className="relative mx-auto max-w-5xl">
          <span aria-hidden="true" className="tl-line left-[7px] sm:left-1/2 sm:-translate-x-1/2">
            <span className="tl-fill" style={{ height: `${pct}%` }} />
          </span>
          {c.chapters.map((ch, i) => {
            const ids = ch.photoIds.filter((id) => g.photos[id]);
            const right = i % 2 === 1;
            return (
              <Section key={ch.id} id={`chapter:${ch.id}`} as="li" className="tl-item relative pb-20 pl-10 last:pb-4 sm:grid sm:grid-cols-2 sm:gap-16 sm:pl-0">
                <span aria-hidden="true" className="tl-dot absolute left-0 top-2 size-4 rounded-full border-2 border-[var(--g-accent)] bg-[var(--g-bg)] sm:left-1/2 sm:-translate-x-1/2" />
                <div className={`g-reveal ${right ? "sm:order-2 sm:pl-2" : "sm:pr-2 sm:text-right"}`}>
                  <p className={`g-title text-[2.6rem] leading-none !text-[var(--g-accent)] sm:text-[3.4rem] ${g.dir === "nostalgic" ? "" : "italic"}`}>{ch.when || ROMAN[i]}</p>
                  <h3 className="g-heading mt-3 text-[1.7rem] sm:text-[2rem]">{ch.heading}</h3>
                  <p className={`g-body mt-3 text-pretty text-[1.05rem] text-[var(--g-soft)] ${right ? "" : "sm:ml-auto"} max-w-[36ch]`}>{ch.body}</p>
                </div>
                <div className={`g-reveal mt-6 sm:mt-0 ${right ? "sm:order-1" : ""}`}>
                  {ids.length > 0 && (
                    <div className={`grid gap-3 ${ids.length > 1 ? "grid-cols-2" : ""}`}>
                      {ids.slice(0, 4).map((id, k) =>
                        g.dir === "nostalgic" || g.dir === "playful" ? (
                          <Polaroid key={id} id={id} index={i + k} />
                        ) : (
                          <figure key={id}>
                            <Photo id={id} aspect={ids.length > 1 ? "4 / 5" : cinematic ? "16 / 10" : undefined} />
                            {c.captions[id] && <figcaption className="g-cap mt-2">{c.captions[id]}</figcaption>}
                          </figure>
                        ),
                      )}
                    </div>
                  )}
                </div>
              </Section>
            );
          })}
        </ol>
        <div className="g-reveal mx-auto mt-6 flex max-w-5xl justify-start sm:justify-center">
          <p className="g-hand flex items-center gap-2 pl-10 text-[1.8rem] sm:pl-0">
            <Heart className="w-4" /> and now
          </p>
        </div>
      </Section>
      <PromiseBand />
      <Notes />
      <HiddenMessage />
      <People />
    </>
  );
}
