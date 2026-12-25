import type { Mark, Parking } from '../../shared/note/types';
import type { Flag, MarkField } from '../shops';

const YES_NO = { good: 'あり', bad: 'なし' };
const CAN = { good: 'できる', bad: 'できない' };

export const ja = {
  header: (name: string | undefined, total: number) => (name ? `${name}・${total}か所` : `${total}か所`),
  disconnected: 'Googleマップの共有リストを開くと、ヨリミチが使えます。',
  disconnectedHint: 'Googleマップを開いているのにこの表示が出るときは、ページを再読み込みしてください。',
  notList: '共有リストを開いてください。',
  notListHint: 'Googleマップの「保存済み」からリストを選ぶか、共有リンクを開いてください。',
  otherList: '別のリストが開かれました。',
  readThisList: 'このリストを読み込む',
  waiting: 'リストを読み込んでいます',
  loading: (loaded: number, total: number) => `リストを読み込んでいます（${loaded}／${total}）`,
  partial: (loaded: number, total: number) => `一部のお店しか読み込めませんでした（${loaded}／${total}）`,
  reload: 'リストを読み直す',
  retry: 'もう一度読み込む',
  error:
    'Googleマップの画面を読み取れませんでした。Googleマップの表示が変わった可能性があります。拡張機能の更新をお待ちください。',

  // 探す
  keyword: 'キーワード（店名・メモ）',
  people: '人数',
  peopleAny: '指定なし',
  peopleAtLeast: (n: number) => `${n}人以上`,
  parking: '駐輪',
  welcome: 'ホスピタリティ',
  flags: {
    groundLock: '地球ロック',
    visibleFromSeat: '席から見える',
    rack: 'ラックあり',
    carryIn: '持ち込み可',
    roof: '屋根',
    jersey: 'サイクルウェア歓迎',
    shoes: 'シューズで歩きやすい',
    water: '給水',
    pump: '空気入れ・工具',
    toilet: 'トイレ',
  } satisfies Record<Flag, string>,
  showNoInfo: '情報なしのお店も表示',
  sort: '並べ替え',
  sorts: { list: 'リストの順', people: '人数の多い順', checked: '確認が新しい順' },
  clear: '条件をクリア',
  all: (n: number) => `全${n}件`,
  matched: (n: number) => `${n}件が条件に合います`,
  noInfoHeading: (n: number) => `情報なし（${n}件）`,
  noMatch: '条件に合うお店がありません。条件を減らしてみてください。',
  noInfo: 'まだ情報がありません',
  noInfoInvite: 'まだ情報がありません。行ったら「書く」でメモを作って、リストに貼ってください。',
  noInfoWithMemo: 'ヨリミチの情報なし（メモあり）',
  checked: (yearMonth: string) => `確認 ${yearMonth.replace('-', '/')}`,

  tabs: { search: '探す', write: '書く' },

  // 書く
  shop: (name: string) => `お店：${name}`,
  noShop: 'Googleマップでお店を開くと、ここに名前が出ます。',
  otherShop: (editing: string, open: string) =>
    `入力中のメモは「${editing}」のものです。いまは「${open}」が開いています。`,
  keepForOpenShop: '開いているお店のメモにする',
  clearForm: '入力をクリア',
  recordsAndMore: '実績・確認',
  recordPeople: '入れた人数',
  recordPeopleUnit: '人で入れた',
  recordMonth: '入れた年月',
  checkedMonth: '確認した年月',
  stravaUrl: 'StravaのURL',
  stravaInvalid: 'strava.com のURLではないものは、メモに入りません。',
  otherText: 'その他（ひとこと）',
  extra: 'そのままメモに残す行（元のメモから）',
  previousChecked: (yearMonth: string) => `元のメモの確認は ${yearMonth.replace('-', '/')} です。`,
  removeRecord: (record: string) => `実績 ${record} を消す`,
  loadNote: '既存のメモを読み込む',
  loadNoteHint: 'Googleマップのメモを貼り付けてください。',
  loadIntoForm: 'フォームに読み込む',
  replaced: 'メモを読み込みました。前の入力は置き換わっています。',
  undo: '前の入力に戻す',
  preview: 'プレビュー',
  previewEmpty: 'わかる項目を選ぶと、ここにメモの文面ができます。',
  length: (n: number, max: number) => `${n}／${max}文字`,
  tooLong: 'スマホで読みやすいよう、短くするのがおすすめです。',
  copy: 'メモをコピー',
  copied: 'コピーしました',
  copyFailed: 'コピーできませんでした。プレビューの文面を選んでコピーしてください。',
  howToPaste: 'コピーしたら、Googleマップでお店を開き、リストのメモ欄に貼り付けてください。',
  editorsOnly: 'メモ欄を編集できるのは、リストの作成者と共同編集者だけです。',

  // 詳細
  back: '一覧へ',
  opening: 'Googleマップでお店を開いています',
  openFailed: 'Googleマップでお店を開けませんでした。Googleマップで一覧を表示してから、もう一度お試しください。',
  openAgain: 'もう一度開く',
  fromGoogle: (text: string) => `${text}（Googleの表示）`,
  capacity: 'キャパ',
  capacityOfRack: '台数',
  groupSize: 'まとまって座れる',
  records: '実績',
  record: (people: number, yearMonth?: string) =>
    yearMonth ? `${people}人（${yearMonth.replace('-', '/')}）` : `${people}人`,
  rackLabel: 'ラック',
  other: 'その他',
  strava: 'Stravaを開く',
  unknown: '—',
  unknownLabel: 'わからない',
  rewrite: 'このメモを書き直す',
  writeNew: 'このお店のメモを書く',
  rawNote: 'メモの原文を見る',
  unparsed: '解釈できなかった語',

  rack: {
    saddle: 'サドル掛け',
    'front-wheel': '前輪差し込み',
    other: 'その他の形',
    none: 'ラックなし',
  } satisfies Record<NonNullable<Parking['rack']>, string>,
  /** 項目名と、○△×それぞれの言葉（docs/05-ui.md 5章） */
  marks: {
    groundLock: ['地球ロック', CAN],
    visibleFromSeat: ['席から', { good: '見える', caution: '一部の席から', bad: '見えない' }],
    carryIn: ['持ち込み', { good: 'できる', caution: '輪行袋ならできる', bad: 'できない' }],
    roof: ['屋根', YES_NO],
    terrace: ['テラス席', YES_NO],
    reservation: ['予約', CAN],
    jersey: ['サイクルウェア', { good: '歓迎', caution: '普通', bad: '入りにくい' }],
    shoes: ['シューズ', { good: '歩きやすい', caution: '段差や滑る床に注意' }],
    water: ['給水', CAN],
    pump: ['空気入れ', YES_NO],
    tools: ['工具', YES_NO],
    toilet: ['トイレ', YES_NO],
    takeout: ['テイクアウト', CAN],
  } satisfies Record<MarkField, [string, Partial<Record<Mark, string>>]>,
};

export function markText(field: MarkField, mark: Mark): { label: string; word: string } {
  const [label, words] = ja.marks[field] as [string, Partial<Record<Mark, string>>];
  return { label, word: words[mark] ?? '' };
}
