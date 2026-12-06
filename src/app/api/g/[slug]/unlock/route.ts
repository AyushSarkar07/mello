import { cookies } from "next/headers";
import { getStore } from "@/lib/store";
import { unlockCookieName } from "@/lib/access";
import { unlockSignature, verifyPasscode } from "@/lib/ids";

/** After this many wrong guesses in a row, guessing pauses; each further miss doubles the pause. */
const FREE_TRIES = 5;
const BASE_LOCK_MS = 5 * 60_000;
const MAX_LOCK_MS = 6 * 60 * 60_000;

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));

export async function POST(req: Request, ctx: RouteContext<"/api/g/[slug]/unlock">) {
  const { slug } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { passcode?: string } | null;
  const store = getStore();
  const gift = await store.getGiftBySlug(slug);
  if (!gift || !gift.published || !gift.passcodeHash) {
    return Response.json({ error: "This gift isn't available." }, { status: 404 });
  }

  const lockedFor = gift.unlockLockedUntil ? new Date(gift.unlockLockedUntil).getTime() - Date.now() : 0;
  if (lockedFor > 0) {
    return Response.json(
      { error: `Too many tries. Take a breath and try again in ${minutes(lockedFor)} minute${minutes(lockedFor) === 1 ? "" : "s"}.`, code: "locked" },
      { status: 429, headers: { "retry-after": String(Math.ceil(lockedFor / 1000)) } },
    );
  }

  const code = body?.passcode?.trim() ?? "";
  // A small fixed delay on every attempt makes scripted guessing slower still.
  await new Promise((r) => setTimeout(r, 400));
  if (!code || !verifyPasscode(code, gift.passcodeHash)) {
    const failures = (gift.unlockFailures ?? 0) + 1;
    const over = failures - FREE_TRIES;
    const lockMs = over >= 0 ? Math.min(MAX_LOCK_MS, BASE_LOCK_MS * 2 ** over) : 0;
    await store.updateGift(gift.id, { unlockFailures: failures, unlockLockedUntil: lockMs ? new Date(Date.now() + lockMs).toISOString() : null });
    const left = FREE_TRIES - failures;
    return Response.json(
      {
        error: lockMs
          ? `That's not it, and that was too many tries. Try again in ${minutes(lockMs)} minutes.`
          : left <= 2
            ? `That's not it. ${left} ${left === 1 ? "try" : "tries"} left before a short pause.`
            : "That's not it. Try again?",
        code: lockMs ? "locked" : undefined,
      },
      { status: lockMs ? 429 : 401 },
    );
  }

  if (gift.unlockFailures || gift.unlockLockedUntil) await store.updateGift(gift.id, { unlockFailures: 0, unlockLockedUntil: null });
  const jar = await cookies();
  jar.set(unlockCookieName(slug), unlockSignature(slug, gift.passcodeHash), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return Response.json({ ok: true });
}
