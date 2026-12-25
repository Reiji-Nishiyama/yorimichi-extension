import { describe, expect, it } from 'vitest';
import { reduce, shouldAutoCollect, viewOf, type PanelAction, type PanelState } from './state';

const run = (...actions: PanelAction[]) => actions.reduce(reduce, {} as PanelState);
const onList = (listId: string): PanelAction => ({ type: 'page/status', kind: 'list', listId });
const loadedA: PanelAction[] = [
  onList('A'),
  { type: 'collect-requested', listId: 'A' },
  { type: 'list/items', listId: 'A', items: [], total: 0, complete: true },
];

describe('サイドパネルの状態', () => {
  it('つながる前は disconnected', () => {
    expect(viewOf({})).toBe('disconnected');
  });

  it('最初のリストだけ自動で読む', () => {
    expect(shouldAutoCollect(run(onList('A')))).toBe('A');
    expect(shouldAutoCollect(run(...loadedA, onList('B')))).toBeUndefined();
  });

  it('同じリストのお店を開いても結果を保つ', () => {
    expect(viewOf(run(...loadedA, { type: 'page/status', kind: 'place', listId: 'A' }))).toBe('items');
  });

  it('別のリストに移ったら読み直しを促す', () => {
    expect(viewOf(run(...loadedA, onList('B')))).toBe('other-list');
  });

  it('リストから離れたら案内を出し、戻れば結果を出す', () => {
    const left = run(...loadedA, { type: 'page/status', kind: 'other' });
    expect(viewOf(left)).toBe('not-list');
    expect(viewOf(reduce(left, onList('A')))).toBe('items');
  });

  it('お店を開いている間も、リストの名前と件数を保つ', () => {
    const state = run(
      { type: 'page/status', kind: 'list', listId: 'A', listName: 'カフェ', total: 31 },
      { type: 'page/status', kind: 'place', listId: 'A' },
    );
    expect(state.page).toEqual({ kind: 'place', listId: 'A', listName: 'カフェ', total: 31 });
    expect(reduce(state, onList('B')).page?.total).toBeUndefined();
  });

  it('選び直したあとに届いた前のお店の結果は無視する', () => {
    const state = run(...loadedA, { type: 'open-requested', index: 1 }, { type: 'open-requested', index: 2 });
    expect(reduce(state, { type: 'place/opened', index: 1, ok: false }).selected?.status).toBe('opening');
    expect(reduce(state, { type: 'place/opened', index: 2, ok: true }).selected?.status).toBe('opened');
  });

  it('読み取りに失敗したら結果を出さない', () => {
    const state = run(...loadedA, { type: 'list/error', reason: 'no-items' });
    expect(viewOf(state)).toBe('error');
    expect(state.list).toBeUndefined();
  });
});
