import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { parseNote } from '../../shared/note/parse';
import { formatNote, formatRange, MAX_LENGTH } from '../../shared/note/format';
import type { Mark, Rack, Range } from '../../shared/note/types';
import { MARK_SYMBOL, SECTIONS, type SectionKey } from '../../shared/note/vocabulary';
import {
  CAPACITY_CHOICES,
  formFromNote,
  GROUP_SIZE_CHOICES,
  hasContent,
  hasInvalidStrava,
  newForm,
  toDraft,
  type NoteForm,
  type OpenShop,
} from '../form';
import { sameName } from '../../shared/messages';
import { ja, markText } from '../i18n/ja';
import type { MarkField } from '../shops';
import { sameTarget, type WriteState, type WriteTarget } from '../state';
import { Chip, ChipGroup } from './Chips';
import { Icon } from './Icon';

const targetOf = ({ listId, index, name }: OpenShop): WriteTarget => ({ listId, index, name });

const COPIED_MS = 3000;
const RACKS: Rack[] = ['saddle', 'front-wheel', 'other', 'none'];

interface Props {
  form: NoteForm;
  onForm: (form: NoteForm) => void;
  /** いまGoogleマップで開いているお店 */
  openName?: string;
  /** 一覧の中で1つに決まったときの、開いているお店 */
  openShop?: OpenShop;
  /** フォームが、開いているお店とは別のお店のものか */
  isOther: boolean;
  /** メモ欄に入力するお店と、いまのメモ。1つに決まらなければ undefined */
  target?: OpenShop;
  /** お店のいまのメモをフォームに読み込む */
  onLoadShop: (shop: OpenShop) => void;
  write?: WriteState;
  onWrite: (target: WriteTarget, expected: string, text: string, undoing: boolean) => void;
  /** 既存のメモを読み込む前の入力。元に戻せるように取っておく */
  replaced?: NoteForm;
  onLoad: (form: NoteForm) => void;
  onUndo: () => void;
}

export function Write(props: Props) {
  const { form, onForm, openName, openShop, isOther, target, onLoadShop, write, onWrite, replaced, onLoad, onUndo } = props;
  const set = (change: Partial<NoteForm>) => onForm({ ...form, shopName: form.shopName ?? openName, ...change });
  const setIn = (section: SectionKey, field: string, value: unknown) =>
    set({ [section]: { ...form[section], [field]: value } });

  const draft = toDraft(form);
  const ready = hasContent(draft);
  const shopName = form.shopName ?? openName;
  const mismatch =
    isOther || (!(form.shop && openShop) && form.shopName && openName && !sameName(form.shopName, openName));

  const marks = (section: SectionKey) =>
    SECTIONS[section].marks.map((m) => {
      const field = m.field as MarkField;
      return (
        <Choice<Mark>
          key={field}
          label={ja.marks[field][0]}
          options={m.allowed.map((mark) => [mark, `${MARK_SYMBOL[mark]} ${markText(field, mark).word}`])}
          value={(form[section] as Partial<Record<MarkField, Mark>>)[field]}
          onChange={(value) => setIn(section, field, value)}
        />
      );
    });

  return (
    <form class="write" onSubmit={(e) => e.preventDefault()}>
      <p class={shopName ? 'shop' : 'muted'}>{shopName ? ja.shop(shopName) : ja.noShop}</p>
      {mismatch && (
        <div class="notice" role="alert">
          <p>{ja.otherShop(form.shopName!, openName!)}</p>
          {openShop?.note ? (
            <button type="button" class="primary" onClick={() => onLoadShop(openShop)}>{ja.loadOpenNote}</button>
          ) : (
            <button type="button" class="primary" onClick={() => onForm(newForm())}>{ja.clearForm}</button>
          )}
          <button type="button" class="link" onClick={() => onForm({ ...form, shopName: openName, shop: openShop && targetOf(openShop), baseNote: '' })}>
            {ja.keepForOpenShop}
          </button>
        </div>
      )}
      {replaced && (
        <div class="notice" role="status">
          <p>{ja.replaced}</p>
          <button type="button" class="link" onClick={onUndo}>{ja.undo}</button>
        </div>
      )}
      <LoadNote onLoad={(raw) => onLoad({ ...formFromNote(parseNote(raw), shopName), shop: form.shop })} />

      <Fieldset title={ja.parking}>
        <Choice<Rack>
          label={ja.rackLabel}
          options={RACKS.map((rack) => [rack, ja.rack[rack]])}
          value={form.parking.rack}
          onChange={(value) => setIn('parking', 'rack', value)}
        />
        <Choice<Range>
          label={ja.capacityOfRack}
          options={CAPACITY_CHOICES.map((range) => [range, formatRange(range, '台')])}
          value={form.parking.capacity}
          format={(range) => formatRange(range, '台')}
          onChange={(value) => setIn('parking', 'capacity', value)}
        />
        {marks('parking')}
      </Fieldset>
      <Fieldset title={ja.capacity}>
        <Choice<Range>
          label={ja.groupSize}
          options={GROUP_SIZE_CHOICES.map((range) => [range, formatRange(range, '人')])}
          value={form.seats.groupSize}
          format={(range) => formatRange(range, '人')}
          onChange={(value) => setIn('seats', 'groupSize', value)}
        />
        {marks('seats')}
      </Fieldset>
      <Fieldset title={ja.welcome}>{marks('welcome')}</Fieldset>
      <Fieldset title={ja.recordsAndMore}>
        {form.records.length > 0 && (
          <ul class="chips">
            {form.records.map((r, i) => {
              const text = ja.record(r.people, r.yearMonth);
              return (
                <li key={i}>
                  <button
                    type="button"
                    class="chip"
                    aria-label={ja.removeRecord(text)}
                    onClick={() => set({ records: form.records.filter((_, j) => j !== i) })}
                  >
                    {text}
                    <Icon name="bad" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div class="inline">
          <input
            type="number"
            min="1"
            step="1"
            aria-label={ja.recordPeople}
            value={form.recordPeople}
            onInput={(e) => set({ recordPeople: e.currentTarget.value })}
          />
          {ja.recordPeopleUnit}
          <input
            type="month"
            aria-label={ja.recordMonth}
            value={form.recordMonth}
            onInput={(e) => set({ recordMonth: e.currentTarget.value })}
          />
        </div>
        <label class="field">
          {ja.checkedMonth}
          <input type="month" value={form.checked} onInput={(e) => set({ checked: e.currentTarget.value })} />
          {form.previousChecked && <span class="muted">{ja.previousChecked(form.previousChecked)}</span>}
        </label>
        <label class="field">
          {ja.stravaUrl}
          <input
            type="text"
            inputMode="url"
            placeholder="https://www.strava.com/…"
            value={form.strava}
            onInput={(e) => set({ strava: e.currentTarget.value })}
          />
        </label>
        {hasInvalidStrava(form) && <p class="warn" role="alert">{ja.stravaInvalid}</p>}
        <label class="field">
          {ja.otherText}
          <textarea rows={2} value={form.other} onInput={(e) => set({ other: e.currentTarget.value })} />
        </label>
        {form.extra !== '' && (
          <label class="field">
            {ja.extra}
            <textarea rows={3} value={form.extra} onInput={(e) => set({ extra: e.currentTarget.value })} />
          </label>
        )}
      </Fieldset>

      <Preview text={ready ? formatNote(draft) : undefined}>
        {(text) => (
          <WriteNote
            text={text}
            baseNote={form.baseNote}
            target={mismatch ? undefined : target}
            unavailable={mismatch ? ja.writeOtherShop : shopName ? ja.writeNotFound(shopName) : ja.writeNeedsShop}
            onLoadShop={onLoadShop}
            write={write}
            onWrite={onWrite}
          />
        )}
      </Preview>
      <button type="button" class="link" onClick={() => onForm(newForm())}>{ja.clearForm}</button>
    </form>
  );
}

/** 貼り付けたメモをフォームに読み込む */
function LoadNote({ onLoad }: { onLoad: (raw: string) => void }) {
  const [raw, setRaw] = useState('');
  const [open, setOpen] = useState(false);
  const load = () => {
    onLoad(raw.trim());
    setRaw('');
    setOpen(false);
  };
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{ja.loadNote}</summary>
      <label class="field">
        {ja.loadNoteHint}
        <textarea rows={4} value={raw} onInput={(e) => setRaw(e.currentTarget.value)} />
      </label>
      <button type="button" class="primary" disabled={!raw.trim()} onClick={load}>{ja.loadIntoForm}</button>
    </details>
  );
}

/** 確かめた1件のお店のメモ欄に、ボタンを押したときだけ入力する */
function WriteNote(
  props: Pick<Props, 'target' | 'onLoadShop' | 'write' | 'onWrite'> & { text?: string; baseNote: string; unavailable: string },
) {
  const { target, onLoadShop, write, onWrite, text, baseNote, unavailable } = props;
  const busy = write?.status === 'writing';
  const existing = baseNote === '' && !!target?.note;
  const result = write && sameTarget(write.target, target) ? write : undefined;
  return (
    <>
      {!target && <p class="muted">{unavailable}</p>}
      {!text && target && !existing && <p class="muted">{ja.writeInvite(target.name)}</p>}
      {target && existing && (
        <>
          <p class="warn">{ja.hasExisting}</p>
          <button type="button" class="primary" onClick={() => onLoadShop(target)}>{ja.loadCurrentNote}</button>
        </>
      )}
      {text && target && !existing && (
        <>
          <p class="muted">{ja.writeHint(target.name)}</p>
          <button
            type="button"
            class="primary"
            disabled={busy || text === baseNote}
            onClick={() => onWrite(targetOf(target), baseNote, text, false)}
          >
            {ja.writeNote}
          </button>
        </>
      )}
      {result && (
        <div role="status" class={result.status === 'failed' ? 'warn' : undefined}>
          {result.status === 'failed' ? ja.writeFailed[result.reason!] : ja[result.status]}
        </div>
      )}
      {result?.undo && !busy && (
        <button
          type="button"
          class="link"
          onClick={() => onWrite(result.target, result.undo!.expected, result.undo!.text, true)}
        >
          {ja.restore}
        </button>
      )}
    </>
  );
}

function Preview({ text, children }: { text?: string; children: (text?: string) => ComponentChildren }) {
  const [result, setResult] = useState<'copied' | 'failed'>();
  // 文面が変わったら「コピーしました」を消し、古い文面を貼る間違いを防ぐ
  useEffect(() => setResult(undefined), [text]);
  useEffect(() => {
    if (result !== 'copied') return;
    const timer = setTimeout(() => setResult(undefined), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = () => {
    navigator.clipboard.writeText(text!).then(
      () => setResult('copied'),
      () => setResult('failed'),
    );
  };
  const length = text ? [...text].length : 0;
  return (
    <section class="preview">
      <h2>{ja.preview}</h2>
      {text ? <p class="raw">{text}</p> : <p class="muted">{ja.previewEmpty}</p>}
      {text && <p class="muted">{ja.length(length, MAX_LENGTH)}</p>}
      {length > MAX_LENGTH && <p class="warn" role="alert">{ja.tooLong}</p>}
      {children(text)}
      <div class="inline">
        <button type="button" class="secondary" disabled={!text} onClick={copy}>{ja.copy}</button>
        <span role="status">{result && (result === 'copied' ? ja.copied : ja.copyFailed)}</span>
      </div>
      <p>{ja.howToPaste}</p>
      <p class="muted">{ja.editorsOnly}</p>
    </section>
  );
}

function Fieldset({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

interface ChoiceProps<T> {
  label: string;
  options: [value: T, text: string][];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  /** 選択肢にない値の表し方 */
  format?: (value: T) => string;
}

/** 1つだけ選ぶチップ。最後の「？」が「わからない」で、初期値 */
function Choice<T>({ label, options, value, onChange, format }: ChoiceProps<T>) {
  const same = (a: T, b: T | undefined) => JSON.stringify(a) === JSON.stringify(b);
  // 読み込んだメモに選択肢にない値（4〜6人 など）があれば、選択肢に足して保つ
  const [initial, setInitial] = useState(value);
  if (value !== undefined && !same(value, initial) && !options.some(([o]) => same(o, value))) setInitial(value);
  const custom = initial !== undefined && format && !options.some(([o]) => same(o, initial)) ? initial : undefined;
  const all = custom === undefined ? options : [...options, [custom, format!(custom)] as [T, string]];
  return (
    <ChipGroup label={label}>
      {all.map(([option, text]) => (
        <Chip key={text} on={same(option, value)} onClick={() => onChange(option)}>
          {text}
        </Chip>
      ))}
      <Chip on={value === undefined} label={ja.unknownLabel} onClick={() => onChange(undefined)}>
        ？
      </Chip>
    </ChipGroup>
  );
}
