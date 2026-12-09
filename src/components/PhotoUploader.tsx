"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client";
import type { StudioGift } from "@/lib/schema";
import { shrinkPhoto, ShrinkError } from "@/lib/shrink";
import { put } from "@/lib/upload";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const ACCEPT = [...IMAGE_TYPES, ...VIDEO_TYPES].join(",");
const MAX_IMAGE_BYTES = 40 * 1024 * 1024; // before shrinking in the browser
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // about a minute at phone quality
const MAX_VIDEO_SECONDS = 120;
const MAX_ITEMS = 30;

type Props = {
  gift: StudioGift;
  token: string;
  onChange: (g: StudioGift) => void;
  /** The creator's moments, so each photo can be put with one. Omit to hide the choice. */
  moments?: string[];
  pins?: Record<string, number>;
  onPin?: (photoId: string, moment: number | null) => void;
};

type Pending = { key: string; name: string; preview: string; video: boolean; progress: number; error?: string };

const isVideo = (f: File) => VIDEO_TYPES.includes(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
const isImage = (f: File) => IMAGE_TYPES.includes(f.type) || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name);
const videoType = (f: File) => (VIDEO_TYPES.includes(f.type) ? f.type : /\.webm$/i.test(f.name) ? "video/webm" : /\.mov$/i.test(f.name) ? "video/quicktime" : "video/mp4");

/** Reads a video's size and length, and grabs a still frame for its poster, all in the browser. */
async function inspectVideo(file: File): Promise<{ width: number; height: number; seconds: number; poster: Blob | null }> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "metadata";
  v.src = url;
  try {
    await new Promise<void>((res, rej) => {
      v.onloadedmetadata = () => res();
      v.onerror = () => rej(new Error("unreadable"));
      setTimeout(() => rej(new Error("timeout")), 15000);
    });
    const width = v.videoWidth;
    const height = v.videoHeight;
    const seconds = v.duration;
    let poster: Blob | null = null;
    try {
      // Some recordings report an infinite or unknown length; seeking to NaN throws in Safari.
      v.currentTime = Number.isFinite(seconds) && seconds > 0 ? Math.min(0.5, seconds / 2) : 0.1;
      await new Promise<void>((res, rej) => {
        v.onseeked = () => res();
        setTimeout(() => rej(new Error("seek")), 8000);
      });
      const scale = Math.min(1, 1280 / Math.max(width, height));
      const c = document.createElement("canvas");
      c.width = Math.round(width * scale);
      c.height = Math.round(height * scale);
      c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
      poster = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
    } catch {
      // Some browsers can't decode the format (e.g. HEVC on older Chrome): upload without a still.
    }
    return { width, height, seconds: Number.isFinite(seconds) ? seconds : 0, poster };
  } catch {
    // The browser can't read it at all; the server still checks the file itself.
    return { width: 0, height: 0, seconds: 0, poster: null };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * iPhones record in HEVC ("High Efficiency") by default. Safari plays it everywhere, but many
 * Android phones and some browsers can't, so recipients there would see only the still frame.
 * The codec tag ("hvc1"/"hev1") sits in the file's header box, usually at one end of the file.
 */
async function isHevc(file: File): Promise<boolean> {
  const scan = async (blob: Blob) => {
    const text = new TextDecoder("latin1").decode(new Uint8Array(await blob.arrayBuffer()));
    return text.includes("hvc1") || text.includes("hev1");
  };
  const chunk = 2 * 1024 * 1024;
  if (file.size <= chunk * 2) return scan(file);
  return (await scan(file.slice(0, chunk))) || scan(file.slice(file.size - chunk));
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Upload, preview, describe, reorder and remove photos and videos. */
export default function PhotoUploader({ gift, token, onChange, moments = [], pins = {}, onPin }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const latest = useRef(gift);
  useEffect(() => {
    latest.current = gift;
  }, [gift]);
  const photos = [...gift.photos].sort((a, b) => a.displayOrder - b.displayOrder);
  const busy = pending.some((p) => !p.error && p.progress < 1);

  const patch = (key: string, p: Partial<Pending>) => setPending((all) => all.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function uploadImage(file: File, key: string) {
    const form = new FormData();
    form.append("photos", await shrinkPhoto(file));
    patch(key, { progress: 0.5 });
    const res = await api<{ gift: StudioGift; rejected: { name: string; reason: string }[] }>(`/api/gifts/${gift.id}/photos`, token, { method: "POST", body: form });
    if (res.rejected.length) throw new Error(`${res.rejected[0].name} ${res.rejected[0].reason}.`);
    latest.current = res.gift;
    onChange(res.gift);
  }

  async function uploadVideo(file: File, key: string) {
    const meta = await inspectVideo(file);
    if (/quicktime|mp4/.test(videoType(file)) && (await isHevc(file).catch(() => false))) {
      setNotes((n) => [
        ...n,
        `${file.name} is in iPhone's High Efficiency format. It's added, but some Android phones will only show a still of it. To be safe: on iPhone, Settings → Camera → Formats → Most Compatible, then record again, or share the clip through WhatsApp first and upload the copy it saves.`,
      ]);
    }
    if (meta.seconds > MAX_VIDEO_SECONDS) throw new Error(`${file.name} is ${fmtTime(meta.seconds)} long. Videos can be up to 2 minutes; trim it on your phone first.`);
    const sign = await api<{ photoId: string; storagePath: string; url: string; form: boolean }>(`/api/gifts/${gift.id}/videos`, token, {
      method: "POST",
      body: JSON.stringify({ type: videoType(file), size: file.size }),
    });
    // Always label the file: phones sometimes report no type, and storage only accepts video types.
    const typed = new File([file], file.name, { type: videoType(file) });
    await put(sign.url, typed, sign.form, token, (p) => patch(key, { progress: 0.05 + p * 0.85 }));
    const done = new FormData();
    done.append("storagePath", sign.storagePath);
    done.append("name", file.name);
    if (meta.width) done.append("width", String(meta.width));
    if (meta.height) done.append("height", String(meta.height));
    if (meta.poster) done.append("poster", new File([meta.poster], "poster.jpg", { type: "image/jpeg" }));
    const res = await api<{ gift: StudioGift }>(`/api/gifts/${gift.id}/videos/${sign.photoId}`, token, { method: "POST", body: done });
    if (meta.seconds) setDurations((d) => ({ ...d, [sign.photoId]: meta.seconds }));
    latest.current = res.gift;
    onChange(res.gift);
  }

  async function upload(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (!files.length) return;
    const problems: string[] = [];
    const room = MAX_ITEMS - latest.current.photos.length;
    const ok = files
      .filter((f) => {
        if (isVideo(f)) {
          if (f.size > MAX_VIDEO_BYTES) return void problems.push(`${f.name} is ${Math.round(f.size / 1048576)} MB. Videos can be up to 25 MB, about a minute; trim it on your phone first.`);
          return true;
        }
        if (!isImage(f)) return void problems.push(`${f.name} isn't a photo or video Mello can use (JPG, PNG, WebP, HEIC, MP4, MOV or WebM).`);
        if (f.size > MAX_IMAGE_BYTES) return void problems.push(`${f.name} is larger than 40 MB.`);
        return true;
      })
      .slice(0, Math.max(0, room));
    if (files.length - problems.length > room) problems.push(`A gift holds up to ${MAX_ITEMS} photos and videos, so ${files.length - problems.length - room} weren't added.`);
    setNotes(problems);
    if (!ok.length) return;

    const items: Pending[] = ok.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, preview: URL.createObjectURL(f), video: isVideo(f), progress: 0 }));
    setPending((p) => [...p, ...items]);
    // One at a time: each request stays under the host's size limit, and order is kept.
    for (let i = 0; i < ok.length; i++) {
      const it = items[i];
      try {
        if (it.video) await uploadVideo(ok[i], it.key);
        else await uploadImage(ok[i], it.key);
        setPending((all) => all.filter((x) => x.key !== it.key));
        URL.revokeObjectURL(it.preview);
      } catch (e) {
        patch(it.key, { error: e instanceof ApiError || e instanceof ShrinkError || e instanceof Error ? e.message : "Upload failed." });
      }
    }
    if (input.current) input.current.value = "";
  }

  async function remove(id: string) {
    try {
      onChange(await api(`/api/gifts/${gift.id}/photos/${id}`, token, { method: "DELETE" }));
    } catch (e) {
      setNotes([e instanceof ApiError ? e.message : "Couldn't remove that."]);
    }
  }

  async function reorder(order: string[]) {
    onChange({ ...gift, photos: gift.photos.map((p) => ({ ...p, displayOrder: order.indexOf(p.id) })) });
    try {
      onChange(await api(`/api/gifts/${gift.id}/photos`, token, { method: "PATCH", body: JSON.stringify({ order }) }));
    } catch {
      setNotes(["Couldn't save the new order."]);
    }
  }

  function move(id: string, by: number) {
    const ids = photos.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder(ids);
  }

  async function describe(id: string, description: string) {
    const current = gift.photos.find((p) => p.id === id);
    if (!current || current.description === description) return;
    try {
      onChange(await api(`/api/gifts/${gift.id}/photos`, token, { method: "PATCH", body: JSON.stringify({ descriptions: { [id]: description } }) }));
    } catch {
      setNotes(["Couldn't save that description."]);
    }
  }

  const count = photos.length;
  return (
    <div>
      <div
        onDragOver={(e) => {
          if (dragId) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (dragId) return;
          e.preventDefault();
          setDragOver(false);
          upload(e.dataTransfer.files);
        }}
        className={`relative overflow-hidden rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors sm:py-12 ${dragOver ? "border-accent bg-accent-tint/60" : "border-ink/20 bg-card/50"}`}
      >
        <div className="mx-auto mb-4 flex w-fit -space-x-3" aria-hidden="true">
          {["-rotate-6", "rotate-3", "-rotate-1"].map((r, i) => (
            <span key={i} className={`grid h-14 w-12 place-items-center rounded-md border-2 border-white bg-paper-deep shadow-sm ${r}`}>
              {i === 2 ? (
                <svg viewBox="0 0 16 16" className="size-4 text-accent">
                  <path d="M5 3v10l8-5z" fill="currentColor" />
                </svg>
              ) : null}
            </span>
          ))}
        </div>
        <p className="serif text-[1.9rem] leading-none">Drop photos and videos here</p>
        <button type="button" className="btn btn-ink mt-5" onClick={() => input.current?.click()} disabled={count >= MAX_ITEMS}>
          {count ? "Add more" : "Choose from your phone"}
        </button>
        <p className="mt-4 text-xs text-muted">
          Photos (JPG, PNG, WebP, iPhone HEIC) and short videos up to 25 MB (about a minute) · {count} of {MAX_ITEMS}
        </p>
        <input ref={input} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => e.target.files && upload(e.target.files)} aria-label="Choose photos or videos to upload" />
      </div>

      {notes.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-warn" role="alert">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}

      {(count > 0 || pending.length > 0) && (
        <ol className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li
              key={p.id}
              draggable
              onDragStart={() => setDragId(p.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragId || dragId === p.id) return;
                const ids = photos.map((x) => x.id).filter((x) => x !== dragId);
                ids.splice(ids.indexOf(p.id), 0, dragId);
                setDragId(null);
                reorder(ids);
              }}
              className={`group pop-in ${dragId === p.id ? "opacity-40" : ""}`}
            >
              <div className="relative aspect-[4/5] cursor-grab overflow-hidden rounded-xl bg-paper-deep active:cursor-grabbing">
                {p.kind === "video" ? (
                  <video src={`${p.src}#t=0.1`} poster={p.poster ?? undefined} muted playsInline preload="metadata" className="h-full w-full object-cover" onLoadedMetadata={(e) => {
                      const seconds = e.currentTarget.duration; // read now: the event is gone by the time state updates run
                      setDurations((d) => ({ ...d, [p.id]: seconds }));
                    }} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.src} alt="" className="h-full w-full object-cover" draggable={false} />
                )}
                <span className="absolute left-2 top-2 rounded-full bg-paper/90 px-2 py-0.5 text-xs font-semibold tabular-nums">{i === 0 ? "First" : i + 1}</span>
                {p.kind === "video" && (
                  <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                    <svg viewBox="0 0 16 16" className="size-2.5" aria-hidden="true">
                      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
                    </svg>
                    {durations[p.id] && Number.isFinite(durations[p.id]) ? fmtTime(durations[p.id]) : "Video"}
                  </span>
                )}
                <button
                  type="button"
                  className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-paper/90 text-sm opacity-100 shadow-sm transition hover:bg-warn hover:text-paper sm:opacity-0 sm:group-hover:opacity-100"
                  onClick={() => remove(p.id)}
                  aria-label={`Remove ${p.kind === "video" ? "video" : "photo"} ${i + 1}`}
                >
                  ✕
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted">
                <button type="button" className="rounded px-2 py-1.5 hover:bg-card hover:text-ink disabled:opacity-30" onClick={() => move(p.id, -1)} disabled={i === 0} aria-label="Move earlier">
                  ← Earlier
                </button>
                <button type="button" className="rounded px-2 py-1.5 hover:bg-card hover:text-ink disabled:opacity-30" onClick={() => move(p.id, 1)} disabled={i === photos.length - 1} aria-label="Move later">
                  Later →
                </button>
              </div>
              <textarea
                className="box mt-1 min-h-0 text-sm"
                rows={2}
                maxLength={400}
                placeholder="What's happening here? (helps place it)"
                defaultValue={p.description}
                onBlur={(e) => describe(p.id, e.target.value.trim())}
                aria-label={`Description for ${p.kind === "video" ? "video" : "photo"} ${i + 1}`}
              />
              {onPin && moments.some((m) => m.trim()) && (
                <select
                  className={`box mt-1.5 min-h-0 py-1.5 text-sm ${pins[p.id] !== undefined ? "border-accent text-ink" : "text-muted"}`}
                  value={pins[p.id] ?? ""}
                  onChange={(e) => onPin(p.id, e.target.value === "" ? null : Number(e.target.value))}
                  aria-label={`Which moment ${p.kind === "video" ? "video" : "photo"} ${i + 1} goes with`}
                >
                  <option value="">No particular moment</option>
                  {moments.map((m, mi) =>
                    m.trim() ? (
                      <option key={mi} value={mi}>
                        With moment {mi + 1}: {m.trim().slice(0, 32)}
                        {m.trim().length > 32 ? "…" : ""}
                      </option>
                    ) : null,
                  )}
                </select>
              )}
            </li>
          ))}
          {pending.map((it) => (
            <li key={it.key} className="pop-in">
              <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-paper-deep">
                {it.video ? (
                  <video src={it.preview} muted playsInline preload="metadata" className="h-full w-full object-cover opacity-60" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.preview} alt="" className="h-full w-full object-cover opacity-60" />
                )}
                <div className="absolute inset-x-3 bottom-3">
                  {it.error ? (
                    <p className="rounded-lg bg-paper/95 p-2 text-xs text-warn" role="alert">
                      {it.error}
                    </p>
                  ) : (
                    <div className="h-1.5 overflow-hidden rounded-full bg-paper/70" role="progressbar" aria-label={`Uploading ${it.name}`} aria-valuenow={Math.round(it.progress * 100)}>
                      <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.max(6, it.progress * 100)}%` }} />
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="truncate">{it.error ? "Not added" : it.video ? "Uploading video…" : "Uploading…"}</span>
                {it.error && (
                  <button type="button" className="font-semibold text-ink underline underline-offset-2" onClick={() => setPending((all) => all.filter((x) => x.key !== it.key))}>
                    Dismiss
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {busy && <p className="sr-only" role="status">Uploading</p>}
      {count > 1 && <p className="mt-5 text-xs text-muted">Drag to reorder. The first one leads the story.</p>}
    </div>
  );
}
