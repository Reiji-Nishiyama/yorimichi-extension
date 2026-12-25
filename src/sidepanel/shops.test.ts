import { describe, expect, it } from 'vitest';
import { badgesOf, filterShops, NO_FILTERS, peopleText, toShop, type Filters } from './shops';

const make = (name: string, note: string, index = 0) => toShop({ index, name, subtitle: '', note });
const shops = [
  make('全部入り', '［ヨリミチ］\n駐輪：サドル掛け／地球ロック○／席から○／持込○／屋根○\nキャパ：9人以上\nホスピタリティ：サイクルウェア○／シューズ○／給水○／工具○／トイレ○'),
  make('ほどほど', '［ヨリミチ］\n駐輪：ラックなし／地球ロック×／席から△／持込△\nキャパ：〜4人\nその他：聖地'),
  make('実績のみ', '［ヨリミチ］\n実績：6人 2026/11'),
  make('ふつうのメモ', 'サイクルウェア○ でも目印なし'),
  make('Cafe ＡＢＣ', ''),
];
const names = (filters: Partial<Filters>) => {
  const { matched, noInfo } = filterShops(shops, { ...NO_FILTERS, ...filters });
  return [matched.map((s) => s.name), noInfo.map((s) => s.name)];
};

describe('絞り込み', () => {
  it('条件がなければ、情報なしも含めて全件', () => {
    expect(names({})).toEqual([shops.map((s) => s.name), []]);
  });

  it.each([
    [4, ['全部入り', 'ほどほど', '実績のみ']],
    [6, ['全部入り', '実績のみ']],
    [8, ['全部入り']],
  ])('%i人以上', (minPeople, expected) => expect(names({ minPeople })[0]).toEqual(expected));

  it.each([
    'groundLock', 'visibleFromSeat', 'rack', 'carryIn', 'roof', 'jersey', 'shoes', 'water', 'pump', 'toilet',
  ] as const)('%s は○（ラックは「なし」以外）だけ', (flag) => expect(names({ flags: [flag] })[0]).toEqual(['全部入り']));

  it('情報なしのお店は、選んだときだけ別に返す', () => {
    expect(names({ minPeople: 8, showNoInfo: true })).toEqual([['全部入り'], ['ふつうのメモ', 'Cafe ＡＢＣ']]);
  });

  it.each([
    ['聖地', ['ほどほど']],
    ['cafe abc', ['Cafe ＡＢＣ']],
    ['目印', ['ふつうのメモ']],
    ['聖地 トイレ', []],
    ['　', shops.map((s) => s.name)],
  ])('キーワード %j', (keyword, expected) => expect(names({ keyword })[0]).toEqual(expected));

  it('キーワードは情報なしのお店にも効く', () => {
    expect(names({ keyword: 'abc', minPeople: 4, showNoInfo: true })).toEqual([[], ['Cafe ＡＢＣ']]);
  });
});

describe('表示', () => {
  it('バッジは最大6個', () => {
    expect(badgesOf(shops[0]!)).toHaveLength(6);
    expect(badgesOf(shops[4]!)).toEqual([]);
  });
  it('人数', () => {
    expect(shops.map(peopleText)).toEqual(['9人以上', '〜4人', '6人', undefined, undefined]);
  });
});

describe('並べ替え', () => {
  const list = [
    make('不明', '［ヨリミチ］\n駐輪：屋根○'),
    make('4人', '［ヨリミチ］\nキャパ：〜4人\n確認：2026/11'),
    make('9人', '［ヨリミチ］\nキャパ：9人以上\n確認：2025/12'),
    make('4人その2', '［ヨリミチ］\n実績：4人\n確認：2026/11'),
  ];
  it.each([
    ['list', ['不明', '4人', '9人', '4人その2']],
    ['people', ['9人', '4人', '4人その2', '不明']],
    ['checked', ['4人', '4人その2', '9人', '不明']],
  ] as const)('%s', (sort, expected) => {
    expect(filterShops(list, { ...NO_FILTERS, sort }).matched.map((s) => s.name)).toEqual(expected);
  });
});
