import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Amounts } from './Amounts';

const show = (node: React.ReactNode) => renderToStaticMarkup(<Amounts>{node}</Amounts>).replace(/ class="[^"]*"/g, '');

it('makes only the country small, wherever it is in the text', () => {
  expect(show('US$33.55')).toBe('<span><span>US</span>$33.55</span>');
  expect(show('BTC A$')).toBe('<span>BTC <span>A</span>$</span>');
  expect(show('+US$1.00, or C$1.40')).toBe('<span>+<span>US</span>$1.00, or <span>C</span>$1.40</span>');
});

it('reads through a fragment, and leaves everything else alone', () => {
  expect(show(<>US$5 <b>US$6</b></>)).toBe('<span><span>US</span>$5 </span><b>US$6</b>');
  expect(show('$5.00 of BUS$')).toBe('$5.00 of BUS$');
});
