async page => {
  const base = 'http://localhost:3100';
  const up = '/Users/anishasarkar/sprinto-case-study/keepsake/tests/uploads';
  const log = [], fail = [], errors = [];
  const ok = (c, m) => (c ? log.push('ok  ' + m) : fail.push('FAIL ' + m));
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  const answers = { recipientRole: 'A friend', recipientName: 'Extra', relationship: '', occasion: 'Birthday', occasionDate: '', describe: '', memories: ['The bus.'], jokes: 'Captain', feeling: '', message: '', tones: ['funny'], fromName: 'K' };
  const ip = '198.51.100.' + Math.floor(Math.random() * 200 + 20);
  const make = async (xff = ip) => (await page.request.post(base + '/api/gifts', { headers: { 'x-forwarded-for': xff }, data: { answers } }));

  // 1. Creation limit: 15 an hour per address, others unaffected
  const made = [];
  for (let i = 0; i < 15; i++) made.push(await (await make()).json());
  const sixteenth = await make();
  ok(made.every(g => g.id) && sixteenth.status() === 429, `16th gift in an hour refused (${sixteenth.status()}): ${(await sixteenth.json()).error}`);
  const other = await make(ip.replace(/\d+$/, '9'));
  ok(other.status() === 201, 'another address can still create');
  for (const g of [...made, await other.json()]) await page.request.delete(`${base}/api/gifts/${g.id}`, { headers: { 'x-edit-token': g.editToken } });

  // 2. A written, published gift with a passcode
  const g = await (await make('192.0.2.' + Math.floor(Math.random() * 200))).json();
  const h = { 'x-edit-token': g.editToken };
  await page.request.post(`${base}/api/gifts/${g.id}/generate`, { headers: h, data: {} });
  await page.request.post(`${base}/api/gifts/${g.id}/publish`, { headers: h, data: { publish: true, passcode: 'Moon River' } });
  const unlock = code => page.request.post(`${base}/api/g/${g.slug}/unlock`, { data: { passcode: code } });
  const msgs = [];
  for (let i = 1; i <= 5; i++) { const r = await unlock('wrong ' + i); msgs.push(r.status() + ' ' + (await r.json()).error); }
  ok(msgs.slice(0, 2).every(m => m.startsWith('401')), 'first wrong tries just say try again');
  ok(/1 try left/.test(msgs[3]), 'warns before the pause: ' + msgs[3]);
  ok(msgs[4].startsWith('429') && /minutes/.test(msgs[4]), 'paused after 5 wrong tries: ' + msgs[4]);
  const during = await unlock('moon river');
  ok(during.status() === 429, 'even the right passcode waits during the pause');
  await page.request.post(`${base}/api/gifts/${g.id}/publish`, { headers: h, data: { publish: true, passcode: 'Moon River' } });
  ok((await unlock('MOON  river')).status() === 200, 'setting the passcode again lifts the pause; capitals and spaces ignored');

  // 3. The private edit link opens the studio in a fresh browser
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 900 } });
  const s = await ctx.newPage();
  s.on('pageerror', e => errors.push('studio: ' + String(e).slice(0, 160)));
  await s.goto(`${base}/studio/${g.id}?k=${encodeURIComponent(g.editToken)}`, { waitUntil: 'networkidle' });
  await s.waitForSelector('[data-format]', { timeout: 20000 });
  ok(!s.url().includes('k='), 'key removed from the address bar after opening');
  ok(await s.evaluate(id => JSON.parse(localStorage.getItem('keepsake.gifts.v1') || '[]').some(x => x.id === id), g.id), 'this browser now remembers the gift');
  ok(await s.getByText('Save your edit link').isVisible(), 'edit link card shown until saved');
  await s.getByRole('button', { name: "I've saved it" }).click();
  ok(!(await s.getByText('Save your edit link').isVisible()), 'card goes away once saved');
  await s.getByRole('button', { name: /^Shared|^Share/ }).click();
  ok(await s.getByText('Your private edit link').isVisible(), 'edit link always available in Share');
  const wa = await s.getByRole('link', { name: 'Send to myself on WhatsApp' }).getAttribute('href');
  ok(decodeURIComponent(wa).includes(`/studio/${g.id}?k=`), 'WhatsApp-to-myself carries the edit link');

  // 4. Music: a real song works, a fake one is refused, and it plays once opened
  await s.getByRole('button', { name: 'Design', exact: true }).click();
  await s.locator('input[aria-label="Choose a song"]').setInputFiles(`${up}/fake.mp3`);
  await s.waitForFunction(() => /isn.t music|didn.t arrive/.test(document.querySelector('aside')?.innerText || ''), null, { timeout: 20000 }).catch(() => {});
  ok(/isn.t music/.test(await s.locator('aside').innerText()), 'fake song refused');
  await s.locator('input[aria-label="Choose a song"]').setInputFiles(`${up}/song.mp3`);
  await s.waitForSelector('aside audio[controls]', { timeout: 30000 });
  ok((await s.getByRole('textbox', { name: 'Song name' }).inputValue()) === 'song', 'song added with its name');
  const studio = await (await page.request.get(`${base}/api/gifts/${g.id}`, { headers: h })).json();
  ok(studio.musicSrc && !studio.photos.some(p => p.id === studio.content.modules.music.photoId), 'music kept out of the photo list');

  // 5. HEVC warning on upload
  await s.getByRole('button', { name: /^Photos/ }).click();
  const addMore = s.getByRole('button', { name: '+ Add more photos' });
  if (await addMore.isVisible()) await addMore.click();
  await s.locator('input[aria-label="Choose photos or videos to upload"]').setInputFiles(`${up}/hevc.mov`);
  await s.waitForFunction(() => /High Efficiency/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  ok(/High Efficiency/.test(await s.locator('body').innerText()), 'iPhone High Efficiency clip warned about');
  await ctx.close();

  // 6. Recipient: music starts on open, can be paused
  const rc = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const r = await rc.newPage();
  await r.goto(`${base}/g/${g.slug}`, { waitUntil: 'networkidle' });
  await r.getByRole('textbox').fill('moon river');
  await r.keyboard.press('Enter');
  await r.waitForSelector('[data-format]');
  await r.locator('button[aria-controls="gift-story"]').first().click();
  await r.waitForTimeout(2500);
  const playing = await r.evaluate(() => { const a = document.querySelector('audio'); return a && !a.paused && a.currentTime > 0; });
  ok(playing, 'music plays after they open it');
  await r.getByRole('button', { name: /Pause the music/ }).click();
  await r.waitForTimeout(1500);
  ok(await r.evaluate(() => document.querySelector('audio').paused), 'music pauses from the button');
  await rc.close();

  // 7. Link previews and credits
  const home = await (await page.request.get(base + '/')).text();
  const og = home.match(/property="og:image" content="([^"]+)"/)?.[1];
  ok(og && /^https?:\/\//.test(og) && (await page.request.get(og)).status() === 200, 'landing link preview image: ' + og);
  const gp = await (await page.request.get(`${base}/g/${g.slug}`)).text();
  const gog = gp.match(/property="og:image" content="([^"]+)"/)?.[1];
  ok(gog && /\/g\/[^/]+\/opengraph-image/.test(gog) && !/Extra|Moon/.test(gog), 'gift link preview is generic: ' + gog);
  ok(!/Extra/.test(gp.match(/<title>[^<]*<\/title>/)?.[0] || ''), 'gift page title has no name');
  const credits = await (await page.request.get(base + '/credits.html')).text();
  ok((credits.match(/<li>/g) || []).length === 8, 'credits list all 8 photos');

  await page.request.delete(`${base}/api/gifts/${g.id}`, { headers: h });
  return JSON.stringify({ log, fail, errors }, null, 1);
}
