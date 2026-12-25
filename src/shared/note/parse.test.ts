import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasInfo, maxPeople, parseNote } from './parse';
import type { YorimichiNote } from './types';

const EMPTY = {
  isYorimichi: true,
  parking: {},
  seats: {},
  welcome: {},
  records: [],
  strava: [],
  notes: [],
  unparsed: [],
};

/** raw 以外のすべての項目を比べる（余計な値が入っていないことも確かめる） */
function expectNote(input: string, expected: Partial<YorimichiNote>) {
  expect(parseNote(input)).toEqual({ ...EMPTY, raw: input, ...expected });
}
/** 目印をつけた1行のメモ */
const line = (text: string) => `［ヨリミチ］\n${text}`;

describe('docs/fixtures の実例', () => {
  const blocks = readFileSync('docs/fixtures/notes-2026-12.txt', 'utf8').split(/^=== /m).slice(1);
  const notes = new Map(
    blocks.map((block) => {
      const [name = '', ...lines] = block.split(/\r?\n/);
      return [name.trim(), lines.filter((l) => !l.startsWith('#')).join('\n').trim()];
    }),
  );
  const common = {
    parking: { rack: 'saddle', groundLock: 'good', visibleFromSeat: 'caution' },
    seats: { groupSize: { min: 5, max: 8 } },
    welcome: { jersey: 'good', water: 'good' },
  } as const;
  const expected: Record<string, YorimichiNote['notes'] | null> = {
    チェレステカフェ: [{ label: 'その他', text: 'サイクリストの聖地' }],
    'Bakery&Table 東府や 足湯カフェ（ベーカリー＆テーブル）': [
      { label: 'ホスピタリティ', text: '過ごしやすい' },
    ],
    'cafe ひとあし': [],
    'Cafe & Cozy Cabin Garachico': [{ label: 'その他', text: '過ごしやすい' }],
    'Rive Montagne': [],
    'Lani Burger Shonan': [],
    'meg mog sweets＆cafe': null,
    '楚々 葉山': null,
  };

  it('期待値がすべての店にある', () => {
    expect([...notes.keys()].sort()).toEqual(Object.keys(expected).sort());
  });

  it.each(Object.entries(expected))('%s', (name, freeText) => {
    const raw = notes.get(name)!;
    if (freeText) expectNote(raw, { ...common, notes: freeText });
    else expectNote(raw, { isYorimichi: false });
  });
});

describe('仕様の表（03-note-format.md 5章）', () => {
  const parking = { rack: 'saddle', groundLock: 'good', visibleFromSeat: 'caution' } as const;
  it.each<[string, Partial<YorimichiNote>]>([
    ['［ヨリミチ］駐輪：サドル掛け／地球ロック○／席から△', { parking }],
    ['［ヨリミチ］\n駐輪：サドル掛け／地球ロック○／席から△', { parking }],
    ['[ヨリミチ]\n駐輪: サドル掛け/地球ロック〇/席からO', { parking: { ...parking, visibleFromSeat: 'good' } }],
    [line('キャパ：５〜８人'), { seats: { groupSize: { min: 5, max: 8 } } }],
    [line('キャパ：9人以上'), { seats: { groupSize: { min: 9, max: null } } }],
    [line('ホスピタリティ：サイクルウェア歓迎／給水○'), { welcome: { jersey: 'good', water: 'good' } }],
    [line('止まり木度：ジャージ歓迎／給水○'), { welcome: { jersey: 'good', water: 'good' } }],
    [line('営業：水曜定休'), { notes: [{ label: '営業', text: '水曜定休' }] }],
    [line('ホスピタリティ：過ごしやすい'), { notes: [{ label: 'ホスピタリティ', text: '過ごしやすい' }] }],
    [line('その他：店主も自転車乗り／ケーキ推し'), { notes: [{ label: 'その他', text: '店主も自転車乗り／ケーキ推し' }] }],
    [
      line('実績：6人 2026/11／8人 2026/09'),
      { records: [{ people: 6, yearMonth: '2026-11' }, { people: 8, yearMonth: '2026-09' }] },
    ],
    [line('駐輪：ラックなし／地球ロック×'), { parking: { rack: 'none', groundLock: 'bad' } }],
    [line('駐輪：サドル掛け／ふかふか'), { parking: { rack: 'saddle' }, unparsed: [{ label: '駐輪', token: 'ふかふか' }] }],
    ['おいしいパン屋', { isYorimichi: false }],
    ['', { isYorimichi: false }],
  ])('%j', expectNote);
});

it('仕様の全項目の例（03-note-format.md 1章）', () => {
  const spec = readFileSync('docs/03-note-format.md', 'utf8');
  const example = /```\r?\n(［ヨリミチ］[\s\S]*?)```/.exec(spec)![1]!;
  expectNote(example, {
    parking: {
      rack: 'saddle',
      groundLock: 'good',
      visibleFromSeat: 'caution',
      carryIn: 'bad',
      roof: 'bad',
      capacity: { min: 6, max: 10 },
    },
    seats: { groupSize: { min: 5, max: 8 }, terrace: 'good', reservation: 'bad' },
    welcome: { jersey: 'good', shoes: 'good', water: 'good', pump: 'good', toilet: 'good' },
    records: [{ people: 6, yearMonth: '2026-11' }],
    checked: '2026-11',
    strava: ['https://www.strava.com/activities/1234567890'],
    notes: [{ label: 'その他', text: 'サイクリストの聖地。店主も自転車乗り' }],
  });
});

describe('書き方の揺れ', () => {
  it.each(['［ヨリミチ］', '[ヨリミチ]', '【ヨリミチ】', '(ヨリミチ)', '（ヨリミチ）', '\n　［ ヨリミチ ］ '])(
    '目印 %j',
    (marker) => expectNote(`${marker}駐輪：屋根○`, { parking: { roof: 'good' } }),
  );

  it('文の途中の「ヨリミチ」は目印ではない', () => {
    expectNote('今日の［ヨリミチ］\n駐輪：屋根○', { isYorimichi: false });
  });

  it.each(['５〜８人', '5~8人', '5-8人', '5～8人', '５－８人', ' 5 〜 8 人 '])('範囲 %j', (text) =>
    expectNote(line(`キャパ：${text}`), { seats: { groupSize: { min: 5, max: 8 } } }),
  );

  it('〜4人 の下限は1', () => {
    expectNote(line('キャパ：〜4人'), { seats: { groupSize: { min: 1, max: 4 } } });
  });

  it.each([
    ['○', 'good'], ['〇', 'good'], ['◯', 'good'], ['O', 'good'], ['Ｏ', 'good'],
    ['△', 'caution'],
    ['×', 'bad'], ['✕', 'bad'], ['x', 'bad'], ['Ｘ', 'bad'],
  ] as const)('記号 %s', (symbol, mark) =>
    expectNote(line(`駐輪：席から ${symbol}`), { parking: { visibleFromSeat: mark } }),
  );

  it.each(['／', '/', '・', '、', ',', '，'])('区切り %s', (s) =>
    expectNote(line(`ホスピタリティ：給水○${s}トイレ×`), { welcome: { water: 'good', toilet: 'bad' } }),
  );

  it('CRLFの改行', () => {
    expectNote('［ヨリミチ］\r\n駐輪：屋根○\r\nキャパ：予約×\r\n', {
      parking: { roof: 'good' },
      seats: { reservation: 'bad' },
    });
  });
});

describe('見出しと語の別名', () => {
  it.each(['駐輪', '駐輪場', '自転車', 'バイクラック'])('%s', (label) =>
    expectNote(line(`${label}：屋根○`), { parking: { roof: 'good' } }),
  );
  it.each(['キャパ', '席', '人数'])('%s', (label) =>
    expectNote(line(`${label}：テラス○`), { seats: { terrace: 'good' } }),
  );
  it.each(['ホスピタリティ', '止まり木度', '歓迎度', '居心地', 'サイクリスト歓迎'])('%s', (label) =>
    expectNote(line(`${label}：給水○`), { welcome: { water: 'good' } }),
  );
  it.each(['その他', 'メモ', 'ひとこと'])('%s', (label) =>
    expectNote(line(`${label}：良い`), { notes: [{ label: 'その他', text: '良い' }] }),
  );

  it.each<[string, YorimichiNote['welcome']]>([
    ['サイクルウェア○', { jersey: 'good' }],
    ['サイクルウェア△', { jersey: 'caution' }],
    ['サイクルウェア×', { jersey: 'bad' }],
    ['サイクルウェア歓迎', { jersey: 'good' }],
    ['サイクルウェアOK', { jersey: 'good' }],
    ['サイクルウェア普通', { jersey: 'caution' }],
    ['サイクルウェア入りにくい', { jersey: 'bad' }],
    ['サイクルウェアNG', { jersey: 'bad' }],
    ['サイクルウエア○', { jersey: 'good' }],
    ['サイクルウエア△', { jersey: 'caution' }],
    ['サイクルウエア×', { jersey: 'bad' }],
    ['サイクルウエア歓迎', { jersey: 'good' }],
    ['サイクルウエアOK', { jersey: 'good' }],
    ['サイクルウエア普通', { jersey: 'caution' }],
    ['サイクルウエア入りにくい', { jersey: 'bad' }],
    ['サイクルウエアNG', { jersey: 'bad' }],
    ['ジャージ○', { jersey: 'good' }],
    ['ジャージ△', { jersey: 'caution' }],
    ['ジャージ×', { jersey: 'bad' }],
    ['ジャージ歓迎', { jersey: 'good' }],
    ['ジャージOK', { jersey: 'good' }],
    ['ジャージ普通', { jersey: 'caution' }],
    ['ジャージ入りにくい', { jersey: 'bad' }],
    ['ジャージNG', { jersey: 'bad' }],
    ['ビンディング○', { shoes: 'good' }],
    ['ビンディングOK', { shoes: 'good' }],
    ['シューズ歩きやすい', { shoes: 'good' }],
    ['段差注意', { shoes: 'caution' }],
    ['床注意', { shoes: 'caution' }],
    ['給水OK', { water: 'good' }],
    ['給水可', { water: 'good' }],
    ['テイクアウト○', { takeout: 'good' }],
  ])('%s', (token, welcome) => expectNote(line(`ホスピタリティ：${token}`), { welcome }));

  it.each<[string, YorimichiNote['parking']]>([
    ['輪行袋なら持込○', { carryIn: 'caution' }],
    ['輪行袋OK', { carryIn: 'caution' }],
    ['サドル掛け式', { rack: 'saddle' }],
    ['サドルかけ', { rack: 'saddle' }],
    ['前輪差し込み式', { rack: 'front-wheel' }],
    ['前輪差し', { rack: 'front-wheel' }],
    ['ラックその他', { rack: 'other' }],
    ['6〜10台', { capacity: { min: 6, max: 10 } }],
    ['11台以上', { capacity: { min: 11, max: null } }],
  ])('%s', (token, parking) => expectNote(line(`駐輪：${token}`), { parking }));
});

describe('解釈に迷う書き方', () => {
  it.each([
    ['駐輪', '地球ロック△'],
    ['駐輪', '給水○'],
    ['駐輪', '8〜5台'],
    ['確認', '2026/13'],
    ['確認', '去年の秋'],
    ['実績', 'たくさん'],
    ['Strava', 'https://example.com/?u=strava.com'],
    ['Strava', 'https://notstrava.com/1'],
    ['Strava', 'javascript:alert(1)//strava.com'],
  ])('%s：%s は未解釈に残す', (label, token) =>
    expectNote(line(`${label}：${token}`), { unparsed: [{ label, token }] }),
  );

  it('違う値が重なったら先を採り、あとを未解釈に残す', () => {
    expectNote(line('駐輪：地球ロック○／地球ロック×／地球ロック○'), {
      parking: { groundLock: 'good' },
      unparsed: [{ label: '駐輪', token: '地球ロック×' }],
    });
  });

  it('ホスピタリティの行は、知っている語がなければ文章として、あれば残りを未解釈として残す', () => {
    expectNote(line('ホスピタリティ：静か、広い'), { notes: [{ label: 'ホスピタリティ', text: '静か、広い' }] });
    expectNote(line('止まり木度：給水○／シューズ×'), {
      welcome: { water: 'good' },
      unparsed: [{ label: 'ホスピタリティ', token: 'シューズ×' }],
    });
  });

  it('空気入れと工具は別々に読む', () => {
    expectNote(line('ホスピタリティ：空気入れ×／工具○'), { welcome: { pump: 'bad', tools: 'good' } });
  });
});

describe('実績・確認・Strava・見出しなし', () => {
  it.each(['6人 2026/11/8人 2026/9', '6人2026/11/12人2026/9', '６人　２０２６／１１／8人'])(
    '半角の区切りでも年月と混同しない %j',
    (text) => {
      const { records, unparsed } = parseNote(line(`実績：${text}`));
      expect(records).toHaveLength(2);
      expect(records[0]).toEqual({ people: 6, yearMonth: '2026-11' });
      expect(unparsed).toEqual([]);
    },
  );

  it('おかしな年月だけを未解釈に残す', () => {
    expectNote(line('実績：6人 2026/13'), {
      records: [{ people: 6 }],
      unparsed: [{ label: '実績', token: '2026/13' }],
    });
  });

  it.each(['2026/11', '2026/11/08', '２０２６／１１'])('確認 %s', (text) =>
    expectNote(line(`確認：${text}`), { checked: '2026-11' }),
  );
  it('確認 2026/9', () => expectNote(line('確認：2026/9'), { checked: '2026-09' }));

  it('StravaのURLを複数読む', () => {
    const a = 'https://www.strava.com/activities/1';
    const b = 'https://strava.com/routes/2';
    expectNote(line(`strava: ${a} ${b}／${a}`), { strava: [a, b, a] });
  });

  it('見出しのない行はそのまま残す', () => {
    expectNote(line('気持ちいい店\nhttps://example.com/a\n10:00 開店'), {
      notes: [{ text: '気持ちいい店' }, { text: 'https://example.com/a' }, { text: '10:00 開店' }],
    });
  });
});

describe('派生値', () => {
  it.each([
    ['キャパ：5〜8人', 8],
    ['キャパ：9人以上', 9],
    ['キャパ：〜4人\n実績：6人 2026/11', 6],
    ['実績：6人 2026/11／8人 2026/09', 8],
    ['駐輪：屋根○', undefined],
  ])('maxPeople %j', (text, people) => expect(maxPeople(parseNote(line(text)))).toBe(people));

  it.each([
    [line('駐輪：屋根○'), true],
    [line('その他：良い'), true],
    [line('確認：2026/11'), true],
    [line(''), false],
    [line('駐輪：ふかふか'), false],
    ['駐輪：屋根○', false],
  ])('hasInfo %j', (text, expected) => expect(hasInfo(parseNote(text))).toBe(expected));
});
