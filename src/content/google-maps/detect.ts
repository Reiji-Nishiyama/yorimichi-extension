import type { PageStatus } from '../../shared/messages';
import { cleanLines, isVisible, parseCount, visibleText } from './selectors';

export interface ListHeader {
  /** 件数の行の要素。一覧のスクロール要素を探す起点にする */
  element: HTMLElement;
  name?: string;
  total: number;
}

/** URLの data 部分 `!11m2!2s<リストID>!3e3` からリストIDを取り出す */
export function listIdFromUrl(url: string): string | undefined {
  return /!11m\d+!2s([^!?/#]+)!3e\d+/.exec(url)?.[1];
}

export function kindFromUrl(url: string): PageStatus['kind'] {
  if (/\/maps\/place\//.test(url)) return 'place';
  return listIdFromUrl(url) ? 'list' : 'other';
}

/** 開いているお店を表す文字列（店名とお店のID）。地図を動かしただけでは変わらない */
export function placeFromUrl(url: string): { name: string; key: string } | undefined {
  const segment = /\/maps\/place\/([^/?#]*)/.exec(url)?.[1];
  if (segment === undefined) return undefined;
  const id = /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i.exec(url)?.[1] ?? '';
  let name = segment;
  try {
    name = decodeURIComponent(segment.replaceAll('+', ' '));
  } catch {
    // 不正な%表記ならそのまま使う
  }
  return { name, key: `${segment} ${id}` };
}

/** 「作成者名·NN か所·共有リスト」の行と、その上のリスト名を探す */
export function findHeader(): ListHeader | undefined {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (!walker.currentNode.nodeValue?.includes('所')) continue;
    // 作成者名・件数が別々の要素に分かれていても読めるよう、少しだけ親をたどる
    let el = walker.currentNode.parentElement;
    for (let i = 0; i < 4 && el; i++, el = el.parentElement) {
      if (!isVisible(el)) break;
      const total = parseCount(cleanLines(el.innerText).join(''));
      if (total !== undefined) return { element: el, name: findListName(el), total };
    }
  }
  return undefined;
}

/** 件数の行より前にある、いちばん近い見出し。なければ同じまとまりの1行目 */
function findListName(countEl: HTMLElement): string | undefined {
  let parent = countEl.parentElement;
  for (let i = 0; i < 5 && parent; i++, parent = parent.parentElement) {
    const heading = [...parent.querySelectorAll<HTMLElement>('h1, h2, [role="heading"]')]
      .filter((h) => h.compareDocumentPosition(countEl) & Node.DOCUMENT_POSITION_FOLLOWING)
      .map((h) => cleanLines(visibleText(h)).find(Boolean))
      .filter(Boolean)
      .at(-1);
    if (heading) return heading;

    const lines = cleanLines(parent.innerText).filter(Boolean);
    const countAt = lines.findIndex((l) => parseCount(l) !== undefined);
    if (countAt > 0) return lines[0];
  }
  return undefined;
}

export function readStatus(): PageStatus {
  const url = location.href;
  const kind = kindFromUrl(url);
  const listId = listIdFromUrl(url);
  if (kind !== 'list') return { kind, listId, placeName: placeFromUrl(url)?.name || undefined };
  const header = findHeader();
  return { kind, listId, listName: header?.name, total: header?.total };
}
