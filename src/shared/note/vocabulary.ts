import type { Mark, Parking, Seats, Welcome } from './types';

/** 見出し・語・別名の定義。docs/03-note-format.md 2章と必ずそろえる */

interface Section<T> {
  label: string;
  aliases: string[];
  /** 「語＋記号」で書く項目と、使える記号 */
  marks: { field: keyof T; word: string; allowed: Mark[] }[];
  /** 数の範囲で書く項目 */
  range?: { field: keyof T; unit: string };
  /** 記号のつかない語 */
  words: { [K in keyof T]?: Record<string, T[K]> };
  /** 別名 → 正式な語 */
  synonyms: Record<string, string>;
}

const ALL: Mark[] = ['good', 'caution', 'bad'];
const YES_NO: Mark[] = ['good', 'bad'];

const parking: Section<Parking> = {
  label: '駐輪',
  aliases: ['駐輪場', '自転車', 'バイクラック'],
  marks: [
    { field: 'groundLock', word: '地球ロック', allowed: YES_NO },
    { field: 'visibleFromSeat', word: '席から', allowed: ALL },
    { field: 'carryIn', word: '持込', allowed: ALL },
    { field: 'roof', word: '屋根', allowed: YES_NO },
  ],
  range: { field: 'capacity', unit: '台' },
  words: {
    rack: {
      サドル掛け: 'saddle',
      前輪差し込み: 'front-wheel',
      ラックその他: 'other',
      ラックなし: 'none',
    },
  },
  synonyms: {
    '輪行袋なら持込○': '持込△',
    輪行袋OK: '持込△',
    サドル掛け式: 'サドル掛け',
    サドルかけ: 'サドル掛け',
    前輪差し込み式: '前輪差し込み',
    前輪差し: '前輪差し込み',
  },
};

const seats: Section<Seats> = {
  label: 'キャパ',
  aliases: ['席', '人数'],
  marks: [
    { field: 'terrace', word: 'テラス', allowed: YES_NO },
    { field: 'reservation', word: '予約', allowed: YES_NO },
  ],
  range: { field: 'groupSize', unit: '人' },
  words: {},
  synonyms: {},
};

const welcome: Section<Welcome> = {
  label: 'ホスピタリティ',
  // 「止まり木度」は旧い見出し。既にあるメモのために読み続ける
  aliases: ['止まり木度', '歓迎度', '居心地', 'サイクリスト歓迎'],
  marks: [
    { field: 'jersey', word: 'サイクルウェア', allowed: ALL },
    { field: 'shoes', word: 'シューズ', allowed: ['good', 'caution'] },
    { field: 'water', word: '給水', allowed: YES_NO },
    { field: 'pump', word: '空気入れ', allowed: YES_NO },
    { field: 'tools', word: '工具', allowed: YES_NO },
    { field: 'toilet', word: 'トイレ', allowed: YES_NO },
    { field: 'takeout', word: 'テイクアウト', allowed: YES_NO },
  ],
  words: {},
  synonyms: {
    サイクルウェア歓迎: 'サイクルウェア○',
    サイクルウェアOK: 'サイクルウェア○',
    サイクルウェア普通: 'サイクルウェア△',
    サイクルウェア入りにくい: 'サイクルウェア×',
    サイクルウェアNG: 'サイクルウェア×',
    // 「ジャージ」は旧い語。既にあるメモのために読み続ける
    'ジャージ○': 'サイクルウェア○',
    'ジャージ△': 'サイクルウェア△',
    'ジャージ×': 'サイクルウェア×',
    ジャージ歓迎: 'サイクルウェア○',
    ジャージOK: 'サイクルウェア○',
    ジャージ普通: 'サイクルウェア△',
    ジャージ入りにくい: 'サイクルウェア×',
    ジャージNG: 'サイクルウェア×',
    'ビンディング○': 'シューズ○',
    ビンディングOK: 'シューズ○',
    シューズ歩きやすい: 'シューズ○',
    段差注意: 'シューズ△',
    床注意: 'シューズ△',
    給水OK: '給水○',
    給水可: '給水○',
  },
};

export const SECTIONS = { parking, seats, welcome };
export type SectionKey = keyof typeof SECTIONS;

export const MARK_SYMBOL: Record<Mark, string> = { good: '○', caution: '△', bad: '×' };

export const RECORDS = { label: '実績', aliases: [] as string[] };
export const CHECKED = { label: '確認', aliases: [] as string[] };
export const STRAVA = { label: 'Strava', aliases: [] as string[] };
export const OTHER = { label: 'その他', aliases: ['メモ', 'ひとこと'] };
