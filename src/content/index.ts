import { browser, type Browser } from 'wxt/browser';
import { PORT_NAME, type ContentMessage, type PanelMessage } from '../shared/messages';
import { CollectError, collectList } from './google-maps/collect';
import { readStatus } from './google-maps/detect';

const STATUS_INTERVAL_MS = 1000;

/** サイドパネルがつながっている間だけ画面を読む。閉じたら監視も読み込みも止める */
export function startMessaging(): void {
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === PORT_NAME) serve(port);
  });
}

function serve(port: Browser.runtime.Port): void {
  const send = (message: ContentMessage) => port.postMessage(message);
  let lastStatus = '';
  let collecting: AbortController | undefined;

  const checkStatus = () => {
    const status = readStatus();
    const key = JSON.stringify(status);
    if (key === lastStatus) return;
    lastStatus = key;
    send({ type: 'page/status', ...status });
  };

  const collect = async () => {
    collecting?.abort();
    const controller = new AbortController();
    collecting = controller;
    try {
      const result = await collectList(controller.signal, (loaded, total) =>
        send({ type: 'list/progress', loaded, total }),
      );
      if (!controller.signal.aborted) send({ type: 'list/items', ...result });
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof CollectError ? error.reason : 'unknown';
      send({ type: 'list/error', reason });
    }
  };

  const timer = setInterval(checkStatus, STATUS_INTERVAL_MS);
  port.onMessage.addListener((message: PanelMessage) => {
    if (message.type === 'list/collect') void collect();
  });
  port.onDisconnect.addListener(() => {
    clearInterval(timer);
    collecting?.abort();
  });
  checkStatus();
}
