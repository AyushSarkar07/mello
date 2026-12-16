import type { Metadata } from "next";
import Link from "next/link";
import Wordmark from "@/components/Wordmark";
import LiveExample from "@/components/landing/LiveExample";
import StudioDemo from "@/components/landing/StudioDemo";
import WelcomeBack from "@/components/landing/WelcomeBack";

export const metadata: Metadata = {
  title: { absolute: "Mello · Some things deserve more than a message" },
  description: "Tell Mello about someone you love and add your photographs. They get a website made only for them, sent as one link.",
};

const OCCASIONS = [
  { line: "For her thirtieth.", note: "A scrapbook of inside jokes", href: "/example/riya" },
  { line: "For thirty years together.", note: "A timeline, from the wedding to now", href: "/example/parents" },
  { line: "For the last day at work.", note: "A letter from the whole team", href: "/example/anika" },
  { line: "For the question.", note: "An envelope, opened slowly", href: "/example/zoya" },
  { line: "For no reason at all.", note: "Start your own", href: "/create" },
];

// The four most-chosen relationships, offered in the hero so the first tap is also the first answer.
const HERO_WHO = ["My mum", "My partner", "My best friend", "My dad"];

const WHO = ["My partner", "My best friend", "My mum", "My dad", "My grandparent", "My sibling", "A colleague"];

export default function Home() {
  return (
    <div className="landing flex-1 overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Wordmark />
          <nav className="flex items-center gap-1 sm:gap-6" aria-label="Main">
            <a href="#how" className="hidden text-sm text-ink-soft hover:text-ink sm:inline">
              How it works
            </a>
            <a href="#theirs" className="hidden text-sm text-ink-soft hover:text-ink sm:inline">
              What they get
            </a>
            <a href="#privacy" className="hidden text-sm text-ink-soft hover:text-ink md:inline">
              Privacy
            </a>
            <Link href="/create" className="btn btn-ink min-h-10 px-5 text-sm">
              Make one
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. The opening: the gift itself is the hero */}
        <section className="mx-auto grid max-w-7xl gap-x-16 gap-y-8 px-5 pb-20 pt-8 sm:px-8 sm:pt-12 lg:grid-cols-[1.1fr_1fr] lg:grid-rows-[auto_1fr] lg:pb-28 lg:pt-16" aria-labelledby="hero-h">
          <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
            <WelcomeBack />
            <p className="hand fade-in text-[1.55rem] text-accent sm:text-[1.9rem]">for the person you&apos;d write a book about</p>
            <h1 id="hero-h" className="serif fade-in mt-2 text-balance text-[clamp(3.1rem,8.2vw,7.6rem)] [animation-delay:60ms]">
              Some things deserve more than a message.
            </h1>
          </div>
          <div className="lg:col-start-1 lg:row-start-2">
            <p className="fade-in max-w-[34rem] text-pretty text-[1.15rem] leading-relaxed text-ink-soft [animation-delay:160ms] sm:text-[1.25rem]">
              Tell Mello about someone you love and add your photographs. They get a website made only for them: your words, your pictures, opened from one link.
            </p>
            <div className="fade-in mt-9 flex flex-wrap items-center gap-x-6 gap-y-4 [animation-delay:240ms]">
              <Link href="/create" className="btn btn-ink min-h-[3.4rem] px-7 text-[1rem]">
                Make one for someone
              </Link>
              <span className="text-sm text-muted">About five minutes. No account needed.</span>
            </div>
            <div className="fade-in mt-7 [animation-delay:300ms]">
              <p className="text-sm text-muted">Or start with who it&apos;s for:</p>
              <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Start a gift for">
                {HERO_WHO.map((w) => (
                  <li key={w}>
                    <Link href={`/create?for=${encodeURIComponent(w)}`} className="chip min-h-10 px-4 text-[0.95rem] hover:bg-ink hover:text-paper">
                      {w}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/create" className="chip min-h-10 px-4 text-[0.95rem] text-muted hover:bg-ink hover:text-paper">
                    Someone else
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div id="example" className="relative row-start-2 scroll-mt-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <p className="hand pointer-events-none absolute -left-4 top-10 hidden -rotate-6 text-[1.55rem] text-accent xl:block xl:-left-28" aria-hidden="true">
              it&apos;s real.
              <br />
              tap open it →
            </p>
            <LiveExample />
          </div>
        </section>

        {/* 2. How it gets made */}
        <section id="how" className="scroll-mt-16 border-t border-ink/10" aria-labelledby="how-h">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
            <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
              <h2 id="how-h" className="serif text-[clamp(2.6rem,5vw,4.4rem)]">
                You bring the memories.
              </h2>
              <p className="max-w-xl self-end text-[1.12rem] leading-relaxed text-ink-soft">
                Mello asks the way a friend would, writes from only what you said, and lays it out like something made by hand. You change anything you like.
              </p>
            </div>

            <ol className="mt-16 space-y-20 sm:mt-24 sm:space-y-28">
              <li className="grid items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
                <div>
                  <p className="hand text-[1.7rem] text-accent">first,</p>
                  <h3 className="serif mt-1 text-[clamp(2.2rem,4vw,3.4rem)]">Tell us about them, like you&apos;d tell a friend.</h3>
                  <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-ink-soft">One question at a time, and you can skip any of them. In a hurry, the quick version takes about three minutes.</p>
                </div>
                <div className="space-y-3 text-[1rem]" aria-hidden="true">
                  <p className="serif text-[1.7rem] leading-tight">What do you call her?</p>
                  <p className="max-w-sm rounded-2xl rounded-tl-sm bg-card px-4 py-3 text-ink-soft">Captain. She has never once known where we are.</p>
                  <p className="serif pt-4 text-[1.7rem] leading-tight">Tell me one moment with her.</p>
                  <p className="max-w-sm rounded-2xl rounded-tl-sm bg-card px-4 py-3 text-ink-soft">She ran for the 7:40 bus with one shoe on, and the driver waited.</p>
                </div>
              </li>
              <li className="grid items-center gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-20">
                <div className="relative order-2 h-64 lg:order-1" aria-hidden="true">
                  {[
                    ["/assets/img/photo-f41980739-500.jpg", "-rotate-6 left-0 top-6 w-44 sm:w-56"],
                    ["/assets/img/photo-f203365014-500.jpg", "rotate-3 left-28 top-0 w-44 sm:left-48 sm:w-56"],
                    ["/assets/img/photo-f24925565-500.jpg", "-rotate-2 left-12 top-24 w-44 sm:left-24 sm:w-56"],
                  ].map(([src, pos]) => (
                    <div key={src} className={`absolute bg-white p-1.5 pb-7 shadow-[0_14px_26px_-16px_rgb(44_22_32/.55)] ${pos}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    </div>
                  ))}
                </div>
                <div className="order-1 lg:order-2">
                  <p className="hand text-[1.7rem] text-accent">then,</p>
                  <h3 className="serif mt-1 text-[clamp(2.2rem,4vw,3.4rem)]">Add the photographs.</h3>
                  <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-ink-soft">Each one is placed beside the moment it belongs to, and cropped around what matters, which you choose.</p>
                </div>
              </li>
              <li className="grid items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
                <div>
                  <p className="hand text-[1.7rem] text-accent">and finally,</p>
                  <h3 className="serif mt-1 text-[clamp(2.2rem,4vw,3.4rem)]">Send one link.</h3>
                  <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-ink-soft">It opens on their phone, straight from the chat. No app, no sign-in.</p>
                </div>
                <div className="max-w-[19rem] rounded-2xl rounded-br-sm bg-[#dcf8c6] p-2 text-[0.92rem] text-[#111] shadow-sm lg:ml-12" aria-hidden="true">
                  <div className="overflow-hidden rounded-xl bg-white/80">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/assets/img/photo-f40532604-500.jpg" alt="" className="aspect-[2/1] w-full object-cover" loading="lazy" />
                    <p className="px-3 pt-2 font-semibold">Something for you</p>
                    <p className="px-3 pb-2 text-xs text-black/55">Someone made this for you.</p>
                  </div>
                  <p className="px-1.5 pt-2">Open it when you&apos;re alone 🙂</p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* 3. The writing studio */}
        <section className="bg-card/70" aria-labelledby="studio-h">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
            <p className="hand text-[1.8rem] text-accent">the studio</p>
            <h2 id="studio-h" className="serif mt-1 max-w-[18ch] text-[clamp(2.6rem,5vw,4.4rem)]">
              Tap any part. Say what you&apos;d change.
            </h2>
            <p className="mt-5 max-w-2xl text-[1.12rem] leading-relaxed text-ink-soft">
              Only the part you chose changes. Anything you wrote yourself stays exactly as you wrote it, and every change can be undone.
            </p>
            <div className="mt-14">
              <StudioDemo />
            </div>
          </div>
        </section>

        {/* 4. What the recipient gets */}
        <section id="theirs" className="scroll-mt-16 bg-ink text-paper" aria-labelledby="theirs-h">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-2 lg:gap-20">
            <div className="relative order-2 lg:order-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/img/photo-f58814361-960.jpg" alt="A sparkler burning at night" className="aspect-[4/5] w-full rounded-sm object-cover opacity-90" loading="lazy" />
              <p className="hand absolute -bottom-6 right-4 rotate-[-4deg] text-[2rem] text-rose-light">burnt fingers, no regrets</p>
            </div>
            <div className="order-1 lg:order-2">
              <p className="hand text-[1.8rem] text-rose-light">what they get</p>
              <h2 id="theirs-h" className="serif mt-3 text-[clamp(2.6rem,5vw,4.4rem)]">
                Something to open, not a page to scroll.
              </h2>
              <ul className="mt-10 divide-y divide-paper/15 border-y border-paper/15 text-[1.08rem]">
                {[
                  ["An envelope with their initial on the seal", "It opens when they're ready."],
                  ["Notes that unfold", "Small things, folded until they tap."],
                  ["A message to press and hold", "For the joke only they will get."],
                  ["A surprise that waits", "It only opens once they've read to the end."],
                  ["A card to keep", "Saved to their phone, long after the link."],
                ].map(([t, d]) => (
                  <li key={t} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <span className="font-semibold">{t}</span>
                    <span className="text-paper/65 sm:text-right">{d}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-paper/65">Every gift is laid out differently: a letter, a scrapbook, a timeline or a reveal, in the style that suits it.</p>
            </div>
          </div>
        </section>

        {/* 5. Occasions */}
        <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="for-h">
          <h2 id="for-h" className="hand text-[1.8rem] text-accent">
            made for
          </h2>
          <ul className="mt-6 border-t border-ink/15">
            {OCCASIONS.map((o) => (
              <li key={o.line} className="border-b border-ink/15">
                <Link href={o.href} className="group flex flex-col gap-1 py-6 sm:flex-row sm:items-baseline sm:justify-between sm:py-7">
                  <span className="serif text-[clamp(2.2rem,5.2vw,4.6rem)] transition-transform duration-500 [transition-timing-function:var(--ease-out)] group-hover:translate-x-3">{o.line}</span>
                  <span className="text-[0.95rem] text-ink-soft group-hover:text-accent">{o.note} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 6. Privacy, plainly */}
        <section id="privacy" className="scroll-mt-16 border-t border-ink/10 bg-paper-deep/50" aria-labelledby="privacy-h">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 sm:py-28 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="hand text-[1.8rem] text-accent">the private part</p>
              <h2 id="privacy-h" className="serif mt-3 text-[clamp(2.4rem,4.4vw,3.8rem)]">
                These are your photographs. Here&apos;s exactly what happens to them.
              </h2>
            </div>
            <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {[
                ["A link nobody can guess", "Each gift gets a long random address. It isn't listed anywhere or shown to search engines."],
                ["But a link can be forwarded", "Anyone who has it can open it. If that matters, add a passcode: it's checked on our server, not in their browser."],
                ["Locked until the day, if you like", "Set a time and the link shows only a countdown until then. The words and photos aren't sent before it."],
                ["Nothing made up", "The writing uses only what you told us. It won't invent places, dates or memories."],
                ["Yours to delete", "Delete a gift and every photo, video and song in it is deleted from storage straight away."],
                ["Kept while it matters", "A gift stays as long as it's opened at least once every two years. Unfinished drafts are cleared after 14 days."],
                ["Editing stays with you", "Only the browser that made a gift, or your private edit link, can change it."],
              ].map(([t, d]) => (
                <div key={t}>
                  <dt className="font-semibold">{t}</dt>
                  <dd className="mt-1.5 leading-relaxed text-ink-soft">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 7. The prompt */}
        <section className="mx-auto max-w-7xl px-5 py-28 text-center sm:px-8 sm:py-36" aria-labelledby="who-h">
          <h2 id="who-h" className="serif mx-auto max-w-[14ch] text-[clamp(3rem,7vw,6.4rem)]">
            Who would you make one for?
          </h2>
          <ul className="mx-auto mt-10 flex max-w-2xl flex-wrap justify-center gap-2.5">
            {WHO.map((w) => (
              <li key={w}>
                <Link href={`/create?for=${encodeURIComponent(w)}`} className="chip min-h-12 px-5 text-[1.02rem] hover:bg-ink hover:text-paper">
                  {w}
                </Link>
              </li>
            ))}
          </ul>
          <p className="hand mt-10 text-[1.8rem] text-accent">Make their day a little more special.</p>
        </section>
      </main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Wordmark />
          <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
            <Link href="/example" className="hover:text-ink">
              Examples
            </Link>
            <Link href="/create" className="hover:text-ink">
              Make one
            </Link>
            <a href="/credits.html" className="hover:text-ink">
              Photo credits
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
