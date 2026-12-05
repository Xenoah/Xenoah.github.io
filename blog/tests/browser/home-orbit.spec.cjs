const { test, expect } = require('./fixtures.cjs');

test('classic mode keeps the poster, works and the choice on a return visit', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/?home=classic');
  await expect(page.getByRole('link', { name: '3D版へ' })).toBeVisible();
  await page.goto('/');
  await expect(page.locator('.poster-character')).toBeVisible();
  await expect(page.locator('.orbit-canvas')).toBeHidden();
  await expect(page.locator('.poster-cta')).toHaveAttribute('href', '/projects.htm');
  expect(requests.some((url) => url.includes('three-r180'))).toBe(false);
});

test('reduced motion and unavailable graphics retain the classic home', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('link', { name: '3D版へ' })).toBeVisible();
  await expect(page.locator('.poster-character')).toBeVisible();
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.getByRole('link', { name: '3D版へ' }).click();
  await expect(page.locator('.home-mode-status')).toBeVisible();
  await expect(page.locator('.poster-character')).toBeVisible();
});

test('the orbital flight follows page scroll in both directions and can be skipped', async ({
  page
}) => {
  await page.goto('/?home=3d');
  const available = await page
    .locator('.orbit-canvas')
    .evaluate((canvas) => !!canvas.getContext('webgl2'));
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
});
