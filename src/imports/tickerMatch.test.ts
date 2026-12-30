import { describe, expect, it } from 'vitest';
import { companyName } from '../domain';
import { matchTickers } from './tickerMatch';

describe('companyName', () => {
  it.each([
    ['Demo Company One (24 Hours)', 'Demo Company One'],
    ['Demo Technology Inc.', 'Demo Technology'],
    ['Demo Mining Co Ltd ADR', 'Demo Mining'],
    ['Demo Motors Inc - B', 'Demo Motors'],
    ['Demo Motors Corp (Class A)', 'Demo Motors'],
    ['Inc', 'Inc'],
  ])('tidies %s to %s', (name, term) => {
    expect(companyName(name)).toBe(term);
  });
});

describe('matchTickers', () => {
  const common = (symbol: string, name: string) => ({ symbol, name, type: 'Common Stock' });
  const symbols = (name: string, results: Parameters<typeof matchTickers>[1]) => matchTickers(name, results).map(({ symbol }) => symbol);

  it('takes the one that shares its words, whatever its endings', () => {
    expect(symbols('Demo Technology Inc (24 Hours)', [common('DEMX', 'Demo Foods Corp'), common('DEMT', 'Demo Technology Corp')])).toEqual(['DEMT']);
  });
  it('knows a word the price service shortens', () => {
    expect(symbols('Demo Technologies International', [common('DEMT', 'Demo Tech Intl Inc'), common('DEMI', 'Demo Technologies Inter')])).toEqual(['DEMT', 'DEMI']);
  });
  it('gives nothing rather than something poor', () => {
    expect(symbols('Demo One', [common('DEMB', 'Demo Two'), common('ZZZ', 'Another Business')])).toEqual([]);
    expect(symbols('Demo One', [])).toEqual([]);
  });
  it('puts ordinary shares before warrants and preferred shares', () => {
    const results = [{ symbol: 'DEMAW', name: 'Demo One Inc', type: 'Warrant' }, { symbol: 'DEMA.PR', name: 'Demo One Inc', type: 'Preferred Stock' }, common('DEMA', 'Demo One Inc')];
    expect(symbols('Demo One', results)).toEqual(['DEMA']);
  });
  it('leaves out listings outside the US, but not a class of share', () => {
    expect(symbols('Demo One', [common('DEMA.TO', 'Demo One Inc'), common('DEMA', 'Demo One Inc')])).toEqual(['DEMA']);
    expect(symbols('Demo One Inc - B', [common('DEM.A', 'Demo One Inc-Cl A'), common('DEM.B', 'Demo One Inc-Cl B')])).toEqual(['DEM.B', 'DEM.A']);
  });
  it('offers up to three, best first, when several fit', () => {
    const results = ['DEMD', 'DEMC', 'DEMB', 'DEMA'].map((symbol) => common(symbol, symbol === 'DEMA' ? 'Demo One' : 'Demo One Fund'));
    expect(symbols('Demo One', results)).toEqual(['DEMA', 'DEMD', 'DEMC']);
  });
  it('works where the kind isn’t given', () => {
    expect(symbols('Demo One', [{ symbol: 'DEMA', name: 'Demo One' }])).toEqual(['DEMA']);
  });
});
