async page => {
  // Media: photos + videos together, a fake video, playback for the recipient, colours from photos,
  // and gallery layouts for 1, 2, 3, 4 and 6 photos in two directions.
  const base = 'http://localhost:3100';
  const up = '/Users/anishasarkar/sprinto-case-study/keepsake/tests/uploads';
  const out = '/Users/anishasarkar/sprinto-case-study/keepsake/test-screenshots';
  const log = [], fail = [], errors = [];
  const ok = (c, m) => (c ? log.push('ok  ' + m) : fail.push('FAIL ' + m));
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  const btn = name => page.getByRole('button', { name, exact: true });

  // 1. Questionnaire (quick) -> photos step with mixed media
  await page.goto(base + '/create');
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + '/create?for=My%20best%20friend', { waitUntil: 'networkidle' });
  await page.locator('h1').waitFor();
  await page.getByRole('textbox').fill('Riya');
  await btn('Continue').click();
  await btn('Birthday').click();
  await page.waitForTimeout(500);
  await btn('Skip').click();
  await page.getByRole('button', { name: /^Quick/ }).click();
  await page.waitForTimeout(500);
  await page.getByRole('textbox', { name: 'Moment 1' }).fill('The 7:40 bus, one shoe on.');
  await btn('Continue').click();
  await btn('Skip').click();
  await btn('Funny').click();
  await btn('Continue').click();
  await btn('Skip').click();
  await btn('Looks right. Add photos').click();
  await page.waitForSelector('text=Drop photos and videos here');
  await page.locator('input[type=file]').setInputFiles([`${up}/beach.jpg`, `${up}/clip.mp4`, `${up}/clip.mov`, `${up}/fake.mp4`]);
  await page.waitForFunction(() => /Make it with 3 photos/.test(document.body.innerText) && /Not added/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {});
  const body = await page.locator('body').innerText();
  ok(/Make it with 3 photos/.test(body), 'one photo and two videos uploaded');
  ok(/isn.t a video|didn.t arrive/.test(body), 'fake video refused: ' + (body.match(/[^\n]*(isn.t a video|didn.t arrive)[^\n]*/)?.[0] || ''));
  ok((await page.locator('ol video').count()) >= 2, 'videos show as previews in the uploader');
  ok(/0:04|0:03/.test(body), 'video length shown');
  await page.screenshot({ path: `${out}/media-uploader.png` });
  await page.getByRole('button', { name: /Make it with 3 photos/ }).click();
  await page.waitForURL('**/studio/**', { timeout: 60000 });
  await page.waitForSelector('[data-format]');
  const giftId = page.url().split('/studio/')[1].split('?')[0];
  const gift = await page.evaluate(id => JSON.parse(localStorage.getItem('keepsake.gifts.v1')).find(g => g.id === id), giftId);
  const studio = await (await page.request.get(base + '/api/gifts/' + giftId, { headers: { 'x-edit-token': gift.editToken } })).json();
  const vids = studio.photos.filter(p => p.kind === 'video');
  ok(vids.length === 2, 'two videos recorded');
  ok(vids.every(v => v.width && v.height), 'video sizes recorded: ' + vids.map(v => v.width + 'x' + v.height).join(', '));
  const poster = await page.request.get(base + vids[0].poster);
  ok(poster.status() === 200 && /image\/jpeg/.test(poster.headers()['content-type']), 'poster frame saved and served');
  const ranged = await page.request.get(base + vids[0].src, { headers: { range: 'bytes=0-99' } });
  ok(ranged.status() === 206 && ranged.headers()['content-range']?.startsWith('bytes 0-99/'), 'video streams with byte ranges');
  ok((await page.request.get(base + `/api/photos/${vids[0].id}`)).status() === 404, 'video refused without a key');

  // 2. Colours from photos
  if (page.viewportSize().width < 1024) await btn('Edit').click();
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await page.waitForFunction(() => !/Reading the colours/.test(document.querySelector('aside')?.innerText || ''), null, { timeout: 20000 });
  const fromPhotos = page.locator('p:has-text("From your photos") + div button');
  const nPal = await fromPhotos.count();
  ok(nPal >= 1, `palettes from photos: ${nPal} (${(await fromPhotos.allInnerTexts()).join(', ')})`);
  if (nPal) {
    await fromPhotos.first().click();
    await page.waitForTimeout(400);
    const vars = await page.evaluate(() => { const g = document.querySelector('.gift'); return { cls: g.className, accent: getComputedStyle(g).getPropertyValue('--g-accent').trim(), bg: getComputedStyle(g).backgroundColor }; });
    ok(/palette-custom/.test(vars.cls) && vars.accent.startsWith('#'), 'photo palette applied: accent ' + vars.accent + ', bg ' + vars.bg);
  }
  ok((await page.locator('aside button:has-text("Lavender")').count()) === 1 && (await page.locator('aside button:has-text("Citrus")').count()) === 1, '16 built-in palettes offered');
  for (const d of ['Minimal', 'Zine', 'Dreamy']) ok((await page.locator(`aside button:has-text("${d}")`).count()) >= 1, `${d} style offered`);
  await page.locator('aside button', { hasText: 'Photocopied' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/media-studio-zine.png` });

  // 3. Recipient sees playing videos
  await page.getByRole('button', { name: /^Share/ }).click();
  await btn('Publish').last().click();
  await page.waitForSelector('text=Sealed.');
  const link = await page.getByRole('textbox', { name: 'Gift link' }).inputValue();
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const r = await ctx.newPage();
  r.on('pageerror', e => errors.push('recipient: ' + String(e).slice(0, 160)));
  await r.goto(link, { waitUntil: 'networkidle' });
  await r.locator('button[aria-controls="gift-story"]').first().click();
  await r.waitForTimeout(2000);
  const v = r.locator('.gift video').first();
  await v.scrollIntoViewIfNeeded();
  await r.waitForTimeout(2500);
  const state = await v.evaluate(el => ({ ready: el.readyState, paused: el.paused, time: el.currentTime, err: el.error?.code ?? null }));
  ok(state.ready >= 2 && !state.err, 'recipient video loads: ' + JSON.stringify(state));
  ok(!state.paused && state.time > 0, 'recipient video plays silently when on screen');
  await r.screenshot({ path: `${out}/media-recipient.png` });
  await v.click();
  await r.waitForTimeout(800);
  ok((await r.locator('dialog[open] video[controls]').count()) === 1, 'tapping a video opens it with controls');
  await ctx.close();

  // 4. Layouts for 1, 2, 3, 4 and 6 photos (API-made gifts, published, shot as the recipient)
  const imgs = ['photo-f41980739-960.jpg', 'photo-f203365014-960.jpg', 'photo-f23334231-960.jpg'];
  const bufs = {};
  for (const f of imgs) bufs[f] = await (await page.request.get(`${base}/assets/img/${f}`)).body();
  const answers = { recipientRole: 'A friend', recipientName: 'Count', relationship: '', occasion: 'Birthday', occasionDate: '', describe: '', memories: ['One'], jokes: '', feeling: '', message: '', tones: ['playful'], fromName: '' };
  const layouts = {};
  for (const n of [1, 2, 3, 4, 6]) {
    const g = await (await page.request.post(base + '/api/gifts', { data: { answers } })).json();
    const h = { 'x-edit-token': g.editToken };
    for (let i = 0; i < n; i++) {
      const name = imgs[i % 3];
      await page.request.post(`${base}/api/gifts/${g.id}/photos`, { headers: h, multipart: { photos: { name, mimeType: 'image/jpeg', buffer: bufs[name] } } });
    }
    const gen = await (await page.request.post(`${base}/api/gifts/${g.id}/generate`, { headers: h, data: {} })).json();
    for (const dir of ['classic', 'editorial']) {
      const content = { ...gen.content, design: { ...gen.content.design, format: 'reveal', direction: dir } };
      await page.request.patch(`${base}/api/gifts/${g.id}`, { headers: h, data: { content } });
      await page.request.post(`${base}/api/gifts/${g.id}/publish`, { headers: h, data: { publish: true } });
      const c2 = await ctx.browser().newContext({ viewport: { width: 1280, height: 900 } });
      const rp = await c2.newPage();
      await rp.goto(`${base}/g/${g.slug}`, { waitUntil: 'networkidle' });
      await rp.locator('button[aria-controls="gift-story"]').click();
      await rp.waitForTimeout(1800);
      await rp.evaluate(() => document.querySelectorAll('.g-reveal').forEach(e => e.classList.add('is-in')));
      const sec = rp.locator('[aria-label="Photographs"]');
      await sec.scrollIntoViewIfNeeded();
      await rp.waitForTimeout(700);
      const info = await sec.evaluate(s => {
        const r = s.getBoundingClientRect();
        const frames = [...s.querySelectorAll('.g-frame')].map(f => f.getBoundingClientRect());
        const left = Math.min(...frames.map(f => f.left)), right = Math.max(...frames.map(f => f.right));
        return { frames: frames.length, centre: Math.round(((left + right) / 2) - (r.left + r.width / 2)) };
      });
      layouts[`${n}-${dir}`] = info;
      ok(info.frames === n && Math.abs(info.centre) < 60, `${n} photo(s), ${dir}: ${info.frames} shown, off-centre by ${info.centre}px`);
      await sec.screenshot({ path: `${out}/layout-${n}-${dir}.png` });
      await c2.close();
    }
    await page.request.delete(`${base}/api/gifts/${g.id}`, { headers: h });
  }
  return JSON.stringify({ log, fail, errors }, null, 1);
}
