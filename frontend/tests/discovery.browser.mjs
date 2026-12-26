// Real UI against a disposable Rust service with seeded restaurants. Never write to production.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const base = process.env.BASE_URL || 'http://127.0.0.1:11454';
assert.equal(new URL(base).origin, 'http://127.0.0.1:11454');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_EXECUTABLE,
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const deleted = [];
page.on('request', (r) => {
  if (r.method() === 'DELETE' && r.url().includes('/api/uploads/')) deleted.push(r.url());
});
const button = (name) => page.getByRole('button', { name, exact: true });
const nav = (name) => page.getByRole('link', { name, exact: true }).click();
const dialog = page.getByRole('dialog');
const dismiss = async () => {
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
};
const recordButton = () => page.locator('.new-meal').click();
const upload = async () => {
  const result = page.waitForResponse(
    (r) => r.url().includes('/api/uploads/') && r.request().method() === 'PUT',
  );
  await page
    .getByLabel('从相册添加照片')
    .setInputFiles(fileURLToPath(new URL('../src/assets/apple-touch-icon.png', import.meta.url)));
  const response = await result;
  assert.ok(response.ok());
  await page.getByText('照片已上传，保存后发布。').waitFor();
  return response.url();
};
const title = randomUUID();
let meal, post;
try {
  await page.goto(base + '/#feed');
  await button('写分享').waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.locator('.daily-special').count(), 0);
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.includes('/api/posts/authors')),
    ),
    false,
  );
  await recordButton();
  await dialog.getByPlaceholder('0.00').fill('19.90');
  await dismiss();
  await button('写分享').click();
  assert.equal(await dialog.getByPlaceholder('0.00').inputValue(), '');
  await page.getByPlaceholder('用餐感受', { exact: true }).fill(title);
  const cancelled = await upload();
  const pendingCleanup = page.waitForResponse(
    (r) => r.url() === cancelled && r.request().method() === 'DELETE',
  );
  await dismiss();
  assert.ok((await pendingCleanup).ok());
  await recordButton();
  assert.equal(await dialog.getByPlaceholder('0.00').inputValue(), '19.90');
  assert.equal(await dialog.getByRole('switch').getAttribute('aria-checked'), 'false');
  await dismiss();
  await nav('选餐');
  await button('我自己吃').click();
  if (await page.evaluate(() => !!document.startViewTransition)) {
    assert.equal(await page.getAttribute('html', 'data-page-direction'), 'backward');
  }
  await recordButton();
  assert.equal(await dialog.getByPlaceholder('0.00').inputValue(), '');
  await dismiss();
  await button('我们聚餐').click();
  assert.equal(await page.locator('.inspiration img').count(), 0);
  await button('看看饭店').click();
  await page.locator('.inspiration img').first().waitFor();
  const names = () => page.locator('.inspiration .place-name strong').allTextContents();
  const batch = await names();
  assert.equal(batch.length, 4);
  await button('换一批').click();
  assert.notDeepEqual(await names(), batch);
  const [name] = await names();
  await button('想吃' + name).click();
  await page.reload();
  await button('只抽想吃').click();
  await button('帮我选一家').click();
  await page.locator('.dice-rolling').waitFor();
  const finalRow = page.locator('.reel-strip > div').nth(-2);
  assert.equal(await finalRow.textContent(), name);
  assert.equal(await page.locator('.result-copy h1').textContent(), name);
  await button('重新选餐').click();
  await button('只抽想吃').click();
  await button('帮我选一家').click();
  const expected = await finalRow.textContent();
  await button('跳过动画').click();
  const first = await page.locator('.result-copy h1').textContent();
  assert.equal(first, expected);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button('再摇一次').click();
  const second = await page.locator('.result-copy h1').textContent();
  assert.notEqual(first, second);
  assert.equal(await page.locator('.reel-strip').count(), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const confirmMeal = button('今天吃这家');
  const check = confirmMeal.locator('svg');
  const angle = () => check.evaluate((icon) => getComputedStyle(icon).rotate);
  await page.mouse.move(0, 0);
  const restingAngle = await angle();
  await confirmMeal.hover();
  await check.evaluate((icon) => Promise.all(icon.getAnimations().map((a) => a.finished)));
  assert.equal(await angle(), restingAngle, 'hovering the confirmation must not tilt the check');
  await confirmMeal.click();
  await button('饭店：' + second).waitFor();
  assert.equal(await dialog.getByPlaceholder('0.00').inputValue(), '');
  await button('喜欢').click();
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/meals') && r.request().method() === 'POST',
  );
  await button('保存这顿饭').click();
  meal = await (await saved).json();
  assert.equal(meal.rating, 1);
  await nav('用餐记录');
  await page.locator('.ledger-meal').getByText(second, { exact: true }).first().waitFor();
  if (await page.evaluate(() => !!document.startViewTransition)) {
    assert.equal(await page.getAttribute('html', 'data-page-direction'), 'forward');
  }
  await nav('找饭店');
  await button('想吃').click();
  assert.equal(await page.locator('.restaurant-directory .place-card').count(), 1);
  await page.locator('.restaurant-directory .place-name').click();
  await dialog.getByRole('heading', { name }).waitFor();
  await button('看看食记').click();
  await button('清除饭店：' + name).waitFor();
  await button('写分享').click();
  await button('饭店：' + name).waitFor();
  assert.equal(await page.getByPlaceholder('用餐感受').inputValue(), '');
  await dismiss();
  await button('清除饭店：' + name).click();
  await button('写分享').click();
  assert.equal(await page.getByPlaceholder('用餐感受').inputValue(), title);
  await button('饭店：搜索或选择饭店').click();
  await page.getByRole('option', { name, exact: true }).click();
  await button('记录到哪里：大家的聚餐历史').click();
  await page.getByRole('option', { name: '仅分享，不记入历史', exact: true }).click();
  await upload();
  const posted = page.waitForResponse(
    (r) => r.url().endsWith('/api/posts') && r.request().method() === 'POST',
  );
  await button('发布分享').click();
  post = await (await posted).json();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.feed-entry .markdown').getByText(title).waitFor();
  assert.equal(post.images.length, 1);
  assert.ok((await page.request.get(base + post.images[0].url)).ok());
  assert.deepEqual(deleted, [cancelled]);
  // Simulate reopening an unsent draft after losing the success response.
  await page.evaluate(
    ({ post, title }) => {
      localStorage.setItem(
        'what-to-eat:draft:v1:shared:share:',
        JSON.stringify({
          id: post.id,
          restaurant: post.restaurant_id,
          date: post.eaten_on,
          nickname: post.nickname,
          body: title + ' edited',
          record: 'none',
          share: true,
          cost: '',
          rating: null,
        }),
      );
    },
    { post, title },
  );
  await button('写分享').click();
  await button('发布分享').click();
  await dialog
    .getByRole('alert')
    .filter({ hasText: /不同的发布版本/ })
    .waitFor();
  assert.equal(await page.getByPlaceholder('用餐感受').inputValue(), title + ' edited');
  await button('改为新分享').click();
  assert.ok(await button('发布分享').isEnabled());
  await dismiss();
  await nav('选餐');
  await button('使用教程').click();
  await dismiss();
  for (const width of [320, 390, 650, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    for (const name of ['选餐', '找饭店', '饭友食记', '用餐记录']) {
      await nav(name);
      await page
        .getByRole('link', { name, exact: true })
        .and(page.locator('[aria-current=page]'))
        .waitFor();
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector('#menu-pages').scrollWidth <=
              document.querySelector('#menu-pages').clientWidth,
        ),
        name + ' at ' + width,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS: direct entry, scoped drafts, wishlist, draw, history, filtered sharing, uploaded/cancelled media, responsive tabs',
  );
} finally {
  if (post?.id) await page.request.delete(base + '/api/posts/' + post.id);
  if (meal?.id) await page.request.delete(base + '/api/meals/' + meal.id);
  await browser.close();
}
