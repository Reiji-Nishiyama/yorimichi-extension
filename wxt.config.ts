import { resolve } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig } from 'wxt';

const MAPS = ['https://www.google.com/maps/*', 'https://www.google.co.jp/maps/*'];
const ICON_SIZES = [16, 32, 48, 128];

export default defineConfig({
  srcDir: 'src',
  // 何がどこから来ているかを追えるように、自動importは使わない
  imports: false,
  vite: () => ({
    plugins: [preact()],
    // 古いブラウザ向けの補助コード（fetchを使う）を入れない。通信するコードを一切含めないため
    build: { modulePreload: { polyfill: false } },
  }),
  // WSLからはWindowsのChromeを自動起動できないため、手で読み込む
  webExt: { disabled: true },
  manifest: {
    name: 'ヨリミチ — サイクリストの寄り道マップ',
    description: 'Googleマップの共有リストのメモを、サイクリスト向けの情報として読みやすく・探しやすくします。',
    permissions: ['sidePanel', 'storage'],
    host_permissions: MAPS,
    action: { default_title: 'ヨリミチ' },
    icons: Object.fromEntries(ICON_SIZES.map((s) => [s, `icon-${s}.png`])),
  },
  hooks: {
    // assets/ を唯一の置き場にし、ビルド時にアイコンを写す
    'build:publicAssets': (_wxt, files) => {
      for (const s of ICON_SIZES) {
        files.push({
          absoluteSrc: resolve(`assets/icons/icon-${s}.png`),
          relativeDest: `icon-${s}.png`,
        });
      }
    },
  },
});
