import { describe, expect, it, vi } from 'vitest';
import { NO_FILTERS, type Filters } from './shops';
import { fromStored, toStored } from './storage';

vi.mock('wxt/browser', () => ({ browser: {} }));

describe('条件の保存', () => {
  it('保存して読むと元に戻る', () => {
    const filters: Filters = {
      keyword: '聖地',
      minPeople: 6,
      flags: ['groundLock', 'jersey'],
      showNoInfo: true,
      sort: 'people',
    };
    // chrome.storage と同じく、JSONにできる値だけが残る
    expect(fromStored(JSON.parse(JSON.stringify(toStored(filters))))).toEqual(filters);
  });

  it.each([
    [{}],
    [{ filters: null, settings: 'x' }],
    [{ filters: { keyword: 1, minPeople: 5, flags: ['unknown'] }, settings: { sort: 'name', showNoInfo: 'yes' } }],
  ])('壊れた値 %j は初期値に戻す', (stored) => expect(fromStored(stored)).toEqual(NO_FILTERS));
});
