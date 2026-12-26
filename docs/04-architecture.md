# 04. 構成

## 1. 全体像

```
┌──────────────────── Chrome（PC） ────────────────────┐
│                                                       │
│  Googleマップのタブ                サイドパネル       │
│  ┌──────────────────────┐       ┌───────────────┐   │
│  │ content script        │  ⇄    │ ヨリミチのUI   │   │
│  │  google-maps/ 読み取り │ 通信  │  探す・書く     │   │
│  │  ・リストの検出        │       │  詳細表示       │   │
│  │  ・全件の読み込み      │       │ parser（共通）  │   │
│  │  ・お店を開く          │       └───────────────┘   │
│  └──────────────────────┘              ⇅              │
│              ⇅                    chrome.storage.local │
│      service worker（サイドパネルの開閉・状態の中継）    │
└───────────────────────────────────────────────────────┘
外部への通信：なし
```

| 部品 | 役割 |
| --- | --- |
| content script | Googleマップのページで動く。リストの検出、一覧の自動スクロール、店名とメモの読み取り、お店を開く操作 |
| サイドパネル | ヨリミチのUI。探す（絞り込み）、書く（メモの作成）、詳細表示。メモの解釈（parser）を使う |
| service worker | 拡張機能アイコンのクリックでサイドパネルを開く。Googleマップのタブでだけサイドパネルを有効にする |
| parser | メモの文字列を `YorimichiNote` に変換する純粋な関数。UIとテストで共有する |
| storage | 絞り込み条件・下書き・設定だけを保存する。Googleの内容は保存しない |

## 2. ディレクトリ構成（目安）

```
src/
  background/            service worker
  content/
    google-maps/         ← Googleマップの画面に依存するコードはここだけ
      detect.ts          リストページの判定、リスト名・件数
      collect.ts         自動スクロールと店名・メモの読み取り
      open-place.ts      一覧の項目をクリックしてお店を開く
      selectors.ts       画面の手がかり（文字・構造）をまとめた定義
    index.ts             メッセージの受け口
  sidepanel/
    App.tsx              画面（探す・書く・詳細）
    components/
    i18n/ja.ts           文言
  shared/
    note/
      parse.ts           メモの解釈（03-note-format.md）
      format.ts          フォームの値 → メモの文面
      vocabulary.ts      見出し・語・別名の定義
      parse.test.ts
    messages.ts          content script ⇄ サイドパネルのメッセージ型
docs/
assets/
```

UIのライブラリは自由（React／Preact／Svelte など）。軽さを優先する。

## 3. manifest（要点）

```json
{
  "manifest_version": 3,
  "name": "ヨリミチ — サイクリストの寄り道マップ",
  "permissions": ["sidePanel", "storage"],
  "host_permissions": [
    "https://www.google.com/maps/*",
    "https://www.google.co.jp/maps/*"
  ],
  "content_scripts": [{
    "matches": ["https://www.google.com/maps/*", "https://www.google.co.jp/maps/*"],
    "js": ["content.js"],
    "run_at": "document_idle"
  }],
  "side_panel": { "default_path": "sidepanel.html" },
  "action": { "default_title": "ヨリミチ" },
  "icons": { "16": "icon-16.png", "32": "icon-32.png", "48": "icon-48.png", "128": "icon-128.png" }
}
```

- クリップボードへのコピーは、サイドパネル内のボタン操作から `navigator.clipboard.writeText` で行う（追加の権限は不要の見込み。必要なら `clipboardWrite` を足す）
- `tabs` など広い権限は使わない。必要になったら理由を添えて提案する

## 4. Googleマップの画面について確認済みのこと（2026年12月）

実際の共有リストを、作成者でないアカウントの閲覧のみのリンクで開いて確認した。

### URL

- 共有リンク `https://maps.app.goo.gl/…` は `https://www.google.com/maps/@…/data=!4m3!11m2!2s<リストID>!3e3…` に転送される
- リストを開いた状態のURLには `!11m2!2s<リストID>!3e3` が含まれる
- リスト内のお店を開くと `https://www.google.com/maps/place/<店名>/@…/data=…!11m2!2s<リストID>!3e3!3m5!1s0x…:0x…!8m2!3d<緯度>!4d<経度>…` になる（リストIDは保たれる）

### 一覧の見た目

- 左のパネルの上部に、リスト名と「作成者名·NN か所·共有リスト」の行がある（例：`カフェ` `Nishiyama Reiji·31 か所·共有リスト`）
- 各お店は1つの `button` 要素で、その文字は `店名\n評価(件数)\n価格帯 · ジャンル`。評価がないお店もある
- **メモは、そのbuttonの親（数段上）の要素の中に、buttonのあとに続く文字として全文表示される**（改行込み、4〜5行でも切れない）
- 一覧はスクロール可能な要素の中にあり、最初は約20件。下までスクロールすると順に追加で読み込まれる
- 自動スクロールで、200件超のリストでもほぼ全件を読み込めた

### 読み取りの試作（コンソールで動作確認済み）

```js
// リストの各お店について、店名とメモを組にして取り出す
const items = [...document.querySelectorAll('button')]
  .filter(b => /\n\d\.\d\(/.test(b.innerText || ''));   // ※評価のないお店を取りこぼす。本実装では別の判定にする
items.map(b => {
  const name = b.innerText.split('\n')[0];
  let p = b, note = '';
  for (let k = 0; k < 4 && p.parentElement; k++) {
    p = p.parentElement;
    const t = p.innerText;
    if (t.split('\n')[0] === name) {        // このお店だけを含む範囲で
      const rest = t.slice(b.innerText.length).trim();
      if (rest) { note = rest; break; }
    }
  }
  return { name, note };
});

// 一覧のスクロール要素：buttonから親をたどり、縦スクロールできる最初の要素
let sc = items[0];
while (sc && !(sc.scrollHeight > sc.clientHeight + 50 &&
               /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
```

## 5. 読み取りの方針

### お店の項目の見つけ方

- スクロール要素の中で、**同じ構造で繰り返される子要素**を「お店の項目」とみなす。各項目には `button` が1つあり、その1行目が店名
- 評価の有無に頼らない（評価のないお店があるため）
- 見つけた件数を、ヘッダーの「NN か所」と照らし合わせて、全件そろったかを判定する
- クラス名には依存しない（難読化されており変わる）。`aria-*` 属性や `role` が使えるならそれを優先する

### メモの取り出し

- 項目の文字全体から、button部分（店名・評価・価格帯・ジャンル）を除いた残りをメモとする
- 自分のリストなどでメモが入力欄（`textarea`）に入っているときは、その中身をメモとする（`innerText` には出ないため）
- 未記入のお店には、`aria-label` が「メモを追加」のボタンがあり、入力欄は隠れている（2026年12月、自分のリストで確認）。このボタンの文字はメモに含めない
- 残りが空ならメモなし
- 取り出したメモは `shared/note/parse.ts` に渡す。content script では解釈しない（読み取りと解釈を分ける）

### 全件の読み込み

1. スクロール要素を見つける
2. 一番下までスクロール → 0.5〜0.8秒待つ → 件数を数える、を繰り返す
3. 件数が3〜4回続けて増えなければ終了。ヘッダーの件数に達したら即終了
4. 最大回数（例：100回）で打ち切り、そこまでの結果と「全件は読み込めませんでした」を返す
5. 終わったら元のスクロール位置に戻す
6. 進み具合（読んだ件数／全件数）をサイドパネルに逐次送る

### 画面の変化への追従

- URLの変化（別のリスト、お店の詳細、検索）を監視する（`popstate` と定期的なURLの比較、または `MutationObserver`）
- リストIDが変わったら、サイドパネルに「別のリストが開かれました」と送り、読み直しを促す
- リストでないページでは、サイドパネルに「Googleマップで共有リストを開いてください」と表示する

### 開いているお店を調べる

- お店が開いている間、URLの店名と同じ店名の項目を、いま画面にある一覧から探し、並び順といまのメモを `openItem` としてパネルに送る（スクロールはしない）
- 読み込んだあとにリストへ追加したお店や、書き換えられたメモにも対応するため、パネルは `list/items` の内容より `openItem` を優先する。画面から読めなければ、読み込んだ一覧から店名で探す
- 店名は、全角・半角、濁点の表し方、空白の数の違いを無視して比べる。同じ店名が複数あれば決めない

### お店を開く

- サイドパネルで選んだお店の **項目の順番と店名** を content script に送る
- content script は該当する項目を `scrollIntoView` してから button をクリックする（Googleマップ自身がお店の詳細を開く）
- まだ読み込まれていない位置のお店なら、そこまで一覧をスクロールする
- 見つからなければ（一覧が読み直された等）店名で探し直し、それでもなければ失敗を返す。同じ店名が複数あって決められないときも失敗とする
- お店の詳細が一覧と入れ替わって一覧が画面にないときは、ブラウザの「戻る」で一覧に戻ってから探す（ヨリミチが開いたお店を表示しているときだけ）
- クリックのあと、URLがそのお店のものに変わったことを確かめてから成功とする

### メモ欄に入力する

Googleマップのメモ欄は、入力した時点で保存される（2026年12月、利用者が確認）。取り消しが効かない前提で、次の順に進める。

1. リストIDが、パネルがメモを読んだリストと同じことを確かめる
2. お店の項目を「お店を開く」と同じ方法で探す（一覧が画面になければ戻る）。店名で1つに決められなければやめる
3. 項目の中の表示中の `textarea` をメモ欄とみなす。未記入で隠れているときは、4と同じ確認をしてから、そのお店の「メモを追加」を1回押して出す。ちょうど1つでなければやめる（閲覧のみのリストなど）
4. メモ欄のいまの内容が、パネルが読み込んだメモと同じことを確かめる。違えば（ほかの人が書き換えた等）やめる
5. 文面を入力し、少し待ってから、メモ欄が入力した文面のままかを確かめる
6. 結果をパネルに返す。元の内容も返し、「元のメモに戻す」に使う（メモリ上だけに持つ）

確かめられるのは画面のメモ欄までで、Googleに保存されたことまではわからない。文言でもそう伝える。

### 失敗の検出

次のどれかに当てはまれば「読み取れませんでした」とする。推測で埋めない。

- URLはリストなのに、お店の項目が1件も見つからない
- ヘッダーの件数が読めない、または読んだ件数がヘッダーの件数より多い（お店でないものまで数えている）。少ないときは「一部のお店しか読み込めませんでした」として結果を出す
- 一覧のスクロール要素が見つからない

失敗時はサイドパネルに、Googleマップの画面が変わった可能性と、拡張機能の更新を待つよう案内を出す。

## 6. メッセージ（content script ⇄ サイドパネル）

| 種類 | 向き | 内容 |
| --- | --- | --- |
| `page/status` | content → panel | `{ kind: 'list' | 'place' | 'other', listId?, listName?, total?, placeName?, openItem? }`（`openItem` は開いているお店。形は `list/items` の1件と同じ） |
| `list/collect` | panel → content | 全件の読み込みを開始 |
| `list/progress` | content → panel | `{ loaded, total }` |
| `list/items` | content → panel | `{ listId, items: { index, name, subtitle, note }[] , complete: boolean }` |
| `list/error` | content → panel | `{ reason: 'no-items' | 'no-scroller' | 'count-mismatch' | 'unknown' }` |
| `place/open` | panel → content | `{ index, name }` |
| `place/opened` | content → panel | `{ index, ok: boolean }` |
| `note/write` | panel → content | `{ listId, index, name, expected, text }`（`expected` は読み込んだときのメモ） |
| `note/written` | content → panel | `{ index, ok: true, previous }` または `{ index, ok: false, reason: 'no-shop' | 'no-field' | 'changed' | 'too-long' | 'unknown' }` |

- `subtitle` は評価・価格帯・ジャンルの行（表示の補助。保存しない）
- サイドパネルは受け取った `note` を parser に通し、`YorimichiNote` にしてから表示・絞り込みに使う

## 7. 保存するもの（chrome.storage.local）

| キー | 内容 |
| --- | --- |
| `filters` | 最後に使った絞り込み条件（キーワード、人数、駐輪・ホスピタリティの条件） |
| `settings` | 情報なしのお店の扱い、並べ替え |

店名・メモ・評価など、Googleの画面から読んだ内容は保存しない。書くフォームの下書きも、既存のメモや店名を含みうるので保存しない（パネルを閉じると消える）。
