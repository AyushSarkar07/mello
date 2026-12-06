import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import GiftStory from "@/components/GiftStory";
import { EXAMPLES, examplePhotos } from "@/lib/example";

/** An example gift with no page chrome, shown inside the phone on the landing page. */
export const metadata: Metadata = { title: "Example", robots: { index: false } };

export function generateStaticParams() {
  return EXAMPLES.map((e) => ({ key: e.key }));
}

async function Embedded({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const e = EXAMPLES.find((x) => x.key === key);
  if (!e) notFound();
  return <GiftStory content={e.content} photos={examplePhotos} recipientName={e.recipientName} occasionLine={e.occasionLine} mode="recipient" />;
}

export default function Embed({ params }: PageProps<"/embed/[key]">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<div className="min-h-svh" />}>
        <Embedded params={params} />
      </Suspense>
    </main>
  );
}
