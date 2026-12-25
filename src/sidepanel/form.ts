import type { NoteDraft } from '../shared/note/format';
import { isStravaUrl } from '../shared/note/parse';
import type { Parking, Range, Seats, Welcome } from '../shared/note/types';

/** 「書く」の入力。未選択（undefined）は「わからない」で、メモに書かない */
export interface NoteForm {
  parking: Parking;
  seats: Seats;
  welcome: Welcome;
  recordPeople: string;
  /** 'YYYY-MM' */
  recordMonth: string;
  checked: string;
  strava: string;
  other: string;
  /** 入力を始めたときに開いていたお店。別のお店に貼る間違いを防ぐ */
  shopName?: string;
}

export const CAPACITY_CHOICES: Range[] = [
  { min: 1, max: 2 },
  { min: 3, max: 5 },
  { min: 6, max: 10 },
  { min: 11, max: null },
];
export const GROUP_SIZE_CHOICES: Range[] = [
  { min: 1, max: 4 },
  { min: 5, max: 8 },
  { min: 9, max: null },
];

export function newForm(now = new Date()): NoteForm {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    parking: {},
    seats: {},
    welcome: {},
    recordPeople: '',
    recordMonth: month,
    checked: month,
    strava: '',
    other: '',
  };
}

const splitUrls = (text: string) => text.split(/[\s／]+/).filter(Boolean);

export function hasInvalidStrava(form: NoteForm): boolean {
  return splitUrls(form.strava).some((url) => !isStravaUrl(url));
}

export function toDraft(form: NoteForm): NoteDraft {
  const people = /^\d+$/.test(form.recordPeople) ? Number(form.recordPeople) : 0;
  return {
    parking: form.parking,
    seats: form.seats,
    welcome: form.welcome,
    records: people > 0 ? [{ people, ...(form.recordMonth && { yearMonth: form.recordMonth }) }] : [],
    checked: form.checked || undefined,
    strava: splitUrls(form.strava).filter(isStravaUrl),
    other: form.other.trim(),
  };
}

/** 確認の年月（最初から入っている）のほかに、書くことがあるか */
export function hasContent({ parking, seats, welcome, records, strava, other }: NoteDraft): boolean {
  const chosen = [parking, seats, welcome].some((s) => Object.values(s).some((v) => v !== undefined));
  return chosen || records.length > 0 || strava.length > 0 || other !== '';
}
