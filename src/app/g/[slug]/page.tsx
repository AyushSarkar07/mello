import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import GiftStory, { type StoryPhoto } from "@/components/GiftStory";
import { RevealGate, PasscodeGate } from "@/components/Gates";
import { getStore } from "@/lib/store";
import { recipientState } from "@/lib/access";
import { shouldMarkOpened } from "@/lib/retention";

// Gift pages are private: never indexed, never previewed with personal details.
export const metadata: Metadata = {
  title: "Something for you",
  description: "Someone made this for you.",
  robots: { index: false, follow: false, nocache: true },
  openGraph: { title: "Something for you", description: "Someone made this for you." },
};

async function Gift({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // If storage is unreachable, show the same quiet message rather than an error page.
  const gift = /^[A-Za-z0-9]{8,64}$/.test(slug)
    ? await Promise.resolve()
        .then(() => getStore().getGiftBySlug(slug))
        .catch(() => null)
    : null;
  if (!gift) return <Missing />;
  const store = getStore();
  const state = await recipientState(gift);

  if (state === "missing" || !gift || !gift.content) return <Missing />;

  const theme = gift.content.theme;
  const occasion = gift.occasion.trim();
  const occasionLine = occasion ? `${occasion} · for ${gift.recipientName}` : `For ${gift.recipientName}`;

  if (state === "scheduled") {
    return <RevealGate revealAt={gift.revealAt!} name={gift.recipientName} occasionLine={occasionLine} palette={theme.palette} type={theme.type} direction={gift.content.design?.direction} custom={theme.custom} />;
  }
  if (state === "locked") {
    return <PasscodeGate slug={slug} name={gift.recipientName} palette={theme.palette} type={theme.type} direction={gift.content.design?.direction} custom={theme.custom} />;
  }

  // Being opened keeps a gift (and its videos) from ever expiring. Written at most twice a day.
  if (shouldMarkOpened(gift.lastOpenedAt)) await store.updateGift(gift.id, { lastOpenedAt: new Date().toISOString() }).catch(() => {});
  const photos = await store.listPhotos(gift.id);
  const map: Record<string, StoryPhoto> = {};
  for (const p of photos) {
    const video = p.mimeType.startsWith("video/");
    map[p.id] = { src: `/api/photos/${p.id}?s=${slug}`, width: p.width, height: p.height, kind: video ? "video" : "image", poster: video ? `/api/photos/${p.id}?s=${slug}&poster=1` : undefined };
  }

  return (
    <GiftStory
      content={gift.content}
      photos={map}
      recipientName={gift.recipientName}
      occasionLine={occasionLine}
      mode="recipient"
      musicSrc={gift.content.modules.music ? `/api/photos/${gift.content.modules.music.photoId}?s=${slug}` : null}
      footer={
        <footer className="pb-12 text-center">
          <Link href="/" className="g-kicker hover:underline">
            Made with Mello
          </Link>
          <p className="mt-2">
            <Link href="/create" className="g-label underline decoration-[var(--g-line)] underline-offset-4 hover:decoration-current">
              Make one for someone you love
            </Link>
          </p>
        </footer>
      }
    />
  );
}

function Missing() {
  return (
    <div className="grain flex min-h-svh flex-col items-center justify-center px-8 text-center">
      <p className="kicker text-muted">Hmm</p>
      <h1 className="display mt-5 text-[clamp(2.4rem,7vw,4rem)]">There&apos;s nothing here yet.</h1>
      <p className="letter mt-5 max-w-md text-[1.15rem] text-ink-soft">
        This link might not be published yet, or it was taken down. If someone sent it to you, ask them to check.
      </p>
    </div>
  );
}

export default function GiftPage({ params }: PageProps<"/g/[slug]">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="min-h-svh" />}>
        <Gift params={params} />
      </Suspense>
    </main>
  );
}
