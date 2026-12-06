async page => {
  const base = 'http://localhost:3100';
  const log = [], fail = [];
  const ok = (c, m) => (c ? log.push('ok  ' + m) : fail.push('FAIL ' + m));
  // Use the gift the journey just made (studio URL from storage).
  // Its own gift, so the result never depends on what other tests left behind.
  const answers = { recipientRole: 'A friend', recipientName: 'Drop', relationship: '', occasion: 'Birthday', occasionDate: '', describe: '', memories: ['The bus.'], jokes: '', feeling: '', message: '', tones: ['funny'], fromName: '' };
  const made = await (await page.request.post(base + '/api/gifts', { headers: { 'x-forwarded-for': '192.0.2.' + Math.floor(Math.random() * 250) }, data: { answers } })).json();
  const g = { id: made.id, editToken: made.editToken };
  await page.request.post(`${base}/api/gifts/${g.id}/generate`, { headers: { 'x-edit-token': g.editToken }, data: {} });
  await page.goto(base + '/create');
  await page.evaluate(x => localStorage.setItem('keepsake.gifts.v1', JSON.stringify([{ ...x, recipientName: 'Drop', createdAt: new Date().toISOString() }])), g);
  await page.goto(base + '/studio/' + g.id, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-format]');
  const read = () => page.request.get(base + '/api/gifts/' + g.id, { headers: { 'x-edit-token': g.editToken } }).then(r => r.json());

  // Case A: the request is lost before reaching the server -> resent once, applied once.
  let dropped = 0;
  await page.route('**/edit', async route => { if (dropped++ === 0) return route.abort('connectionreset'); return route.continue(); });
  const beforeA = (await read()).content.closing.heading;
  await page.locator('[data-section="closing"] h2').first().click();
  await page.getByRole('textbox', { name: 'Describe the change' }).fill('Drop test A.');
  await page.keyboard.press('Enter');
  try { await page.waitForFunction(() => /Changed|lost the connection|went wrong/.test(document.querySelector('aside')?.innerText || ''), null, { timeout: 30000 }); }
  catch { return JSON.stringify({ stuck: (await page.locator('aside').innerText()).slice(0, 900), dropped }); }
  const afterA = (await read()).content.closing.heading;
  ok(dropped === 2, `lost request was resent (${dropped} attempts)`);
  ok((afterA.match(/\[Drop test A/g) || []).length === 1, 'applied exactly once: ' + afterA.slice(-40));
  ok(!/lost the connection/.test(await page.locator('aside').innerText()), 'user saw no error');
  await page.unroute('**/edit');

  // Case B: the server finishes but the reply is lost -> not resent, result picked up.
  let sent = 0;
  await page.route('**/edit', async route => { sent++; const res = await route.fetch(); if (sent === 1) return route.abort('connectionreset'); return route.fulfill({ response: res }); });
  await page.getByRole('textbox', { name: 'Describe the change' }).fill('Drop test B.');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /\[Drop test B/.test(document.querySelector('[data-section="closing"]')?.innerText || '') || /lost the connection/.test(document.querySelector('aside')?.innerText || ''), null, { timeout: 30000 });
  const afterB = (await read()).content.closing.heading;
  ok(sent === 1, `finished change not sent twice (${sent} sent)`);
  ok((afterB.match(/\[Drop test B/g) || []).length === 1, 'applied exactly once: ' + afterB.slice(-40));
  ok(/\[Drop test B/.test(await page.locator('[data-section="closing"]').first().innerText()), 'preview shows the change');
  await page.unroute('**/edit');

  // Case C: a save (PATCH) whose first attempt is lost is retried quietly.
  let patches = 0;
  await page.route('**/api/gifts/*', async route => { if (route.request().method() === 'PATCH' && patches++ === 0) return route.abort('connectionreset'); return route.continue(); });
  await page.getByRole('button', { name: 'Words', exact: true }).click();
  await page.getByRole('textbox', { name: 'Greeting' }).fill('Hey Captain,');
  await page.waitForTimeout(3500);
  ok((await read()).content.greeting === 'Hey Captain,', `hand edit saved after a lost save (${patches} attempts)`);
  await page.unroute('**/api/gifts/*');
  await page.request.delete(`${base}/api/gifts/${g.id}`, { headers: { 'x-edit-token': g.editToken } });
  return JSON.stringify({ log, fail }, null, 1);
}
