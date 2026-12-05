const { test, expect } = require('./fixtures.cjs');

async function expectOriginalHome(page) {
  const main = page.locator('#main-content');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Xenoahのホームページ');
  await expect(main.locator('.home-banner')).toHaveAttribute('src', '/file_index/xenoah_banner.png');
  await expect(main.getByRole('img', { name: 'ゼノアのキャラクター' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'よう！ゼノアだ！' })).toBeVisible();
  await expect(main.locator('.home-about')).toContainText('Xero-Entropy Nexus of Astral Horizons');
  await expect(main.getByRole('link', { name: /ホームページ公開時の投稿/ })).toHaveAttribute(
    'href', 'https://twitter.com/shuminchuuu/status/1997546904138486069'
  );
  await expect(main.locator('.home-actions a[href="/projects.htm"]')).toBeVisible();
  await expect(main.locator('.orbit-canvas, .home-poster')).toHaveCount(0);
}

test('classic mode shows the pre-redesign homepage and remembers the choice', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/?home=classic');
  await expect(page.getByRole('link', { name: '3D版へ' })).toBeVisible();
  await page.goto('/');
  await expectOriginalHome(page);
  expect(requests.some((url) => url.includes('/assets/home.css'))).toBe(false);
  expect(requests.some((url) => url.includes('three-r180'))).toBe(false);
});

test('reduced motion and unavailable graphics retain the classic home', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('link', { name: '3D版へ' })).toBeVisible();
  await expectOriginalHome(page);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.getByRole('link', { name: '3D版へ' }).click();
  await expect(page.locator('.home-mode-status')).toBeVisible();
  await expectOriginalHome(page);
});

test('the orbital flight follows page scroll in both directions and can be skipped', async ({
  page
}) => {
  await page.goto('/?home=3d');
  const available = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  test.skip(!available, 'WebGL 2 unavailable on this browser runner');
  await expect(page.getByRole('link', { name: 'クラシック版へ' })).toBeVisible();
  for (const [position, phase] of [
    [0.52, 'リング横断'],
    [0.95, '探査機接近'],
    [0.1, '惑星接近']
  ]) {
    await page.locator('.home-hero').evaluate((hero, p) => {
      const distance = hero.offsetHeight - hero.querySelector('.home-stage').offsetHeight;
      window.scrollBy(0, hero.getBoundingClientRect().top + distance * p);
    }, position);
    await expect(page.locator('.orbit-phase')).toHaveText(phase);
  }
  await page.getByRole('link', { name: '作品へスキップ' }).click();
  await expect(page).toHaveURL(/#home-works$/);
  await expect(page.locator('.featured h2')).toBeInViewport();
  await page.locator('.orbit-canvas').dispatchEvent('webglcontextlost');
  await expectOriginalHome(page);
  await expect(page.locator('.home-mode-status')).toBeVisible();
  await expect(page.locator('#home-works h2')).toBeInViewport();
});

test('the original home also renders with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expectOriginalHome(page);
  await context.close();
});

test('an orbital module download failure leaves the original homepage usable', async ({ page }) => {
  await page.route('**/home-orbit.js', (route) => route.abort());
  await page.goto('/?home=3d');
  await expect(page.locator('.home-mode-status')).toBeVisible();
  await expectOriginalHome(page);
});
