/** content script ⇄ サイドパネルのメッセージ（docs/04-architecture.md 6章） */

export const PORT_NAME = 'yorimichi-panel';

export interface PageStatus {
  kind: 'list' | 'place' | 'other';
  listId?: string;
  listName?: string;
  total?: number;
  /** 開いているお店の名前。表示にだけ使う */
  placeName?: string;
  /** 一覧の中の、開いているお店。いまのメモを含む。1つに決まらなければ undefined */
  openItem?: ListItem;
}

export interface ListItem {
  index: number;
  name: string;
  /** 評価・価格帯・ジャンルの行。表示の補助だけに使い、保存しない */
  subtitle: string;
  /** メモの原文。空文字はメモなし */
  note: string;
}

export type ListErrorReason = 'no-items' | 'no-scroller' | 'count-mismatch' | 'unknown';

export type WriteFailure = 'no-shop' | 'no-field' | 'changed' | 'too-long' | 'unknown';

/** previous は入力する前のメモ欄の内容。元に戻すためにだけ使う */
export type WriteResult = { ok: true; previous: string } | { ok: false; reason: WriteFailure };

export interface WriteRequest {
  listId: string;
  index: number;
  name: string;
  /** 読み込んだときのメモ。いまの内容と違えば書き込まない */
  expected: string;
  text: string;
}

/** メモを比べるための形。行ごとの前後の空白と、全体の前後の空行の違いは無視する */
export function normalizeNote(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .join('\n')
    .trim();
}

/** 一覧とURLの店名を比べる。全角・半角、濁点の表し方、空白の数の違いは無視する */
export function sameName(a: string, b: string): boolean {
  const key = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();
  return key(a) === key(b);
}

export type ContentMessage =
  | ({ type: 'page/status' } & PageStatus)
  | { type: 'list/progress'; loaded: number; total: number }
  | { type: 'list/items'; listId: string; items: ListItem[]; total: number; complete: boolean }
  | { type: 'list/error'; reason: ListErrorReason }
  | { type: 'place/opened'; index: number; ok: boolean }
  | ({ type: 'note/written'; index: number } & WriteResult);

export type PanelMessage = { type: 'list/collect' } 
  | { type: 'place/open'; index: number; name: string }
  | ({ type: 'note/write' } & WriteRequest);
