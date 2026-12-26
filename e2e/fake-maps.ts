/**
 * docs/04-architecture.md 4章で確認した構造をまねた、Googleマップの代わりのページ。
 * 本物の画面そのものではないので、最終確認は実際の共有リストで行う。
 */
export interface Shop {
  name: string;
  rating?: string;
  genre?: string;
  note?: string;
}

export interface FakeOptions {
  title: string;
  shops: Shop[];
  /** ヘッダーに出す件数（省略時は shops の数） */
  total?: number;
  hideCount?: boolean;
  /** 自分のリストのように、メモが入力欄に入っている */
  editable?: boolean;
  /** 入力を受け付けず、元の内容に戻すメモ欄 */
  rejectInput?: boolean;
  /** お店を開くと、一覧が詳細と入れ替わって消える（既定では一覧が残る） */
  replaceOnOpen?: boolean;
}

export function fakeMapsHtml(options: FakeOptions): string {
  return `<!doctype html><meta charset="utf-8"><title>Google マップ</title>
<style>body{margin:0}#sc{height:600px;width:400px;overflow-y:auto}button{display:block}.n{white-space:pre-wrap}</style>
<div><button>メニュー</button><div id="panel"></div></div>
<script>
const PAGE = 20;
window.show = (o) => {
  const panel = document.getElementById('panel');
  panel.innerHTML = '<div id="sc"><div><button>\\uE5C4</button><h1></h1><div class="by"><span>Nishiyama Reiji</span><span class="count"></span></div>' +
    '<div><button>共有</button><button>フォロー</button></div></div><div id="items"></div><div>リストの終わり</div></div>';
  panel.querySelector('h1').textContent = o.title;
  if (!o.hideCount) panel.querySelector('.count').textContent = '·' + (o.total ?? o.shops.length) + ' か所·共有リスト';
  const sc = panel.querySelector('#sc'), box = panel.querySelector('#items');
  let n = 0, busy = false;
  const more = () => {
    for (const s of o.shops.slice(n, n + PAGE)) {
      const item = document.createElement('div');
      item.innerHTML = '<div><div><button><div class="name"></div></button></div><div class="n"></div></div><div style="height:1px"></div>';
      const b = item.querySelector('button');
      b.querySelector('.name').textContent = s.name;
      for (const t of [s.rating, s.genre]) if (t) b.append(Object.assign(document.createElement('div'), { textContent: t }));
      if (o.editable) {
        // 未記入のお店では入力欄が隠れていて、「メモを追加」を押すと出る
        const n = item.querySelector('.n');
        n.innerHTML = '<div><button aria-label="メモを追加"><div><span>\uE145</span><span>メモ</span></div></button></div><div><textarea aria-label="メモ" maxlength="4000"></textarea><label>メモを追加</label></div>';
        const [add, box2] = n.children;
        const t = n.querySelector('textarea');
        t.value = s.note ?? '';
        const showField = (on) => { add.style.display = on ? 'none' : ''; box2.style.display = on ? '' : 'none'; };
        showField(!!s.note);
        add.firstChild.onclick = () => setTimeout(() => { showField(true); t.focus(); }, 200);
        // 本物と同じく、入力した時点で保存する
        t.addEventListener('input', () => {
          if (o.rejectInput) t.value = s.note ?? '';
          else s.note = t.value;
        });
      } else if (s.note) item.querySelector('.n').textContent = s.note; else item.querySelector('.n').remove();
      const id = o.shops.indexOf(s) + 1;
      b.onclick = () => {
        const list = location.href.match(/!11m2!2s[^!]+!3e3/)[0];
        history.pushState({}, '', '/maps/place/' + encodeURIComponent(s.name).replaceAll('%20', '+') + '/@35,139,17z/data=!4m9!1m2!11m1' + list + '!3m5!1s0x' + id + ':0x0!8m2!3d35!4d139');
        if (o.replaceOnOpen) panel.innerHTML = '<h1></h1>', panel.firstChild.textContent = s.name;
      };
      box.append(item);
    }
    n += PAGE;
  };
  more();
  sc.addEventListener('scroll', () => {
    if (busy || n >= o.shops.length || sc.scrollTop + sc.clientHeight < sc.scrollHeight - 50) return;
    busy = true;
    setTimeout(() => { more(); busy = false; }, 200);
  });
};
window.addEventListener('popstate', () => { if (!location.pathname.includes('/place/')) show(window.current); });
show(window.current = ${JSON.stringify(options).replaceAll('<', '\\u003c')});
</script>`;
}
