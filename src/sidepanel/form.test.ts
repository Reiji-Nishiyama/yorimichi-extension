import { describe, expect, it } from 'vitest';
import { formatNote } from '../shared/note/format';
import { hasContent, hasInvalidStrava, newForm, toDraft, type NoteForm } from './form';

const form = (change: Partial<NoteForm> = {}): NoteForm => ({ ...newForm(new Date(2026, 8, 5)), ...change });
const text = (change: Partial<NoteForm>) => formatNote(toDraft(form(change)));

describe('書くフォーム', () => {
  it('確認の初期値は、フォームを開いた年月', () => {
    expect(text({})).toBe('［ヨリミチ］\n確認：2026/09');
    expect(hasContent(toDraft(form()))).toBe(false);
  });

  it('選んで「わからない」に戻した項目は、書くことに数えない', () => {
    expect(hasContent(toDraft(form({ parking: { roof: undefined } })))).toBe(false);
    expect(hasContent(toDraft(form({ parking: { roof: 'bad' } })))).toBe(true);
  });

  it.each([
    ['6', '2026-08', '実績：6人 2026/08\n'],
    ['6', '', '実績：6人\n'],
    ['', '2026-08', ''],
    ['0', '2026-08', ''],
    ['1.5', '2026-08', ''],
  ])('実績 %j人 %j', (recordPeople, recordMonth, line) =>
    expect(text({ recordPeople, recordMonth })).toBe(`［ヨリミチ］\n${line}確認：2026/09`),
  );

  it('Strava以外のURLはメモに入れず、知らせる', () => {
    const strava = 'https://www.strava.com/routes/1 https://example.com/';
    expect(toDraft(form({ strava })).strava).toEqual(['https://www.strava.com/routes/1']);
    expect(hasInvalidStrava(form({ strava }))).toBe(true);
    expect(hasInvalidStrava(form())).toBe(false);
  });
});
