"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GiftContent } from "@/lib/schema";
import { Ctx, reduced, useReveal, type GiftCtx, type StoryPhoto } from "@/components/gift/context";
import { Closing, Lightbox, Surprise, allPhotoIds } from "@/components/gift/parts";
import { EnvelopeCover, FormatCover, LetterBody, RevealBody, ScrapbookBody, TimelineBody } from "@/components/gift/formats";
import { themeClass, themeStyle } from "@/lib/design";
import { Music, type MusicHandle } from "@/components/gift/Music";

export type { StoryPhoto };

type Props = {
  content: GiftContent;
  photos: Record<string, StoryPhoto>;
  recipientName: string;
  occasionLine?: string;
  /** recipient: sealed until opened. preview: the studio, everything visible and selectable. */
  mode: "recipient" | "preview";
  /** Scroll container, when the story lives inside a scrolling panel instead of the window. */
  scrollRoot?: React.RefObject<HTMLElement | null>;
  footer?: ReactNode;
  /** Background music to play once the gift is opened. */
  musicSrc?: string | null;
  /** Studio only. */
  selected?: string | null;
  changed?: string[];
  /** Kept for older callers. */
  heroClass?: string;
};

/**
 * A gift: format (structure) x direction (visual system) x modules (interactions),
 * all chosen per gift and switchable without touching the words.
 */
export default function GiftStory({ content, photos, recipientName, occasionLine, mode, scrollRoot, footer, selected, changed, musicSrc }: Props) {
  const music = useRef<MusicHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const c = content;
  const format = c.design?.format ?? "reveal";
  const dir = c.design?.direction ?? "classic";
  const envelopeGate = format !== "reveal" && c.modules?.envelope;

  // Two steps for recipients: the envelope (if any) opens, then the story unseals.
  const [opened, setOpened] = useState(mode !== "recipient");
  const [revealed, setRevealed] = useState(mode !== "recipient");
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [reachedEnd, setReachedEnd] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useReveal(root, revealed, [c, format, dir], scrollRoot);

  const ids = useMemo(() => allPhotoIds(c, photos), [c, photos]);
  const openPhoto = useCallback((id: string) => setPhotoId(id), []);
  const closePhoto = useCallback(() => setPhotoId(null), []);

  const ctx: GiftCtx = { c, photos, name: recipientName.trim(), mode, format, dir, openPhoto, selected, changed };

  function scrollToStory() {
    requestAnimationFrame(() => {
      const target = root.current?.querySelector<HTMLElement>("#gift-story [data-first]") ?? root.current?.querySelector<HTMLElement>("#letter");
      target?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      root.current?.querySelector<HTMLElement>("#letter")?.focus({ preventScroll: true });
    });
  }

  function open() {
    if (opened && revealed) return;
    setOpened(true);
    // Browsers only allow sound straight from a tap, so the music starts here, in the tap itself.
    music.current?.start();
    // The envelope needs a moment to open; other covers reveal straight away.
    const wait = reduced() || (format !== "reveal" && !envelopeGate) ? 0 : 1450;
    timer.current = window.setTimeout(() => {
      setRevealed(true);
      scrollToStory();
    }, wait);
  }

  // The surprise opens only once the last note has been seen.
  useEffect(() => {
    if (!revealed || mode !== "recipient") return;
    const el = root.current?.querySelector('[aria-label="The last note"]');
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setReachedEnd(true), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [revealed, mode]);

  function readAgain() {
    const target = root.current?.querySelector<HTMLElement>("#letter");
    target?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    target?.focus({ preventScroll: true });
  }

  const Body = { reveal: RevealBody, letter: LetterBody, scrapbook: ScrapbookBody, timeline: TimelineBody }[format];

  return (
    <Ctx.Provider value={ctx}>
      <div
        ref={root}
        className={`gift ${themeClass(c.theme)} type-${c.theme.type} dir-${dir} fmt-${format} relative min-h-full overflow-x-clip`}
        style={themeStyle(c.theme)}
        data-format={format}
        data-direction={dir}
      >
        {envelopeGate ? (
          <>
            <EnvelopeCover open={opened} onOpen={open} occasionLine={occasionLine} />
            <div id="gift-story" data-sealed={!revealed}>
              <div data-first>
                <FormatCover open onOpen={() => {}} occasionLine={occasionLine} />
              </div>
              <Body />
              <Closing onReadAgain={readAgain} />
              <Surprise reached={reachedEnd} />
              {footer}
            </div>
          </>
        ) : (
          <>
            <FormatCover open={opened} onOpen={open} occasionLine={occasionLine} />
            <div id="gift-story" data-sealed={!revealed}>
              <div data-first />
              <Body />
              <Closing onReadAgain={readAgain} />
              <Surprise reached={reachedEnd} />
              {footer}
            </div>
          </>
        )}
        <Lightbox ids={ids} photos={photos} captions={c.captions} focusId={photoId} onClose={closePhoto} />
        {musicSrc && c.modules?.music && <Music ref={music} src={musicSrc} title={c.modules.music.title} visible={opened} />}
      </div>
    </Ctx.Provider>
  );
}
