import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import ExampleGift from "@/components/ExampleGift";
import { EXAMPLES } from "@/lib/example";

export const metadata: Metadata = { title: "An example gift" };

export function generateStaticParams() {
  return EXAMPLES.map((e) => ({ key: e.key }));
}

async function ByKey({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const example = EXAMPLES.find((e) => e.key === key);
  if (!example) notFound();
  return <ExampleGift example={example} />;
}

export default function ExampleByKey({ params }: PageProps<"/example/[key]">) {
  return (
    <Suspense fallback={<main className="min-h-svh flex-1" />}>
      <ByKey params={params} />
    </Suspense>
  );
}
