import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Newsreader, Host_Grotesk, JetBrains_Mono, Caveat, Instrument_Serif, Bricolage_Grotesque, Courier_Prime } from "next/font/google";
import "./globals.css";

// The gift's own voice: Cormorant for headings, Newsreader for the letter, Caveat for handwriting.
const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const hand = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["400", "600"],
});

const letter = Newsreader({
  variable: "--font-letter",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const ui = Host_Grotesk({
  variable: "--font-ui",
  subsets: ["latin"],
});

// Mello's own display face, and the editorial and cinematic directions.
const serif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

// The playful direction.
const chunky = Bricolage_Grotesque({
  variable: "--font-chunky",
  subsets: ["latin"],
  weight: ["400", "600", "800"],
});

// The nostalgic direction.
const typewriter = Courier_Prime({
  variable: "--font-type",
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Absolute URLs for link previews (WhatsApp needs them). Vercel provides the production domain.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Mello", template: "%s · Mello" },
  description: "Tell Mello about someone you care about, add your photographs, and send them a website made only for them.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#f9e0ed",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${letter.variable} ${ui.variable} ${mono.variable} ${hand.variable} ${serif.variable} ${chunky.variable} ${typewriter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
