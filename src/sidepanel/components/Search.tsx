import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { ja, markText } from '../i18n/ja';
import {
  badgesOf,
  filterShops,
  FLAGS,
  isFiltering,
  NO_FILTERS,
  PEOPLE_CHOICES,
  type Badge,
  type Filters,
  type Flag,
  type Shop,
} from '../shops';
import { Icon } from './Icon';

interface Props {
  shops: Shop[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onOpen: (shop: Shop) => void;
}

export function Search({ shops, filters, onFilters, onOpen }: Props) {
  const { matched, noInfo } = useMemo(() => filterShops(shops, filters), [shops, filters]);
  const filtering = isFiltering(filters);
  return (
    <>
      <FilterForm filters={filters} onFilters={onFilters} />
      <div class="result-head">
        <p role="status">{filtering ? ja.matched(matched.length) : ja.all(matched.length)}</p>
        {filtering && (
          <button class="link" onClick={() => onFilters({ ...NO_FILTERS, showNoInfo: filters.showNoInfo })}>
            {ja.clear}
          </button>
        )}
      </div>
      {filtering && matched.length === 0 && <p class="muted">{ja.noMatch}</p>}
      <Cards shops={matched} onOpen={onOpen} />
      {noInfo.length > 0 && (
        <section class="no-info">
          <h2>{ja.noInfoHeading(noInfo.length)}</h2>
          <Cards shops={noInfo} onOpen={onOpen} />
        </section>
      )}
    </>
  );
}

function FilterForm({ filters, onFilters }: Pick<Props, 'filters' | 'onFilters'>) {
  const set = (change: Partial<Filters>) => onFilters({ ...filters, ...change });
  const toggle = (flag: Flag) =>
    set({
      flags: filters.flags.includes(flag) ? filters.flags.filter((f) => f !== flag) : [...filters.flags, flag],
    });

  return (
    <form class="filters" onSubmit={(e) => e.preventDefault()}>
      <input
        type="search"
        placeholder={ja.keyword}
        aria-label={ja.keyword}
        value={filters.keyword}
        onInput={(e) => set({ keyword: e.currentTarget.value })}
      />
      <ChipGroup label={ja.people}>
        <Chip on={filters.minPeople === undefined} onClick={() => set({ minPeople: undefined })}>
          {ja.peopleAny}
        </Chip>
        {PEOPLE_CHOICES.map((n) => (
          <Chip key={n} on={filters.minPeople === n} onClick={() => set({ minPeople: n })}>
            {ja.peopleAtLeast(n)}
          </Chip>
        ))}
      </ChipGroup>
      {(['parking', 'welcome'] as const).map((group) => (
        <ChipGroup key={group} label={ja[group]}>
          {FLAGS[group].map((flag) => (
            <Chip key={flag} on={filters.flags.includes(flag)} onClick={() => toggle(flag)}>
              {ja.flags[flag]}
            </Chip>
          ))}
        </ChipGroup>
      ))}
      <label class="check">
        <input
          type="checkbox"
          checked={filters.showNoInfo}
          onChange={(e) => set({ showNoInfo: e.currentTarget.checked })}
        />
        {ja.showNoInfo}
      </label>
    </form>
  );
}

function ChipGroup({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <div class="chip-group" role="group" aria-label={label}>
      <span class="chip-label">{label}</span>
      <div class="chips">{children}</div>
    </div>
  );
}

function Chip(props: { on: boolean; onClick: () => void; children: ComponentChildren }) {
  return (
    <button type="button" class="chip" aria-pressed={props.on} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

function Cards({ shops, onOpen }: Pick<Props, 'shops' | 'onOpen'>) {
  return (
    <ul class="cards">
      {shops.map((shop) => (
        <li key={shop.index}>
          <button class="card" onClick={() => onOpen(shop)}>
            <span class="card-name">{shop.name}</span>
            {shop.hasInfo ? <CardInfo shop={shop} /> : <CardNoInfo raw={shop.note.raw} />}
          </button>
        </li>
      ))}
    </ul>
  );
}

function CardInfo({ shop }: { shop: Shop }) {
  const { notes, checked } = shop.note;
  const badges = badgesOf(shop);
  return (
    <>
      {badges.length > 0 && (
        <span class="badges">
          {badges.map((badge, i) => (
            <BadgeView key={i} badge={badge} />
          ))}
        </span>
      )}
      {(notes[0] || checked) && (
        <span class="card-foot">
          <span class="ellipsis">{notes[0]?.text}</span>
          {checked && <span class="muted">{ja.checked(checked)}</span>}
        </span>
      )}
    </>
  );
}

function CardNoInfo({ raw }: { raw: string }) {
  if (!raw) return <span class="muted">{ja.noInfo}</span>;
  return (
    <>
      <span class="muted">{ja.noInfoWithMemo}</span>
      <span class="card-memo">{raw}</span>
    </>
  );
}

function BadgeView({ badge }: { badge: Badge }) {
  if (badge.kind === 'people') return <span class="badge">{badge.people}</span>;
  if (badge.kind === 'rack') return <span class="badge">{ja.rack[badge.rack]}</span>;
  const { label, word } = markText(badge.field, badge.mark);
  return (
    <span class={`badge ${badge.mark}`} title={`${label}：${word}`}>
      <Icon name={badge.mark} />
      {/* ○以外は、言葉も出して取り違えを防ぐ。「一部の席から」のように項目名を含む言葉はそれだけ出す */}
      {!word.includes(label) && label}
      {badge.mark === 'good' ? <span class="sr-only">{word}</span> : ` ${word}`}
    </span>
  );
}
