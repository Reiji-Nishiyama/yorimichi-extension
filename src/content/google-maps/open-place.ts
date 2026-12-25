import {
  buttonLines,
  findPlaceButtons,
  loadUntil,
  locateList,
  sleep,
  waitForList,
  type LocatedList,
} from './collect';
import { listIdFromUrl, placeFromUrl } from './detect';

const OPEN_TIMEOUT_MS = 5000;
const POLL_MS = 150;

/** ヨリミチが最後に開いたお店。「戻る」を使ってよいかの判断に使う */
let openedKey: string | undefined;

/** 一覧の項目をクリックしてお店を開く。URLがお店に変わったことまで確かめる */
export async function openPlace(index: number, name: string, signal: AbortSignal): Promise<boolean> {
  const list = await showList(signal);
  if (!list) return false;
  const button = await findButton(list, index, name, signal);
  if (!button) return false;

  const before = placeFromUrl(location.href);
  button.scrollIntoView({ block: 'center' });
  button.click();

  const deadline = Date.now() + OPEN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const now = placeFromUrl(location.href);
    // すでに開いているお店をもう一度選んだときは、URLは変わらない
    if (now && (now.key !== before?.key || now.name === name)) {
      openedKey = now.key;
      return true;
    }
    await sleep(POLL_MS, signal);
  }
  return false;
}

/** 一覧を見つける。画面になければ一覧に戻る */
export async function showList(signal: AbortSignal): Promise<LocatedList | undefined> {
  return locateList() ?? (await goBackToList(signal));
}

/** お店の詳細と入れ替わって一覧が消えているとき、直前にヨリミチが開いたお店からだけ戻る */
async function goBackToList(signal: AbortSignal): Promise<LocatedList | undefined> {
  const listId = listIdFromUrl(location.href);
  if (!listId || !openedKey || placeFromUrl(location.href)?.key !== openedKey) return undefined;
  history.back();
  const list = await waitForList(signal);
  return listIdFromUrl(location.href) === listId ? list : undefined;
}

export async function findButton(
  list: LocatedList,
  index: number,
  name: string,
  signal: AbortSignal,
): Promise<HTMLElement | undefined> {
  await loadUntil(list, index + 1, signal);
  const buttons = findPlaceButtons(list.scroller, list.header.element);
  const nameOf = (b: HTMLElement) => buttonLines(b)[0];
  const atIndex = buttons[index];
  if (atIndex && nameOf(atIndex) === name) return atIndex;
  // 並びが変わっていたら店名で探す。同じ店名が複数あれば、推測せずあきらめる
  const sameName = buttons.filter((b) => nameOf(b) === name);
  return sameName.length === 1 ? sameName[0] : undefined;
}
