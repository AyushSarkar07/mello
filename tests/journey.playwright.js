async page => {
  const base = 'http://localhost:3100';
  const out = '/Users/anishasarkar/sprinto-case-study/keepsake/test-screenshots';
  const up = '/Users/anishasarkar/sprinto-case-study/keepsake/tests/uploads';
  const w = page.viewportSize().width;
  const log = [], fail = [], errors = [];
  const ok = (c, m) => (c ? log.push('ok  ' + m) : fail.push('FAIL ' + m));
  page.on('pageerror', e => errors.push(String(e).slice(0, 120) + ' @ ' + page.url().replace(base, '') + ' :: ' + (e.stack || '').split('\n').slice(0, 4).join(' | ').slice(0, 400)));
  const shot = n => page.screenshot({ path: `${out}/e2e-${w}-${n}.png` });
  const btn = name => page.getByRole('button', { name, exact: true });

  await page.goto(base + '/create');
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + '/create', { waitUntil: 'networkidle' });
  await shot('01-who');
  await btn('My best friend').click();
  await page.waitForTimeout(500);
  ok(/What do you call them/.test(await page.locator('h1').innerText()), 'chip auto-advances to name');
  await page.getByRole('textbox').fill('Riya');
  await btn('Continue').click();
  await btn('Birthday').click();
  await page.waitForTimeout(500);
  ok(/Which birthday/.test(await page.locator('h1').innerText()), 'conditional milestone question for birthday');
  await page.getByRole('textbox').fill('Her 26th');
  await btn('Continue').click();
  await shot('02-mode');
  await page.getByRole('button', { name: /Make it personal/ }).click();
  await page.waitForTimeout(500);
  ok(/end up in each other/.test(await page.locator('h1').innerText()), 'personal path asks relationship');
  // reload mid-way: progress must survive
  await page.reload({ waitUntil: 'networkidle' });
  ok(/end up in each other/.test(await page.locator('h1').innerText()), 'refresh resumes the same question');
  ok(await page.getByText('Picked up where you left off').isVisible(), 'resume notice shown');
  await page.getByRole('textbox').fill('Roommates in first year');
  await btn('Continue').click();
  await btn('Skip').click(); // describe
  const mems = page.getByRole('textbox', { name: /^Moment \d$/ });
  ok((await mems.count()) === 3, 'personal path shows three moments');
  await mems.nth(0).fill('She ran for the 7:40 bus with one shoe on and the driver waited.');
  await page.getByRole('textbox', { name: 'When moment 1 happened' }).fill('2019');
  await mems.nth(1).fill('Pondicherry, we lost the plan in the first hour and ate the same crepe three nights.');
  await shot('03-moments');
  await btn('Continue').click();
  await page.getByRole('textbox').fill('Captain, because she never knows where we are.');
  await btn('Continue').click();
  await page.getByRole('textbox').fill('You made a new city feel like home in a week.');
  await btn('Continue').click();
  await btn('Skip').click(); // feeling
  ok(!(await btn('Romantic').isVisible().catch(() => false)), 'romantic tone hidden for a friend');
  await btn('Funny').click();
  await btn('Playful').click();
  await btn('Continue').click();
  await btn('Skip').click(); // date
  await page.getByRole('textbox').fill('Kabir');
  await btn('Continue').click();
  await page.waitForTimeout(400);
  ok(/what you told me about Riya/.test(await page.locator('h1').innerText()), 'review screen');
  await shot('04-review');
  await page.getByRole('button', { name: 'Edit: What do you call them?' }).click();
  await page.getByRole('textbox').fill('Riya');
  await btn('Save').click();
  ok(/what you told me/.test(await page.locator('h1').innerText()), 'edit from review returns to review');

  await btn('Looks right. Add photos').click();
  await page.waitForSelector('text=Drop photos and videos here');
  await page.locator('input[type=file]').setInputFiles([`${up}/beach.jpg`, `${up}/coffee.jpg`, `${up}/cake.jpg`, `${up}/notes.jpg`]);
  await page.waitForFunction(() => /Make it with 3 photos/.test(document.body.innerText), null, { timeout: 30000 });
  await page.waitForFunction(() => /notes\.jpg/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  ok(/notes\.jpg/.test(await page.locator('body').innerText()), 'invalid upload rejected with a message: ' + ((await page.locator('ul[role=alert]').innerText().catch(() => '')) || '').slice(0, 90));
  await shot('05-photos');
  await page.getByRole('button', { name: /Make it with 3 photos/ }).click();
  await page.waitForTimeout(300);
  await shot('06-writing');
  await page.waitForURL('**/studio/**', { timeout: 60000 });
  await page.waitForSelector('[data-format]', { timeout: 20000 });
  await page.waitForTimeout(800);
  await shot('07-studio');
  const fmt = await page.getAttribute('[data-format]', 'data-format');
  ok(['scrapbook', 'reveal', 'timeline', 'letter'].includes(fmt), 'gift has a format: ' + fmt);
  ok((await page.getByText("It's written").isVisible()) || (await page.getByRole('status').filter({ hasText: /Tap Edit to change anything/ }).isVisible()), 'new-gift intro shown');

  // Design switches keep the words
  const before = await page.locator('[data-section="letter"]').first().innerText();
  if (w < 1024) await btn('Edit').click();
  await page.getByRole('button', { name: /The Timeline/ }).click();
  await page.getByRole('button', { name: /Cinematic/ }).click();
  await page.waitForTimeout(500);
  ok((await page.getAttribute('[data-format]', 'data-format')) === 'timeline', 'switched to timeline');
  ok((await page.getAttribute('[data-format]', 'data-direction')) === 'cinematic', 'switched to cinematic');
  if (w < 1024) await btn('Preview').click();
  await shot('08-timeline-cinematic');
  ok((await page.locator('[data-section="letter"]').first().innerText()) === before, 'words unchanged by design switch');
  await btn('Undo').first().click();
  await page.waitForTimeout(300);
  ok((await page.getAttribute('[data-format]', 'data-direction')) !== 'cinematic', 'undo restores direction');

  // Hand edit is kept; whole-gift AI edit changes the rest
  if (w < 1024) await btn('Edit').click();
  await page.getByRole('button', { name: 'Words', exact: true }).click();
  const letterBox = page.getByRole('textbox', { name: 'Letter' });
  await letterBox.fill('My own words, exactly as I wrote them.');
  await page.waitForTimeout(1500);
  await page.getByRole('textbox', { name: 'Describe the change' }).fill('Add more humour.');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Changed|Nothing needed/.test(document.body.innerText), null, { timeout: 30000 });
  ok((await letterBox.inputValue()) === 'My own words, exactly as I wrote them.', 'hand-edited letter kept through a whole-gift change');
  const closingField = await page.getByRole('textbox', { name: 'Big line' }).inputValue();
  ok(/\[Add more humour/.test(closingField), 'unkept closing changed by whole-gift change');
  ok((await page.getAttribute('[data-format]', 'data-format')) === 'timeline', 'design untouched by AI edit (fixture tries to switch it)');

  // Scoped edit: select the closing only
  if (w < 1024) await btn('Preview').click();
  await page.locator('[data-section="closing"] h2').first().click();
  if (w < 1024) await btn('Edit').click();
  ok(await page.getByText(/Only: The last note/).isVisible(), 'clicking preview selects a section');
  const coverBefore = await page.getByRole('textbox', { name: 'Title' }).first().inputValue();
  await page.getByRole('textbox', { name: 'Describe the change' }).fill('Shorter.');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Changed the last note|Nothing needed/.test(document.body.innerText), null, { timeout: 30000 });
  ok((await page.getByRole('textbox', { name: 'Title' }).first().inputValue()) === coverBefore, 'scoped edit leaves the cover alone');
  ok(/\[Shorter/.test(await page.getByRole('textbox', { name: 'Big line' }).inputValue()), 'scoped edit changed the closing');

  // Modules
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await page.getByRole('switch', { name: /A hidden message/ }).check();
  await page.getByRole('textbox', { name: 'Hidden message', exact: true }).fill('The crepe man knew us by name.');
  await page.getByRole('switch', { name: /A surprise at the very end/ }).check();
  await page.getByRole('textbox', { name: 'Surprise message' }).fill('Look under your pillow.');
  await page.waitForTimeout(1500);

  // Crop focus
  await page.getByRole('button', { name: /^Photos/ }).click();
  await page.getByRole('button', { name: 'Crop' }).first().click();
  const img = page.locator('img.cursor-crosshair, .cursor-crosshair img').first();
  const box = await img.boundingBox();
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await btn('Done').click();
  await page.waitForTimeout(1500);

  // Publish with a passcode
  await page.getByRole('button', { name: /^Share/ }).click();
  await page.getByRole('switch', { name: /Passcode/ }).check();
  await page.getByRole('textbox', { name: 'Passcode' }).fill('Bus740');
  await btn('Publish').last().click();
  await page.waitForSelector('text=Sealed.', { timeout: 15000 });
  await shot('09-sealed');
  const link = await page.getByRole('textbox', { name: 'Gift link' }).inputValue();
  ok(/\/g\/[A-Za-z0-9]{16}$/.test(link), 'published link: ' + link);
  const studioUrl = page.url();

  // Recipient, in a fresh context with no cookies
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: w < 600 });
  const r = await ctx.newPage();
  r.on('pageerror', e => errors.push('recipient: ' + String(e).slice(0, 200)));
  await r.goto(link, { waitUntil: 'networkidle' });
  ok(/Just between us/.test(await r.locator('h1').innerText()), 'passcode gate shown');
  const leaked = await r.content();
  ok(!/crepe|Kabir|7:40/.test(leaked), 'locked page leaks no gift content');
  await r.getByRole('textbox').fill('wrong');
  await r.keyboard.press('Enter');
  await r.waitForFunction(() => /not it/i.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
  ok(/not it/i.test(await r.locator('body').innerText()), 'wrong passcode refused');
  await r.getByRole('textbox').fill('bus740');
  await r.keyboard.press('Enter');
  try { await r.waitForSelector('[data-format]', { timeout: 15000 }); }
  catch (e) { await r.screenshot({ path: `${out}/e2e-debug.png` }); return JSON.stringify({ stuck: (await r.locator('body').innerText()).slice(0, 400), link, log, fail }); }
  await r.screenshot({ path: `${out}/e2e-${w}-10-recipient-cover.png` });
  ok((await r.locator('[data-section]').count()) === 0, 'no studio selection markup for recipients');
  await r.locator('button[aria-controls="gift-story"]').first().click();
  await r.waitForTimeout(2200);
  await r.screenshot({ path: `${out}/e2e-${w}-11-recipient-open.png` });
  const hold = r.getByRole('button', { name: /Press and hold/ });
  await hold.scrollIntoViewIfNeeded();
  const hb = await hold.boundingBox();
  await r.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await r.mouse.down();
  await r.waitForTimeout(1200);
  await r.mouse.up();
  ok(await r.getByText('The crepe man knew us by name.').isVisible(), 'hidden message opens on press and hold');
  const surprise = r.getByRole('button', { name: /one more thing/i });
  ok(await surprise.isDisabled(), 'surprise locked before the end');
  await r.locator('[aria-label="The last note"]').scrollIntoViewIfNeeded();
  await r.waitForTimeout(1200);
  await surprise.click();
  ok(await r.getByText('Look under your pillow.').isVisible(), 'surprise opens at the end');
  await r.screenshot({ path: `${out}/e2e-${w}-12-recipient-end.png` });
  const imgs = await r.$$eval('img', els => els.filter(i => i.complete && i.naturalWidth === 0).length);
  ok(imgs === 0, 'recipient photos load');
  const pos = await r.$$eval('img.g-photo', els => els.map(e => e.style.objectPosition));
  ok(pos.some(p => p.startsWith('20%')), 'crop focus applied for recipient: ' + pos.join(','));

  // Countdown
  await page.goto(studioUrl);
  await page.waitForSelector('[data-format]');
  if (w < 1024) await btn('Edit').click();
  await page.getByRole('button', { name: /^Shared|^Share/ }).click();
  await page.getByRole('switch', { name: /Countdown/ }).check();
  await page.getByLabel('Reveal date and time').fill('2030-01-01T10:00');
  await btn('Save settings').click();
  await page.waitForTimeout(1200);
  await r.goto(link, { waitUntil: 'networkidle' });
  ok(/Not yet/.test(await r.locator('h1').innerText()), 'countdown gate before reveal time');
  ok(!/crepe|pillow/.test(await r.content()), 'countdown page leaks no gift content');
  await page.getByRole('switch', { name: /Countdown/ }).uncheck();
  await btn('Save settings').click();
  await page.waitForTimeout(1000);
  await ctx.close();

  return JSON.stringify({ w, pass: log.length, fail, errors: [...new Set(errors)] }, null, 1);
}
