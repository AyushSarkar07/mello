import Link from "next/link";
import GiftStory from "@/components/GiftStory";
import { EXAMPLES, examplePhotos, type Example } from "@/lib/example";

/** An example gift exactly as a recipient sees it, with a quiet way to make one. */
export default function ExampleGift({ example }: { example: Example }) {
  const others = EXAMPLES.filter((e) => e.key !== example.key);
  return (
    <main className="flex-1">
      <GiftStory
        content={example.content}
        photos={examplePhotos}
        recipientName={example.recipientName}
        occasionLine={example.occasionLine}
        mode="recipient"
        footer={
          <footer className="mx-auto max-w-3xl px-6 pb-20 pt-6 text-center">
            <p className="g-label">An example. Yours is made from your own words and photographs.</p>
            <Link href="/create" className="g-btn g-btn-primary mt-6">
              Make one for someone
            </Link>
            <p className="g-cap mt-10">Or see how another one looks:</p>
            <ul className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2">
              {others.map((e) => (
                <li key={e.key}>
                  <Link href={`/example/${e.key}`} className="g-body underline decoration-[var(--g-line)] underline-offset-4 hover:decoration-current">
                    {e.label}
                  </Link>
                </li>
              ))}
            </ul>
          </footer>
        }
      />
    </main>
  );
}
