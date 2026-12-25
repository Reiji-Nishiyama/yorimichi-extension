import logo from '../../assets/yorimichi-logo.svg';
import { ja } from './i18n/ja';
import { viewOf, type LoadedList } from './state';
import { usePage } from './usePage';

export function App({ tabId }: { tabId?: number }) {
  const { state, collect } = usePage(tabId);
  const { page, progress, list } = state;
  const view = viewOf(state);
  const total = page?.total ?? list?.total;
  const listId = page?.listId;
  const reload = () => listId && collect(listId);

  return (
    <>
      <header class="header">
        <img src={logo} alt="ヨリミチ" height={32} />
        {listId && total !== undefined && <span class="list-name">{ja.header(page?.listName, total)}</span>}
      </header>
      <main class="main">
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
        {view === 'items' && list && <Items list={list} onRetry={reload} />}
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

function Items({ list, onRetry }: { list: LoadedList; onRetry: () => void }) {
  return (
    <>
      {!list.complete && (
        <div class="notice" role="alert">
          <p>{ja.partial(list.items.length, list.total)}</p>
          <button class="primary" onClick={onRetry}>{ja.retry}</button>
        </div>
      )}
      <p class="muted summary">{ja.summary(list.items.length, list.items.filter((i) => i.note).length)}</p>
      <ul class="cards">
        {list.items.map((item) => (
          <li class="card" key={item.index}>
            <h2>{item.name}</h2>
            {item.subtitle && <p class="muted">{item.subtitle}</p>}
            {item.note ? <p class="note">{item.note}</p> : <p class="muted">{ja.noNote}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
