import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatNote, type NoteDraft } from './format';
import { parseNote } from './parse';
import type { Rack, Range } from './types';
import { SECTIONS } from './vocabulary';

const EMPTY: NoteDraft = { parking: {}, seats: {}, welcome: {}, records: [], strava: [], other: '' };

/** 文面を解釈すると元の値に戻り、未解釈が残らないこと */
function expectRoundTrip(change: Partial<NoteDraft>) {
  const { other, ...draft } = { ...EMPTY, ...change };
  const raw = formatNote({ ...draft, other });
  expect(parseNote(raw)).toEqual({
    ...draft,
    raw,
    isYorimichi: true,
    notes: other ? [{ label: 'その他', text: other }] : [],
    unparsed: [],
  });
}

const full: NoteDraft = {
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
  other: 'サイクリストの聖地。店主も自転車乗り',
};

describe('メモの文面', () => {
  it('仕様の例（03-note-format.md 1章）と一字一句同じになる', () => {
    const spec = readFileSync('docs/03-note-format.md', 'utf8');
    const example = /```\r?\n(［ヨリミチ］[\s\S]*?)\r?\n```/.exec(spec)![1];
    expect(formatNote(full)).toBe(example);
  });

  it('値がない行は出さない', () => {
    expect(formatNote(EMPTY)).toBe('［ヨリミチ］');
    expect(formatNote({ ...EMPTY, seats: { terrace: 'bad' } })).toBe('［ヨリミチ］\nキャパ：テラス×');
  });

  it('その他の改行は1行にまとめ、別の行として読まれないようにする', () => {
    expect(formatNote({ ...EMPTY, other: ' 良い店\n駐輪：屋根○\n' })).toBe('［ヨリミチ］\nその他：良い店 駐輪：屋根○');
  });
});

describe('往復（文面 → 解釈で元に戻る）', () => {
  it('全項目', () => expectRoundTrip(full));

  const marks = Object.entries(SECTIONS).flatMap(([section, { marks }]) =>
    marks.flatMap(({ field, allowed }) => allowed.map((mark) => [section, field as string, mark] as const)),
  );
  it.each(marks)('%s.%s = %s', (section, field, mark) => expectRoundTrip({ [section]: { [field]: mark } }));

  it.each<Rack>(['saddle', 'front-wheel', 'other', 'none'])('ラック %s', (rack) =>
    expectRoundTrip({ parking: { rack } }),
  );

  it.each<Range>([{ min: 1, max: 4 }, { min: 5, max: 8 }, { min: 9, max: null }])('範囲 %j', (range) =>
    expectRoundTrip({ parking: { capacity: range }, seats: { groupSize: range } }),
  );

  it('複数の実績とStrava、記号の入ったその他', () => {
    expectRoundTrip({
      records: [{ people: 6, yearMonth: '2026-11' }, { people: 12 }, { people: 8, yearMonth: '2026-09' }],
      strava: ['https://www.strava.com/activities/1', 'https://strava.com/routes/2'],
      other: '朝7:00から／パン・珈琲、https://example.com/a',
    });
  });
});
