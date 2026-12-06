# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Creators**: non-technical people who want to make something personal for someone they love: a partner, best friend, parent, sibling, colleague. Mostly on phones. Both young adults in urban India (sharing over WhatsApp) and English speakers anywhere; examples should mix Indian and global names and places.
- **Recipients**: the one person a gift is for. They open a link, usually from WhatsApp on a phone, often without warning, and they are not users of the product at all.

## Product Purpose

Mello turns a creator's memories, photographs and words into a small, private website made for one person, for a birthday, anniversary, proposal, farewell, friendship or no reason at all. Success is a recipient who feels seen ("I can't believe someone made this for me") and a creator who finished it in about fifteen minutes without designing anything.

Tagline (confirmed): **"Make their day a little more special."**
Landing headline (from brief): **"Some things deserve more than a message."**

## Positioning

Not a website builder. The creator is interviewed, not handed a canvas: a guided questionnaire, photos, then an AI writer that turns only their own facts into a story (title, opening, chapters from memories, captions, closing letter, theme). Editing is in plain language. The output is a gift, not a page.

## Operating Context

- Creator flow: landing → questionnaire (12 questions, one at a time) → photo upload (drag, describe, reorder) → AI creation → studio (live preview, edit words/photos, plain-language changes, tone) → share (private link, optional passcode, optional reveal time with countdown).
- Recipient flow: private link → opening cover → story → closing letter.
- No accounts: each gift is edited from the browser that made it (or a private edit link).

## Capabilities and Constraints

- Next.js 16 (App Router, Cache Components), TypeScript, Tailwind 4, React 19. Supabase for storage and photos in production; local `.data/` fallback in dev. Anthropic or Gemini for writing.
- The AI must never invent memories, places, dates or events; it writes general when facts are thin. Without an AI key the app offers the creator's own words, clearly labelled.
- One gift template, varied by palette and type mood. Images only (no video or voice) for now.
- Open: pricing is undecided. Make no price or "free" claims.

## Brand Commitments

- Name: **Mello** (replaces the working name "Keepsake").
- Tagline: "Make their day a little more special."

## Evidence on Hand

- No testimonials, customer counts, press or usage numbers exist. Do not fabricate any.
- Example gifts are illustrative and must be labelled as examples.

## Product Principles

1. The recipient's moment is the product; everything for the creator serves it.
2. Only the creator's truth: never invent a memory or a fact.
3. Interview, don't configure: questions over settings, plain language over controls.
4. Private by default, and honest about what private means.
5. Mobile first: the gift is opened on a phone.

## Accessibility & Inclusion

Readable on small phones, motion respects reduced-motion, all controls keyboard reachable, captions double as alt text.
