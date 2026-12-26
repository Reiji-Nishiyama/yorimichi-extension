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

test('31か所のリストで、全店名が出て、メモ6件が解釈される', async ({ context }) => {
  const known = fixtureShops();
  const shops = [...filler(31 - known.length), ...known];
  const { maps, panel } = await open(context, listUrl('CAFE'), { title: 'カフェ', shops });

  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
  await expect(panel.locator('.header')).toContainText('カフェ・31か所');
  expect(await cards(panel).locator('.card-name').allTextContents()).toEqual(shops.map((s) => s.name));
  await expect(panel.locator('.badges')).toHaveCount(6);
  expect(await maps.locator('#sc').evaluate((e) => e.scrollTop)).toBe(0);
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
  await expect(panel.locator('.card-name')).toHaveText('ひとつ');
  expect(await panel.locator('.card-memo').textContent()).toBe('おいしい\nパン屋');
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

const cafe = () => {
  const known = fixtureShops();
  return { title: 'カフェ', shops: [...filler(31 - known.length), ...known] };
};
const chip = (panel: Page, name: string) => panel.getByRole('button', { name, exact: true });

test('条件とキーワードで絞り込む', async ({ context }) => {
  const { panel } = await open(context, listUrl('CAFE'), cafe());
  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });

  for (const name of ['6人以上', '地球ロック', 'サイクルウェア歓迎']) await chip(panel, name).click();
  await expect(panel.getByText('6件が条件に合います')).toBeVisible();
  await expect(cards(panel)).toHaveCount(6);
  await expect(cards(panel).first().locator('.badge.caution')).toHaveText('一部の席から');
  await panel.screenshot({ path: 'test-results/search.png' });

  await panel.getByLabel('情報なしのお店も表示').check();
  await expect(cards(panel)).toHaveCount(31);
  await panel.getByLabel('情報なしのお店も表示').uncheck();

  await panel.getByRole('searchbox').fill('聖地');
  await expect(panel.locator('.card-name')).toHaveText(['チェレステカフェ']);

  await panel.getByRole('button', { name: '条件をクリア' }).click();
  await expect(cards(panel)).toHaveCount(31);

  // 幅320pxでも横にはみ出さない
  await panel.setViewportSize({ width: 320, height: 800 });
  expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

for (const replaceOnOpen of [false, true]) {
  test(`お店を続けて開ける（一覧が${replaceOnOpen ? '消える' : '残る'}画面）`, async ({ context }) => {
    const { maps, panel } = await open(context, listUrl('CAFE'), { ...cafe(), replaceOnOpen });
    await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
    const placeName = () => decodeURIComponent(new URL(maps.url()).pathname.split('/')[3] ?? '').replaceAll('+', ' ');

    await cards(panel).filter({ hasText: 'チェレステカフェ' }).click();
    await expect.poll(placeName).toBe('チェレステカフェ');
    await expect(panel.getByRole('heading', { level: 1 })).toHaveText('チェレステカフェ');
    await expect(panel.locator('.row', { hasText: '席から' })).toContainText('一部の席から');
    await expect(panel.locator('.row', { hasText: 'トイレ' })).toContainText('—');
    await expect(panel.getByText('Googleマップでお店を開いています')).toBeHidden();
    await expect(panel.locator('.header')).toContainText('カフェ・31か所');
    await panel.getByText('メモの原文を見る').click();
    expect(await panel.locator('.raw').textContent()).toBe(fixtureShops()[0]!.note);
    if (!replaceOnOpen) await panel.screenshot({ path: 'test-results/detail.png', fullPage: true });

    // 一覧の下のほうのお店（読み込み直しが必要な位置）も開ける
    await panel.getByRole('button', { name: '一覧へ' }).click();
    await cards(panel).filter({ hasText: 'Rive Montagne' }).click();
    await expect.poll(placeName, { timeout: 15_000 }).toBe('Rive Montagne');
    await expect(panel.getByRole('alert')).toHaveCount(0);
  });
}

test('お店を開けなければ、そう伝える', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('A'), { title: 'A', shops: filler(3) });
  await expect(cards(panel)).toHaveCount(3);
  await maps.evaluate(() => document.getElementById('panel')!.replaceChildren());
  await cards(panel).first().click();
  await expect(panel.getByRole('alert')).toContainText('お店を開けませんでした');
});

test('入力欄に入っているメモを読み、書き足したら読み直せる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { ...cafe(), editable: true });
  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
  await expect(panel.locator('.badges')).toHaveCount(6);
  await expect(panel.locator('.card-memo')).toHaveCount(0);

  await maps.getByRole('button', { name: 'メモを追加' }).first().click();
  await maps.locator('textarea').first().fill('［ヨリミチ］\n駐輪：屋根○');
  await panel.getByRole('button', { name: 'リストを読み直す' }).click();
  await expect(panel.locator('.badges')).toHaveCount(7, { timeout: 20_000 });
});

test('書いたメモをコピーしてメモ欄に貼り、読み直すと絞り込める', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: '寄り道', shops: filler(3), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await cards(panel).nth(1).click();
  await expect(maps).toHaveURL(/\/place\//);

  await chip(panel, '書く').click();
  await expect(panel.locator('.shop')).toHaveText('お店：お店2');
  const copy = panel.getByRole('button', { name: 'メモをコピー' });
  await expect(copy).toBeDisabled();

  const choose = (group: string, name: string) =>
    panel.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true }).click();
  await choose('ラック', 'サドル掛け');
  await choose('地球ロック', '○ できる');
  await choose('屋根', '○ あり');
  await choose('屋根', 'わからない');
  await choose('まとまって座れる', '5〜8人');
  await choose('工具', '○ あり');
  await panel.getByLabel('入れた人数').fill('9');
  await panel.getByLabel('入れた年月').fill('2026-11');
  await panel.getByLabel('確認した年月').fill('2026-12');
  await panel.getByLabel('StravaのURL').fill('https://example.com/');
  await expect(panel.getByText('strava.com のURLではないもの')).toBeVisible();
  await panel.getByLabel('その他（ひとこと）').fill('峠の\n茶屋');

  const expected =
    '［ヨリミチ］\n駐輪：サドル掛け／地球ロック○\nキャパ：5〜8人\nホスピタリティ：工具○\n実績：9人 2026/11\n確認：2026/12\nその他：峠の 茶屋';
  expect(await panel.locator('.preview .raw').textContent()).toBe(expected);
  await panel.setViewportSize({ width: 320, height: 800 });
  expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await panel.setViewportSize({ width: 360, height: 800 });
  await copy.click();
  await expect(panel.getByText('コピーしました')).toBeVisible();
  await panel.evaluate(() => scrollTo(0, 0));
  await panel.screenshot({ path: 'test-results/write.png', fullPage: true });

  // Googleマップのメモ欄に、実際のクリップボードから貼る
  await maps.bringToFront();
  await maps.getByRole('button', { name: 'メモを追加' }).nth(1).click();
  const memo = maps.locator('textarea').nth(1);
  await memo.click();
  await maps.keyboard.press('Control+V');
  expect(await memo.inputValue()).toBe(expected);
  await maps.evaluate((url) => history.pushState({}, '', url), listUrl('MINE'));

  await panel.bringToFront();
  await chip(panel, '探す').click();
  await panel.getByRole('button', { name: '一覧へ' }).click();
  await panel.getByRole('button', { name: 'リストを読み直す' }).click();
  await chip(panel, '8人以上').click();
  await chip(panel, '空気入れ・工具').click();
  await expect(panel.locator('.card-name')).toHaveText(['お店2']);
});

test('入力中に別のお店を開いたら知らせる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('A'), { title: 'A', shops: filler(3) });
  await expect(cards(panel)).toHaveCount(3);
  await maps.getByRole('button', { name: 'お店1' }).click();
  await chip(panel, '書く').click();
  await expect(panel.locator('.shop')).toHaveText('お店：お店1');
  await panel.getByLabel('その他（ひとこと）').fill('メモ');
  await maps.getByRole('button', { name: 'お店2' }).click();
  await expect(panel.getByRole('alert')).toContainText('「お店1」のものです。いまは「お店2」');
  await panel.getByRole('alert').getByRole('button', { name: '入力をクリア' }).click();
  await expect(panel.locator('.shop')).toHaveText('お店：お店2');
  await expect(panel.getByLabel('その他（ひとこと）')).toHaveValue('');
});

test('条件と並べ替えを覚え、Googleの内容は保存しない', async ({ context }) => {
  const { panel, worker } = await open(context, listUrl('CAFE'), cafe());
  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
  await chip(panel, '6人以上').click();
  await chip(panel, '地球ロック').click();
  await panel.getByLabel('並べ替え').selectOption('人数の多い順');
  await panel.reload();
  await expect(chip(panel, '地球ロック')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
  await expect(panel.getByLabel('並べ替え')).toHaveValue('people');
  await expect(cards(panel)).toHaveCount(6);

  const stored = await worker.evaluate(() => (globalThis as any).chrome.storage.local.get());
  expect(stored).toEqual({
    filters: { keyword: '', minPeople: 6, flags: ['groundLock'] },
    settings: { showNoInfo: false, sort: 'people' },
  });
});

test('既存のメモを書き直せて、前の入力にも戻せる', async ({ context }) => {
  const note = '［ヨリミチ］\n駐輪：地球ロック○\nキャパ：4〜6人\n実績：6人 2026/11\n確認：2026/10\nホスピタリティ：良い';
  const shops = [{ name: '峠の店', genre: 'カフェ', note }, ...filler(2)];
  const { panel } = await open(context, listUrl('A'), { title: 'A', shops });
  await expect(cards(panel)).toHaveCount(3);

  await chip(panel, '書く').click();
  await panel.getByLabel('その他（ひとこと）').fill('書きかけ');
  await chip(panel, '探す').click();
  await cards(panel).first().click();
  await panel.getByRole('button', { name: 'このメモを書き直す' }).click();

  const preview = panel.locator('.preview .raw');
  await expect(panel.locator('.shop')).toHaveText('お店：峠の店');
  await expect(preview).toContainText('キャパ：4〜6人');
  await expect(preview).toContainText('ホスピタリティ：良い');
  await expect(panel.getByText('元のメモの確認は 2026/10 です。')).toBeVisible();
  await expect(chip(panel, '4〜6人')).toHaveAttribute('aria-pressed', 'true');
  await panel.screenshot({ path: 'test-results/rewrite.png', fullPage: true });

  await panel.getByRole('button', { name: '前の入力に戻す' }).click();
  await expect(preview).toContainText('その他：書きかけ');
  await expect(preview).not.toContainText('ホスピタリティ');

  await panel.getByText('既存のメモを読み込む').click();
  await panel.getByLabel('Googleマップのメモを貼り付けてください。').fill(note);
  await panel.getByRole('button', { name: 'フォームに読み込む' }).click();
  await expect(preview).toContainText('実績：6人 2026/11');
  await panel.getByRole('button', { name: '実績 6人（2026/11） を消す' }).click();
  await expect(preview).not.toContainText('実績');
});

const savedNote = (maps: Page, name: string) =>
  maps.evaluate((n) => (window as any).current.shops.find((s: Shop) => s.name === n).note, name);
const writeButton = (panel: Page) => panel.getByRole('button', { name: 'メモ欄に入力' });
/** 一覧でお店を選び、「書く」に読み込む */
async function startRewrite(panel: Page, name: string) {
  await cards(panel).filter({ hasText: name }).click();
  await expect(panel.getByText('Googleマップでお店を開いています')).toBeHidden();
  await panel.getByRole('button', { name: /このメモを書き直す|このお店のメモを書く/ }).click();
}

for (const replaceOnOpen of [false, true]) {
  test(`メモ欄に入力し、元に戻せる（一覧が${replaceOnOpen ? '消える' : '残る'}画面）`, async ({ context }) => {
    const { maps, panel } = await open(context, listUrl('MINE'), { ...cafe(), editable: true, replaceOnOpen });
    await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
    const others = await maps.evaluate(() => (window as any).current.shops.map((s: Shop) => s.note));
    const name = 'Rive Montagne';
    const original = await savedNote(maps, name);

    await startRewrite(panel, name);
    await chip(panel, '○ あり').first().click(); // 屋根
    const text = await panel.locator('.preview .raw').textContent();
    expect(text).toContain('屋根○');
    await writeButton(panel).click();
    await expect(panel.getByText('メモ欄に入力しました')).toBeVisible({ timeout: 15_000 });
    expect(await savedNote(maps, name)).toBe(text);
    await expect(writeButton(panel)).toBeDisabled();
    if (!replaceOnOpen) await panel.locator('.preview').screenshot({ path: 'test-results/written.png' });

    // ほかのお店のメモは変わっていない
    const after = await maps.evaluate(() => (window as any).current.shops.map((s: Shop) => s.note));
    expect(after.filter((n: string, i: number) => n !== others[i])).toEqual([text]);

    await panel.getByRole('button', { name: '元のメモに戻す' }).click();
    await expect(panel.getByText('元のメモに戻しました')).toBeVisible({ timeout: 15_000 });
    expect(await savedNote(maps, name)).toBe(original);
  });
}

test('メモのないお店に書いて、空に戻せる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: filler(3), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await startRewrite(panel, 'お店2');
  await panel.getByLabel('その他（ひとこと）').fill('静か');
  await writeButton(panel).click();
  await expect(panel.getByText('メモ欄に入力しました')).toBeVisible();
  expect(await savedNote(maps, 'お店2')).toContain('その他：静か');
  await panel.getByRole('button', { name: '元のメモに戻す' }).click();
  await expect(panel.getByText('元のメモに戻しました')).toBeVisible();
  expect(await savedNote(maps, 'お店2')).toBe('');
});

test('読み込んだあとにメモが変わっていたら、上書きしない', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { ...cafe(), editable: true });
  await expect(cards(panel)).toHaveCount(31, { timeout: 20_000 });
  await startRewrite(panel, 'チェレステカフェ');
  const index = 31 - fixtureShops().length;
  await maps.locator('textarea').nth(index).fill('ほかの人が書いたメモ');
  await writeButton(panel).click();
  await expect(panel.getByText('読み込んだメモと違います')).toBeVisible();
  expect(await savedNote(maps, 'チェレステカフェ')).toBe('ほかの人が書いたメモ');
});

test('メモがあるお店に、新しく書き始めた内容では上書きさせない', async ({ context }) => {
  const shops = [{ name: '峠の店', genre: 'カフェ', note: '大事なメモ' }, ...filler(2)];
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops, editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await maps.getByRole('button', { name: '峠の店' }).click();
  await chip(panel, '書く').click();
  await expect(panel.getByLabel('その他（ひとこと）')).toHaveValue('大事なメモ');
  await panel.getByRole('button', { name: '入力をクリア' }).click();
  await panel.getByLabel('その他（ひとこと）').fill('新しい');
  await expect(panel.getByText('すでにメモがあります')).toBeVisible();
  await expect(writeButton(panel)).toHaveCount(0);

  await panel.getByRole('button', { name: 'いまのメモを読み込む' }).click();
  await expect(panel.getByLabel('その他（ひとこと）')).toHaveValue('大事なメモ');
  await panel.getByRole('button', { name: '前の入力に戻す' }).click();
  await expect(panel.getByLabel('その他（ひとこと）')).toHaveValue('新しい');
});

test('閲覧のみのリストでは、何も変えずにコピーを案内する', async ({ context }) => {
  const { panel } = await open(context, listUrl('VIEW'), { title: 'A', shops: filler(3) });
  await expect(cards(panel)).toHaveCount(3);
  await startRewrite(panel, 'お店1');
  await panel.getByLabel('その他（ひとこと）').fill('静か');
  await writeButton(panel).click();
  await expect(panel.getByText('メモ欄が見つかりませんでした')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'メモをコピー' })).toBeEnabled();
});

test('入力が受け付けられなければ、確かめられなかったと伝える', async ({ context }) => {
  const options = { title: 'A', shops: filler(3), editable: true, rejectInput: true };
  const { panel } = await open(context, listUrl('MINE'), options);
  await expect(cards(panel)).toHaveCount(3);
  await startRewrite(panel, 'お店1');
  await panel.getByLabel('その他（ひとこと）').fill('静か');
  await writeButton(panel).click();
  await expect(panel.getByText('入力できたか確かめられませんでした')).toBeVisible();
});

test('続けて開いたお店のメモをすぐ書き始めても、前のお店と取り違えない', async ({ context }) => {
  const { panel } = await open(context, listUrl('MINE'), { title: 'A', shops: filler(5), editable: true });
  await expect(cards(panel)).toHaveCount(5);
  for (const name of ['お店1', 'お店2', 'お店3', 'お店4']) {
    await startRewrite(panel, name);
    await expect(panel.locator('.shop')).toHaveText(`お店：${name}`);
    // 開いているお店の名前が遅れて届いても、食い違いにならない
    await panel.waitForTimeout(1200);
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await chip(panel, '探す').click();
    await panel.getByRole('button', { name: '一覧へ' }).click();
  }
});

const NOTE = '［ヨリミチ］\n駐輪：地球ロック○\n確認：2026/10';
const noted = (): Shop[] => ['一番', '二番', '三番'].map((name, i) => ({ name, rating: '4.0(8)', genre: 'カフェ', note: i < 2 ? NOTE : '' }));
const openInMaps = (maps: Page, name: string) => maps.getByRole('button', { name }).click();
const other = (panel: Page) => panel.getByLabel('その他（ひとこと）');

for (const replaceOnOpen of [false, true]) {
  test(`Googleマップで開いたお店のメモを、貼り付けずに直せる（一覧が${replaceOnOpen ? '消える' : '残る'}画面）`, async ({ context }) => {
    const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: noted(), editable: true, replaceOnOpen });
    await expect(cards(panel)).toHaveCount(3);
    await chip(panel, '書く').click();
    await expect(panel.getByText('共有リストでお店を開くと')).toBeVisible();

    await openInMaps(maps, '一番');
    await expect(panel.locator('.shop')).toHaveText('お店：一番');
    await expect(panel.locator('.preview .raw')).toContainText('地球ロック○');
    await other(panel).fill('追記');
    await writeButton(panel).click();
    if (replaceOnOpen) {
      // 利用者が開いたお店からは勝手に「戻る」をしない。一覧がないので、何も変えずに案内する
      await expect(panel.getByText('一覧を表示してから、もう一度')).toBeVisible({ timeout: 15_000 });
      expect(await savedNote(maps, '一番')).toBe(NOTE);
      await maps.goBack();
      await writeButton(panel).click();
    }
    await expect(panel.getByText('メモ欄に入力しました')).toBeVisible({ timeout: 15_000 });
    expect(await savedNote(maps, '一番')).toMatch(/地球ロック○[^]*その他：追記/);
    expect(await savedNote(maps, '二番')).toBe(NOTE);
  });
}

test('開くお店を変えると読み込み直すが、書きかけは置き換えない', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: noted(), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await openInMaps(maps, '一番');
  await chip(panel, '書く').click();
  await expect(panel.locator('.shop')).toHaveText('お店：一番');

  // 手を加えていなければ、そのまま切り替わる
  await openInMaps(maps, '三番');
  await expect(panel.locator('.shop')).toHaveText('お店：三番');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(panel.getByText('項目を選ぶと、「三番」のメモ欄に入力できます。')).toBeVisible();

  await other(panel).fill('書きかけ');
  await openInMaps(maps, '二番');
  await expect(panel.getByRole('alert')).toContainText('「三番」のものです。いまは「二番」');
  await expect(other(panel)).toHaveValue('書きかけ');
  await expect(writeButton(panel)).toHaveCount(0);

  await panel.getByRole('button', { name: '開いているお店のメモを読み込む' }).click();
  await expect(panel.locator('.shop')).toHaveText('お店：二番');
  await expect(panel.locator('.preview .raw')).toContainText('地球ロック○');
  await panel.getByRole('button', { name: '前の入力に戻す' }).click();
  await expect(other(panel)).toHaveValue('書きかけ');
});

test('読み込んだあとにリストへ追加したお店にも、先頭の並びがずれても入力できる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: noted(), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await maps.evaluate((shops) => (window as any).show(((window as any).current = { title: 'A', shops, editable: true })), [
    { name: '追加した店', rating: '4.0(8)', genre: 'カフェ', note: '' },
    ...noted(),
  ]);
  await openInMaps(maps, '追加した店');
  await chip(panel, '書く').click();
  await expect(panel.locator('.shop')).toHaveText('お店：追加した店');
  await other(panel).fill('海が見える');
  await writeButton(panel).click();
  await expect(panel.getByText('メモ欄に入力しました')).toBeVisible({ timeout: 15_000 });
  expect(await savedNote(maps, '追加した店')).toContain('その他：海が見える');

  // 番号がずれたお店も、正しいお店に入力する
  await openInMaps(maps, '一番');
  await expect(panel.locator('.shop')).toHaveText('お店：一番');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await other(panel).fill('追記');
  await writeButton(panel).click();
  await expect.poll(() => savedNote(maps, '一番')).toContain('その他：追記');
  expect(await savedNote(maps, '追加した店')).toContain('その他：海が見える');
});

test('同じ店名が複数あって決められなければ、入力させずに理由を伝える', async ({ context }) => {
  const shops = [...noted(), { name: '一番', rating: '3.0(2)', genre: 'パン屋', note: '別の店' }];
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops, editable: true });
  await expect(cards(panel)).toHaveCount(4);
  await maps.getByRole('button', { name: '一番' }).first().click();
  await chip(panel, '書く').click();
  await expect(panel.getByText('「一番」がリストのどのお店か確かめられないため')).toBeVisible();
  await other(panel).fill('追記');
  await expect(writeButton(panel)).toHaveCount(0);
});

test('コピーした文面をメモ欄に貼ったあと、別のお店に移れる', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: noted(), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await openInMaps(maps, '三番');
  await chip(panel, '書く').click();
  await expect(panel.locator('.shop')).toHaveText('お店：三番');
  await other(panel).fill('静か');
  await maps.getByRole('button', { name: 'メモを追加' }).click();
  await maps.locator('textarea').nth(2).fill((await panel.locator('.preview .raw').textContent())!);
  await expect(writeButton(panel)).toBeDisabled();
  await openInMaps(maps, '一番');
  await expect(panel.locator('.shop')).toHaveText('お店：一番');
  await expect(panel.getByRole('alert')).toHaveCount(0);
});

test('「メモを追加」の文字や見出しを、お店のメモと取り違えない', async ({ context }) => {
  const { maps, panel } = await open(context, listUrl('MINE'), { title: 'A', shops: noted(), editable: true });
  await expect(cards(panel)).toHaveCount(3);
  await expect(panel.locator('.badges')).toHaveCount(2);
  await expect(panel.locator('.card-memo')).toHaveCount(0);
  await expect(cards(panel).filter({ hasText: '三番' })).not.toContainText('メモあり');

  // 空の入力欄が出ているときも同じ
  await maps.getByRole('button', { name: 'メモを追加' }).click();
  await expect(maps.locator('textarea').nth(2)).toBeVisible();
  await openInMaps(maps, '三番');
  await chip(panel, '書く').click();
  await expect(panel.getByText('項目を選ぶと、「三番」のメモ欄に入力できます。')).toBeVisible();
  await expect(other(panel)).toHaveValue('');
});
