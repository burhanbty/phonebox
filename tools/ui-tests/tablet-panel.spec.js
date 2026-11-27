const { test, expect } = require('@playwright/test');

const pages = [
  { id: 'home', title: 'Home', widgets: [{ id: 'media', type: 'media', x: 0, y: 0, w: 12, h: 6 }] },
  { id: 'deck', title: 'Shortcuts', widgets: [{ id: 'keys', type: 'shortcuts', x: 0, y: 0, w: 12, h: 6 }] },
];

async function openPanel(page, viewport = { width: 1428, height: 857 }, enabledPages = pages) {
  await page.setViewportSize(viewport);
  await page.addInitScript((pages) => {
    const config = JSON.stringify({
      pages,
      night: { enabled: false },
      display: { idleReturnSec: 0, language: 'en' },
      shortcuts: [{ id: 'files', label: 'Files' }, { id: 'browser', label: 'Browser' }],
    });
    localStorage.setItem('cfg', config);
    localStorage.setItem('pb-demo-config', config);
  }, enabledPages);
  await page.goto('/panel/');
}

test('a tablet shows named pages, while a phone keeps compact navigation', async ({ page }) => {
  await openPanel(page, { width: 780, height: 360 });
  const name = page.locator('#dots .dot-nm').getByText('Home');
  await expect(name).toBeHidden();
  await page.setViewportSize({ width: 857, height: 1428 });
  await expect(name).toBeVisible();
  await page.getByRole('button', { name: /2 · Shortcuts/ }).click();
  await expect(page.getByRole('button', { name: /2 · Shortcuts/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('searchbox', { name: 'Search shortcuts' })).toBeInViewport();
});

test('a favorite shortcut stays pinned across reloads and can be found without launching it', async ({ page }) => {
  await openPanel(page);
  const nav = page.getByRole('button', { name: /2 · Shortcuts/ });
  await nav.click();
  const deck = page.locator('[data-id="deck"] .tablet-shortcuts');
  await expect(deck).toBeInViewport();
  const favorite = deck.getByRole('button', { name: 'Favorite Browser' });
  await favorite.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await expect(deck.locator('.key').first()).toHaveAttribute('data-id', 'browser');
  await page.reload();
  await nav.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await deck.getByRole('button', { name: 'Favorites', exact: true }).click();
  await expect(deck.locator('.key')).toHaveCount(1);
  const search = deck.getByRole('searchbox');
  await search.fill('files');
  await expect(deck.getByText('No matching shortcuts')).toBeVisible();
  await deck.getByRole('button', { name: 'Favorites', exact: true }).click();
  await expect(deck.locator('.key[data-id="files"]')).toBeVisible();
});

test('tablet media controls keep touch targets and an accessible volume control', async ({ page }) => {
  await openPanel(page);
  const player = page.locator('[data-id="home"] .w-media');
  const play = player.getByRole('button', { name: 'Play/Pause' });
  await expect(play).toBeInViewport();
  expect((await play.boundingBox()).height).toBeGreaterThanOrEqual(60);
  await expect(player.getByRole('slider', { name: 'Volume' })).toBeVisible();
});

test('opening a soft keyboard does not replace the tablet search field', async ({ page }) => {
  await openPanel(page);
  await page.getByRole('button', { name: /2 · Shortcuts/ }).click();
  const search = page.getByRole('searchbox', { name: 'Search shortcuts' });
  await search.fill('bro');
  await page.setViewportSize({ width: 1428, height: 530 });
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('bro');
});

const systemPages = [
  pages[0],
  { id: 'system', title: 'System', widgets: [{ id: 'chart', type: 'chart', x: 0, y: 0, w: 12, h: 6, options: { metrics: ['cpu'] } }] },
  { id: 'procs', title: 'Processes', widgets: [{ id: 'procs', type: 'processes', x: 0, y: 0, w: 12, h: 6 }] },
  pages[1],
];

test('a tablet opens System and Processes from one navigation entry', async ({ page }) => {
  await openPanel(page, { width: 1428, height: 857 }, systemPages);
  const nav = page.locator('#dots');
  await expect(nav.locator('.dot')).toHaveCount(3);
  const systemEntry = nav.getByRole('button', { name: /System/ });
  await systemEntry.click();
  const tabs = page.getByRole('tablist', { name: 'System views' });
  const system = tabs.getByRole('tab', { name: 'System', exact: true });
  const processes = tabs.getByRole('tab', { name: 'Processes', exact: true });
  await expect(system).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'System' })).toBeInViewport();
  await processes.click();
  await expect(processes).toHaveAttribute('aria-selected', 'true');
  await expect(systemEntry).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('tabpanel', { name: 'Processes' }).locator('.w-processes')).toBeInViewport();
  await processes.press('ArrowLeft');
  await expect(system).toBeFocused();
  await expect(system).toHaveAttribute('aria-selected', 'true');
  await nav.getByRole('button', { name: /Shortcuts/ }).click();
  await expect(tabs).toBeHidden();
});

test('the original Processes route selects its tab and phone navigation keeps the two pages', async ({ page }) => {
  await openPanel(page, { width: 780, height: 360 }, systemPages);
  const nav = page.locator('#dots');
  await expect(nav.getByRole('button', { name: /Processes/ })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'System views' })).toBeHidden();
  await page.setViewportSize({ width: 857, height: 1428 });
  await expect(nav.getByRole('button', { name: /Processes/ })).toHaveCount(0);
  await page.evaluate(async () => (await import('/panel/main.js')).gotoProcesses('mem'));
  await expect(page.getByRole('tab', { name: 'Processes' })).toHaveAttribute('aria-selected', 'true');
  await expect(nav.getByRole('button', { name: /System/ })).toHaveAttribute('aria-current', 'page');
});
