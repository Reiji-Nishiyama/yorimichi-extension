import type { Mark, Parking, Range, Seats, Welcome, YorimichiNote } from './types';
import { CHECKED, MARK_SYMBOL, OTHER, RECORDS, SECTIONS, STRAVA } from './vocabulary';

/** 書く道具で作るメモの中身 */
export interface NoteDraft {
  parking: Parking;
  seats: Seats;
  welcome: Welcome;
  records: YorimichiNote['records'];
  /** 'YYYY-MM' */
  checked?: string;
  strava: string[];
  other: string;
  /** 既存のメモから引き継ぐ、項目にできない行。最後にそのまま出す */
  extra?: string[];
}

/** スマホで読みやすい長さの目安 */
export const MAX_LENGTH = 400;

/** `〜4人` `5〜8人` `9人以上` */
export function formatRange({ min, max }: Range, unit: string): string {
  if (max === null) return `${min}${unit}以上`;
  return min <= 1 ? `〜${max}${unit}` : `${min}〜${max}${unit}`;
}

/** 中身 → メモの文面（docs/03-note-format.md 4章）。正式な語だけを決まった順で出す */
export function formatNote(draft: NoteDraft): string {
  const { parking, seats, welcome, records, checked, strava, other, extra = [] } = draft;
  const slashed = (yearMonth: string) => yearMonth.replace('-', '/');
  const rows: [label: string, value: string][] = [
    [
      SECTIONS.parking.label,
      join([
        wordOf(SECTIONS.parking.words.rack!, parking.rack),
        ...markTokens(SECTIONS.parking.marks, parking),
        parking.capacity && formatRange(parking.capacity, '台'),
      ]),
    ],
    [
      SECTIONS.seats.label,
      join([seats.groupSize && formatRange(seats.groupSize, '人'), ...markTokens(SECTIONS.seats.marks, seats)]),
    ],
    [SECTIONS.welcome.label, join(markTokens(SECTIONS.welcome.marks, welcome))],
    [RECORDS.label, join(records.map((r) => `${r.people}人${r.yearMonth ? ` ${slashed(r.yearMonth)}` : ''}`))],
    [CHECKED.label, checked ? slashed(checked) : ''],
    [STRAVA.label, strava.join(' ')],
    [OTHER.label, other.replace(/\s*[\r\n]+\s*/g, ' ').trim()],
  ];
  return [
    '［ヨリミチ］',
    ...rows.filter(([, value]) => value).map(([label, value]) => `${label}：${value}`),
    ...extra,
  ].join('\n');
}

const join = (tokens: (string | undefined)[]) => tokens.filter(Boolean).join('／');

function markTokens<T>(marks: { field: keyof T; word: string }[], values: T): string[] {
  return marks.flatMap(({ field, word }) => {
    const mark = values[field] as Mark | undefined;
    return mark ? [word + MARK_SYMBOL[mark]] : [];
  });
}

function wordOf(words: Record<string, unknown>, value: unknown): string | undefined {
  return Object.keys(words).find((word) => value !== undefined && words[word] === value);
}
