import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { fakeMapsHtml, type FakeOptions, type Shop } from './fake-maps';

const EXTENSION = resolve('.output/chrome-mv3');
const listUrl = (id: string) => `https://www.google.com/maps/@35.4,139.3,10z/data=!4m3!11m2!2s${id}!3e3`;

const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
    await use(context);
    await context.close();
  },
});

/** docs/fixtures/ のメモつき・メモなしのお店 */
function fixtureShops(): Shop[] {
  const text = readFileSync('docs/fixtures/notes-2026-12.txt', 'utf8');
  return text
    .split(/^=== /m)
    .slice(1)
    .map((block) => {
      const [name = '', ...lines] = block.split(/\r?\n/);
      const note = lines.filter((l) => !l.startsWith('#')).join('\n').trim();
      return { name: name.trim(), rating: '4.5(120)', genre: '￥1,000～2,000 · カフェ', note };
    });
}

const filler = (count: number): Shop[] =>
  Array.from({ length: count }, (_, i) => ({
    name: `お店${i + 1}`,
    // 評価のないお店、店名しかないお店を混ぜる
    ...(i % 3 === 0 ? { genre: 'カフェ' } : i % 3 === 1 ? { rating: '4.0(8)', genre: 'パン屋' } : {}),
  }));

/** Googleマップの代わりのページと、そのタブにつないだサイドパネルを開く */
async function open(context: BrowserContext, url: string, options: FakeOptions) {
  await context.route('https://www.google.com/**', (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: fakeMapsHtml(options) }),
  );
  const maps = await context.newPage();
  await maps.goto(url);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const tabId = await worker.evaluate(async () => {
    const chrome = (globalThis as any).chrome;
    return (await chrome.tabs.query({ url: 'https://www.google.com/maps/*' }))[0].id as number;
  });
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 360, height: 800 });
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html?tabId=${tabId}`);
  return { maps, panel, worker, tabId };
}

const cards = (panel: Page) => panel.locator('.card');

test('31か所のリストで、全店名とメモ6件の原文が出る', async ({ context }) => {
  const known = fixtureShops();
  const shops = [...filler(31 - known.length), ...known];
  const { maps, panel } = await open(context, listUrl('CAFE'), { title: 'カフェ', shops });

  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
  await expect(panel.locator('.header')).toContainText('カフェ・31か所');
  expect(await cards(panel).locator('h2').allTextContents()).toEqual(shops.map((s) => s.name));
  expect(await panel.locator('.note').allTextContents()).toEqual(known.map((s) => s.note).filter(Boolean));
  expect(await maps.locator('#sc').evaluate((e) => e.scrollTop)).toBe(0);
  await panel.screenshot({ path: 'test-results/panel.png' });
});

test('200件超のリストも全件読む', async ({ context }) => {
  const { panel } = await open(context, listUrl('BIG'), { title: '全国', shops: filler(235) });
  await expect(cards(panel)).toHaveCount(235, { timeout: 40_000 });
  await expect(panel.locator('.notice')).toHaveCount(0);
});

test('1件だけのリストを読む', async ({ context }) => {
  const shops = [{ name: 'ひとつ', genre: 'カフェ', note: 'おいしい\nパン屋' }];
  const { panel } = await open(context, listUrl('ONE'), { title: '一軒', shops });
  await expect(cards(panel)).toHaveCount(1);
  await expect(panel.locator('.card h2')).toHaveText('ひとつ');
  expect(await panel.locator('.note').textContent()).toContain('おいしい\nパン屋');
});

test('全件そろわなければ、一部だけと伝える', async ({ context }) => {
  const { panel } = await open(context, listUrl('PART'), { title: 'カフェ', shops: filler(25), total: 31 });
  await expect(panel.locator('.notice')).toContainText('（25／31）', { timeout: 20_000 });
  await expect(cards(panel)).toHaveCount(25);
});

test('件数が読めなければ、読み取れなかったと伝える', async ({ context }) => {
  const { panel } = await open(context, listUrl('X'), { title: 'カフェ', shops: filler(5), hideCount: true });
  await expect(panel.getByRole('alert')).toContainText('読み取れませんでした', { timeout: 20_000 });
  await expect(cards(panel)).toHaveCount(0);
});

test('リストの移動を検出し、読み直せる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('A'), { title: 'A', shops: filler(5) });
  await expect(cards(panel)).toHaveCount(5);

  await maps.evaluate(() => history.pushState({}, '', '/maps/@35,139,10z'));
  await expect(panel.getByText('共有リストを開いてください。')).toBeVisible();

  await maps.evaluate(
    ({ url, shops }) => {
      history.pushState({}, '', url);
      (window as any).show({ title: 'B', shops });
    },
    { url: listUrl('B'), shops: filler(7) },
  );
  await expect(panel.getByText('別のリストが開かれました。')).toBeVisible();
  await panel.getByRole('button', { name: 'このリストを読み込む' }).click();
  await expect(cards(panel)).toHaveCount(7);

  await maps.reload();
  await expect(panel.locator('.header')).toContainText('A・5か所');
});

test('サイドパネルはGoogleマップのタブでだけ有効', async ({ context }) => {
  const { maps, worker, tabId } = await open(context, listUrl('A'), { title: 'A', shops: filler(3) });
  const enabled = () =>
    worker.evaluate(async (id) => {
      const chrome = (globalThis as any).chrome;
      return [(await chrome.sidePanel.getOptions({ tabId: id })).enabled, await chrome.action.isEnabled(id)];
    }, tabId);
  await expect.poll(enabled).toEqual([true, true]);
  await maps.goto('https://www.google.com/search?q=x');
  await expect.poll(enabled).toEqual([false, false]);
});
