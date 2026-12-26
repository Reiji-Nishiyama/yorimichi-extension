import { describe, expect, it } from 'vitest';
import { formatNote } from '../shared/note/format';
import { parseNote } from '../shared/note/parse';
import { findFormShop, findOpenShop, findWriteTarget, formFromNote, hasContent, hasInvalidStrava, newForm, toDraft, type NoteForm } from './form';

const form = (change: Partial<NoteForm> = {}): NoteForm => ({ ...newForm(new Date(2026, 8, 5)), ...change });
const text = (change: Partial<NoteForm>) => formatNote(toDraft(form(change)));

describe('書くフォーム', () => {
  it('確認の初期値は、フォームを開いた年月', () => {
    expect(text({})).toBe('［ヨリミチ］\n確認：2026/09');
    expect(hasContent(toDraft(form()))).toBe(false);
  });

  it('選んで「わからない」に戻した項目は、書くことに数えない', () => {
    expect(hasContent(toDraft(form({ parking: { roof: undefined } })))).toBe(false);
    expect(hasContent(toDraft(form({ parking: { roof: 'bad' } })))).toBe(true);
  });

  it.each([
    ['6', '2026-08', '実績：6人 2026/08\n'],
    ['6', '', '実績：6人\n'],
    ['', '2026-08', ''],
    ['0', '2026-08', ''],
    ['1.5', '2026-08', ''],
  ])('実績 %j人 %j', (recordPeople, recordMonth, line) =>
    expect(text({ recordPeople, recordMonth })).toBe(`［ヨリミチ］\n${line}確認：2026/09`),
  );

  it('Strava以外のURLはメモに入れず、知らせる', () => {
    const strava = 'https://www.strava.com/routes/1 https://example.com/';
    expect(toDraft(form({ strava })).strava).toEqual(['https://www.strava.com/routes/1']);
    expect(hasInvalidStrava(form({ strava }))).toBe(true);
    expect(hasInvalidStrava(form())).toBe(false);
  });
});

describe('既存のメモの読み込み', () => {
  const now = new Date(2026, 11, 25);
  const rewrite = (raw: string) => formatNote(toDraft(formFromNote(parseNote(raw), '店', now)));

  it('そのまま書き出しても、確認の年月のほかは何も失わない', () => {
    const raw = `［ヨリミチ］地球ロックは柵へ
自転車: サドルかけ/地球ロック〇/ふかふか/地球ロック×
キャパ：4〜6人／テラス○
ホスピタリティ：段差注意／工具○
実績：6人 2026/11／12人
確認：2026/11
Strava：https://www.strava.com/routes/1 https://example.com/
ひとこと：聖地／推し
その他：静か
ホスピタリティ：過ごしやすい`;
    const before = parseNote(raw);
    const after = parseNote(rewrite(raw));
    expect(after.unparsed).toEqual(before.unparsed);
    expect(after).toMatchObject({
      parking: before.parking,
      seats: before.seats,
      welcome: before.welcome,
      records: before.records,
      strava: before.strava,
      checked: '2026-12',
    });
    expect(after.notes).toEqual([
      { label: 'その他', text: '聖地／推し 静か' },
      { text: '地球ロックは柵へ' },
      { label: 'ホスピタリティ', text: '過ごしやすい' },
    ]);
    // 2回書き直しても変わらない
    expect(rewrite(rewrite(raw))).toBe(rewrite(raw));
  });

  it('新しい実績は、前の実績に書き足す', () => {
    const loaded = formFromNote(parseNote('［ヨリミチ］\n実績：6人 2026/11'), '店', now);
    expect(formatNote(toDraft({ ...loaded, recordPeople: '8' }))).toContain('実績：8人 2026/12／6人 2026/11');
    expect(loaded.previousChecked).toBeUndefined();
  });

  it('旧い見出しと語は、新しい言葉に書き直す', () => {
    expect(rewrite('［ヨリミチ］\n止まり木度：ジャージ歓迎／給水○')).toBe('［ヨリミチ］\nホスピタリティ：サイクルウェア○／給水○\n確認：2026/12');
  });

  it('目印のないメモは、その他に入れる', () => {
    expect(rewrite('おいしい\nパン屋')).toBe('［ヨリミチ］\n確認：2026/12\nその他：おいしい パン屋');
  });
});

describe('入力するお店を決める', () => {
  const items = ['A店', 'B店', 'B店'].map((name, index) => ({ index, name, subtitle: '', note: '' }));
  const list = { listId: 'L', items, total: 3, complete: true };
  const b2 = { listId: 'L', index: 2, name: 'B店' };

  it('一覧から選んだお店は、同じ名前があっても決まる', () => {
    expect(findWriteTarget(form({ shop: b2 }), undefined, list)).toEqual(b2);
  });
  it('店名だけのときは、1つに決まる場合に限る', () => {
    expect(findWriteTarget(form({ shopName: 'A店' }), 'B店', list)?.index).toBe(0);
    expect(findWriteTarget(form(), 'A店', list)?.index).toBe(0);
    expect(findWriteTarget(form({ shopName: 'B店' }), undefined, list)).toBeUndefined();
    expect(findWriteTarget(form(), undefined, list)).toBeUndefined();
  });
  it('別のリストのお店には入力しない', () => {
    expect(findWriteTarget(form({ shop: { ...b2, listId: 'X' } }), undefined, list)).toBeUndefined();
  });
});

describe('開いているお店を決める', () => {
  const item = (index: number, name: string, note = '') => ({ index, name, subtitle: '', note });
  const listOf = (...items: ReturnType<typeof item>[]) => ({ listId: 'L', items, total: items.length, complete: true });
  const page = { kind: 'place' as const, listId: 'L', placeName: 'A店' };

  it('画面の一覧から読めた、いまのメモを優先する', () => {
    const open = findOpenShop({ ...page, openItem: item(1, 'A店', '新') }, listOf(item(0, 'A店', '旧')));
    expect(open).toEqual({ listId: 'L', index: 1, name: 'A店', note: '新' });
    expect(findOpenShop({ ...page, openItem: item(0, 'A店') }, undefined)?.index).toBe(0);
  });
  it('画面から読めなければ、読み込んだ同じリストから探す', () => {
    expect(findOpenShop(page, listOf(item(0, 'A店', '旧')))?.note).toBe('旧');
    expect(findOpenShop(page, { ...listOf(item(0, 'A店')), listId: 'X' })).toBeUndefined();
    expect(findOpenShop(page, listOf(item(0, 'B店')))).toBeUndefined();
  });
  it('同じ店名が複数あれば決めない', () => {
    expect(findOpenShop({ ...page, openItem: item(0, 'A店') }, listOf(item(0, 'A店'), item(1, 'A店')))).toBeUndefined();
  });
  it('濁点の表し方や空白の違いは、同じ店名とみなす', () => {
    const name = 'ぎょギョ魚の 三太郎';
    expect(findOpenShop({ ...page, placeName: name.normalize('NFD') }, listOf(item(0, name)))?.name).toBe(name);
  });
  it('別のお店のフォームは、開いているお店に入力しない', () => {
    const open = { listId: 'L', index: 0, name: 'A店', note: '' };
    const shop = { listId: 'L', index: 1, name: 'B店' };
    expect(findFormShop(form({ shop }), open, listOf(item(0, 'A店'), item(1, 'B店', 'メモ')))).toEqual({ ...shop, note: 'メモ' });
    expect(findFormShop(form({ shop }), open, undefined)).toBeUndefined();
    expect(findFormShop(form(), open, undefined)).toEqual(open);
  });
});
