import { browser, type Browser } from 'wxt/browser';
import { PORT_NAME, type ContentMessage, type PanelMessage } from '../shared/messages';
import { CollectError, collectList } from './google-maps/collect';
import { readStatus } from './google-maps/detect';
import { openPlace } from './google-maps/open-place';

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
  /** 実行中の読み込み、またはお店を開く操作。新しい依頼が来たら前のものは止める */
  let running: AbortController | undefined;
  const start = () => {
    running?.abort();
    running = new AbortController();
    return running.signal;
  };

  const checkStatus = () => {
    const status = readStatus();
    const key = JSON.stringify(status);
    if (key === lastStatus) return;
    lastStatus = key;
    send({ type: 'page/status', ...status });
  };

  const collect = async () => {
    const signal = start();
    try {
      const result = await collectList(signal, (loaded, total) =>
        send({ type: 'list/progress', loaded, total }),
      );
      if (!signal.aborted) send({ type: 'list/items', ...result });
    } catch (error) {
      if (signal.aborted) return;
      const reason = error instanceof CollectError ? error.reason : 'unknown';
      send({ type: 'list/error', reason });
    }
  };

  const open = async (index: number, name: string) => {
    const signal = start();
    const ok = await openPlace(index, name, signal).catch(() => false);
    if (!signal.aborted) send({ type: 'place/opened', index, ok });
  };

  const timer = setInterval(checkStatus, STATUS_INTERVAL_MS);
  port.onMessage.addListener((message: PanelMessage) => {
    if (message.type === 'list/collect') void collect();
    else if (message.type === 'place/open') void open(message.index, message.name);
  });
  port.onDisconnect.addListener(() => {
    clearInterval(timer);
    running?.abort();
  });
  checkStatus();
}
