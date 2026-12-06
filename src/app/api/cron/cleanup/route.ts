import { getStore } from "@/lib/store";
import { saveContent, withoutPhoto } from "@/lib/gifts";
import { RETENTION, daysAgo } from "@/lib/retention";

export const maxDuration = 300;

/**
 * Daily clean-up, run by Vercel Cron (vercel.json). The rules live in lib/retention.ts:
 *  - stray files no gift uses:                       after 1 day
 *  - gifts started but never written:                after 14 days
 *  - written but never published:                    90 days after the last change
 *  - published, not opened for 2 years:              videos become their stills, music goes
 *  - published, not opened for 3 years:              the whole gift goes
 *  - hashed network addresses (hourly limit):        after 1 day
 * Opening a gift, or the creator opening the studio, resets the clock.
 *
 * Only Vercel's scheduler may run it: with CRON_SECRET set, Vercel sends it as a bearer token;
 * without one, the request must come from Vercel's cron user agent.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const allowed = secret ? req.headers.get("authorization") === `Bearer ${secret}` : /vercel-cron/i.test(req.headers.get("user-agent") ?? "");
  if (!allowed && process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });

  const store = getStore();
  const started = Date.now();
  const summary = { neverWritten: 0, unpublished: 0, idleGifts: 0, videosRetired: 0, musicRemoved: 0, strayFiles: 0, bytesFreed: 0, addressesForgotten: 0, ms: 0 };

  const remove = async (ids: string[], key: "neverWritten" | "unpublished" | "idleGifts") => {
    for (const id of ids) {
      try {
        await store.deleteGift(id);
        summary[key]++;
      } catch (e) {
        console.error("cleanup: could not delete", id, e);
      }
    }
  };
  await remove(await store.listGiftIds("never-written", daysAgo(RETENTION.neverWrittenDays, started), 200), "neverWritten");
  await remove(await store.listGiftIds("unpublished", daysAgo(RETENTION.unpublishedDays, started), 200), "unpublished");
  await remove(await store.listGiftIds("idle", daysAgo(RETENTION.idleGiftDays, started), 200), "idleGifts");

  // Idle for 2 years: keep the words, photos and a still of each video; let the heavy files go.
  for (const id of await store.listGiftIds("idle", daysAgo(RETENTION.idleMediaDays, started), 200)) {
    try {
      let gift = await store.getGift(id);
      if (!gift) continue;
      for (const v of (await store.listPhotos(id)).filter((p) => p.mimeType.startsWith("video/"))) {
        if (await store.readPoster(v)) await store.retireVideo(v);
        else {
          await store.deletePhoto(v);
          if (gift.content) gift = await saveContent(gift, withoutPhoto(gift.content, v.id), null);
        }
        summary.videosRetired++;
      }
      const music = (await store.listAudio?.(id)) ?? [];
      for (const a of music) await store.deletePhoto(a);
      if (music.length && gift.content?.modules.music) {
        await saveContent(gift, { ...gift.content, modules: { ...gift.content.modules, music: null } }, null);
        summary.musicRemoved++;
      }
    } catch (e) {
      console.error("cleanup: could not trim", id, e);
    }
  }

  try {
    const swept = await store.sweepOrphans(daysAgo(RETENTION.strayFileDays, started));
    summary.strayFiles = swept.files;
    summary.bytesFreed = swept.bytes;
  } catch (e) {
    console.error("cleanup: sweep failed", e);
  }
  try {
    summary.addressesForgotten = await store.forgetCreatorKeys(daysAgo(RETENTION.creatorKeyDays, started));
  } catch (e) {
    console.error("cleanup: could not clear addresses", e);
  }
  summary.ms = Date.now() - started;
  console.log("cleanup:", JSON.stringify(summary));
  return Response.json(summary);
}
