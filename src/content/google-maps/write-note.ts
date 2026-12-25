import { normalizeNote, type WriteRequest, type WriteResult } from '../../shared/messages';
import { findNoteField, sleep } from './collect';
import { listIdFromUrl } from './detect';
import { findButton, showList } from './open-place';

const SETTLE_MS = 1000;

/**
 * お店1件のメモ欄に文面を入力する。入力した時点でGoogleマップが保存するので、
 * 店名と、メモが読み込んだときのままであることを確かめてから入力する。
 */
export async function writeNote(request: WriteRequest, signal: AbortSignal): Promise<WriteResult> {
  const { listId, index, name, expected, text } = request;
  const fail = (reason: (WriteResult & { ok: false })['reason']): WriteResult => ({ ok: false, reason });

  if (listIdFromUrl(location.href) !== listId) return fail('no-shop');
  const findField = async () => {
    const list = await showList(signal);
    const button = list && (await findButton(list, index, name, signal));
    return button ? { button, field: findNoteField(list, button) } : undefined;
  };

  const found = await findField();
  if (!found) return fail('no-shop');
  const { button, field } = found;
  if (!field) return fail('no-field');
  if (field.maxLength >= 0 && text.length > field.maxLength) return fail('too-long');
  button.scrollIntoView({ block: 'center' });

  // ここから入力までは待たない。確かめたあとに内容が変わる隙を作らないため
  const previous = field.value;
  if (listIdFromUrl(location.href) !== listId) return fail('no-shop');
  if (normalizeNote(previous) !== normalizeNote(expected)) return fail('changed');
  typeInto(field, text);

  // 画面が描き直されることがあるので、メモ欄を探し直して確かめる
  await sleep(SETTLE_MS, signal);
  const after = (await findField())?.field;
  return after && normalizeNote(after.value) === normalizeNote(text) ? { ok: true, previous } : fail('unknown');
}

/** 利用者が打ち込んだときと同じ出来事が起きるように入力する */
function typeInto(field: HTMLTextAreaElement, text: string): void {
  field.focus();
  field.select();
  document.execCommand(text ? 'insertText' : 'delete', false, text);
  if (field.value !== text) {
    field.value = text;
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }
  field.dispatchEvent(new Event('change', { bubbles: true }));
  // サイドパネルを操作している間はページにフォーカスがなく、blurの出来事が自然には起きない
  const focused = document.hasFocus();
  field.blur();
  if (!focused) {
    field.dispatchEvent(new FocusEvent('blur'));
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
}
