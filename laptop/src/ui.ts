import { styleText } from 'node:util';

type Style = Parameters<typeof styleText>[0];
const paint = (style: Style) => (text: string) => styleText(style, text);

export const bold = paint('bold');
export const dim = paint('dim');
export const green = paint('green');
export const yellow = paint('yellow');
export const red = paint('red');
export const cyan = paint('cyan');

export const say = (text = '') => console.log(text ? `  ${text}` : '');

/** Removes terminal colour codes, for text shown in the browser. */
export const plain = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');
