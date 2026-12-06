import type { Metadata } from "next";
import ExampleGift from "@/components/ExampleGift";
import { EXAMPLES } from "@/lib/example";

export const metadata: Metadata = { title: "An example gift" };

export default function ExamplePage() {
  return <ExampleGift example={EXAMPLES[0]} />;
}
