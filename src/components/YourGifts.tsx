"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { savedGifts, type SavedGift } from "@/lib/client";

export default function YourGifts() {
  const [gifts, setGifts] = useState<SavedGift[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGifts(savedGifts());
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  if (!gifts.length) return null;
  return (
    <div ref={ref} className="relative">
      <button type="button" className="btn btn-quiet text-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Your gifts ({gifts.length})
      </button>
      {open && (
        <ul className="absolute right-0 z-20 mt-2 w-64 border border-line bg-card py-2 shadow-lg">
          {gifts.map((g) => (
            <li key={g.id}>
              <Link href={`/studio/${g.id}`} className="block px-4 py-2.5 hover:bg-paper-deep">
                <span className="display text-[1.15rem]">For {g.recipientName}</span>
                <span className="block text-xs text-muted">{new Date(g.createdAt).toLocaleDateString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
