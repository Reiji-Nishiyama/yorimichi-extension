import logo from '../../assets/yorimichi-logo.svg';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { normalizeNote } from '../shared/messages';
import { formatNote } from '../shared/note/format';
import { parseNote } from '../shared/note/parse';
import { Detail } from './components/Detail';
import { Search } from './components/Search';
import { Write } from './components/Write';
import {
  findFormShop,
  findOpenShop,
  formFromNote,
  hasContent,
  isBlank,
  newForm,
  toDraft,
  type NoteForm,
  type OpenShop,
} from './form';
import { ja } from './i18n/ja';
import { toShop, type Filters, type Shop } from './shops';
import { sameShop, viewOf, type LoadedList, type PanelState } from './state';
import { useFilters } from './storage';
import { usePage } from './usePage';

type Tab = keyof typeof ja.tabs;

export function App({ tabId }: { tabId?: number }) {
  const { state, collect, open, write, closeDetail } = usePage(tabId);
  const [filters, setFilters] = useFilters();
  const [form, setForm] = useState<NoteForm>(() => newForm());
  const [replaced, setReplaced] = useState<NoteForm>();
  const [tab, setTab] = useState<Tab>('search');
  const { page, progress, list } = state;
  const view = viewOf(state);
  useLayoutEffect(() => window.scrollTo(0, 0), [tab]);
  const total = page?.total ?? list?.total;
  const listId = page?.listId;
  const reload = () => listId && collect(listId);

  const loadForm = (next: NoteForm) => {
    setReplaced(hasContent(toDraft(form)) && form !== untouched.current ? form : undefined);
    setForm(next);
  };
  const openShop = findOpenShop(page, list);
  const formShop = findFormShop(form, openShop, view === 'items' ? list : undefined);

  /** 手を加えていないフォーム。別のお店を開いたら、確かめずに読み込み直してよい */
  const untouched = useRef<NoteForm | undefined>(undefined);
  const formOf = ({ note, ...shop }: OpenShop): NoteForm => ({ ...formFromNote(parseNote(note), shop.name), shop });
  const setUntouched = (next: NoteForm) => {
    untouched.current = next;
    setForm(next);
  };

  // 「書く」では、開いているお店のメモを読み込んでおく。書きかけのものは置き換えない
  useEffect(() => {
    if (tab !== 'write' || !openShop || state.write?.status === 'writing') return;
    const same = form.shop && sameShop(form.shop, openShop, list);
    if (same && normalizeNote(openShop.note) === normalizeNote(form.baseNote)) return;
    if (form === untouched.current || isBlank(form)) {
      setUntouched(formOf(openShop));
    } else if (same && openShop.note === formatNote(toDraft(form))) {
      // コピーした文面を、利用者がメモ欄に貼り付けた
      setUntouched({ ...form, baseNote: openShop.note });
    }
  }, [tab, openShop?.listId, openShop?.index, openShop?.name, openShop?.note]);

  // 入力した（元に戻した）メモを、次に入力するときに比べるもとにする
  const written = state.write;
  useEffect(() => {
    if (!written || (written.status !== 'written' && written.status !== 'restored')) return;
    if (!sameShop(form.shop ?? formShop, written.target, list)) return;
    const next = { ...form, shop: written.target, baseNote: normalizeNote(written.text) };
    if (formatNote(toDraft(form)) === written.text) setUntouched(next);
    else setForm(next);
  }, [written]);

  const loadShop = (shop: OpenShop) => {
    const next = formOf(shop);
    loadForm(next);
    untouched.current = next;
  };

  const rewrite = (shop: Shop) => {
    const chosen = { listId: list!.listId, index: shop.index, name: shop.name };
    // 開いているお店と同じなら、読み込んだときのものより新しい、いまのメモを使う
    const next = formOf(openShop && sameShop(chosen, openShop, list) ? openShop : { ...chosen, note: shop.note.raw });
    // 一覧とURLで店名の表記が違うお店を、別のお店と誤らないようにする
    if (!openShop && state.selected?.status === 'opened' && page?.placeName) next.shopName = page.placeName;
    loadForm(next);
    untouched.current = next;
    setTab('write');
  };

  return (
    <>
      <header class="header">
        <img src={logo} alt="ヨリミチ" height={32} />
        {listId && total !== undefined && <span class="list-name">{ja.header(page?.listName, total)}</span>}
      </header>
      <nav class="tabs">
        {(['search', 'write'] as const).map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            {ja.tabs[t]}
          </button>
        ))}
      </nav>
      <main class="main">
        {tab === 'write' ? (
          <Write
            form={form}
            onForm={(next) => {
              setReplaced(undefined);
              setForm(next);
            }}
            openName={openShop?.name ?? page?.placeName}
            openShop={openShop}
            isOther={!!form.shop && !!openShop && !sameShop(form.shop, openShop, list)}
            target={formShop}
            onLoadShop={loadShop}
            write={state.write}
            onWrite={write}
            replaced={replaced}
            onLoad={loadForm}
            onUndo={() => {
              setForm(replaced!);
              setReplaced(undefined);
            }}
          />
        ) : (
          <>
            {view === 'disconnected' && <Guide text={ja.disconnected} hint={ja.disconnectedHint} />}
            {view === 'not-list' && <Guide text={ja.notList} hint={ja.notListHint} />}
            {view === 'other-list' && (
              <div class="guide">
                <p>{ja.otherList}</p>
                <button class="primary" onClick={reload}>{ja.readThisList}</button>
              </div>
            )}
            {view === 'loading' && (
              <div class="guide" role="status">
                <p>{progress ? ja.loading(progress.loaded, progress.total) : ja.waiting}</p>
                <progress value={progress?.loaded} max={progress ? Math.max(progress.total, 1) : undefined} />
              </div>
            )}
            {view === 'error' && (
              <div class="guide" role="alert">
                <p>{ja.error}</p>
                <button class="primary" onClick={reload}>{ja.retry}</button>
              </div>
            )}
            {view === 'items' && list && (
              <Loaded
                list={list}
                selected={state.selected}
                filters={filters}
                onFilters={setFilters}
                onOpen={(shop) => open(shop.index, shop.name)}
                onBack={closeDetail}
                onRewrite={rewrite}
                onRetry={reload}
                canReload={page?.kind === 'list'}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}

function Guide({ text, hint }: { text: string; hint: string }) {
  return (
    <div class="guide">
      <p>{text}</p>
      <p class="muted">{hint}</p>
    </div>
  );
}

interface LoadedProps {
  list: LoadedList;
  selected: PanelState['selected'];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onOpen: (shop: Shop) => void;
  onBack: () => void;
  onRewrite: (shop: Shop) => void;
  onRetry: () => void;
  /** お店を開いている間は一覧が画面にないことがあるので、読み直せない */
  canReload: boolean;
}

function Loaded(props: LoadedProps) {
  const { list, selected, filters, onFilters, onOpen, onBack, onRewrite, onRetry, canReload } = props;
  const shops = useMemo(() => list.items.map(toShop), [list]);
  const shop = selected && shops[selected.index];

  // 詳細から戻ったら、一覧の見ていた位置に戻す
  const listTop = useRef(0);
  const showingDetail = shop !== undefined;
  useLayoutEffect(() => {
    window.scrollTo(0, showingDetail ? 0 : listTop.current);
  }, [showingDetail]);

  if (shop) {
    return (
      <Detail
        shop={shop}
        status={selected.status}
        onBack={onBack}
        onOpen={() => onOpen(shop)}
        onRewrite={() => onRewrite(shop)}
      />
    );
  }
  return (
    <>
      {!list.complete && (
        <div class="notice" role="alert">
          <p>{ja.partial(list.items.length, list.total)}</p>
          <button class="primary" onClick={onRetry}>{ja.retry}</button>
        </div>
      )}
      {list.complete && canReload && (
        <button class="link reload" onClick={onRetry}>{ja.reload}</button>
      )}
      <Search
        shops={shops}
        filters={filters}
        onFilters={onFilters}
        onOpen={(s) => {
          listTop.current = window.scrollY;
          onOpen(s);
        }}
      />
    </>
  );
}
