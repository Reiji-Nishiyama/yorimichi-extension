import { describe, expect, it } from 'vitest';
import { kindFromUrl, listIdFromUrl, placeFromUrl } from './detect';
import { cleanLines, parseCount } from './selectors';

const LIST = 'https://www.google.com/maps/@35.4,139.3,10z/data=!4m3!11m2!2sAbC-_123!3e3?entry=ttu';
const PLACE =
  'https://www.google.com/maps/place/%E3%82%AB/@35,139,17z/data=!4m9!1m2!11m1!11m2!2sAbC-_123!3e3!3m5!1s0x1:0x2!8m2!3d35!4d139';

describe('URLの判定', () => {
  it.each([
    [LIST, 'list', 'AbC-_123'],
    [PLACE, 'place', 'AbC-_123'],
    ['https://www.google.com/maps/@35.4,139.3,10z', 'other', undefined],
    ['https://www.google.com/maps/place/Tokyo/@35,139,17z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2', 'place', undefined],
  ])('%s', (url, kind, id) => {
    expect(kindFromUrl(url)).toBe(kind);
    expect(listIdFromUrl(url)).toBe(id);
  });
});

describe('お店の識別', () => {
  it('地図を動かしても同じお店とみなす', () => {
    expect(placeFromUrl(PLACE)).toEqual({ name: 'カ', key: '%E3%82%AB 0x1:0x2' });
    expect(placeFromUrl(PLACE.replace('@35,139,17z', '@36,140,12z'))).toEqual(placeFromUrl(PLACE));
  });
  it('お店でないページと、不正な%表記', () => {
    expect(placeFromUrl(LIST)).toBeUndefined();
    expect(placeFromUrl('https://www.google.com/maps/place/%E3%8/@1,2,3z')?.name).toBe('%E3%8');
  });
});

describe('件数の行', () => {
  it.each([
    ['Nishiyama Reiji·31 か所·共有リスト', 31],
    ['Nishiyama Reiji・1,234か所・共有リスト', 1234],
    ['31 か所', 31],
    ['駐輪場は2か所あります', undefined],
    ['4.5(120)', undefined],
  ])('%s', (line, total) => expect(parseCount(line)).toBe(total));

  it('アイコンフォントの文字を除く', () => {
    expect(cleanLines('\uE5D2\nカフェ ')).toEqual(['', 'カフェ']);
  });
});
