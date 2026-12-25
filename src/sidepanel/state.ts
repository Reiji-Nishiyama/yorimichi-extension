import {
  normalizeNote,
  type ContentMessage,
  type ListErrorReason,
  type ListItem,
  type PageStatus,
  type WriteFailure,
} from '../shared/messages';

export interface LoadedList {
  listId: string;
  items: ListItem[];
  total: number;
  complete: boolean;
}

/** メモ欄に入力するお店 */
export interface WriteTarget {
  listId: string;
  index: number;
  name: string;
}

export interface WriteState {
  target: WriteTarget;
  status: 'writing' | 'written' | 'restored' | 'failed';
  reason?: WriteFailure;
  /** 入力している文面 */
  text: string;
  undoing: boolean;
  /** 最初に入力する前のメモと、いまメモ欄にあるはずの文面 */
  undo?: { text: string; expected: string };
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
  write?: WriteState;
}

export type PanelAction =
  | ContentMessage
  | { type: 'disconnected' }
  | { type: 'collect-requested'; listId: string }
  | { type: 'open-requested'; index: number }
  | { type: 'detail-closed' }
  | { type: 'write-requested'; target: WriteTarget; text: string; undoing: boolean };

export function reduce(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'disconnected':
      return {};
    case 'collect-requested':
      return {
        page: state.page,
        requestedListId: action.listId,
        // 読み直しても、元のメモに戻せるようにしておく
        write: state.write?.target.listId === action.listId ? state.write : undefined,
      };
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
    case 'write-requested': {
      const { target, text, undoing } = action;
      const undo = sameTarget(state.write?.target, target) ? state.write?.undo : undefined;
      return { ...state, write: { target, text, undoing, undo, status: 'writing' } };
    }
    case 'note/written': {
      const { write, list } = state;
      if (write?.status !== 'writing' || write.target.index !== action.index) return state;
      if (!action.ok) return { ...state, write: { ...write, status: 'failed', reason: action.reason } };
      const note = normalizeNote(write.text);
      return {
        ...state,
        list: list?.listId === write.target.listId ? withNote(list, write.target, note) : list,
        write: write.undoing
          ? { ...write, status: 'restored', undo: undefined }
          : { ...write, status: 'written', undo: { text: write.undo?.text ?? action.previous, expected: write.text } },
      };
    }
    case 'list/error':
      return { ...state, list: undefined, progress: undefined, error: action.reason };
  }
}

export function sameTarget(a: WriteTarget | undefined, b: WriteTarget | undefined): boolean {
  return a !== undefined && a.listId === b?.listId && a.index === b.index && a.name === b.name;
}

/** 入力したメモを、読み直さなくても一覧に反映する */
function withNote(list: LoadedList, { index, name }: WriteTarget, note: string): LoadedList {
  return { ...list, items: list.items.map((i) => (i.index === index && i.name === name ? { ...i, note } : i)) };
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
