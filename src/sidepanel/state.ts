import type { ContentMessage, ListErrorReason, ListItem, PageStatus } from '../shared/messages';

export interface LoadedList {
  listId: string;
  items: ListItem[];
  total: number;
  complete: boolean;
}

/** 読み取った内容はこのメモリ上の状態にだけ持ち、保存しない */
export interface PanelState {
  /** undefined は、Googleマップのページにつながっていない */
  page?: PageStatus;
  /** 読み込みを頼んだリスト */
  requestedListId?: string;
  progress?: { loaded: number; total: number };
  list?: LoadedList;
  error?: ListErrorReason;
}

export type PanelAction =
  | ContentMessage
  | { type: 'disconnected' }
  | { type: 'collect-requested'; listId: string };

export function reduce(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'disconnected':
      return {};
    case 'collect-requested':
      return { page: state.page, requestedListId: action.listId };
    case 'page/status': {
      const { type: _, ...page } = action;
      return { ...state, page };
    }
    case 'list/progress':
      return { ...state, progress: { loaded: action.loaded, total: action.total } };
    case 'list/items': {
      const { type: _, ...list } = action;
      return { ...state, list, progress: undefined, error: undefined };
    }
    case 'list/error':
      return { ...state, list: undefined, progress: undefined, error: action.reason };
  }
}

export type View =
  | 'disconnected'
  | 'not-list'
  | 'other-list'
  | 'loading'
  | 'error'
  | 'items';

export function viewOf(state: PanelState): View {
  const { page, requestedListId, list, error } = state;
  if (!page) return 'disconnected';
  // リスト内のお店を開いている間は、URLにリストIDが残るので結果を出し続ける
  if (!page.listId || (page.kind !== 'list' && page.listId !== requestedListId)) return 'not-list';
  if (requestedListId && page.listId !== requestedListId) return 'other-list';
  if (error) return 'error';
  return list ? 'items' : 'loading';
}

/** 最初に開いたリストだけ自動で読む。別のリストに移ったときは利用者の操作を待つ */
export function shouldAutoCollect(state: PanelState): string | undefined {
  const { page, requestedListId } = state;
  return page?.kind === 'list' && !requestedListId ? page.listId : undefined;
}
