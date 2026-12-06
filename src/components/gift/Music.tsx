"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";

export type MusicHandle = { start: () => void };

/**
 * The gift's song. It starts softly when the recipient taps to open (browsers allow sound only
 * from a tap), fades in, loops, and can be paused from a small button that stays out of the way.
 */
export const Music = forwardRef<MusicHandle, { src: string; title: string; visible: boolean }>(function Music({ src, title, visible }, ref) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const fade = useRef<number | null>(null);

  const fadeTo = (target: number, done?: () => void) => {
    const a = audio.current;
    if (!a) return;
    if (fade.current) window.clearInterval(fade.current);
    fade.current = window.setInterval(() => {
      const next = a.volume + (target > a.volume ? 0.04 : -0.06);
      if ((target > a.volume && next >= target) || (target <= a.volume && next <= target)) {
        a.volume = Math.max(0, Math.min(1, target));
        window.clearInterval(fade.current!);
        fade.current = null;
        done?.();
      } else a.volume = Math.max(0, Math.min(1, next));
    }, 80);
  };

  const play = () => {
    const a = audio.current;
    if (!a) return;
    a.volume = 0;
    a.play()
      .then(() => {
        setPlaying(true);
        fadeTo(0.55);
      })
      .catch(() => setPlaying(false));
  };

  useImperativeHandle(ref, () => ({ start: play }));

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      setPlaying(false);
      fadeTo(0, () => a.pause());
    } else play();
  };

  return (
    <>
      <audio ref={audio} src={src} loop preload="none" />
      {visible && (
        <button
          type="button"
          onClick={toggle}
          aria-pressed={playing}
          aria-label={playing ? `Pause the music${title ? `: ${title}` : ""}` : `Play the music${title ? `: ${title}` : ""}`}
          className="g-btn g-btn-quiet fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 !min-h-10 gap-2 !px-4 !py-2 text-sm backdrop-blur-md [background:color-mix(in_oklab,var(--g-paper)_80%,transparent)]"
        >
          <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-[3px] rounded-full bg-current" style={{ height: playing ? undefined : 4, animation: playing ? `eq 0.9s ease-in-out ${i * 0.15}s infinite alternate` : "none" }} />
            ))}
          </span>
          <span className="max-w-[10rem] truncate">{playing ? title || "Playing" : "Play music"}</span>
        </button>
      )}
    </>
  );
});
