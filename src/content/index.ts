import { browser, type Browser } from 'wxt/browser';
import { PORT_NAME, type ContentMessage, type PanelMessage, type WriteRequest, type WriteResult } from '../shared/messages';
import { CollectError, collectList, readOpenItem } from './google-maps/collect';
import { readStatus } from './google-maps/detect';
import { openPlace } from './google-maps/open-place';
import { writeNote } from './google-maps/write-note';

const STATUS_INTERVAL_MS = 1000;

/** サイドパネルがつながっている間だけ画面を読む。閉じたら監視も読み込みも止める */
export function startMessaging(): void {
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === PORT_NAME) serve(port);
  });
}

function serve(port: Browser.runtime.Port): void {
  const send = (message: ContentMessage) => port.postMessage(message);
  let connected = true;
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
    if (status.kind === 'place' && status.listId && status.placeName) status.openItem = readOpenItem(status.placeName);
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
    if (signal.aborted) return;
    // 開いているお店の名前を先に伝え、前のお店と取り違えないようにする
    checkStatus();
    send({ type: 'place/opened', index, ok });
  };

  const write = async (request: WriteRequest) => {
    const signal = start();
    // 途中で止められたときも、入力できたかわからないことを必ず伝える
    const result = await writeNote(request, signal).catch((): WriteResult => ({ ok: false, reason: 'unknown' }));
    if (connected) send({ type: 'note/written', index: request.index, ...result });
  };

  const timer = setInterval(checkStatus, STATUS_INTERVAL_MS);
  port.onMessage.addListener((message: PanelMessage) => {
    if (message.type === 'list/collect') void collect();
    else if (message.type === 'place/open') void open(message.index, message.name);
    else if (message.type === 'note/write') void write(message);
  });
  port.onDisconnect.addListener(() => {
    connected = false;
    clearInterval(timer);
    running?.abort();
  });
  checkStatus();
}
