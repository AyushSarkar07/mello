import type { Metadata } from "next";
import CreateFlow from "@/components/CreateFlow";

export const metadata: Metadata = { title: "Create a gift" };

export default function CreatePage() {
  return <CreateFlow />;
}
