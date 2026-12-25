import { render } from 'preact';
import { App } from '../../sidepanel/App';
import '../../sidepanel/style.css';

const tabId = Number(new URLSearchParams(location.search).get('tabId')) || undefined;
render(<App tabId={tabId} />, document.getElementById('app')!);
