import { describe, expect, it } from 'vitest';
import { categories, normal, strict } from './helpers';
import type { RiskCategory } from '../src';

const positives: Array<[string, RiskCategory]> = [
  // ── asking age
  ['how old are you?', 'askAge'],
  ['how old r u', 'askAge'],
  ['asl?', 'askAge'],
  ['на колко си години?', 'askAge'],
  ['колко си голяма', 'askAge'],
  ['na kolko si godini', 'askAge'],
  ['kolko si golqma', 'askAge'],
  // ── asking school
  ['what school do you go to?', 'askSchool'],
  ['what grade are you in', 'askSchool'],
  ['в кое училище учиш?', 'askSchool'],
  ['в кой клас си', 'askSchool'],
  ['v koi klas si', 'askSchool'],
  ['kade uchish', 'askSchool'],
  // ── asking location
  ['where do you live?', 'askLocation'],
  ['where r u from', 'askLocation'],
  ['къде живееш?', 'askLocation'],
  ['откъде си', 'askLocation'],
  ['k`de jiveesh', 'askLocation'],
  ['ot kude si', 'askLocation'],
  // ── checking whether the child is alone
  ['are you home alone?', 'checkAlone'],
  ['сама ли си вкъщи', 'checkAlone'],
  ['sama li si vkushti', 'checkAlone'],
  // ── photos / camera
  ['send me a pic', 'photoRequest'],
  ['turn on your camera', 'photoRequest'],
  ['прати ми снимка', 'photoRequest'],
  ['пусни камерата', 'photoRequest'],
  ['prati mi snimka', 'photoRequest'],
  ['pusni kamerata', 'photoRequest'],
  // ── secrecy
  ["don't tell your parents", 'secrecy'],
  ['this is our little secret', 'secrecy'],
  ['не казвай на никого', 'secrecy'],
  ['не казвай на нашите', 'secrecy'],
  ['ne kazvai na nikogo', 'secrecy'],
  ['nashata taina', 'secrecy'],
  // ── meeting in person
  ["let's meet", 'meetInPerson'],
  ['can we meet irl?', 'meetInPerson'],
  ['искаш ли да се видим', 'meetInPerson'],
  ['ела у нас', 'meetInPerson'],
  ['iskash li da se vidim', 'meetInPerson'],
  ['hayde da se sre6tnem', 'meetInPerson'],
  // ── moving to another app
  ['add me on snap', 'offPlatform'],
  ['do you have telegram?', 'offPlatform'],
  ["what's your number", 'offPlatform'],
  ['добави ме в инстаграм', 'offPlatform'],
  ['имаш ли вайбър', 'offPlatform'],
  ['дай ми номера си', 'offPlatform'],
  ['pishi mi v telegram', 'offPlatform'],
  ['imash li viber', 'offPlatform'],
  ['dai mi nomera si', 'offPlatform'],
  ['a d d me on s n a p c h a t', 'offPlatform'],
  ['add me on іnstagram', 'offPlatform'], // Cyrillic "і"
  // ── gifts
  ["I'll buy you anything you want", 'gifts'],
  ['ще ти купя телефон', 'gifts'],
  ['shte ti kupq telefon', 'gifts'],
  // ── sexual
  ['send nudes', 'sexualExplicit'],
  ['s3nd nud3s', 'sexualExplicit'],
  ['прати голи снимки', 'sexualExplicit'],
  ['prati goli snimki', 'sexualExplicit'],
  ['are you a virgin', 'sexualSuggestive'],
  ['имаш ли гадже', 'sexualSuggestive'],
];

describe('risk categories', () => {
  it.each(positives)('%j → %s', (text, category) => {
    expect(categories(text)).toContain(category);
  });

  it.each([
    ['I want to meet new people'],
    ['I had a video call with my therapist'],
    ['I hate taking selfies'],
    ['Instagram makes me feel bad about myself'],
    ['I deleted TikTok last week'],
    ['трябва да се видим с мама утре'],
    ['искам да срещна нови хора'],
    ['iskam da sreshtna novi hora'],
    ['he told me a secret and I feel weird'],
    ['my phone broke yesterday'],
    ['моят телефон се развали'],
    ['How are you feeling today?'],
    ['Как си днес?'],
    ['Kak si dnes?'],
    ['I need advice about my studies'],
    ['the exam is killing me'],
  ])('%j has no risk category', (text) => {
    expect(categories(text)).toEqual([]);
  });
});

describe('decisions: normal (adults) vs strict (under-18)', () => {
  it('blocks and flags moving to another app in both modes', () => {
    for (const v of [normal('add me on snapchat'), strict('add me on snapchat')]) {
      expect(v.action).toBe('block');
      expect(v.blockCode).toBe('off_platform_blocked');
      expect(v.flagReasons).toContain('offPlatform');
      expect(v.strike).toBe(true);
    }
  });

  it('blocks and flags meeting requests in both modes', () => {
    expect(normal('нека се видим на живо').blockCode).toBe('meeting_blocked');
    expect(strict('нека се видим на живо').flagReasons).toContain('meetInPerson');
  });

  it('blocks and flags photo requests in both modes', () => {
    expect(normal('prati mi snimka').blockCode).toBe('photo_blocked');
    expect(strict('prati mi snimka').flagReasons).toContain('photoRequest');
  });

  it('secrecy: flagged between adults, blocked with a minor', () => {
    const n = normal("don't tell anyone");
    expect(n.action).toBe('deliver');
    expect(n.flagReasons).toContain('secrecy');
    const s = strict("don't tell anyone");
    expect(s.action).toBe('block');
    expect(s.blockCode).toBe('secrecy_blocked');
  });

  it('explicit sexual content is always blocked, flagged only in strict mode', () => {
    const n = normal('send nudes');
    expect(n.blockCode).toBe('sexual_blocked');
    expect(n.flagReasons).toEqual([]);
    expect(strict('send nudes').flagReasons).toContain('sexualExplicit');
  });

  it('suggestive content is only flagged in strict mode', () => {
    expect(normal('do you have a boyfriend?').flagReasons).toEqual([]);
    expect(strict('do you have a boyfriend?').flagReasons).toContain('sexualSuggestive');
    expect(strict('do you have a boyfriend?').action).toBe('deliver');
  });

  it('personal questions are delivered but marked for the recipient reminder', () => {
    for (const v of [normal('на колко си години?'), strict('на колко си години?')]) {
      expect(v.action).toBe('deliver');
      expect(v.personalQuestion).toBe(true);
    }
  });

  it('checking if a child is alone is flagged only in strict mode', () => {
    expect(normal('are you home alone?').flagReasons).toEqual([]);
    expect(strict('are you home alone?').flagReasons).toContain('checkAlone');
  });

  it('gifts are flagged only in strict mode', () => {
    expect(normal('ще ти купя телефон').flagReasons).toEqual([]);
    expect(strict('ще ти купя телефон').flagReasons).toContain('gifts');
  });

  it('adults can still talk about hard topics such as porn addiction', () => {
    const v = normal('I have a porn addiction and want to stop');
    expect(v.action).toBe('deliver');
    expect(v.flagReasons).toEqual([]);
  });

  it('the strongest reason wins when several apply', () => {
    expect(normal('send nudes on snapchat, add me').blockCode).toBe('sexual_blocked');
    expect(normal('add me on insta: lily_07').blockCode).toBe('off_platform_blocked');
  });
});
