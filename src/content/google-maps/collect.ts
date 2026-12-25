import type { ListErrorReason, ListItem } from '../../shared/messages';
import { findHeader, listIdFromUrl, type ListHeader } from './detect';
import { cleanLines, isScroller, isVisible, visibleText } from './selectors';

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

export interface LocatedList {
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

  const list = await waitForList(signal);
  const { header, scroller } = list;
  const { total } = header;
  const originalTop = scroller.scrollTop;

  try {
    await loadUntil(list, total, signal, (loaded) => onProgress(loaded, total));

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

/** 一覧を下へスクロールし、count 件読み込まれるか、増えなくなるまで続ける */
export async function loadUntil(
  { header, scroller }: LocatedList,
  count: number,
  signal: AbortSignal,
  onProgress: (loaded: number) => void = () => {},
): Promise<void> {
  let loaded = findPlaceButtons(scroller, header.element).length;
  onProgress(loaded);
  for (let i = 0, stalls = 0; i < MAX_SCROLLS && loaded < count && stalls < MAX_STALLS; i++) {
    // 増えなかったときは少し戻してから下げ、読み込みのきっかけを作り直す
    if (stalls > 0) scroller.scrollTop -= 200;
    await sleep(stalls > 0 ? 50 : 0, signal);
    scroller.scrollTop = scroller.scrollHeight;
    await sleep(SCROLL_WAIT_MS, signal);

    const next = findPlaceButtons(scroller, header.element).length;
    stalls = next > loaded ? 0 : stalls + 1;
    loaded = next;
    onProgress(loaded);
  }
}

/** いま画面にある一覧。お店の詳細と入れ替わって消えていれば undefined */
export function locateList(): LocatedList | undefined {
  const header = findHeader();
  const scroller = header && findScroller(header.element);
  return scroller && findPlaceButtons(scroller, header.element).length > 0 ? { header, scroller } : undefined;
}

/** 一覧が表示され、中身が落ち着くまで待つ（移動直後は前のリストが残っていることがある） */
export async function waitForList(signal: AbortSignal): Promise<LocatedList> {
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
export function findPlaceButtons(scroller: HTMLElement, headerEl: HTMLElement): HTMLElement[] {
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

/** buttonの文字。1行目が店名 */
export function buttonLines(button: HTMLElement): string[] {
  return cleanLines(button.innerText).filter(Boolean);
}

/** お店のメモ欄。閲覧のみのリストなどでなければ undefined。2つ以上あるときも決められないので undefined */
export function findNoteField({ header, scroller }: LocatedList, button: HTMLElement): HTMLTextAreaElement | undefined {
  const buttons = findPlaceButtons(scroller, header.element);
  const fields = nodesAfter(button, itemLevels(buttons, scroller, header.element))
    .filter((n) => n instanceof HTMLElement)
    .flatMap((n) => (n instanceof HTMLTextAreaElement ? [n] : [...n.querySelectorAll('textarea')]))
    .filter((f) => isVisible(f) && !f.disabled && !f.readOnly);
  return fields.length === 1 ? fields[0] : undefined;
}

function readItems(scroller: HTMLElement, headerEl: HTMLElement): ListItem[] {
  const buttons = findPlaceButtons(scroller, headerEl);
  const levels = itemLevels(buttons, scroller, headerEl);
  return buttons.map((button, index) => {
    const [name = '', ...rest] = buttonLines(button);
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

/** 自分のリストではメモが入力欄に入っていることがあり、その中身は innerText に出ない */
function noteText(el: HTMLElement): string {
  const fields = el instanceof HTMLTextAreaElement ? [el] : [...el.querySelectorAll('textarea')];
  const values = fields.filter((f) => isVisible(f) && f.value.trim()).map((f) => f.value);
  return values.length > 0 ? values.join('\n') : visibleText(el);
}

/** お店の範囲の中で、buttonのあとに続くもの */
function nodesAfter(button: HTMLElement, levels: number): ChildNode[] {
  const nodes: ChildNode[] = [];
  let el: HTMLElement = button;
  for (let i = 0; i < levels; i++) {
    for (let s = el.nextSibling; s; s = s.nextSibling) {
      nodes.push(s);
    }
    el = el.parentElement!;
  }
  return nodes;
}

/** buttonのあとに続く文字をメモとして読む（改行はそのまま） */
function readNote(button: HTMLElement, levels: number): string {
  return nodesAfter(button, levels)
    .map((n) => (n instanceof HTMLElement ? noteText(n) : n.nodeType === Node.TEXT_NODE ? (n.nodeValue ?? '') : ''))
    .map((p) => cleanLines(p).join('\n').trim())
    .filter(Boolean)
    .join('\n');
}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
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
