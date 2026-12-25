import type { ComponentChildren } from 'preact';
import { ja, markText } from '../i18n/ja';
import { formatRange } from '../../shared/note/format';
import { markOf, type MarkField, type Shop } from '../shops';
import type { PanelState } from '../state';
import { Icon } from './Icon';

interface Props {
  shop: Shop;
  status: NonNullable<PanelState['selected']>['status'];
  onBack: () => void;
  onOpen: () => void;
  /** このお店のメモを「書く」に読み込む */
  onRewrite: () => void;
}

export function Detail({ shop, status, onBack, onOpen, onRewrite }: Props) {
  const { note } = shop;
  return (
    <article class="detail">
      <button class="link back" onClick={onBack}>
        <Icon name="back" />
        {ja.back}
      </button>
      <h1>{shop.name}</h1>
      {shop.subtitle && <p class="muted">{ja.fromGoogle(shop.subtitle)}</p>}
      {status === 'opening' && <p class="muted" role="status">{ja.opening}</p>}
      {status === 'failed' && (
        <div class="notice" role="alert">
          <p>{ja.openFailed}</p>
          <button class="primary" onClick={onOpen}>{ja.openAgain}</button>
        </div>
      )}
      {shop.hasInfo ? <Info shop={shop} /> : <p>{note.raw ? ja.noInfoWithMemo : ja.noInfoInvite}</p>}
      <button class="primary rewrite" onClick={onRewrite}>{note.raw ? ja.rewrite : ja.writeNew}</button>
      {note.raw && (
        // 情報なしのメモは、原文だけが手がかりなので開いておく
        <details open={!shop.hasInfo}>
          <summary>{ja.rawNote}</summary>
          <p class="raw">{note.raw}</p>
          {note.unparsed.length > 0 && (
            <>
              <h3>{ja.unparsed}</h3>
              <ul class="unparsed">
                {note.unparsed.map(({ label, token }, i) => (
                  <li key={i}>{`${label}：${token}`}</li>
                ))}
              </ul>
            </>
          )}
        </details>
      )}
    </article>
  );
}

function Info({ shop: { note } }: { shop: Shop }) {
  const { rack, capacity } = note.parking;
  const { groupSize } = note.seats;
  const marks = (...fields: MarkField[]) => fields.map((f) => <MarkRow key={f} note={note} field={f} />);
  return (
    <>
      <Section title={ja.parking}>
        <Row label={ja.rackLabel}>{rack && ja.rack[rack]}</Row>
        <Row label={ja.capacityOfRack}>{capacity && formatRange(capacity, '台')}</Row>
        {marks('groundLock', 'visibleFromSeat', 'carryIn', 'roof')}
      </Section>
      <Section title={ja.capacity}>
        <Row label={ja.groupSize}>{groupSize && formatRange(groupSize, '人')}</Row>
        <Row label={ja.records}>{note.records.map((r) => ja.record(r.people, r.yearMonth)).join('、')}</Row>
        {marks('terrace', 'reservation')}
      </Section>
      <Section title={ja.welcome}>{marks('jersey', 'shoes', 'water', 'pump', 'tools', 'toilet', 'takeout')}</Section>
      {note.notes.length > 0 && (
        <section>
          <h2>{ja.other}</h2>
          {note.notes.map(({ label, text }, i) => (
            <p key={i}>{label && label !== ja.other ? `${label}：${text}` : text}</p>
          ))}
        </section>
      )}
      {note.strava.map((url) => (
        <a key={url} class="link" href={url} target="_blank" rel="noopener noreferrer">
          {ja.strava}
          <Icon name="external" />
        </a>
      ))}
      {note.checked && <p class="muted">{ja.checked(note.checked)}</p>}
    </>
  );
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section>
      <h2>{title}</h2>
      <dl>{children}</dl>
    </section>
  );
}

/** 書かれていない項目は「—」。×（できない）とは区別する */
function Row({ label, children }: { label: string; children?: ComponentChildren }) {
  return (
    <div class="row">
      <dt>{label}</dt>
      <dd>{children || <span class="muted" role="img" aria-label={ja.unknownLabel}>{ja.unknown}</span>}</dd>
    </div>
  );
}

function MarkRow({ note, field }: { note: Shop['note']; field: MarkField }) {
  const mark = markOf(note, field);
  return (
    <Row label={ja.marks[field][0]}>
      {mark && (
        <span class={`mark ${mark}`}>
          <Icon name={mark} />
          {markText(field, mark).word}
        </span>
      )}
    </Row>
  );
}
