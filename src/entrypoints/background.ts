import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

const MAPS_URL = /^https:\/\/www\.google\.(?:com|co\.jp)\/maps(?:[/?#]|$)/;

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  // 既定では無効にし、Googleマップのタブでだけ有効にする
  void browser.sidePanel.setOptions({ enabled: false });
  void browser.action.disable();

  browser.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.url !== undefined || change.status !== undefined) void updateTab(tabId, tab.url);
  });

  // 拡張機能を入れた・更新した時点で、すでに開いているタブにも反映する
  void browser.tabs.query({}).then((tabs) => {
    for (const tab of tabs) if (tab.id !== undefined) void updateTab(tab.id, tab.url);
  });
});

/** tabs権限がないため、対象外のページのurlはundefinedになる（＝無効にする） */
async function updateTab(tabId: number, url: string | undefined): Promise<void> {
  const enabled = url !== undefined && MAPS_URL.test(url);
  try {
    if (enabled) {
      const path = `sidepanel.html?tabId=${tabId}`;
      const current = await browser.sidePanel.getOptions({ tabId });
      // 開いているパネルを余計に読み直させないよう、変わるときだけ設定する
      if (!current.enabled || !current.path?.endsWith(path)) {
        await browser.sidePanel.setOptions({ tabId, path, enabled: true });
      }
      await browser.action.enable(tabId);
    } else {
      await browser.sidePanel.setOptions({ tabId, enabled: false });
      await browser.action.disable(tabId);
    }
  } catch {
    // 処理中にタブが閉じられた場合。何もしなくてよい
  }
}
