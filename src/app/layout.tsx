import type { Metadata, Viewport } from "next";
import { Host_Grotesk, Instrument_Serif } from "next/font/google";
import "./globals.css";

// Mello uses two typefaces only. Instrument Serif carries headlines, display lines and the
// handwritten touches (in italic); Host Grotesk carries everything else, letters included.
// globals.css maps the older role names (display, letter, hand, chunky, type, mono) onto these two.
const serif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const ui = Host_Grotesk({
  variable: "--font-ui",
  subsets: ["latin"],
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
    <html lang="en" className={`${serif.variable} ${ui.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
