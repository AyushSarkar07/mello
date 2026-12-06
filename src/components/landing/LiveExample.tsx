"use client";

import { useState } from "react";
import { FORMAT_INFO, DIRECTION_INFO } from "@/lib/design";
import { EXAMPLES } from "@/lib/example";

/**
 * The real recipient page for each example, running inside a phone. Switching examples
 * shows that every gift is structured and designed differently, not recoloured.
 * On desktop it's fully interactive. On phones a scrolling frame inside a scrolling page
 * traps the thumb, so tapping it opens the same gift full screen instead.
 */
export default function LiveExample() {
  const [key, setKey] = useState(EXAMPLES[0].key);
  const current = EXAMPLES.find((e) => e.key === key)!;
  return (
    <div className="relative">
      <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Example gifts">
        {EXAMPLES.map((e) => (
          <button
            key={e.key}
            type="button"
            role="tab"
            aria-selected={key === e.key}
            onClick={() => setKey(e.key)}
            className="shrink-0 rounded-full border border-ink/15 px-3.5 py-1.5 text-[0.85rem] transition hover:border-ink aria-selected:border-ink aria-selected:bg-ink aria-selected:text-paper"
          >
            {e.label}
          </button>
        ))}
      </div>

      <div className="phone relative mx-auto w-full max-w-[400px]">
        <div className="relative overflow-hidden rounded-[2.6rem] border-[10px] border-ink bg-ink shadow-[0_50px_80px_-40px_rgb(44_22_32/.55),0_0_0_1px_rgb(44_22_32/.4)]">
          <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-ink" aria-hidden="true" />
          <iframe
            key={key}
            src={`/embed/${key}`}
            title={`Example gift: ${current.label}`}
            className="pointer-events-none block h-[60svh] min-h-[480px] w-full rounded-[1.9rem] bg-paper lg:pointer-events-auto lg:h-[min(74svh,780px)] lg:min-h-[560px]"
            loading="eager"
            tabIndex={-1}
          />
          <a
            href={`/example/${key}`}
            className="absolute inset-0 flex items-end justify-center rounded-[1.9rem] bg-gradient-to-t from-ink/55 via-transparent to-transparent pb-6 lg:hidden"
            aria-label={`Open ${current.recipientName}'s gift full screen`}
          >
            <span className="rounded-full bg-paper px-5 py-2.5 text-sm font-semibold text-ink shadow-lg">Open {current.recipientName}&rsquo;s gift</span>
          </a>
        </div>
      </div>

      <p className="mt-4 text-center text-sm text-ink-soft">
        <span className="font-semibold text-ink">{FORMAT_INFO[current.content.design.format].label}</span>, {DIRECTION_INFO[current.content.design.direction].label.toLowerCase()}.{" "}
        <a href={`/example/${key}`} className="hidden underline underline-offset-4 hover:text-accent lg:inline">
          Open it full screen
        </a>
      </p>
    </div>
  );
}
