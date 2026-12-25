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

describe('メモ欄への入力', () => {
  const target = { listId: 'A', index: 0, name: '店' };
  const item = { index: 0, name: '店', subtitle: '', note: '前' };
  const start: PanelAction[] = [
    onList('A'),
    { type: 'collect-requested', listId: 'A' },
    { type: 'list/items', listId: 'A', items: [item], total: 1, complete: true },
  ];
  const write = (text: string, undoing = false): PanelAction => ({ type: 'write-requested', target, text, undoing });
  const ok = (previous: string): PanelAction => ({ type: 'note/written', index: 0, ok: true, previous });

  it('続けて入力しても、最初のメモに戻せる', () => {
    const twice = run(...start, write('1回目'), ok('前'), write('2回目'), ok('1回目'));
    expect(twice.list?.items[0]?.note).toBe('2回目');
    expect(twice.write).toMatchObject({ status: 'written', undo: { text: '前', expected: '2回目' } });

    const back = [write('前', true), ok('2回目')].reduce(reduce, twice);
    expect(back.list?.items[0]?.note).toBe('前');
    expect(back.write).toMatchObject({ status: 'restored', undo: undefined });
  });

  it('失敗したら一覧は変えず、前に入力した分は戻せるままにする', () => {
    const state = run(...start, write('1回目'), ok('前'), write('2回目'), {
      type: 'note/written',
      index: 0,
      ok: false,
      reason: 'changed',
    });
    expect(state.list?.items[0]?.note).toBe('1回目');
    expect(state.write).toMatchObject({ status: 'failed', reason: 'changed', undo: { text: '前' } });
  });

  it('リストを読み直しても戻せるが、別のリストに移ったら忘れる', () => {
    const state = run(...start, write('1回目'), ok('前'));
    expect(reduce(state, { type: 'collect-requested', listId: 'A' }).write?.undo?.text).toBe('前');
    expect(reduce(state, { type: 'collect-requested', listId: 'B' }).write).toBeUndefined();
  });
});
