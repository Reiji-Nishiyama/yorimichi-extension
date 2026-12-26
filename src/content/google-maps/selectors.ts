/**
 * Googleマップの画面の手がかり。
 * クラス名は難読化されていて変わるため使わず、文字と構造だけに頼る。
 */

/** 「作成者名·31 か所·共有リスト」の件数部分 */
const COUNT_LINE = /(?:^|[·・•⋅])\s*([\d,]+)\s*[かカヶケ箇]所\s*(?=$|[·・•⋅])/;

/** 未記入のお店にあり、押すとメモの入力欄が出るボタン */
export function isAddNoteButton(el: Element): boolean {
  return el.matches('button, [role="button"]') && el.getAttribute('aria-label')?.trim() === 'メモを追加';
}

/** アイコンフォントの文字（私用領域）とゼロ幅文字を除き、行ごとに整える */
export function cleanLines(text: string): string[] {
  return text
    .replace(/[\uE000-\uF8FF\u200B\uFEFF]/g, '')
    .split('\n')
    .map((l) => l.trim());
}

export function parseCount(line: string): number | undefined {
  const m = COUNT_LINE.exec(line.trim());
  return m ? Number(m[1]!.replaceAll(',', '')) : undefined;
}

export function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
}

export function isScroller(el: Element): boolean {
  return /auto|scroll/.test(getComputedStyle(el).overflowY);
}

/** 表示中の要素の文字。非表示の要素の innerText は中身を返すため、先に除く */
export function visibleText(el: HTMLElement): string {
  return isVisible(el) ? el.innerText : '';
}
