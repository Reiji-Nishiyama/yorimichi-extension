import type { Range, YorimichiNote } from './types';
import {
  CHECKED,
  MARK_SYMBOL,
  OTHER,
  RECORDS,
  SECTIONS,
  STRAVA,
  type SectionKey,
} from './vocabulary';

const MARKER = /^\s*[［[【（(]\s*ヨリミチ\s*[］\]】）)]/;
const TOKEN_SEPARATOR = /[／/・･、,，]/;

type HeadingKey = SectionKey | 'records' | 'checked' | 'strava' | 'other';
type TokenValue = { field: string; value: unknown };

/** 比べるための形にそろえる：全角半角、空白、大文字小文字、記号、波ダッシュ */
function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\s/g, '')
    .toLowerCase()
    .replace('ウエア', 'ウェア')
    .replace(/[~∼−–—-]/g, '〜')
    .replace(/[〇◯o]$/, '○')
    .replace(/[✕✖x]$/, '×');
}

const HEADINGS = new Map<string, HeadingKey>(
  Object.entries({ ...SECTIONS, records: RECORDS, checked: CHECKED, strava: STRAVA, other: OTHER }).flatMap(
    ([key, { label, aliases }]) =>
      [label, ...aliases].map((name) => [normalize(name), key as HeadingKey] as const),
  ),
);

const TOKENS = {
  parking: tokenTable('parking'),
  seats: tokenTable('seats'),
  welcome: tokenTable('welcome'),
};

/** 見出しごとに、書ける語（別名を含む）→ 値 の表を作る */
function tokenTable(key: SectionKey): Map<string, TokenValue> {
  const section = SECTIONS[key];
  const table = new Map<string, TokenValue>();
  for (const { field, word, allowed } of section.marks) {
    for (const mark of allowed) table.set(normalize(word + MARK_SYMBOL[mark]), { field, value: mark });
  }
  for (const [field, words] of Object.entries(section.words)) {
    for (const [word, value] of Object.entries(words)) table.set(normalize(word), { field, value });
  }
  for (const [alias, word] of Object.entries(section.synonyms)) {
    table.set(normalize(alias), table.get(normalize(word))!);
  }
  return table;
}

/** メモの文字列を解釈する。どんな入力でも例外を投げず、わからない語は unparsed に残す */
export function parseNote(raw: string): YorimichiNote {
  const note: YorimichiNote = {
    isYorimichi: false,
    raw,
    parking: {},
    seats: {},
    welcome: {},
    records: [],
    strava: [],
    notes: [],
    unparsed: [],
  };
  const marker = MARKER.exec(raw);
  if (!marker) return note;
  note.isYorimichi = true;

  for (const line of raw.slice(marker[0].length).split(/\r\n|\r|\n/)) {
    const text = line.trim();
    if (text) parseLine(note, text);
  }
  return note;
}

function parseLine(note: YorimichiNote, line: string): void {
  // URLの「https:」や時刻の「10:00」は見出しとみなさない
  const m = /^([^：:]+)[：:](?!\/\/)(.*)$/.exec(line);
  const label = m?.[1]?.trim();
  if (!m || !label || /^[\d０-９]+$/.test(label)) {
    note.notes.push({ text: line });
    return;
  }

  const value = m[2]!.trim();
  if (!value) return;
  const heading = HEADINGS.get(normalize(label));
  switch (heading) {
    case 'parking':
    case 'seats':
    case 'welcome':
      return parseSection(note, heading, value, label);
    case 'records':
      return parseRecords(note, value);
    case 'checked':
      return parseChecked(note, value);
    case 'strava':
      return parseStrava(note, value);
    case 'other':
      note.notes.push({ label: OTHER.label, text: value });
      return;
    default:
      note.notes.push({ label, text: value });
  }
}

function parseSection(note: YorimichiNote, key: SectionKey, value: string, written: string): void {
  const { label, range } = SECTIONS[key];
  const target = note[key] as Record<string, unknown>;
  const tokens = value.split(TOKEN_SEPARATOR).map((t) => t.trim()).filter(Boolean);
  // 「ホスピタリティ：過ごしやすい」のような文は、語に分けずそのまま残す
  if (key === 'welcome' && !tokens.some((t) => TOKENS.welcome.has(normalize(t)))) {
    note.notes.push({ label: written, text: value });
    return;
  }
  for (const token of tokens) {
    const normalized = normalize(token);
    let found = TOKENS[key].get(normalized);
    if (!found && range) {
      const parsed = parseRange(normalized, range.unit);
      if (parsed) found = { field: range.field, value: parsed };
    }

    const current = found && target[found.field];
    if (found && current === undefined) {
      target[found.field] = found.value;
    } else if (!found || JSON.stringify(current) !== JSON.stringify(found.value)) {
      note.unparsed.push({ label, token });
    }
  }
}

/** `〜4人` `5〜8人` `9人以上`（正規化済みの文字列） */
function parseRange(text: string, unit: string): Range | undefined {
  const between = new RegExp(`^(\\d+)?〜(\\d+)${unit}$`).exec(text);
  if (between) {
    const min = Number(between[1] ?? 1);
    const max = Number(between[2]);
    return min <= max ? { min, max } : undefined;
  }
  const atLeast = new RegExp(`^(\\d+)${unit}以上$`).exec(text);
  return atLeast ? { min: Number(atLeast[1]), max: null } : undefined;
}

function parseRecords(note: YorimichiNote, value: string): void {
  // 区切りの「/」と年月の「/」が混ざるため、先に「N人 年/月」の形を拾い、残りを未解釈とする
  const rest = value
    .normalize('NFKC')
    .replace(
      /(?<!\d)(\d+)\s*人(?:\s*(\d{4}\/\d{1,2}(?:\/\d{1,2}(?!\d|\s*人))?)(?!\d))?/g,
      (_, people: string, date: string | undefined) => {
        const yearMonth = date && toYearMonth(date);
        note.records.push({ people: Number(people), ...(yearMonth && { yearMonth }) });
        return date && !yearMonth ? `、${date.replaceAll('/', '\0')}、` : '、';
      },
    );
  for (const part of rest.split(TOKEN_SEPARATOR)) {
    const token = part.replaceAll('\0', '/').trim();
    if (token) note.unparsed.push({ label: RECORDS.label, token });
  }
}

function parseChecked(note: YorimichiNote, value: string): void {
  const yearMonth = toYearMonth(value.normalize('NFKC').replace(/\s/g, ''));
  if (yearMonth && note.checked === undefined) note.checked = yearMonth;
  else if (!yearMonth || yearMonth !== note.checked) {
    note.unparsed.push({ label: CHECKED.label, token: value });
  }
}

/** `YYYY/M` `YYYY/MM` `YYYY/MM/DD` → `YYYY-MM` */
function toYearMonth(text: string): string | undefined {
  const m = /^(\d{4})\/(\d{1,2})(?:\/\d{1,2})?$/.exec(text);
  const month = Number(m?.[2]);
  return m && month >= 1 && month <= 12 ? `${m[1]}-${String(month).padStart(2, '0')}` : undefined;
}

function parseStrava(note: YorimichiNote, value: string): void {
  for (const token of value.split(/[\s／]+/)) {
    if (!token) continue;
    if (isStravaUrl(token)) note.strava.push(token);
    else note.unparsed.push({ label: STRAVA.label, token });
  }
}

/** リンクとして開くので、文字を含むかではなくホスト名で確かめる */
export function isStravaUrl(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const { protocol, hostname } = new URL(text);
  return /^https?:$/.test(protocol) && /(^|\.)strava\.com$/.test(hostname);
}

/** まとまって入れる最大人数。キャパの上限と実績の大きいほう。どちらもなければ undefined */
export function maxPeople(note: YorimichiNote): number | undefined {
  const { groupSize } = note.seats;
  const counts = note.records.map((r) => r.people);
  if (groupSize) counts.push(groupSize.max ?? groupSize.min);
  return counts.length ? Math.max(...counts) : undefined;
}

/** 目印があり、何か1つ以上の項目が埋まっているか */
export function hasInfo(note: YorimichiNote): boolean {
  return (
    note.isYorimichi &&
    (note.checked !== undefined ||
      [note.records, note.strava, note.notes, ...[note.parking, note.seats, note.welcome].map(Object.keys)].some(
        (list) => list.length > 0,
      ))
  );
}
