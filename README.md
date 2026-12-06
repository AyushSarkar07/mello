# Mello

Turn your memories, photographs and words into a small website made for one person.

A creator answers a short interview, adds photos, and an AI writer turns it into a title, an opening, chapters built from their memories, photo captions and a closing letter. They edit it by hand or in plain language ("make the ending softer"), then publish a private link, optionally with a passcode or a reveal time. The recipient opens a mobile-first, story-style page.

## The journey

| Screen | Route | What happens |
|---|---|---|
| Landing | `/` | Pitch, a live example gift in a phone, how it works, privacy in plain words |
| Example | `/example` | A full example gift (colour blocks stand in for photos) |
| Interview | `/create` | 12 one-at-a-time questions with progress, skip for optional ones, draft saved in the browser |
| Photos | `/create` (last step) | Drag-and-drop or pick multiple photos, preview, describe, reorder (drag or arrows), remove |
| Creation | `/create` | Calls the writer; honest fallback if no AI key; retry on failure |
| Studio | `/studio/[id]` | Live preview + Words / Photos / Ask for a change / Share panels, autosave |
| Recipient | `/g/[slug]` | Cover → story. Passcode gate and reveal countdown when set |

## How it is built

- **Next.js 16** (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · React 19
- **Storage**: Supabase Postgres + a private Storage bucket (`src/lib/store/supabase.ts`). Local fallback in `./.data/` when Supabase isn't configured (`src/lib/store/local.ts`).
- **AI**: Anthropic Claude or Google Gemini over plain HTTPS (`src/lib/ai/`). Two operations: **generate** and **edit**. Both return structured JSON that is validated with Zod and then repaired so every photo appears exactly once (`normalizeContent`). The page is rendered from that data by trusted React components; model output is never rendered as HTML.
- **No accounts.** Each gift has a random edit token kept in the creator's browser (and accepted as `?k=` on the studio URL). Recipients only ever see `/g/<16-char random slug>`.

### Writing rules the model is given

Only facts the creator supplied: no invented memories, places, dates or events; general beats invented. Write in the creator's voice; match the tone; a banned-phrase list for greeting-card clichés; plain text only. Edits change only the targeted section and keep every fact.

### Privacy

- API keys and the Supabase service key are server-only. RLS is on with no policies, so the public key can read nothing.
- Photos are in a private bucket and streamed through `/api/photos/[id]`, which checks either the creator's token, or that the gift is published, revealed and unlocked. Responses are `no-store`, so unpublishing or changing the passcode takes effect immediately.
- Recipient pages contain only the generated story, never the questionnaire answers. Pages are `noindex`, and link previews don't include names or photos.
- Uploads are checked by file signature (JPG/PNG/WebP), limited to 10 MB each and 30 per gift.
- Passcodes are hashed with scrypt. Unlock cookies are HMAC-signed and stop working if the passcode changes.
- Creators can delete a gift; that removes every photo file too.
- The UI says plainly that a private link isn't a guarantee: anyone it's forwarded to can open it.

## Run it locally

```bash
npm install
cp .env.example .env.local   # add an AI key; Supabase is optional locally
npm run dev
```

Open http://localhost:3000. With no Supabase keys, data goes to `./.data/` (git-ignored).

## Deploy to Vercel

1. Create a Supabase project. In the SQL editor, run `supabase/schema.sql` (tables, RLS, private `gift-photos` bucket).
2. Push this folder to GitHub and import it in Vercel (or run `vercel` here).
3. In Vercel → Settings → Environment Variables set: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_SECRET`, and `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`.
4. Deploy. The generate and edit routes allow up to 120 s (`maxDuration`); on the Hobby plan Vercel caps this lower, so keep the model fast (Gemini Flash or Claude Sonnet).

## Known limitations

- Uploads go through the app server. Vercel limits request bodies to about 4.5 MB, so large phone photos will be rejected in production. The fix is direct-to-Supabase signed uploads (or resizing in the browser) before launch.
- iPhone HEIC photos aren't accepted; users must share them as JPG.
- Editing is tied to the creating browser (or the `?k=` link). There's no account or "email me my link" yet.
- The local `.data/` store is for development only and doesn't work on Vercel.
- Reveal times use the creator's device time zone; the countdown shows in the recipient's.
- One template. The palette (5) and type mood (3) vary with the answers, and the photo layouts adapt to the number and shape of photos.
