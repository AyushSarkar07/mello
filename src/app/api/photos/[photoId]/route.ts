import { getStore } from "@/lib/store";
import { recipientState } from "@/lib/access";
import { photoViewKey, safeEqual } from "@/lib/ids";

/**
 * Streams a photo after checking who is asking:
 *  - ?c=<view key>   the creator, in the studio (a per-photo key derived from the edit token)
 *  - ?s=<slug>       a recipient, only once the gift is published, revealed and unlocked
 */
export async function GET(req: Request, ctx: RouteContext<"/api/photos/[photoId]">) {
  const notFound = () => new Response("Not found", { status: 404 });
  try {
    const { photoId } = await ctx.params;
    const url = new URL(req.url);
    const key = url.searchParams.get("c");
    const slug = url.searchParams.get("s");
    const store = getStore();
    const photo = await store.getPhoto(photoId);
    if (!photo) return notFound();
    const gift = await store.getGift(photo.giftId);
    if (!gift) return notFound();

    let allowed = false;
    const cache = "private, no-store";
    if (key && safeEqual(key, photoViewKey(photo.id, gift.editToken))) allowed = true;
    else if (slug && slug === gift.slug && (await recipientState(gift)) === "open") {
      // no-store: unpublishing or changing the passcode takes effect on the very next view.
      allowed = true;
    }
    if (!allowed) return notFound();

    if (photo.mimeType.startsWith("video/") || photo.mimeType.startsWith("audio/")) {
      if (url.searchParams.get("poster")) {
        const poster = await store.readPoster(photo);
        if (!poster) return notFound();
        return new Response(new Uint8Array(poster), { headers: { "content-type": "image/jpeg", "cache-control": cache, "x-content-type-options": "nosniff" } });
      }
      // Same access check as photos, then a short-lived direct link: browsers need byte ranges
      // (seeking, iPhone playback) that storage serves far better than a function can.
      const direct = await store.mediaUrl(photo, 2 * 3600);
      if (direct) return new Response(null, { status: 302, headers: { location: direct, "cache-control": cache } });
      const all = await store.readPhotoBytes(photo);
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
      if (m) {
        const start = m[1] ? Number(m[1]) : Math.max(0, all.length - Number(m[2]));
        const end = m[1] && m[2] ? Math.min(Number(m[2]), all.length - 1) : all.length - 1;
        if (start >= all.length || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${all.length}` } });
        return new Response(new Uint8Array(all.subarray(start, end + 1)), {
          status: 206,
          headers: { "content-type": photo.mimeType, "content-range": `bytes ${start}-${end}/${all.length}`, "accept-ranges": "bytes", "content-length": String(end - start + 1), "cache-control": cache },
        });
      }
      return new Response(new Uint8Array(all), { headers: { "content-type": photo.mimeType, "accept-ranges": "bytes", "cache-control": cache } });
    }

    const bytes = await store.readPhotoBytes(photo);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": photo.mimeType,
        "cache-control": cache,
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    console.error(e);
    return notFound();
  }
}
