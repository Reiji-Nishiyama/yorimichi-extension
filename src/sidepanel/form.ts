import { sameName, type ListItem, type PageStatus } from '../shared/messages';
import { sameShop, type LoadedList, type WriteTarget } from './state';
import type { NoteDraft } from '../shared/note/format';
import { isStravaUrl } from '../shared/note/parse';
import { OTHER } from '../shared/note/vocabulary';
import type { Parking, Range, Seats, Welcome, YorimichiNote } from '../shared/note/types';

/** 「書く」の入力。未選択（undefined）は「わからない」で、メモに書かない */
export interface NoteForm {
  parking: Parking;
  seats: Seats;
  welcome: Welcome;
  /** 既存のメモから引き継いだ実績 */
  records: YorimichiNote['records'];
  /** 新しく書き足す実績 */
  recordPeople: string;
  /** 'YYYY-MM' */
  recordMonth: string;
  checked: string;
  strava: string;
  other: string;
  /** 既存のメモから引き継いだ、項目にできない行 */
  extra: string;
  /** 読み込んだメモに書かれていた確認の年月 */
  previousChecked?: string;
  /** 入力を始めたときに開いていたお店。別のお店に貼る間違いを防ぐ */
  shopName?: string;
  /** 一覧から選んで書き始めたお店 */
  shop?: WriteTarget;
  /** フォームのもとにしたメモ。空文字は、新しく書き始めたもの */
  baseNote: string;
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
    records: [],
    recordPeople: '',
    recordMonth: month,
    checked: month,
    strava: '',
    other: '',
    extra: '',
    baseNote: '',
  };
}

/** フォームのメモを入力するお店を、読み込んだ一覧から決める。1つに決まらなければ undefined */
export function findWriteTarget(form: NoteForm, openShop: string | undefined, list: LoadedList): WriteTarget | undefined {
  const { shop } = form;
  if (shop && shop.listId !== list.listId) return undefined;
  if (shop && list.items[shop.index]?.name === shop.name) return shop;
  const name = shop?.name ?? form.shopName ?? openShop;
  const found = list.items.filter((i) => i.name === name);
  return found.length === 1 ? { listId: list.listId, index: found[0]!.index, name: found[0]!.name } : undefined;
}

/** 開いているお店と、いまのメモ */
export interface OpenShop extends WriteTarget {
  note: string;
}

/** 開いているお店を1つに決める。画面の一覧から読めたものを優先し、なければ読み込んだ一覧から探す */
export function findOpenShop(page: PageStatus | undefined, loaded: LoadedList | undefined): OpenShop | undefined {
  if (page?.kind !== 'place' || !page.listId || !page.placeName) return undefined;
  const { listId, placeName, openItem } = page;
  const list = loaded?.listId === listId ? loaded : undefined;
  const sameNames = list?.items.filter((i) => sameName(i.name, placeName)) ?? [];
  if (sameNames.length > 1) return undefined;
  const item: ListItem | undefined = openItem ?? sameNames[0];
  return item && { listId, index: item.index, name: item.name, note: item.note };
}

/** フォームのメモを入力するお店と、いまのメモ */
export function findFormShop(form: NoteForm, open: OpenShop | undefined, list: LoadedList | undefined): OpenShop | undefined {
  if (open && (form.shop ? sameShop(form.shop, open, list) : !form.shopName || sameName(form.shopName, open.name))) {
    return open;
  }
  const target = list && findWriteTarget(form, undefined, list);
  return target && { ...target, note: list!.items[target.index]?.note ?? '' };
}

/** 何も書いていないフォームか（確認の年月は最初から入っているので数えない） */
export function isBlank(form: NoteForm): boolean {
  return form.baseNote === '' && form.strava.trim() === '' && !hasContent(toDraft(form));
}

/** 既存のメモをフォームに読み込む。項目にできない行や語も extra に残し、書き直しで失わないようにする */
export function formFromNote(note: YorimichiNote, shopName?: string, now?: Date): NoteForm {
  const form = { ...newForm(now), shopName, baseNote: note.raw };
  if (!note.isYorimichi) return { ...form, other: note.raw };

  const others = note.notes.filter((n) => n.label === OTHER.label);
  const lines = note.notes.filter((n) => n.label !== OTHER.label);
  return {
    ...form,
    parking: note.parking,
    seats: note.seats,
    welcome: note.welcome,
    records: note.records,
    previousChecked: note.checked,
    strava: note.strava.join(' '),
    other: others.map((n) => n.text).join(' '),
    extra: [
      ...lines.map(({ label, text }) => (label ? `${label}：${text}` : text)),
      ...note.unparsed.map(({ label, token }) => `${label}：${token}`),
    ].join('\n'),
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
    records: [
      ...(people > 0 ? [{ people, ...(form.recordMonth && { yearMonth: form.recordMonth }) }] : []),
      ...form.records,
    ],
    checked: form.checked || undefined,
    strava: splitUrls(form.strava).filter(isStravaUrl),
    other: form.other.trim(),
    extra: form.extra.split('\n').map((l) => l.trim()).filter(Boolean),
  };
}

/** 確認の年月（最初から入っている）のほかに、書くことがあるか */
export function hasContent({ parking, seats, welcome, records, strava, other, extra = [] }: NoteDraft): boolean {
  const chosen = [parking, seats, welcome].some((s) => Object.values(s).some((v) => v !== undefined));
  return chosen || records.length > 0 || strava.length > 0 || other !== '' || extra.length > 0;
}
