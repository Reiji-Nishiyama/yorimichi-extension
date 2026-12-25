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
  retry: 'もう一度読み込む',
  error:
    'Googleマップの画面を読み取れませんでした。Googleマップの表示が変わった可能性があります。拡張機能の更新をお待ちください。',
  summary: (shops: number, notes: number) => `${shops}件のお店・メモあり${notes}件`,
  noNote: 'メモなし',
};
