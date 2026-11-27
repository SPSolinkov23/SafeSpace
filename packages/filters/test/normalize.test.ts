import { describe, expect, it } from 'vitest';
import { buildViews, compilePhrase, transliterate } from '../src';

describe('normalisation', () => {
  it('transliterates Bulgarian Cyrillic', () => {
    expect(transliterate('къде живееш')).toBe('kade zhiveesh');
    expect(transliterate('щастие')).toBe('shtastie');
  });

  it('builds a Cyrillic view that fixes hidden Latin look-alikes', () => {
    // "кaжи" with a Latin "a"
    expect(buildViews('кaжи').keyword.bg).toContain('кажи');
  });

  it('normalises shlyokavitsa digits and letters in the Bulgarian-Latin view', () => {
    const v = buildViews('4estito, 6te ti pi6a, moqt').keyword.bgLatn[0];
    expect(v).toBe('chestito shte ti pisha moyat');
  });

  it('undoes leetspeak and Cyrillic look-alikes in the English view', () => {
    expect(buildViews('s3nd nud3s').keyword.en[0]).toBe('send nudes');
    expect(buildViews('іnstagram').keyword.en[0]).toBe('instagram');
  });

  it('joins spaced-out letters and dotted words', () => {
    expect(buildViews('s n a p c h a t').keyword.en[0]).toBe('snapchat');
    expect(buildViews('in.sta.gram').keyword.en).toContain('instagram');
  });

  it('folds fullwidth and invisible characters', () => {
    expect(buildViews('ｉｎｓｔａ').keyword.en[0]).toBe('insta');
    expect(buildViews('in​sta').keyword.en[0]).toBe('insta');
  });

  it('expands canonical Bulgarian-Latin spellings', () => {
    const re = new RegExp(compilePhrase('kăde zhiveesh', 'bgLatn'), 'u');
    for (const variant of ['kade zhiveesh', 'kude jiveesh', 'kyde ziveesh', 'kide zhiveesh']) {
      expect(re.test(variant)).toBe(true);
    }
    expect(re.test('kade zhivee')).toBe(false);
  });

  it('only matches whole words', () => {
    const re = new RegExp(compilePhrase('sex', 'en'), 'u');
    expect(re.test('essex')).toBe(false);
    expect(re.test('sex ed')).toBe(true);
  });
});
