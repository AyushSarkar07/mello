"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Direction, Format, GiftContent } from "@/lib/schema";

export type StoryPhoto = {
  src?: string;
  width: number | null;
  height: number | null;
  /** CSS background used instead of an image (kept for old callers). */
  placeholder?: string;
  kind?: "image" | "video";
  /** A still frame for videos. */
  poster?: string;
};

export type GiftCtx = {
  c: GiftContent;
  photos: Record<string, StoryPhoto>;
  name: string;
  mode: "recipient" | "preview";
  format: Format;
  dir: Direction;
  /** Opens the photo viewer at this photo. */
  openPhoto: (id: string) => void;
  /** Studio only: which section is selected. */
  selected?: string | null;
  /** Sections the studio just changed, to animate them. */
  changed?: string[];
};

export const Ctx = createContext<GiftCtx | null>(null);

export function useGift(): GiftCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGift outside a gift");
  return v;
}

export const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const paras = (t: string) =>
  (t || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

export const lines = (t: string) =>
  (t || "")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

export const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];
export const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight"];

/**
 * Marks a part of the gift as an editable section. In the studio it can be clicked to select
 * it; for recipients it is a plain wrapper with no extra behaviour.
 */
export function Section({ id, children, className = "", as = "div", label }: { id: string; children: ReactNode; className?: string; as?: "div" | "section" | "li" | "article"; label?: string }) {
  const g = useGift();
  const Tag = as;
  if (g.mode !== "preview") {
    return (
      <Tag className={className} aria-label={label}>
        {children}
      </Tag>
    );
  }
  return (
    <Tag
      className={`${className} ${g.changed?.includes(id) ? "just-changed" : ""}`}
      data-section={id}
      data-selected={g.selected === id}
      aria-label={label}
    >
      {children}
    </Tag>
  );
}

/** Reveal elements with .g-reveal as they scroll in (and anything already scrolled past). */
export function useReveal(root: React.RefObject<HTMLElement | null>, active: boolean, deps: unknown[], scrollRoot?: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active || !root.current) return;
    const els = Array.from(root.current.querySelectorAll<HTMLElement>(".g-reveal:not(.is-in), .tl-item:not(.is-in)"));
    if (reduced() || typeof IntersectionObserver === "undefined") {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting || e.boundingClientRect.bottom < 0) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
            e.target.dispatchEvent(new CustomEvent("g-in", { bubbles: true }));
          }
        }
      },
      { root: scrollRoot?.current ?? null, rootMargin: "0px 0px -10% 0px", threshold: [0, 0.08] },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...deps]);
}
