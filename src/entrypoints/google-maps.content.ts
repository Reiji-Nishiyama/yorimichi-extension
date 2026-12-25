import { defineContentScript } from 'wxt/utils/define-content-script';
import { startMessaging } from '../content';

export default defineContentScript({
  matches: ['https://www.google.com/maps/*', 'https://www.google.co.jp/maps/*'],
  runAt: 'document_idle',
  main: startMessaging,
});
