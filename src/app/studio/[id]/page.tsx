import type { Metadata } from "next";
import { Suspense } from "react";
import Studio from "@/components/Studio";

export const metadata: Metadata = { title: "Your gift", robots: { index: false, follow: false } };

async function StudioRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Studio id={id} />;
}

export default function StudioPage({ params }: PageProps<"/studio/[id]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <StudioRoute params={params} />
    </Suspense>
  );
}
