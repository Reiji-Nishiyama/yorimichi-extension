import { sameName, type ListErrorReason, type ListItem } from '../../shared/messages';
import { findHeader, listIdFromUrl, type ListHeader } from './detect';
import { cleanLines, isAddNoteButton, isScroller, isVisible, visibleText } from './selectors';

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

export interface NoteArea {
  /** 表示中のメモ欄。閲覧のみのリストなどでなければ undefined。2つ以上あるときも決められないので undefined */
  field?: HTMLTextAreaElement;
  /** メモ欄が隠れているときの「メモを追加」ボタン */
  addButton?: HTMLElement;
  /** いまのメモ */
  note: string;
}

export function findNoteArea({ header, scroller }: LocatedList, button: HTMLElement): NoteArea {
  const levels = itemLevels(findPlaceButtons(scroller, header.element), scroller, header.element);
  const nodes = nodesAfter(button, levels);
  const fields = textareasIn(nodes).filter((f) => isVisible(f) && !f.disabled && !f.readOnly);
  const addButtons = nodes
    .filter((n) => n instanceof HTMLElement)
    .flatMap((n) => [n, ...n.querySelectorAll<HTMLElement>('*')])
    .filter((e) => isAddNoteButton(e) && isVisible(e));
  return {
    field: fields.length === 1 ? fields[0] : undefined,
    addButton: fields.length === 0 && addButtons.length === 1 ? addButtons[0] : undefined,
    note: readNote(button, levels),
  };
}

function textareasIn(nodes: ChildNode[]): HTMLTextAreaElement[] {
  return nodes
    .filter((n) => n instanceof HTMLElement)
    .flatMap((n) => (n instanceof HTMLTextAreaElement ? [n] : [...n.querySelectorAll('textarea')]));
}

function readItems(scroller: HTMLElement, headerEl: HTMLElement): ListItem[] {
  const buttons = findPlaceButtons(scroller, headerEl);
  const levels = itemLevels(buttons, scroller, headerEl);
  return buttons.map((button, index) => readItem(button, index, levels));
}

function readItem(button: HTMLElement, index: number, levels: number): ListItem {
  const [name = '', ...rest] = buttonLines(button);
  return { index, name, subtitle: rest.join(' '), note: readNote(button, levels) };
}

/** 開いているお店を、いま画面にある一覧から店名で探して読む。スクロールはしない */
export function readOpenItem(placeName: string): ListItem | undefined {
  const list = locateList();
  if (!list) return undefined;
  const { scroller, header } = list;
  const buttons = findPlaceButtons(scroller, header.element);
  const found = buttons.filter((b) => sameName(buttonLines(b)[0] ?? '', placeName));
  // 同じ店名が複数あれば、推測せずあきらめる
  if (found.length !== 1) return undefined;
  return readItem(found[0]!, buttons.indexOf(found[0]!), itemLevels(buttons, scroller, header.element));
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

/** 表示中の文字。「メモを追加」ボタンの文字は、メモではないので除く */
function textOf(node: ChildNode): string {
  if (!(node instanceof HTMLElement)) return node.nodeType === Node.TEXT_NODE ? (node.nodeValue ?? '') : '';
  if (isAddNoteButton(node)) return '';
  const hasAddButton = [...node.querySelectorAll('button, [role="button"]')].some(isAddNoteButton);
  return hasAddButton ? [...node.childNodes].map(textOf).join('\n') : visibleText(node);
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

/**
 * buttonのあとに続く文字をメモとして読む（改行はそのまま）。
 * 自分のリストではメモが入力欄に入っていて innerText に出ないので、入力欄があればその中身だけを読む。
 */
function readNote(button: HTMLElement, levels: number): string {
  const nodes = nodesAfter(button, levels);
  const fields = textareasIn(nodes);
  const visible = fields.filter(isVisible);
  const values = (visible.length > 0 ? visible : fields).map((f) => f.value).filter((v) => v.trim());
  const parts = visible.length > 0 || values.length > 0 ? values : nodes.map(textOf);
  return parts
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
