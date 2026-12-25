/** メモの解釈の結果（docs/03-note-format.md 3章） */

/** ○ / △ / × */
export type Mark = 'good' | 'caution' | 'bad';

/** 9人以上 → { min: 9, max: null } */
export interface Range {
  min: number;
  max: number | null;
}

export type Rack = 'saddle' | 'front-wheel' | 'other' | 'none';

export interface Parking {
  rack?: Rack;
  capacity?: Range;
  groundLock?: Mark;
  visibleFromSeat?: Mark;
  /** △は輪行袋なら可 */
  carryIn?: Mark;
  roof?: Mark;
}

export interface Seats {
  groupSize?: Range;
  terrace?: Mark;
  reservation?: Mark;
}

export interface Welcome {
  jersey?: Mark;
  shoes?: Mark;
  water?: Mark;
  /** 空気入れ */
  pump?: Mark;
  tools?: Mark;
  toilet?: Mark;
  takeout?: Mark;
}

export interface YorimichiNote {
  isYorimichi: boolean;
  /** メモの全文。表示にだけ使い、保存しない */
  raw: string;
  parking: Parking;
  seats: Seats;
  welcome: Welcome;
  records: { people: number; yearMonth?: string }[];
  /** 'YYYY-MM' */
  checked?: string;
  strava: string[];
  /** その他・知らない見出し・見出しのない行 */
  notes: { label?: string; text: string }[];
  /** 解釈できなかった語 */
  unparsed: { label: string; token: string }[];
}
