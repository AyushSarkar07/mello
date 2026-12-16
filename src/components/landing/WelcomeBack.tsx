"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { savedGifts } from "@/lib/client";

const DRAFT_KEY = "keepsake.draft.v2";

type Back = { href: string; label: string };

/** Returning visitors get one line straight back to the gift they were making. Nothing renders for first-time visitors. */
export default function WelcomeBack() {
  const [back, setBack] = useState<Back | null>(null);

  useEffect(() => {
    let next: Back | null = null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      const draft = raw ? (JSON.parse(raw) as { answers?: { recipientName?: string } }) : null;
      const name = draft?.answers?.recipientName?.trim();
      if (name) next = { href: "/create", label: `Finish ${name}’s gift` };
    } catch {
      /* storage unavailable */
    }
    if (!next) {
      const latest = savedGifts()[0];
      if (latest) next = { href: `/studio/${latest.id}`, label: `Open ${latest.recipientName}’s gift` };
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBack(next);
  }, []);

  if (!back) return null;
  return (
    <Link href={back.href} className="fade-in mb-6 inline-flex items-center gap-2 rounded-full border border-accent/40 bg-card/80 px-4 py-2 text-sm text-ink hover:border-accent">
      <span className="text-muted">Welcome back.</span>
      <span className="font-semibold text-accent">{back.label} →</span>
    </Link>
  );
}
