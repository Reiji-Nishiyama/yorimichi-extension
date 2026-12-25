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
      if (s.note) item.querySelector('.n').textContent = s.note; else item.querySelector('.n').remove();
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
show(${JSON.stringify(options).replaceAll('<', '\\u003c')});
</script>`;
}
