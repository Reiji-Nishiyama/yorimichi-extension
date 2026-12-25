import type { ListItem } from '../shared/messages';
import { hasInfo, maxPeople, parseNote } from '../shared/note/parse';
import type { Mark, Parking, Seats, Welcome, YorimichiNote } from '../shared/note/types';

/** 画面で使うお店。メモの解釈と、検索用に整えた文字を持つ */
export interface Shop {
  index: number;
  name: string;
  subtitle: string;
  note: YorimichiNote;
  hasInfo: boolean;
  maxPeople?: number;
  searchText: string;
}

/** ○△×で表す項目 */
export type MarkField = Exclude<keyof (Parking & Seats & Welcome), 'rack' | 'capacity' | 'groupSize'>;

export const FLAGS = {
  parking: ['groundLock', 'visibleFromSeat', 'rack', 'carryIn', 'roof'],
  welcome: ['jersey', 'shoes', 'water', 'pump', 'toilet'],
} as const;
export type Flag = (typeof FLAGS)[keyof typeof FLAGS][number];

export const PEOPLE_CHOICES = [4, 6, 8] as const;

export interface Filters {
  keyword: string;
  minPeople?: number;
  flags: Flag[];
  /** 条件で絞ったときも、情報なしのお店を末尾に出す */
  showNoInfo: boolean;
}

export const NO_FILTERS: Filters = { keyword: '', flags: [], showNoInfo: false };

export type Badge =
  | { kind: 'mark'; field: MarkField; mark: Mark }
  | { kind: 'rack'; rack: NonNullable<Parking['rack']> }
  | { kind: 'people'; people: string };

const MAX_BADGES = 6;

const toSearchText = (text: string) => text.normalize('NFKC').toLowerCase();

export function toShop({ index, name, subtitle, note: raw }: ListItem): Shop {
  const note = parseNote(raw);
  return {
    index,
    name,
    subtitle,
    note,
    hasInfo: hasInfo(note),
    maxPeople: maxPeople(note),
    searchText: toSearchText(`${name}\n${raw}`),
  };
}

export function markOf({ parking, seats, welcome }: YorimichiNote, field: MarkField): Mark | undefined {
  return { ...parking, ...seats, ...welcome }[field];
}

function hasFlag({ note }: Shop, flag: Flag): boolean {
  if (flag === 'rack') return note.parking.rack !== undefined && note.parking.rack !== 'none';
  return markOf(note, flag) === 'good';
}

/**
 * 条件で絞り込む。書かれていない項目は「わからない」ので、条件に合ったとはみなさない。
 * 情報なしのお店は、駐輪などの条件があるときだけ分けて返す（キーワードは情報なしにも効く）。
 */
export function filterShops(shops: Shop[], filters: Filters): { matched: Shop[]; noInfo: Shop[] } {
  const words = toSearchText(filters.keyword).split(/\s+/).filter(Boolean);
  const found = shops.filter((s) => words.every((w) => s.searchText.includes(w)));
  const { minPeople, flags } = filters;
  if (minPeople === undefined && flags.length === 0) return { matched: found, noInfo: [] };

  return {
    matched: found.filter(
      (s) =>
        s.hasInfo &&
        (minPeople === undefined || (s.maxPeople ?? 0) >= minPeople) &&
        flags.every((f) => hasFlag(s, f)),
    ),
    noInfo: filters.showNoInfo ? found.filter((s) => !s.hasInfo) : [],
  };
}

export function isFiltering({ keyword, minPeople, flags }: Filters): boolean {
  return keyword.trim() !== '' || minPeople !== undefined || flags.length > 0;
}

/** 「5〜8人」。キャパがなければ実績の最大人数 */
export function peopleText({ note, maxPeople: max }: Shop): string | undefined {
  const range = note.seats.groupSize;
  if (range) return rangeText(range, '人');
  return max === undefined ? undefined : `${max}人`;
}

export function rangeText({ min, max }: { min: number; max: number | null }, unit: string): string {
  if (max === null) return `${min}${unit}以上`;
  return min <= 1 ? `〜${max}${unit}` : `${min}〜${max}${unit}`;
}

/** カードに出す主な項目。大事な順に最大6個 */
export function badgesOf(shop: Shop): Badge[] {
  const badges: Badge[] = [];
  const mark = (...fields: MarkField[]) => {
    for (const field of fields) {
      const value = markOf(shop.note, field);
      if (value) badges.push({ kind: 'mark', field, mark: value });
    }
  };
  mark('groundLock', 'visibleFromSeat');
  const people = peopleText(shop);
  if (people) badges.push({ kind: 'people', people });
  mark('jersey', 'water');
  const { rack } = shop.note.parking;
  if (rack) badges.push({ kind: 'rack', rack });
  mark('carryIn', 'shoes', 'pump', 'toilet', 'roof', 'terrace', 'reservation', 'takeout');
  return badges.slice(0, MAX_BADGES);
}
