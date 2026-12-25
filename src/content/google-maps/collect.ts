import type { ListErrorReason, ListItem } from '../../shared/messages';
import { findHeader, listIdFromUrl, type ListHeader } from './detect';
import { cleanLines, isScroller, visibleText } from './selectors';

const WAIT_FOR_LIST_MS = 10_000;
const SETTLE_MS = 400;
const SCROLL_WAIT_MS = 650;
const MAX_STALLS = 4;
const MAX_SCROLLS = 100;

export class CollectError extends Error {
  constructor(readonly reason: ListErrorReason) {
    super(reason);
  }
}

interface LocatedList {
  header: ListHeader;
  scroller: HTMLElement;
}

export interface CollectResult {
  listId: string;
  items: ListItem[];
  total: number;
  complete: boolean;
}

/** 一覧を最後まで読み込み、お店とメモを取り出す。signal で中断できる */
export async function collectList(
  signal: AbortSignal,
  onProgress: (loaded: number, total: number) => void,
): Promise<CollectResult> {
  const listId = listIdFromUrl(location.href);
  if (!listId) throw new CollectError('unknown');

  const { header, scroller } = await waitForList(signal);
  const { total } = header;
  const originalTop = scroller.scrollTop;

  let loaded = findPlaceButtons(scroller, header.element).length;
  onProgress(loaded, total);
  try {
    for (let i = 0, stalls = 0; i < MAX_SCROLLS && loaded < total && stalls < MAX_STALLS; i++) {
      // 増えなかったときは少し戻してから下げ、読み込みのきっかけを作り直す
      if (stalls > 0) scroller.scrollTop -= 200;
      await sleep(stalls > 0 ? 50 : 0, signal);
      scroller.scrollTop = scroller.scrollHeight;
      await sleep(SCROLL_WAIT_MS, signal);

      const count = findPlaceButtons(scroller, header.element).length;
      stalls = count > loaded ? 0 : stalls + 1;
      loaded = count;
      onProgress(loaded, total);
    }

    // 読んでいる間に別のリストへ移っていたら、混ざった結果を返さない
    if (!scroller.isConnected || listIdFromUrl(location.href) !== listId) {
      throw new CollectError('unknown');
    }
    const items = readItems(scroller, header.element);
    if (total > 0 && items.length === 0) throw new CollectError('no-items');
    // 件数より多いのは、お店でないものまで数えているということ
    if (items.length > total) throw new CollectError('count-mismatch');
    return { listId, items, total, complete: items.length === total };
  } finally {
    scroller.scrollTop = originalTop;
  }
}

/** 一覧が表示され、中身が落ち着くまで待つ（移動直後は前のリストが残っていることがある） */
async function waitForList(signal: AbortSignal): Promise<LocatedList> {
  const deadline = Date.now() + WAIT_FOR_LIST_MS;
  let previous = '';
  let reason: ListErrorReason = 'unknown';
  while (Date.now() < deadline) {
    const header = findHeader();
    const scroller = header && findScroller(header.element);
    const buttons = scroller ? findPlaceButtons(scroller, header.element) : [];
    if (!header) reason = 'count-mismatch';
    else if (!scroller) reason = 'no-scroller';
    else if (header.total > 0 && buttons.length === 0) reason = 'no-items';
    else {
      const current = [header.name, header.total, buttons[0]?.innerText].join('\n');
      if (current === previous) return { header, scroller };
      previous = current;
    }
    await sleep(SETTLE_MS, signal);
  }
  throw new CollectError(reason);
}

/** ヘッダーを含むスクロール要素。なければ、ヘッダーの近くにあってお店が並ぶもの */
function findScroller(headerEl: HTMLElement): HTMLElement | undefined {
  for (let el: HTMLElement | null = headerEl; el; el = el.parentElement) {
    if (el === document.body) return undefined;
    if (isScroller(el)) return el;
    const inner = [...el.querySelectorAll<HTMLElement>('*')].find(
      (c) => isScroller(c) && findPlaceButtons(c, headerEl).length > 0,
    );
    if (inner) return inner;
  }
  return undefined;
}

/**
 * 同じ構造で繰り返されるbuttonを「お店」とみなす。
 * 評価の有無には頼らず、スクロール要素からの位置（タグの並び）でグループにし、
 * 複数行の文字（店名＋評価やジャンル）を持つものが最も多いグループを選ぶ。
 */
function findPlaceButtons(scroller: HTMLElement, headerEl: HTMLElement): HTMLElement[] {
  const groups = new Map<string, { buttons: HTMLElement[]; multiline: number }>();
  for (const button of scroller.querySelectorAll<HTMLElement>('button, [role="button"]')) {
    const afterHeader =
      headerEl.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING &&
      !headerEl.contains(button);
    if (!afterHeader) continue;
    const lines = cleanLines(visibleText(button)).filter(Boolean);
    if (lines.length === 0) continue;

    const path: string[] = [];
    for (let el: HTMLElement | null = button; el && el !== scroller; el = el.parentElement) {
      path.push(el.tagName);
    }
    const key = path.join('>');
    const group = groups.get(key) ?? { buttons: [], multiline: 0 };
    group.buttons.push(button);
    if (lines.length > 1) group.multiline++;
    groups.set(key, group);
  }

  let best: { buttons: HTMLElement[]; multiline: number } | undefined;
  for (const g of groups.values()) {
    if (g.multiline > (best?.multiline ?? 0)) best = g;
  }
  return best?.buttons ?? [];
}

function readItems(scroller: HTMLElement, headerEl: HTMLElement): ListItem[] {
  const buttons = findPlaceButtons(scroller, headerEl);
  const levels = itemLevels(buttons, scroller, headerEl);
  return buttons.map((button, index) => {
    const [name = '', ...rest] = cleanLines(button.innerText).filter(Boolean);
    return { index, name, subtitle: rest.join(' '), note: readNote(button, levels) };
  });
}

/** buttonから何段上までが「そのお店だけ」の範囲か。全店で同じ構造なので最小値にそろえる */
function itemLevels(buttons: HTMLElement[], scroller: HTMLElement, headerEl: HTMLElement): number {
  const set = new Set<Element>(buttons);
  let min = Infinity;
  for (const button of buttons) {
    let levels = 0;
    for (let p = button.parentElement; p && p !== scroller; p = p.parentElement) {
      if (p.contains(headerEl)) break;
      let inside = 0;
      for (const b of p.querySelectorAll('button, [role="button"]')) if (set.has(b)) inside++;
      if (inside !== 1) break;
      levels++;
    }
    min = Math.min(min, levels);
  }
  return min;
}

/** お店の範囲の中で、buttonのあとに続く文字をメモとして読む（改行はそのまま） */
function readNote(button: HTMLElement, levels: number): string {
  const parts: string[] = [];
  let el: HTMLElement = button;
  for (let i = 0; i < levels; i++) {
    for (let s = el.nextSibling; s; s = s.nextSibling) {
      if (s instanceof HTMLElement) parts.push(visibleText(s));
      else if (s.nodeType === Node.TEXT_NODE) parts.push(s.nodeValue ?? '');
    }
    el = el.parentElement!;
  }
  return parts
    .map((p) => cleanLines(p).join('\n').trim())
    .filter(Boolean)
    .join('\n');
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
