/** content script ⇄ サイドパネルのメッセージ（docs/04-architecture.md 6章） */

export const PORT_NAME = 'yorimichi-panel';

export interface PageStatus {
  kind: 'list' | 'place' | 'other';
  listId?: string;
  listName?: string;
  total?: number;
  /** 開いているお店の名前。表示にだけ使う */
  placeName?: string;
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

export type ContentMessage =
  | ({ type: 'page/status' } & PageStatus)
  | { type: 'list/progress'; loaded: number; total: number }
  | { type: 'list/items'; listId: string; items: ListItem[]; total: number; complete: boolean }
  | { type: 'list/error'; reason: ListErrorReason }
  | { type: 'place/opened'; index: number; ok: boolean };

export type PanelMessage = { type: 'list/collect' } | { type: 'place/open'; index: number; name: string };
