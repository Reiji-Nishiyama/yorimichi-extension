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
  /** 詳細を表示しているお店と、Googleマップで開く操作の状況 */
  selected?: { index: number; status: 'opening' | 'opened' | 'failed' };
}

export type PanelAction =
  | ContentMessage
  | { type: 'disconnected' }
  | { type: 'collect-requested'; listId: string }
  | { type: 'open-requested'; index: number }
  | { type: 'detail-closed' };

export function reduce(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'disconnected':
      return {};
    case 'collect-requested':
      return { page: state.page, requestedListId: action.listId };
    case 'page/status': {
      const { type: _, ...page } = action;
      // お店を開くと一覧の見出しが読めなくなるので、同じリストの間は前の名前と件数を使う
      const before = state.page?.listId === page.listId ? state.page : undefined;
      return {
        ...state,
        page: { ...page, listName: page.listName ?? before?.listName, total: page.total ?? before?.total },
      };
    }
    case 'list/progress':
      return { ...state, progress: { loaded: action.loaded, total: action.total } };
    case 'list/items': {
      const { type: _, ...list } = action;
      return { ...state, list, progress: undefined, error: undefined };
    }
    case 'open-requested':
      return { ...state, selected: { index: action.index, status: 'opening' } };
    case 'place/opened':
      // 別のお店を選び直したあとに届いた、前のお店の結果は無視する
      if (state.selected?.index !== action.index) return state;
      return { ...state, selected: { index: action.index, status: action.ok ? 'opened' : 'failed' } };
    case 'detail-closed':
      return { ...state, selected: undefined };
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
