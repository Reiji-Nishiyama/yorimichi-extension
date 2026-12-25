import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { formatNote, formatRange, MAX_LENGTH } from '../../shared/note/format';
import type { Mark, Rack, Range } from '../../shared/note/types';
import { MARK_SYMBOL, SECTIONS, type SectionKey } from '../../shared/note/vocabulary';
import {
  CAPACITY_CHOICES,
  GROUP_SIZE_CHOICES,
  hasContent,
  hasInvalidStrava,
  newForm,
  toDraft,
  type NoteForm,
} from '../form';
import { ja, markText } from '../i18n/ja';
import type { MarkField } from '../shops';
import { Chip, ChipGroup } from './Chips';

const COPIED_MS = 3000;
const RACKS: Rack[] = ['saddle', 'front-wheel', 'other', 'none'];

interface Props {
  form: NoteForm;
  onForm: (form: NoteForm) => void;
  /** いまGoogleマップで開いているお店 */
  openShop?: string;
}

export function Write({ form, onForm, openShop }: Props) {
  const set = (change: Partial<NoteForm>) => onForm({ ...form, shopName: form.shopName ?? openShop, ...change });
  const setIn = (section: SectionKey, field: string, value: unknown) =>
    set({ [section]: { ...form[section], [field]: value } });

  const draft = toDraft(form);
  const ready = hasContent(draft);
  const shopName = form.shopName ?? openShop;
  const mismatch = form.shopName && openShop && form.shopName !== openShop;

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
          <p>{ja.otherShop(form.shopName!, openShop)}</p>
          <button type="button" class="primary" onClick={() => onForm(newForm())}>{ja.clearForm}</button>
          <button type="button" class="link" onClick={() => onForm({ ...form, shopName: openShop })}>
            {ja.keepForOpenShop}
          </button>
        </div>
      )}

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
          onChange={(value) => setIn('parking', 'capacity', value)}
        />
        {marks('parking')}
      </Fieldset>
      <Fieldset title={ja.capacity}>
        <Choice<Range>
          label={ja.groupSize}
          options={GROUP_SIZE_CHOICES.map((range) => [range, formatRange(range, '人')])}
          value={form.seats.groupSize}
          onChange={(value) => setIn('seats', 'groupSize', value)}
        />
        {marks('seats')}
      </Fieldset>
      <Fieldset title={ja.welcome}>{marks('welcome')}</Fieldset>
      <Fieldset title={ja.recordsAndMore}>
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
      </Fieldset>

      <Preview text={ready ? formatNote(draft) : undefined} />
      <button type="button" class="link" onClick={() => onForm(newForm())}>{ja.clearForm}</button>
    </form>
  );
}

function Preview({ text }: { text?: string }) {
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
      <div class="inline">
        <button type="button" class="primary" disabled={!text} onClick={copy}>{ja.copy}</button>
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
}

/** 1つだけ選ぶチップ。最後の「？」が「わからない」で、初期値 */
function Choice<T>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <ChipGroup label={label}>
      {options.map(([option, text]) => (
        <Chip key={text} on={value === option} onClick={() => onChange(option)}>
          {text}
        </Chip>
      ))}
      <Chip on={value === undefined} label={ja.unknownLabel} onClick={() => onChange(undefined)}>
        ？
      </Chip>
    </ChipGroup>
  );
}
