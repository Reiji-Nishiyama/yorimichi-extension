import { useCallback, useEffect, useReducer, useRef } from 'preact/hooks';
import { browser, type Browser } from 'wxt/browser';
import { PORT_NAME, type ContentMessage, type PanelMessage } from '../shared/messages';
import { reduce, shouldAutoCollect, type WriteTarget } from './state';

const RECONNECT_MS = 1000;

/** Googleマップのタブとつなぎ、読み取りの状態を返す */
export function usePage(tabId: number | undefined) {
  const [state, dispatch] = useReducer(reduce, {});
  const portRef = useRef<Browser.runtime.Port | null>(null);

  useEffect(() => {
    if (tabId === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    // ページの再読み込みなどで切れたら、つながるまで試し続ける
    const connect = () => {
      const port = browser.tabs.connect(tabId, { name: PORT_NAME, frameId: 0 });
      portRef.current = port;
      port.onMessage.addListener((message: ContentMessage) => dispatch(message));
      port.onDisconnect.addListener(() => {
        void browser.runtime.lastError; // 読まないとコンソールにエラーが残る
        dispatch({ type: 'disconnected' });
        timer = setTimeout(connect, RECONNECT_MS);
      });
    };
    connect();
    return () => {
      clearTimeout(timer);
      portRef.current?.disconnect();
    };
  }, [tabId]);

  const collect = useCallback((listId: string) => {
    dispatch({ type: 'collect-requested', listId });
    portRef.current?.postMessage({ type: 'list/collect' } satisfies PanelMessage);
  }, []);

  const open = useCallback((index: number, name: string) => {
    dispatch({ type: 'open-requested', index });
    portRef.current?.postMessage({ type: 'place/open', index, name } satisfies PanelMessage);
  }, []);
  const write = useCallback((target: WriteTarget, expected: string, text: string, undoing: boolean) => {
    dispatch({ type: 'write-requested', target, text, undoing });
    portRef.current?.postMessage({ type: 'note/write', ...target, expected, text } satisfies PanelMessage);
  }, []);
  const closeDetail = useCallback(() => dispatch({ type: 'detail-closed' }), []);

  const autoListId = shouldAutoCollect(state);
  useEffect(() => {
    if (autoListId) collect(autoListId);
  }, [autoListId, collect]);

  return { state, collect, open, write, closeDetail };
}
