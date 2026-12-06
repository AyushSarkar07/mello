# Browser tests

Run with the Playwright CLI against `npm run dev` on port 3100, with `AI_PROVIDER=fixture`
(set in `.env.development.local`) so the writer is deterministic and needs no key.

```bash
playwright-cli -s=t open --browser=chrome
playwright-cli -s=t --raw run-code --filename=tests/site.playwright.js
playwright-cli -s=t --raw run-code --filename=tests/journey.playwright.js
```

- `site.playwright.js`: landing links, the live example switcher, `?for=`, every example, the unknown-link page.
- `journey.playwright.js`: the full journey: questionnaire (with refresh and edit-from-review), photo upload
  (including an invalid file), writing, design switches and undo, kept vs whole-gift vs scoped AI edits,
  modules, crop focus, publish with a passcode, the recipient opening it, hidden message, surprise, countdown.

Screenshots go to `test-screenshots/`.

Also:
- `media.playwright.js`: photos and videos together, a fake video, playback, colours from photos, layouts for 1 to 6 photos.
- `extras.playwright.js`: creation limit, passcode lockout, private edit link, music, the iPhone-video warning, link previews, credits.
- `dropped-connection.playwright.js`: lost requests and replies are retried or picked up, never applied twice.
- `cleanup.sh` (shell, against the local dev server): the daily clean-up sweeps a stray upload, and deleting a gift removes every file.

In production the clean-up runs daily at 03:30 UTC (vercel.json). To run it now: `vercel crons run /api/cron/cleanup`.
- `retention.sh` (shell, against the local dev server): every retention rule in `src/lib/retention.ts`, by ageing test gifts and running the clean-up.
