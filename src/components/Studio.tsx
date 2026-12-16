"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GiftStory, { type StoryPhoto } from "@/components/GiftStory";
import PhotoUploader from "@/components/PhotoUploader";
import Wordmark from "@/components/Wordmark";
import { Seal } from "@/components/GiftArt";
import { aiChange, api, ApiError, forgetGift, occasionLine, rememberGift, tokenFor } from "@/lib/client";
import { shrinkPhoto } from "@/lib/shrink";
import { put } from "@/lib/upload";
import { DIRECTION_INFO, DIRECTION_PALETTE, FORMAT_INFO, PALETTE_INFO, recommendDesign } from "@/lib/design";
import { palettesFromPhotos } from "@/lib/colours";
import { changedSections, sectionLabel } from "@/lib/sections";
import { DIRECTIONS, FORMATS, ILLUSTRATIONS, PALETTES, type CustomColours, type Direction, type Format, type GiftContent, type Illustration, type StudioGift } from "@/lib/schema";

type Tab = "design" | "words" | "photos" | "share";


const DIRECTION_FONT: Record<Direction, string> = {
  editorial: "var(--font-serif)",
  nostalgic: "var(--font-hand)",
  cinematic: "var(--font-serif)",
  playful: "var(--font-chunky)",
  classic: "var(--font-display)",
  minimal: "var(--font-ui)",
  zine: "var(--font-chunky)",
  dreamy: "var(--font-serif)",
};

/** Which section a hand edit belongs to, so it's kept from AI rewrites. */
type Edit = (fn: (c: GiftContent) => GiftContent, keep?: string) => void;

export default function Studio({ id }: { id: string }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [gift, setGift] = useState<StudioGift | null>(null);
  const [draft, setDraft] = useState<GiftContent | null>(null);
  const [tab, setTab] = useState<Tab>("design");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("preview");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn"; text: string } | null>(null);
  const [history, setHistory] = useState<{ label: string; content: GiftContent }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [changed, setChanged] = useState<string[]>([]);
  const [intro, setIntro] = useState(false);
  const [playing, setPlaying] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  // Find the key: from this browser, or from a ?k= link the creator opened elsewhere.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("k");
    const t = tokenFor(id) ?? fromUrl;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (params.get("new")) setIntro(true);
    if (!t) {
      setLoadError("missing");
      return;
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    setToken(t);
    api(`/api/gifts/${id}`, t)
      .then((g) => {
        setGift(g);
        setDraft(g.content);
        if (fromUrl) rememberGift({ id, editToken: t, recipientName: g.recipientName, createdAt: new Date().toISOString() });
        if (fromUrl || params.get("new")) window.history.replaceState(null, "", `/studio/${id}`);
      })
      .catch((e) => setLoadError(e instanceof ApiError && e.status === 404 ? "missing" : "error"));
  }, [id]);

  /* ---------------- autosave manual edits ---------------- */
  const saveTimer = useRef<number | null>(null);
  const pending = useRef<GiftContent | null>(null);

  const flush = useCallback(async () => {
    if (!token || !pending.current) return;
    const body = pending.current;
    pending.current = null;
    setSaveState("saving");
    try {
      const g = await api(`/api/gifts/${id}`, token, { method: "PATCH", body: JSON.stringify({ content: body }) });
      setGift(g);
      setSaveState(pending.current ? "unsaved" : "saved");
    } catch (e) {
      setSaveState("error");
      setNotice({ kind: "warn", text: e instanceof Error ? e.message : "Couldn't save." });
    }
  }, [id, token]);

  const edit: Edit = useCallback(
    (fn, keep) => {
      setDraft((c) => {
        if (!c) return c;
        let next = fn(c);
        // Anything typed by hand is the creator's: protect it from whole-gift rewrites.
        if (keep && !next.kept.includes(keep)) next = { ...next, kept: [...next.kept, keep] };
        pending.current = next;
        return next;
      });
      setSaveState("unsaved");
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(flush, 700);
    },
    [flush],
  );

  /** A change worth undoing as one step (design switches, AI edits). */
  const commit = useCallback(
    (label: string, fn: (c: GiftContent) => GiftContent) => {
      if (!draft) return;
      setHistory((h) => [...h.slice(-19), { label, content: draft }]);
      edit(fn);
    },
    [draft, edit],
  );

  function undo() {
    const last = history[history.length - 1];
    if (!last || !draft) return;
    setHistory((h) => h.slice(0, -1));
    setChanged(changedSections(draft, last.content));
    edit(() => last.content);
    setNotice({ kind: "ok", text: `Undid: ${last.label}.` });
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /* ---------------- AI ---------------- */
  async function ask(instruction: string, section?: string | null) {
    if (!token || aiBusy || !draft) return;
    if (pending.current) await flush();
    const label = section ? `Changing ${sectionLabel(section, draft).toLowerCase()}…` : "Changing the gift…";
    setAiBusy(label);
    setNotice(null);
    const before = draft;
    try {
      const g = await aiChange(`/api/gifts/${id}/edit`, token, id, { instruction, section: section ?? undefined }, (now) => JSON.stringify(now.content) !== JSON.stringify(before));
      setGift(g);
      setDraft(g.content);
      setSaveState("saved");
      if (g.content) {
        const diff = changedSections(before, g.content);
        setChanged(diff);
        setHistory((h) => [...h.slice(-19), { label: `"${instruction.slice(0, 40)}"`, content: before }]);
        setNotice({ kind: "ok", text: diff.length ? `Changed ${diff.map((k) => sectionLabel(k, g.content!).toLowerCase()).join(", ")}.` : "Nothing needed changing." });
        if (diff[0]) scrollPreviewTo(diff[0]);
      }
    } catch (e) {
      setNotice({ kind: "warn", text: e instanceof Error ? e.message : "That didn't work. Nothing was changed." });
    } finally {
      setAiBusy(null);
    }
  }

  async function writeIt(allowDraft = false) {
    if (!token) return;
    if (draft && !window.confirm("Write the whole gift again from your answers? Parts you've edited by hand are kept, and you can undo this.")) return;
    setAiBusy("Writing it again…");
    setNotice(null);
    const before = draft;
    try {
      const g = await aiChange(`/api/gifts/${id}/generate`, token, id, { allowDraft }, (now) => Boolean(now.content) && JSON.stringify(now.content) !== JSON.stringify(before));
      setGift(g);
      setDraft(g.content);
      if (before && g.content) {
        setHistory((h) => [...h.slice(-19), { label: "writing it again", content: before }]);
        setChanged(changedSections(before, g.content));
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === "ai_unavailable" && !allowDraft) {
        setNotice({ kind: "warn", text: "AI isn't connected, so your own words were laid out instead." });
        setAiBusy(null);
        return writeIt(true);
      }
      setNotice({ kind: "warn", text: e instanceof Error ? e.message : "That didn't work." });
    } finally {
      setAiBusy(null);
    }
  }

  function scrollPreviewTo(section: string) {
    requestAnimationFrame(() => {
      const el = previewRef.current?.querySelector(`[data-section="${CSS.escape(section)}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  // Clicking a part of the preview selects it.
  const onPreviewClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-section]");
    if (!el) return;
    if ((e.target as HTMLElement).closest("button, a, dialog")) return;
    setSelected(el.dataset.section!);
  };

  const photos = useMemo(() => {
    const map: Record<string, StoryPhoto> = {};
    if (gift) for (const p of gift.photos) map[p.id] = { src: p.src, width: p.width, height: p.height, kind: p.kind, poster: p.poster ?? undefined };
    return map;
  }, [gift]);

  useEffect(() => {
    if (!changed.length) return;
    const t = window.setTimeout(() => setChanged([]), 1200);
    return () => window.clearTimeout(t);
  }, [changed]);

  /* ---------------- states ---------------- */
  if (loadError === "missing") {
    return (
      <Shell>
        <div className="mx-auto max-w-lg px-6 py-24 text-center">
          <h1 className="serif text-[3rem]">We can&apos;t open this gift here.</h1>
          <p className="mt-5 text-[1.08rem] leading-relaxed text-ink-soft">
            Gifts can only be edited from the browser that made them, or with the private edit link. If you deleted it, it&apos;s gone for good.
          </p>
          <Link href="/create" className="btn btn-ink mt-10">
            Make a new gift
          </Link>
        </div>
      </Shell>
    );
  }
  if (loadError) {
    return (
      <Shell>
        <p className="px-6 py-24 text-center text-warn">We couldn&apos;t load this gift. Refresh to try again.</p>
      </Shell>
    );
  }
  if (!gift || !token) {
    return (
      <Shell>
        <p className="px-6 py-24 text-center text-muted">Finding your gift…</p>
      </Shell>
    );
  }
  if (!draft) {
    return (
      <Shell>
        <div className="mx-auto max-w-lg px-6 py-24 text-center">
          <h1 className="serif text-[3rem]">This gift hasn&apos;t been written yet.</h1>
          <p className="mt-5 text-[1.08rem] text-ink-soft">
            Your answers and {gift.photos.length} photo{gift.photos.length === 1 ? " is" : "s are"} saved.
          </p>
          <button type="button" className="btn btn-ink mt-10" onClick={() => writeIt()} disabled={!!aiBusy}>
            {aiBusy ?? "Write it now"}
          </button>
          {notice && <p className="mt-6 text-sm text-warn">{notice.text}</p>}
        </div>
      </Shell>
    );
  }

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/g/${gift.slug}` : `/g/${gift.slug}`;

  return (
    <main className="flex h-svh flex-col overflow-hidden">
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-paper px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Wordmark className="text-[1.3rem]" />
          <span className="hidden truncate text-sm text-muted sm:inline">For {gift.recipientName}</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <SaveBadge state={aiBusy ? "ai" : saveState} />
          {history.length > 0 && (
            <button type="button" className="btn btn-quiet min-h-9 px-2 text-sm" onClick={undo} disabled={!!aiBusy} title={`Undo ${history[history.length - 1].label}`}>
              Undo
            </button>
          )}
          <button type="button" className="btn btn-line hidden min-h-9 px-4 text-sm sm:inline-flex" onClick={() => setPlaying(true)}>
            Preview as {gift.recipientName.split(" ")[0]}
          </button>
          {gift.published ? (
            <a href={`/g/${gift.slug}`} target="_blank" rel="noreferrer" className="btn btn-line min-h-9 px-4 text-sm">
              View live ↗
            </a>
          ) : (
            <button
              type="button"
              className="btn btn-ink min-h-9 px-4 text-sm"
              onClick={() => {
                setTab("share");
                setMobileView("edit");
              }}
            >
              Publish
            </button>
          )}
        </div>
      </header>

      {/* Mobile switch */}
      <div className="flex shrink-0 border-b border-line lg:hidden">
        {(["edit", "preview"] as const).map((v) => (
          <button key={v} type="button" className={`flex-1 py-3 text-sm font-semibold ${mobileView === v ? "border-b-2 border-ink" : "text-muted"}`} onClick={() => setMobileView(v)}>
            {v === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
        <button type="button" className="px-4 text-sm font-semibold text-accent" onClick={() => setPlaying(true)}>
          Open as {gift.recipientName.split(" ")[0]}
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Editor panel */}
        <aside className={`${mobileView === "edit" ? "flex" : "hidden"} w-full shrink-0 flex-col border-r border-line bg-paper lg:flex lg:w-[460px]`}>
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3" aria-label="Editor sections">
            {(
              [
                ["design", "Design"],
                ["words", "Words"],
                ["photos", `Photos${gift.photos.length ? ` (${gift.photos.length})` : ""}`],
                ["share", gift.published ? "Shared" : "Share"],
              ] as [Tab, string][]
            ).map(([t, label]) => (
              <button key={t} type="button" className={`whitespace-nowrap px-3 py-3 text-sm ${tab === t ? "border-b-2 border-ink font-semibold" : "text-muted hover:text-ink"}`} onClick={() => setTab(t)}>
                {label}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 pt-5">
            {intro && (
              <div className="pop-in mb-6 rounded-2xl bg-ink p-5 text-paper">
                <p className="kicker text-rose-light">It&apos;s written</p>
                <p className="serif mt-2 text-[1.9rem] leading-tight">
                  {FORMAT_INFO[draft.design.format].label}, {DIRECTION_INFO[draft.design.direction].label.toLowerCase()}.
                </p>
                {draft.design.reason && <p className="mt-2 text-[0.98rem] leading-relaxed text-paper/75">{draft.design.reason}</p>}
                <ol className="mt-4 space-y-2 text-[0.95rem] text-paper/85">
                  {[
                    <>Read it on the right. Tap any part to change it, or try another look below.</>,
                    <>Watch it the way {gift.recipientName} will see it.</>,
                    <>Publish, then send {gift.recipientName} the link.</>,
                  ].map((t, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="serif w-4 shrink-0 text-[1.2rem] leading-tight text-rose-light">{i + 1}</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <button type="button" className="btn min-h-9 bg-paper px-4 text-sm text-ink hover:bg-paper/90" onClick={() => setPlaying(true)}>
                    Preview as {gift.recipientName.split(" ")[0]}
                  </button>
                  <button type="button" className="text-sm font-semibold underline underline-offset-4" onClick={() => setIntro(false)}>
                    Got it
                  </button>
                </div>
              </div>
            )}
            {tab !== "share" && <EditLink gift={gift} token={token} compact />}
            {gift.contentSource === "draft" && (
              <p className="mb-5 rounded-md bg-card px-3 py-2 text-sm text-ink-soft">This version is your own words, laid out as written, because AI isn&apos;t connected. Edit anything.</p>
            )}
            {notice && (
              <div className={`mb-5 flex items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-sm ${notice.kind === "ok" ? "bg-accent-tint text-accent-deep" : "bg-card text-warn"}`} role="status">
                <span>{notice.text}</span>
                {notice.kind === "ok" && history.length > 0 && (
                  <button type="button" className="shrink-0 font-semibold underline underline-offset-4" onClick={undo}>
                    Undo
                  </button>
                )}
              </div>
            )}

            {tab === "design" && <DesignPanel gift={gift} token={token} draft={draft} commit={commit} edit={edit} onServer={(g) => { setGift(g); setDraft(g.content); }} />}
            {tab === "words" && <WordsPanel draft={draft} edit={edit} selected={selected} onSelect={(k) => { setSelected(k); scrollPreviewTo(k); }} />}
            {tab === "photos" && <PhotosPanel gift={gift} token={token} draft={draft} edit={edit} onServer={(g) => { setGift(g); setDraft(g.content); }} />}
            {tab === "share" && (
              <SharePanel
                gift={gift}
                token={token}
                shareUrl={shareUrl}
                onServer={setGift}
                onDeleted={() => {
                  forgetGift(gift.id);
                  router.push("/");
                }}
                onRewrite={() => writeIt()}
              />
            )}
          </div>

          <AskBar draft={draft} selected={selected} clear={() => setSelected(null)} busy={aiBusy} onAsk={ask} />
        </aside>

        {/* Live preview */}
        <div
          ref={previewRef}
          className={`${mobileView === "preview" ? "block" : "hidden"} studio-preview relative min-w-0 flex-1 overflow-y-auto lg:block`}
          onClickCapture={onPreviewClick}
        >
          {intro && (
            <div className="sticky top-0 z-30 border-b border-paper/10 bg-ink px-4 py-3 text-paper lg:hidden" role="status">
              <p className="text-[0.95rem]">
                <span className="serif text-[1.35rem]">
                  {FORMAT_INFO[draft.design.format].label}, {DIRECTION_INFO[draft.design.direction].label.toLowerCase()}.
                </span>{" "}
                <span className="text-paper/70">{draft.design.reason}</span>
              </p>
              <p className="mt-1 text-xs text-paper/60">
                Tap Edit to change anything, try another look, and save your private edit link.{" "}
                <button type="button" className="font-semibold text-paper underline underline-offset-2" onClick={() => setIntro(false)}>
                  Got it
                </button>
              </p>
            </div>
          )}
          {aiBusy && (
            <div className="sticky top-0 z-30 flex justify-center">
              <p className="mt-4 rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg" role="status">
                {aiBusy}
              </p>
            </div>
          )}
          <GiftStory
            content={draft}
            photos={photos}
            recipientName={gift.recipientName}
            occasionLine={occasionLine(gift.answers)}
            mode="preview"
            musicSrc={gift.musicSrc}
            scrollRoot={previewRef}
            selected={selected}
            changed={changed}
          />
        </div>
      </div>

      {playing && <PlayOverlay gift={gift} draft={draft} photos={photos} onClose={() => setPlaying(false)} />}
    </main>
  );
}

/**
 * The creator's private edit link. The key to editing lives in this browser only, so without
 * this link a cleared browser or a new phone means losing the gift. Shown until it's saved once.
 */
function EditLink({ gift, token, compact = false }: { gift: StudioGift; token: string; compact?: boolean }) {
  const storageKey = `mello.editlink.saved.${gift.id}`;
  const [saved, setSaved] = useState(true);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(localStorage.getItem(storageKey) === "1");
  }, [storageKey]);
  const url = typeof window !== "undefined" ? `${window.location.origin}/studio/${gift.id}?k=${encodeURIComponent(token)}` : "";
  const markSaved = () => {
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      /* ignore */
    }
  };
  if (compact && saved) return null;
  const text = `My private Mello link to edit ${gift.recipientName}'s gift (don't share this one): ${url}`;
  return (
    <div className={`rounded-2xl border p-4 ${compact ? "mb-6 border-accent bg-accent-tint/50" : "border-line"}`}>
      <p className="text-[0.95rem] font-semibold">{compact ? "Save your edit link" : "Your private edit link"}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        Only this browser can edit {gift.recipientName}&apos;s gift. Keep this link somewhere safe to edit it from another phone or after clearing your browser. Anyone with it can edit, so don&apos;t send it to {gift.recipientName}.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-ink min-h-9 px-4 text-sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              markSaved();
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              window.prompt("Copy your edit link:", url);
              markSaved();
            }
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn btn-line min-h-9 px-4 text-sm" onClick={markSaved}>
          Send to myself on WhatsApp
        </a>
        <a href={`mailto:?subject=${encodeURIComponent(`Edit link for ${gift.recipientName}'s gift`)}&body=${encodeURIComponent(text)}`} className="btn btn-quiet min-h-9 px-3 text-sm" onClick={markSaved}>
          Email it to me
        </a>
        {compact && (
          <button
            type="button"
            className="btn btn-quiet min-h-9 px-3 text-sm text-muted"
            onClick={() => {
              markSaved();
              setSaved(true);
            }}
          >
            I&apos;ve saved it
          </button>
        )}
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1">
      <nav className="mx-auto flex max-w-6xl items-center px-6 py-6 sm:px-10">
        <Wordmark />
      </nav>
      {children}
    </main>
  );
}

function SaveBadge({ state }: { state: "saved" | "saving" | "unsaved" | "error" | "ai" }) {
  const label = { saved: "Saved", saving: "Saving…", unsaved: "Saving…", error: "Not saved", ai: "Working…" }[state];
  return (
    <span className={`flex items-center gap-1.5 text-xs ${state === "error" ? "text-warn" : "text-muted"}`} aria-live="polite">
      <span className={`size-1.5 rounded-full ${state === "saved" ? "bg-[#4f9a6b]" : state === "error" ? "bg-warn" : "animate-pulse bg-accent"}`} aria-hidden="true" />
      <span className={state === "error" ? "" : "max-sm:sr-only"}>{label}</span>
    </span>
  );
}

/** The gift exactly as the recipient will get it: sealed, with the opening moment. */
function PlayOverlay({ gift, draft, photos, onClose }: { gift: StudioGift; draft: GiftContent; photos: Record<string, StoryPhoto>; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink" role="dialog" aria-modal="true" aria-label={`Preview as ${gift.recipientName}`}>
      <div className="flex shrink-0 items-center justify-between px-4 py-2.5 text-paper">
        <p className="text-sm text-paper/70">This is exactly what {gift.recipientName} will see.</p>
        <button type="button" className="btn min-h-9 bg-paper px-4 text-sm text-ink" onClick={onClose} autoFocus>
          Back to editing
        </button>
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto rounded-t-xl">
        <GiftStory key="play" content={draft} photos={photos} recipientName={gift.recipientName} occasionLine={occasionLine(gift.answers)} mode="recipient" scrollRoot={box} musicSrc={gift.musicSrc} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ask for a change                                                    */
/* ------------------------------------------------------------------ */

const GENERAL_EXAMPLES = ["Make it sound more like me.", "Remove the dramatic parts.", "Add more humour.", "Don't make it sound romantic."];
const SECTION_EXAMPLES: Record<string, string[]> = {
  cover: ["Make the title funnier.", "Shorter, and say their nickname."],
  letter: ["Keep the first paragraph but rewrite the rest.", "Make it shorter and plainer.", "End on something we'd laugh at."],
  notes: ["Make the notes more playful.", "Make one of them about how they laugh."],
  promise: ["Say it more simply.", "Less serious."],
  closing: ["Make the ending quieter.", "End with the joke about the bus."],
};

function AskBar({ draft, selected, clear, busy, onAsk }: { draft: GiftContent; selected: string | null; clear: () => void; busy: string | null; onAsk: (i: string, s?: string | null) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const examples = selected ? (SECTION_EXAMPLES[selected] ?? (selected.startsWith("chapter:") ? ["Make this one funnier.", "Shorter.", "This memory should come first."] : GENERAL_EXAMPLES)) : GENERAL_EXAMPLES;
  const moveHint = !selected && draft.chapters.length > 1 ? `Put "${draft.chapters[draft.chapters.length - 1].heading}" first.` : null;
  const keptCount = draft.kept.length;
  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    // Reordering is about the whole story, even when one moment is selected.
    const target = selected && /\b(before|after|first|last|order|move)\b/i.test(t) && selected.startsWith("chapter:") ? "story" : selected;
    onAsk(t, target);
    setText("");
    setOpen(false);
  };

  return (
    <div className="shrink-0 border-t border-line bg-card/80 px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        {selected ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate rounded-full bg-ink px-2.5 py-1 font-semibold text-paper">Only: {sectionLabel(selected, draft)}</span>
            <button type="button" className="text-muted underline underline-offset-4 hover:text-ink" onClick={clear}>
              whole gift
            </button>
          </span>
        ) : (
          <span className="text-muted">
            Whole gift{keptCount ? ` · ${keptCount} part${keptCount === 1 ? "" : "s"} you edited stay as they are` : ""}. Tap a part of the preview to change just that.
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end gap-2">
        <textarea
          className="box min-h-[2.9rem] flex-1 resize-none bg-paper text-[0.98rem]"
          rows={1}
          value={text}
          maxLength={600}
          placeholder={selected ? "What should change here?" : "Ask for a change, in your own words"}
          onFocus={() => setOpen(true)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          aria-label="Describe the change"
        />
        <button type="button" className="btn btn-ink min-h-[2.9rem] px-4" onClick={submit} disabled={!!busy || !text.trim()} aria-label="Make the change">
          {busy ? "…" : "→"}
        </button>
      </div>
      {open && !text && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {[...examples, ...(moveHint ? [moveHint] : [])].map((e) => (
            <li key={e}>
              <button type="button" className="rounded-full border border-line bg-paper px-3 py-1 text-xs hover:border-ink" onMouseDown={(ev) => ev.preventDefault()} onClick={() => setText(e)}>
                {e}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Design: format x direction x colour, and the interactive modules    */
/* ------------------------------------------------------------------ */

function FormatSketch({ f }: { f: Format }) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const };
  return (
    <svg viewBox="0 0 64 44" className="h-11 w-16" aria-hidden="true">
      {f === "letter" && (
        <g {...s}>
          <path d="M14 8h36M14 14h36M14 20h28M14 30h36M14 36h22" />
          <rect x="34" y="18" width="16" height="10" rx="1" fill="currentColor" opacity=".25" stroke="none" />
        </g>
      )}
      {f === "scrapbook" && (
        <g {...s}>
          <rect x="8" y="8" width="20" height="16" rx="1" transform="rotate(-6 18 16)" />
          <rect x="34" y="6" width="22" height="18" rx="1" transform="rotate(5 45 15)" />
          <rect x="16" y="26" width="26" height="12" rx="1" transform="rotate(-2 29 32)" fill="currentColor" opacity=".2" />
        </g>
      )}
      {f === "timeline" && (
        <g {...s}>
          <path d="M32 4v36" />
          <circle cx="32" cy="10" r="2.5" fill="currentColor" />
          <circle cx="32" cy="22" r="2.5" />
          <circle cx="32" cy="34" r="2.5" />
          <path d="M12 10h14M38 22h14M12 34h14" />
        </g>
      )}
      {f === "reveal" && (
        <g {...s}>
          <rect x="12" y="12" width="40" height="26" rx="2" />
          <path d="M12 12l20 14 20-14" />
          <circle cx="32" cy="26" r="3.5" fill="currentColor" />
        </g>
      )}
    </svg>
  );
}

function Toggle({ label, line, checked, onChange, disabled }: { label: string; line: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-60" : ""}`}>
      <span>
        <span className="block text-[0.95rem] font-semibold">{label}</span>
        <span className="block text-sm text-muted">{line}</span>
      </span>
      <input type="checkbox" role="switch" className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function DesignPanel({ gift, token, draft, commit, edit, onServer }: { gift: StudioGift; token: string; draft: GiftContent; commit: (label: string, fn: (c: GiftContent) => GiftContent) => void; edit: Edit; onServer: (g: StudioGift) => void }) {
  const rec = recommendDesign(gift.answers, gift.photos.length);
  const m = draft.modules;
  const setModules = (fn: (m: GiftContent["modules"]) => GiftContent["modules"], keep?: string) => edit((c) => ({ ...c, modules: fn(c.modules) }), keep);

  return (
    <div className="space-y-9">
      <section>
        <h2 className="kicker text-muted">Story</h2>
        <p className="mt-1 text-sm text-ink-soft">How it&apos;s structured. Your words stay the same.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={draft.design.format === f}
              onClick={() => draft.design.format !== f && commit(`switching to ${FORMAT_INFO[f].label}`, (c) => ({ ...c, design: { ...c.design, format: f } }))}
              className="relative rounded-xl border border-line bg-card/50 p-3 text-left transition hover:border-ink aria-pressed:border-ink aria-pressed:bg-card aria-pressed:shadow-[inset_0_0_0_1px_var(--ink)]"
            >
              <span className="text-accent">
                <FormatSketch f={f} />
              </span>
              <span className="mt-1 block text-[0.95rem] font-semibold">{FORMAT_INFO[f].label}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">{FORMAT_INFO[f].bestFor}</span>
              {rec.format === f && <span className="absolute right-2 top-2 rounded-full bg-accent-tint px-2 py-0.5 text-[0.68rem] font-semibold text-accent-deep">Suggested</span>}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="kicker text-muted">Look</h2>
        <p className="mt-1 text-sm text-ink-soft">A whole visual style: type, photos, layout.</p>
        <div className="mt-3 space-y-2">
          {DIRECTIONS.map((d) => {
            const info = DIRECTION_INFO[d];
            return (
              <button
                key={d}
                type="button"
                aria-pressed={draft.design.direction === d}
                onClick={() =>
                  draft.design.direction !== d &&
                  commit(`switching to ${info.label}`, (c) => ({ ...c, design: { ...c.design, direction: d }, theme: { ...c.theme, palette: DIRECTION_PALETTE[d] === "cherry" ? c.theme.palette : DIRECTION_PALETTE[d] } }))
                }
                className="relative flex w-full items-center gap-4 rounded-xl border border-line p-2.5 text-left transition hover:border-ink aria-pressed:border-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--ink)]"
              >
                <span className="grid h-14 w-16 shrink-0 place-items-center rounded-lg text-[1.7rem] leading-none" style={{ background: info.swatch[0], color: info.swatch[1], fontFamily: DIRECTION_FONT[d] }}>
                  Aa
                  <span className="sr-only">sample</span>
                </span>
                <span className="min-w-0">
                  <span className="block text-[0.95rem] font-semibold">{info.label}</span>
                  <span className="block text-xs leading-snug text-muted">{info.line}</span>
                </span>
                {rec.direction === d && <span className="absolute right-2 top-2 rounded-full bg-accent-tint px-2 py-0.5 text-[0.68rem] font-semibold text-accent-deep">Suggested</span>}
              </button>
            );
          })}
        </div>
        <PhotoColours gift={gift} draft={draft} commit={commit} />
        <p className="kicker mt-5 text-muted">Colour</p>
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-4">
          {PALETTES.filter((p): p is Exclude<typeof p, "custom"> => p !== "custom").map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={draft.theme.palette === p}
              onClick={() => commit(`changing colours`, (c) => ({ ...c, theme: { ...c.theme, palette: p, custom: null } }))}
              className="flex flex-col items-center gap-1 rounded-xl border border-line px-1 py-2 text-[0.7rem] transition hover:border-ink aria-pressed:border-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--ink)]"
            >
              <span className="flex">
                {PALETTE_INFO[p].swatch.map((col, i) => (
                  <span key={i} className="h-5 w-5 rounded-full border border-black/10" style={{ background: col, marginLeft: i ? -6 : 0 }} />
                ))}
              </span>
              {PALETTE_INFO[p].label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="kicker text-muted">Little interactions</h2>
        <p className="mt-1 text-sm text-ink-soft">Each one does something when they open it.</p>
        <div className="mt-2 divide-y divide-line">
          <Toggle
            label="Envelope to open"
            line={draft.design.format === "reveal" ? "The Reveal always starts sealed." : "They open an envelope before the first page."}
            checked={draft.design.format === "reveal" || m.envelope}
            disabled={draft.design.format === "reveal"}
            onChange={(v) => setModules((x) => ({ ...x, envelope: v }))}
          />
          <Toggle label="Photos to uncover" line="Each photograph stays covered until they tap it." checked={m.photoReveal} onChange={(v) => setModules((x) => ({ ...x, photoReveal: v }))} />
          <div className="py-3">
            <Toggle label="A hidden message" line="They press and hold to read it." checked={!!m.hidden} onChange={(v) => setModules((x) => ({ ...x, hidden: v ? { prompt: "Press and hold. You'll know.", text: gift.answers.jokes || "" } : null }))} />
            {m.hidden && (
              <div className="space-y-2 pb-1">
                <input className="box" value={m.hidden.prompt} maxLength={120} placeholder="What it says before they hold" onChange={(e) => setModules((x) => ({ ...x, hidden: { ...x.hidden!, prompt: e.target.value } }), "hidden")} aria-label="Hidden message prompt" />
                <textarea className="box" value={m.hidden.text} maxLength={700} placeholder="The message" onChange={(e) => setModules((x) => ({ ...x, hidden: { ...x.hidden!, text: e.target.value } }), "hidden")} aria-label="Hidden message" />
              </div>
            )}
          </div>
          <div className="py-3">
            <Toggle label="A surprise at the very end" line="Only opens once they've read everything." checked={!!m.surprise} onChange={(v) => setModules((x) => ({ ...x, surprise: v ? { text: "" } : null }))} />
            {m.surprise && (
              <textarea className="box" value={m.surprise.text} maxLength={900} placeholder="Turn around." onChange={(e) => setModules((x) => ({ ...x, surprise: { text: e.target.value } }), "surprise")} aria-label="Surprise message" />
            )}
          </div>
          <PeopleEditor people={m.people} onChange={(people) => setModules((x) => ({ ...x, people }))} />
          <MusicEditor gift={gift} token={token} draft={draft} onServer={onServer} edit={edit} />
          <div className="py-3">
            <p className="text-[0.95rem] font-semibold">Countdown</p>
            <p className="text-sm text-muted">Lock it until a date and they&apos;ll see a countdown. Set it in Share.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Palettes taken from this gift's own photographs: more photos, more colours, more choices. */
function PhotoColours({ gift, draft, commit }: { gift: StudioGift; draft: GiftContent; commit: (label: string, fn: (c: GiftContent) => GiftContent) => void }) {
  const [palettes, setPalettes] = useState<CustomColours[] | null>(null);
  const sources = useMemo(() => gift.photos.map((p) => (p.kind === "video" ? p.poster : p.src)).filter((s): s is string => Boolean(s)), [gift.photos]);
  const key = sources.join("|");
  useEffect(() => {
    if (!sources.length) return;
    let live = true;
    palettesFromPhotos(sources)
      .then((p) => live && setPalettes(p))
      .catch(() => live && setPalettes([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!sources.length) return null;
  const current = draft.theme.palette === "custom" ? draft.theme.custom : null;
  return (
    <div className="mt-5">
      <p className="kicker text-muted">From your photos</p>
      {!palettes ? (
        <p className="mt-2 text-xs text-muted">Reading the colours in your photos…</p>
      ) : palettes.length === 0 ? (
        <p className="mt-2 text-xs text-muted">Couldn&apos;t read colours from these photos.</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {palettes.map((pal) => {
            const on = current?.accent === pal.accent;
            return (
              <button
                key={pal.accent}
                type="button"
                aria-pressed={on}
                onClick={() => commit(`using ${pal.label.toLowerCase()} from your photos`, (c) => ({ ...c, theme: { ...c.theme, palette: "custom", custom: pal } }))}
                className="flex items-center gap-2 rounded-full border border-line py-1.5 pl-1.5 pr-3 text-xs transition hover:border-ink aria-pressed:border-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--ink)]"
              >
                <span className="flex">
                  {[pal.bg, pal.accent, pal.deep].map((col, i) => (
                    <span key={i} className="h-5 w-5 rounded-full border border-black/10" style={{ background: col, marginLeft: i ? -6 : 0 }} />
                  ))}
                </span>
                {pal.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const AUDIO_ACCEPT = "audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,audio/ogg,.mp3,.m4a,.aac,.wav,.ogg";
const audioType = (f: File) =>
  f.type && f.type.startsWith("audio/") ? f.type : /\.mp3$/i.test(f.name) ? "audio/mpeg" : /\.(m4a|mp4)$/i.test(f.name) ? "audio/mp4" : /\.aac$/i.test(f.name) ? "audio/aac" : /\.wav$/i.test(f.name) ? "audio/wav" : /\.ogg$/i.test(f.name) ? "audio/ogg" : "";

/** One song for the gift: uploaded straight to storage, checked on the server, played once they open it. */
function MusicEditor({ gift, token, draft, onServer, edit }: { gift: StudioGift; token: string; draft: GiftContent; onServer: (g: StudioGift) => void; edit: Edit }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const music = draft.modules.music;

  async function upload(file: File) {
    setErr(null);
    const type = audioType(file);
    if (!type) return setErr(`${file.name} isn't a music file (MP3, M4A, AAC, WAV or OGG).`);
    if (file.size > 15 * 1024 * 1024) return setErr("Songs can be up to 15 MB.");
    setProgress(0.02);
    try {
      const sign = await api<{ photoId: string; storagePath: string; url: string; form: boolean }>(`/api/gifts/${gift.id}/music`, token, { method: "POST", body: JSON.stringify({ type, size: file.size }) });
      await put(sign.url, new File([file], file.name, { type }), sign.form, token, (p) => setProgress(0.05 + p * 0.9));
      const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120);
      onServer(await api(`/api/gifts/${gift.id}/music/${sign.photoId}`, token, { method: "POST", body: JSON.stringify({ storagePath: sign.storagePath, title }) }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't add that song.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setErr(null);
    try {
      onServer(await api(`/api/gifts/${gift.id}/music`, token, { method: "DELETE" }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't remove it.");
    }
  }

  return (
    <div className="py-3">
      <p className="text-[0.95rem] font-semibold">Background music</p>
      <p className="text-sm text-muted">One song that starts softly when they open it. They can pause it any time.</p>
      <input ref={input} type="file" accept={AUDIO_ACCEPT} className="sr-only" aria-label="Choose a song" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {music && gift.musicSrc ? (
        <div className="mt-3 space-y-2 rounded-xl border border-line bg-card/50 p-3">
          <input className="box" value={music.title} maxLength={120} placeholder="Song name, as they'll see it" onChange={(e) => edit((c) => ({ ...c, modules: { ...c.modules, music: c.modules.music ? { ...c.modules.music, title: e.target.value } : null } }))} aria-label="Song name" />
          <audio src={gift.musicSrc} controls preload="none" className="w-full" />
          <div className="flex gap-2">
            <button type="button" className="btn btn-line min-h-9 px-4 text-sm" onClick={() => input.current?.click()} disabled={progress !== null}>
              Replace
            </button>
            <button type="button" className="btn btn-quiet min-h-9 text-sm" onClick={remove}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-line mt-3 min-h-9 px-4 text-sm" onClick={() => input.current?.click()} disabled={progress !== null}>
          {progress !== null ? `Uploading… ${Math.round(progress * 100)}%` : "Add a song"}
        </button>
      )}
      {progress !== null && music && <p className="mt-2 text-xs text-muted">Uploading… {Math.round(progress * 100)}%</p>}
      {err && (
        <p className="mt-2 text-sm text-warn" role="alert">
          {err}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">Only add music you have the right to share.</p>
    </div>
  );
}

function PeopleEditor({ people, onChange }: { people: GiftContent["modules"]["people"]; onChange: (p: GiftContent["modules"]["people"]) => void }) {
  return (
    <div className="py-3">
      <p className="text-[0.95rem] font-semibold">Messages from other people</p>
      <p className="text-sm text-muted">Ask friends or family for a line each, and paste them here.</p>
      <ul className="mt-3 space-y-3">
        {people.map((p, i) => (
          <li key={i} className="rounded-xl border border-line bg-card/50 p-3">
            <div className="flex gap-2">
              <input className="box flex-1" value={p.name} maxLength={60} placeholder="Their name" onChange={(e) => onChange(people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label={`Name ${i + 1}`} />
              <button type="button" className="px-2 text-sm text-muted hover:text-warn" onClick={() => onChange(people.filter((_, j) => j !== i))} aria-label={`Remove message ${i + 1}`}>
                Remove
              </button>
            </div>
            <textarea className="box mt-2" value={p.text} maxLength={600} placeholder="What they want to say" onChange={(e) => onChange(people.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} aria-label={`Message ${i + 1}`} />
          </li>
        ))}
      </ul>
      {people.length < 12 && (
        <button type="button" className="btn btn-line mt-3 min-h-9 px-4 text-sm" onClick={() => onChange([...people, { name: "", text: "" }])}>
          + Add a message
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

function Field({ label, value, onChange, long, max }: { label: string; value: string; onChange: (v: string) => void; long?: boolean; max: number }) {
  return (
    <label className="block">
      <span className="kicker text-muted">{label}</span>
      {long ? <textarea className="box mt-1.5" value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} /> : <input className="box mt-1.5" value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

function Group({ k, title, draft, edit, selected, onSelect, children }: { k: string; title: string; draft: GiftContent; edit: Edit; selected: string | null; onSelect: (k: string) => void; children: React.ReactNode }) {
  const kept = draft.kept.includes(k);
  const ref = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (selected === k) ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, k]);
  return (
    <fieldset ref={ref} className={`rounded-xl border p-4 transition ${selected === k ? "border-accent bg-card" : "border-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <legend className="text-[0.98rem] font-semibold">{title}</legend>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => {
            onSelect(k);
            document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Describe the change"]')?.focus();
          }}
          className={`rounded-full px-2.5 py-1 text-[0.7rem] font-semibold ${selected === k ? "bg-accent text-white" : "border border-line text-muted hover:border-ink"}`}
          aria-pressed={selected === k}
        >
          {selected === k ? "Asking about this" : "Ask for a change"}
        </button>
        <button
          type="button"
          onClick={() => edit((c) => ({ ...c, kept: kept ? c.kept.filter((x) => x !== k) : [...c.kept, k] }))}
          className={`rounded-full px-2.5 py-1 text-[0.7rem] font-semibold ${kept ? "bg-ink text-paper" : "border border-line text-muted hover:border-ink"}`}
          aria-pressed={kept}
          title={kept ? "Kept: whole-gift changes leave this alone. Tap to let AI change it again." : "Keep this exactly as it is when you ask for changes to the whole gift."}
        >
          {kept ? "Kept ✓" : "Keep"}
        </button>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </fieldset>
  );
}

const ILLUSTRATION_LABEL: Record<Illustration, string> = {
  heart: "A heart",
  night: "A night out",
  call: "A phone call",
  rings: "Two rings",
  travel: "A trip",
  food: "Food or coffee",
  home: "Home",
  music: "Music",
  cake: "A cake",
  nature: "Outdoors",
  letter: "A letter",
  camera: "A camera",
};

function WordsPanel({ draft, edit, selected, onSelect }: { draft: GiftContent; edit: Edit; selected: string | null; onSelect: (k: string) => void }) {
  const g = { draft, edit, selected, onSelect };
  const moveChapter = (i: number, by: number) =>
    edit((c) => {
      const ch = [...c.chapters];
      const j = i + by;
      if (j < 0 || j >= ch.length) return c;
      [ch[i], ch[j]] = [ch[j], ch[i]];
      return { ...c, chapters: ch };
    });
  const ch = (id: string, patch: Partial<GiftContent["chapters"][number]>) => edit((c) => ({ ...c, chapters: c.chapters.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), `chapter:${id}`);

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">Anything you type here is kept when you ask for changes to the whole gift.</p>
      <Group k="cover" title="The cover" {...g}>
        <Field label="Title" value={draft.title} max={120} long onChange={(v) => edit((c) => ({ ...c, title: v }), "cover")} />
        <Field label="Line under it" value={draft.subtitle} max={240} long onChange={(v) => edit((c) => ({ ...c, subtitle: v }), "cover")} />
        <Field label="Handwritten line" value={draft.addressedTo ?? ""} max={120} onChange={(v) => edit((c) => ({ ...c, addressedTo: v }), "cover")} />
      </Group>
      <Group k="letter" title="The letter" {...g}>
        <Field label="Greeting" value={draft.greeting ?? ""} max={120} onChange={(v) => edit((c) => ({ ...c, greeting: v }), "letter")} />
        <Field label="Letter" value={draft.opening} max={2400} long onChange={(v) => edit((c) => ({ ...c, opening: v }), "letter")} />
        <Field label="Closing line" value={draft.letterClosing ?? ""} max={80} onChange={(v) => edit((c) => ({ ...c, letterClosing: v }), "letter")} />
        <Field label="Signature" value={draft.signature ?? ""} max={60} onChange={(v) => edit((c) => ({ ...c, signature: v }), "letter")} />
      </Group>
      <Field label="Heading over the moments" value={draft.storyTitle ?? ""} max={120} onChange={(v) => edit((c) => ({ ...c, storyTitle: v }), "story")} />
      {draft.chapters.map((c, i) => (
        <Group key={c.id} k={`chapter:${c.id}`} title={`Moment ${i + 1}`} {...g}>
          <div className="-mt-1 flex justify-end gap-1 text-xs">
            <button type="button" className="rounded px-2 py-1 hover:bg-card disabled:opacity-30" disabled={i === 0} onClick={() => moveChapter(i, -1)} aria-label="Move earlier">
              ↑ Earlier
            </button>
            <button type="button" className="rounded px-2 py-1 hover:bg-card disabled:opacity-30" disabled={i === draft.chapters.length - 1} onClick={() => moveChapter(i, 1)} aria-label="Move later">
              ↓ Later
            </button>
          </div>
          <Field label="Title" value={c.heading} max={120} onChange={(v) => ch(c.id, { heading: v })} />
          <Field label="What happened" value={c.body} max={2400} long onChange={(v) => ch(c.id, { body: v })} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="When (optional)" value={c.when ?? ""} max={60} onChange={(v) => ch(c.id, { when: v })} />
            <label className="block">
              <span className="kicker text-muted">Drawing</span>
              <select className="box mt-1.5" value={c.illustration ?? "heart"} onChange={(e) => ch(c.id, { illustration: e.target.value as Illustration })}>
                {ILLUSTRATIONS.map((k) => (
                  <option key={k} value={k}>
                    {ILLUSTRATION_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Group>
      ))}
      <Group k="notes" title="Little notes" {...g}>
        <Field label="Heading" value={draft.notesTitle ?? ""} max={120} onChange={(v) => edit((c) => ({ ...c, notesTitle: v }), "notes")} />
        {(draft.notes ?? []).map((note, i) => (
          <div key={i} className="space-y-2 rounded-lg bg-card/60 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Note {i + 1}</span>
              <button type="button" className="text-xs text-muted hover:text-warn" onClick={() => edit((c) => ({ ...c, notes: c.notes.filter((_, k) => k !== i) }), "notes")}>
                Remove
              </button>
            </div>
            <Field label="Outside" value={note.title} max={90} onChange={(v) => edit((c) => ({ ...c, notes: c.notes.map((x, k) => (k === i ? { ...x, title: v } : x)) }), "notes")} />
            <Field label="Inside" value={note.text} max={700} long onChange={(v) => edit((c) => ({ ...c, notes: c.notes.map((x, k) => (k === i ? { ...x, text: v } : x)) }), "notes")} />
          </div>
        ))}
        {(draft.notes?.length ?? 0) < 4 && (
          <button type="button" className="text-sm font-semibold text-accent" onClick={() => edit((c) => ({ ...c, notes: [...c.notes, { title: "", text: "", playful: false }] }), "notes")}>
            + Add a note
          </button>
        )}
      </Group>
      <Group k="promise" title="The serious part" {...g}>
        <Field label="Heading" value={draft.promise?.title ?? ""} max={120} onChange={(v) => edit((c) => ({ ...c, promise: { ...c.promise, title: v } }), "promise")} />
        <Field label="Words" value={draft.promise?.body ?? ""} max={2000} long onChange={(v) => edit((c) => ({ ...c, promise: { ...c.promise, body: v } }), "promise")} />
        <Field label="Last line, set large" value={draft.promise?.closingLine ?? ""} max={200} onChange={(v) => edit((c) => ({ ...c, promise: { ...c.promise, closingLine: v } }), "promise")} />
      </Group>
      <Group k="closing" title="The last note" {...g}>
        <Field label="Big line" value={draft.closing.heading} max={120} onChange={(v) => edit((c) => ({ ...c, closing: { ...c.closing, heading: v } }), "closing")} />
        <Field label="A few lines under it" value={draft.closing.body} max={3000} long onChange={(v) => edit((c) => ({ ...c, closing: { ...c.closing, body: v } }), "closing")} />
        <Field label="Above the signature" value={draft.closing.signoff} max={120} onChange={(v) => edit((c) => ({ ...c, closing: { ...c.closing, signoff: v } }), "closing")} />
      </Group>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

function FocusPicker({ src, focus, onFocus }: { src: string; focus: string; onFocus: (f: string) => void }) {
  const [x, y] = focus.split(" ").map((v) => parseFloat(v));
  return (
    <div className="grid grid-cols-[1fr_auto] gap-3">
      <div className="relative cursor-crosshair overflow-hidden rounded-md bg-paper-deep">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          className="block h-auto w-full select-none"
          draggable={false}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = Math.round(((e.clientX - r.left) / r.width) * 100);
            const py = Math.round(((e.clientY - r.top) / r.height) * 100);
            onFocus(`${Math.min(100, Math.max(0, px))}% ${Math.min(100, Math.max(0, py))}%`);
          }}
        />
        <span className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/.4)]" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true" />
      </div>
      <div className="flex w-16 flex-col gap-1.5" aria-label="How it will be cropped">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="aspect-[4/5] w-full rounded-sm object-cover" style={{ objectPosition: focus }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="aspect-square w-full rounded-sm object-cover" style={{ objectPosition: focus }} />
      </div>
    </div>
  );
}

function PhotosPanel({ gift, token, draft, edit, onServer }: { gift: StudioGift; token: string; draft: GiftContent; edit: Edit; onServer: (g: StudioGift) => void }) {
  const [adding, setAdding] = useState(gift.photos.length === 0);
  const [err, setErr] = useState<string | null>(null);
  const [focusing, setFocusing] = useState<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<string | null>(null);
  // For videos, crop and thumbnails use the still frame.
  const src = (pid: string) => {
    const p = gift.photos.find((x) => x.id === pid);
    return (p?.kind === "video" ? p.poster : p?.src) ?? "";
  };

  /** "loose" is the pile of photos that belong to no particular moment. */
  const LOOSE = "__loose";
  const movePhoto = (pid: string, toChapter: string) =>
    edit((c) => ({
      ...c,
      chapters: c.chapters.map((ch) => (ch.id === toChapter ? { ...ch, photoIds: [...ch.photoIds.filter((x) => x !== pid), pid] } : { ...ch, photoIds: ch.photoIds.filter((x) => x !== pid) })),
      loose: toChapter === LOOSE ? [...(c.loose ?? []).filter((x) => x !== pid), pid] : (c.loose ?? []).filter((x) => x !== pid),
    }));

  const swap = (ids: string[], pid: string, by: number) => {
    const next = [...ids];
    const i = next.indexOf(pid);
    const j = i + by;
    if (i < 0 || j < 0 || j >= next.length) return ids;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  const shift = (chapterId: string, pid: string, by: number) =>
    edit((c) =>
      chapterId === LOOSE
        ? { ...c, loose: swap(c.loose ?? [], pid, by) }
        : { ...c, chapters: c.chapters.map((ch) => (ch.id === chapterId ? { ...ch, photoIds: swap(ch.photoIds, pid, by) } : ch)) },
    );
  const groups = [
    ...draft.chapters.map((ch, ci) => ({ id: ch.id, title: ch.heading || `Moment ${ci + 1}`, num: `${ci + 1}.`, ids: ch.photoIds, empty: "No photos with this moment." })),
    ...((draft.loose ?? []).length ? [{ id: LOOSE, title: "Not with a moment", num: "", ids: draft.loose ?? [], empty: "" }] : []),
  ];

  async function remove(pid: string) {
    if (!window.confirm("Remove this photo from the gift? It's deleted from storage too.")) return;
    setErr(null);
    try {
      onServer(await api(`/api/gifts/${gift.id}/photos/${pid}`, token, { method: "DELETE" }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't remove it.");
    }
  }

  async function replace(file: File) {
    const pid = replacing.current;
    if (!pid) return;
    setErr(null);
    const form = new FormData();
    try {
      form.append("photos", await shrinkPhoto(file));
      form.append("replaceId", pid);
      const res = await api<{ gift: StudioGift; rejected: { name: string; reason: string }[] }>(`/api/gifts/${gift.id}/photos`, token, { method: "POST", body: form });
      if (res.rejected.length) setErr(`${res.rejected[0].name} ${res.rejected[0].reason}.`);
      onServer(res.gift);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't replace it.");
    } finally {
      replacing.current = null;
      if (replaceInput.current) replaceInput.current.value = "";
    }
  }

  return (
    <div>
      <input ref={replaceInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" aria-label="Choose a replacement photo" onChange={(e) => e.target.files?.[0] && replace(e.target.files[0])} />
      {err && (
        <p className="mb-4 text-sm text-warn" role="alert">
          {err}
        </p>
      )}
      {gift.photos.length > 0 && (
        <p className="mb-5 text-sm text-ink-soft">Put a photo with the moment it belongs to, or leave it loose: loose photos are shown together. Tap a photo to choose what must never be cropped out.</p>
      )}

      {groups.map((ch) => (
        <section key={ch.id} className="mb-7">
          <p className="text-[0.95rem] font-semibold">
            {ch.num && <span className="text-accent">{ch.num}</span>} {ch.title}
          </p>
          {ch.id === LOOSE && <p className="mt-1 text-sm text-muted">Shown together as their own set of photographs.</p>}
          {ch.ids.length === 0 && ch.empty && <p className="mt-1 text-sm text-muted">{ch.empty}</p>}
          <ul className="mt-3 space-y-4">
            {ch.ids.map((pid, i) => (
              <li key={pid} className="rounded-xl border border-line p-2.5">
                {focusing === pid ? (
                  <div>
                    <FocusPicker src={src(pid)} focus={draft.focus[pid] ?? "50% 50%"} onFocus={(f) => edit((c) => ({ ...c, focus: { ...c.focus, [pid]: f } }))} />
                    <div className="mt-2 flex justify-between text-xs">
                      <span className="text-muted">Tap the part that matters. The previews show the crops.</span>
                      <button type="button" className="font-semibold text-accent" onClick={() => setFocusing(null)}>
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <button type="button" className="h-24 w-20 shrink-0 overflow-hidden rounded-md bg-paper-deep" onClick={() => setFocusing(pid)} aria-label="Adjust the crop">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src(pid)} alt="" className="h-full w-full object-cover" style={{ objectPosition: draft.focus[pid] ?? "50% 50%" }} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <textarea
                        className="box min-h-0 text-sm"
                        rows={2}
                        maxLength={280}
                        value={draft.captions[pid] ?? ""}
                        placeholder="Caption"
                        onChange={(e) => edit((c) => ({ ...c, captions: { ...c.captions, [pid]: e.target.value } }), `caption:${pid}`)}
                        aria-label="Caption"
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
                        <button type="button" className="py-1 hover:text-accent disabled:opacity-30" disabled={i === 0} onClick={() => shift(ch.id, pid, -1)} aria-label="Move earlier">
                          ↑
                        </button>
                        <button type="button" className="py-1 hover:text-accent disabled:opacity-30" disabled={i === ch.ids.length - 1} onClick={() => shift(ch.id, pid, 1)} aria-label="Move later">
                          ↓
                        </button>
                        <select className="max-w-[8.5rem] bg-transparent py-1 text-xs" value={ch.id} onChange={(e) => movePhoto(pid, e.target.value)} aria-label="Move to another moment">
                          {draft.chapters.map((x, xi) => (
                            <option key={x.id} value={x.id}>
                              With moment {xi + 1}
                            </option>
                          ))}
                          <option value={LOOSE}>Not with a moment</option>
                        </select>
                        <button type="button" className="py-1 hover:text-accent" onClick={() => setFocusing(pid)}>
                          Crop
                        </button>
                        <button
                          type="button"
                          className="py-1 hover:text-accent"
                          onClick={() => {
                            replacing.current = pid;
                            replaceInput.current?.click();
                          }}
                        >
                          Replace
                        </button>
                        <button type="button" className="py-1 text-muted hover:text-warn" onClick={() => remove(pid)}>
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="border-t border-line pt-5">
        {adding ? (
          <PhotoUploader gift={gift} token={token} onChange={onServer} />
        ) : (
          <button type="button" className="btn btn-line" onClick={() => setAdding(true)}>
            + Add more photos
          </button>
        )}
        <p className="mt-3 text-xs text-muted">New photos join the last moment. Move them from there.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Share                                                               */
/* ------------------------------------------------------------------ */

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SharePanel({ gift, token, shareUrl, onServer, onDeleted, onRewrite }: { gift: StudioGift; token: string; shareUrl: string; onServer: (g: StudioGift) => void; onDeleted: () => void; onRewrite: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [usePass, setUsePass] = useState(gift.hasPasscode);
  const [useReveal, setUseReveal] = useState(Boolean(gift.revealAt));
  const defaultReveal = gift.revealAt ?? (gift.answers.occasionDate ? `${gift.answers.occasionDate}T00:00` : null);
  const [reveal, setReveal] = useState(gift.revealAt ? toLocalInput(gift.revealAt) : (defaultReveal ?? ""));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [justSealed, setJustSealed] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // The Publish button sits low in a scrolled panel; bring "Sealed." and the link into view once it's live.
  useEffect(() => {
    if (justSealed) top.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [justSealed]);

  async function publish(publishIt: boolean) {
    setErr(null);
    if (publishIt && usePass && !gift.hasPasscode && passcode.trim().length < 4) return setErr("Choose a passcode of at least 4 characters, or turn the passcode off.");
    if (publishIt && useReveal && !reveal) return setErr("Pick a date and time, or turn the countdown off.");
    setBusy(true);
    try {
      const body: Record<string, unknown> = { publish: publishIt };
      if (!usePass) body.passcode = null;
      else if (passcode.trim()) body.passcode = passcode.trim();
      body.revealAt = useReveal && reveal ? new Date(reveal).toISOString() : null;
      const wasPublished = gift.published;
      onServer(await api(`/api/gifts/${gift.id}/publish`, token, { method: "POST", body: JSON.stringify(body) }));
      setPasscode("");
      if (publishIt && !wasPublished) setJustSealed(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't update.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  async function destroy() {
    setBusy(true);
    try {
      await api(`/api/gifts/${gift.id}`, token, { method: "DELETE" });
      onDeleted();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't delete.");
      setBusy(false);
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`I made something for you: ${shareUrl}`)}`;

  const publishButtons = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-ink" onClick={() => publish(true)} disabled={busy}>
        {busy ? "Saving…" : gift.published ? "Save settings" : `Publish for ${gift.recipientName}`}
      </button>
      {gift.published && (
        <button type="button" className="btn btn-quiet" onClick={() => publish(false)} disabled={busy}>
          Unpublish
        </button>
      )}
    </div>
  );

  return (
    <div ref={top} className="scroll-mt-5 space-y-8">
      {gift.published ? (
        <div className={justSealed ? "pop-in" : ""}>
          {justSealed && (
            <div className="mb-5 flex items-center gap-4 rounded-2xl bg-ink p-5 text-paper">
              <div className="relative size-14 shrink-0 [animation:pop_.6s_var(--ease-out)_.2s_both]" style={{ ["--g-accent" as string]: "#b43c66", ["--g-deep" as string]: "#2c1620" }}>
                <Seal letter={gift.recipientName.charAt(0).toUpperCase()} className="h-full w-full" />
              </div>
              <div>
                <p className="serif text-[1.8rem] leading-none">Sealed.</p>
                <p className="mt-1 text-sm text-paper/70">It&apos;s ready for {gift.recipientName}. Send it however you&apos;d send something that matters.</p>
              </div>
            </div>
          )}
          {!justSealed && <p className="serif text-[2rem] leading-tight">It&apos;s live.</p>}
          <div className="mt-4 flex items-stretch overflow-hidden rounded-lg border border-ink">
            <input readOnly value={shareUrl} className="min-w-0 flex-1 bg-card px-3 py-2 text-sm" onFocus={(e) => e.target.select()} aria-label="Gift link" />
            <button type="button" className="bg-ink px-4 text-sm font-semibold text-paper hover:bg-accent" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={whatsapp} target="_blank" rel="noreferrer" className="btn btn-ink min-h-10 px-4 text-sm">
              Send on WhatsApp
            </a>
            <a href={`/g/${gift.slug}`} target="_blank" rel="noreferrer" className="btn btn-line min-h-10 px-4 text-sm">
              Open it as they will ↗
            </a>
          </div>
        </div>
      ) : (
        <div>
          <p className="serif text-[2rem] leading-tight">Not sent yet.</p>
          <p className="mt-2 text-[0.98rem] leading-relaxed text-ink-soft">Publishing gives it a long private link. Nothing is visible to {gift.recipientName} until you send it.</p>
          {err && (
            <p className="mt-4 text-sm text-warn" role="alert">
              {err}
            </p>
          )}
          <div className="mt-5">{publishButtons}</div>
        </div>
      )}

      <p className="-mb-4 text-xs font-semibold uppercase tracking-wider text-muted">{gift.published ? "Settings" : "Optional, before or after you publish"}</p>

      <fieldset className="border-t border-line pt-5">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Passcode</span>
            <span className="block text-sm text-muted">They&apos;ll need it to open the gift. Capitals and spaces don&apos;t matter. Checked on our server, never in their browser.</span>
          </span>
          <input type="checkbox" role="switch" className="h-5 w-5 accent-[var(--accent)]" checked={usePass} onChange={(e) => setUsePass(e.target.checked)} />
        </label>
        {usePass && (
          <input className="box mt-3" value={passcode} maxLength={64} onChange={(e) => setPasscode(e.target.value)} placeholder={gift.hasPasscode ? "Set. Type a new one to change it." : "The name of your first dog"} aria-label="Passcode" />
        )}
      </fieldset>

      <fieldset className="border-t border-line pt-5">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Countdown until a set time</span>
            <span className="block text-sm text-muted">Until then the link shows a countdown, and nothing else.</span>
          </span>
          <input type="checkbox" role="switch" className="h-5 w-5 accent-[var(--accent)]" checked={useReveal} onChange={(e) => setUseReveal(e.target.checked)} />
        </label>
        {useReveal && <input type="datetime-local" className="box mt-3" value={reveal} onChange={(e) => setReveal(e.target.value)} aria-label="Reveal date and time" />}
        {useReveal && <p className="mt-2 text-xs text-muted">In your time zone.</p>}
      </fieldset>

      {gift.published && err && (
        <p className="text-sm text-warn" role="alert">
          {err}
        </p>
      )}

      {gift.published ? publishButtons : (usePass || useReveal) && publishButtons}

      <EditLink gift={gift} token={token} />

      <div className="space-y-4 border-t border-line pt-5 text-sm">
        <p className="text-muted">
          Anyone who has the link can open it, including people it gets forwarded to. A passcode keeps it to people who know the answer.
        </p>
        <p className="text-muted">
          {gift.published
            ? "It stays for as long as it's opened at least once every two years. If it goes two years unopened, videos and music are removed (each video keeps a still photo); after three years unopened, the gift is deleted."
            : "Unpublished gifts are kept for 90 days after your last change. Publishing keeps it for as long as it's opened at least once every two years."}
        </p>
        <button type="button" className="text-muted underline underline-offset-4 hover:text-ink" onClick={onRewrite}>
          Write the whole gift again from my answers
        </button>
        <div>
          {confirmDelete ? (
            <div className="rounded-lg border border-warn p-3">
              <p>
                Delete this gift and all {gift.photos.length} photos? This can&apos;t be undone, and the link stops working.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn min-h-9 bg-warn px-4 text-sm text-paper" onClick={destroy} disabled={busy}>
                  Delete for good
                </button>
                <button type="button" className="btn btn-quiet text-sm" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="text-muted underline underline-offset-4 hover:text-warn" onClick={() => setConfirmDelete(true)}>
              Delete this gift
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
