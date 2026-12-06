async page => {
  const base = 'http://localhost:3100';
  const out = '/Users/anishasarkar/sprinto-case-study/keepsake/test-screenshots';
  const tag = (await page.evaluate(() => navigator.userAgent)).match(/Firefox|iPhone|Safari|Chrome/)?.[0] + '-' + page.viewportSize().width;
  const issues = [];
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|_next\/hmr/.test(m.text())) errors.push(m.text().slice(0, 160)); });

  // 1. Landing: every link resolves, nothing scrolls sideways, the example switcher works
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${tag}-01-landing.png` });
  const hrefs = await page.$$eval('a[href]', as => [...new Set(as.map(a => a.getAttribute('href')))]);
  for (const h of hrefs) {
    if (h.startsWith('#')) {
      if (!(await page.$(h))) issues.push(`anchor ${h} has no target`);
    } else if (/^mailto:/.test(h)) issues.push(`mailto link still present: ${h}`);
    else {
      const r = await page.request.get(new URL(h, base).href);
      if (r.status() >= 400) issues.push(`link ${h} -> ${r.status()}`);
    }
  }
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) issues.push('landing scrolls sideways');
  // the gift is visible in the first screen
  const frameTop = await page.locator('iframe').boundingBox();
  if (!frameTop || frameTop.y > page.viewportSize().height) issues.push('example gift not on the first screen');
  await page.getByRole('tab', { name: 'Thirty years' }).click();
  await page.waitForTimeout(800);
  if (!/\/embed\/parents$/.test(await page.locator('iframe').getAttribute('src'))) issues.push('example switcher did not switch');
  const frame = page.frameLocator('iframe');
  if (!(await frame.locator('[data-format="timeline"]').count())) issues.push('timeline example did not render in the phone');

  // 2. The landing's "who" prompt pre-fills the questionnaire
  await page.goto(base + '/create');
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + '/create?for=My%20mum', { waitUntil: 'networkidle' });
  await page.locator('h1').waitFor();
  if (!/What do you call them/.test(await page.locator('h1').innerText())) issues.push('?for= did not skip to the name');
  await page.getByRole('textbox').fill('Ma');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const occ = await page.locator('h1').innerText();
  if (!/occasion for Ma/.test(occ)) issues.push('questionnaire did not advance: ' + occ);
  if (!(await page.getByRole('button', { name: 'Thank you' }).isVisible())) issues.push('parent occasions not tailored');
  await page.screenshot({ path: `${out}/${tag}-20-create.png` });
  await page.evaluate(() => localStorage.clear());

  // 3. Each example opens and closes properly
  for (const key of ['riya', 'zoya', 'parents', 'anika']) {
    await page.goto(base + '/example/' + key, { waitUntil: 'networkidle' });
    await page.locator('button[aria-controls="gift-story"]').first().click();
    await page.waitForTimeout(1800);
    const broken = await page.$$eval('img', imgs => imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.src));
    if (broken.length) issues.push(`${key}: broken images ${broken.join(', ')}`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) issues.push(`${key} scrolls sideways`);
    await page.screenshot({ path: `${out}/${tag}-3x-${key}-open.png` });
  }
  const cta = page.getByRole('link', { name: 'Make one for someone' });
  await cta.scrollIntoViewIfNeeded();
  await cta.click();
  await page.waitForURL('**/create');

  // 4. A link that does not exist
  await page.goto(base + '/g/NotARealGiftLink', { waitUntil: 'networkidle' });
  if (!/nothing here yet/i.test(await page.innerText('body'))) issues.push('unknown gift link shows no message');

  return JSON.stringify({ tag, links: hrefs.length, issues, errors: [...new Set(errors)] }, null, 1);
}
