"use client";

import type { StudioGift } from "@/lib/schema";

/** Gifts this browser created. The edit token is the only key to editing a gift. */
export type SavedGift = { id: string; editToken: string; recipientName: string; createdAt: string };

const KEY = "keepsake.gifts.v1";

export function savedGifts(): SavedGift[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedGift[]) : [];
  } catch {
    return [];
  }
}

export function rememberGift(g: SavedGift) {
  try {
    const all = savedGifts().filter((x) => x.id !== g.id);
    localStorage.setItem(KEY, JSON.stringify([g, ...all]));
  } catch {
    /* storage unavailable: the studio URL still carries the key */
  }
}

export function forgetGift(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(savedGifts().filter((x) => x.id !== id)));
  } catch {
    /* ignore */
  }
}

export function tokenFor(id: string): string | null {
  return savedGifts().find((g) => g.id === id)?.editToken ?? null;
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A dropped connection or a gateway timeout: the request may never have arrived. */
export const isNetworkFailure = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504) && !e.code;

async function once<T>(path: string, token: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("x-edit-token", token);
  if (init.body && !(init.body instanceof FormData)) headers.set("content-type", "application/json");
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "We lost the connection for a moment. Nothing was lost; try again.");
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) throw new ApiError(res.status, data.error || (res.status >= 502 ? "We lost the connection for a moment. Nothing was lost; try again." : "Something went wrong."), data.code);
  return data as T;
}

/**
 * Calls the API with the creator's key. Reads and saves that are safe to repeat (GET, PATCH
 * with a full value, DELETE) are retried quietly if the connection drops.
 */
export async function api<T = StudioGift>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const repeatable = method === "GET" || method === "PATCH" || method === "DELETE";
  for (let attempt = 0; ; attempt++) {
    try {
      return await once<T>(path, token, init);
    } catch (e) {
      if (!repeatable || attempt >= 2 || !isNetworkFailure(e)) throw e;
      await sleep(800 * (attempt + 1));
    }
  }
}

/**
 * An AI change (edit or rewrite). These aren't safe to blindly resend, since "shorter" twice is
 * shorter still. So if the connection drops, first ask the server whether the change already
 * landed; only if it didn't, send it once more.
 */
export async function aiChange(path: string, token: string, giftId: string, body: unknown, landed: (g: StudioGift) => boolean): Promise<StudioGift> {
  const init: RequestInit = { method: "POST", body: JSON.stringify(body) };
  try {
    return await once<StudioGift>(path, token, init);
  } catch (e) {
    if (!isNetworkFailure(e)) throw e;
  }
  await sleep(2500);
  const now = await api<StudioGift>(`/api/gifts/${giftId}`, token).catch(() => null);
  if (now && landed(now)) return now;
  return once<StudioGift>(path, token, init);
}

/** The studio's URL for a photo, as the server signed it. */
export const photoSrc = (gift: Pick<StudioGift, "photos">, photoId: string) => gift.photos.find((p) => p.id === photoId)?.src ?? "";

export function occasionLine(answers: { occasion: string; recipientName: string }) {
  const o = answers.occasion.trim();
  return o ? `${o} · for ${answers.recipientName}` : `For ${answers.recipientName}`;
}
