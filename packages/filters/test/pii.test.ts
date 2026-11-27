import { describe, expect, it } from 'vitest';
import { hasPii, normal, piiTypes } from './helpers';

/* ════════════════════════════════════════════════════════════════ phone */
describe('phone numbers', () => {
  describe.each([
    // ── digits, spacing tricks
    ['0888123456'],
    ['088 812 3456'],
    ['+359 888 123 456'],
    ['+359 (888) 12-34-56'],
    ['0 8 8 8 1 2 3 4 5 6'],
    ['0888.12.34.56'],
    ['call me 0888/123/456'],
    ['o888l23456'],
    // ── Bulgarian words (Cyrillic)
    ['нула осем осем осем едно две три четири пет шест'],
    ['нула осемдесет и осем едно две три четири пет'],
    ['номерът ми е 08 осем осем 12 34 56'],
    ['нулa осем осем осем едно две три четири пет шест'], // Latin "a" hidden in "нула"
    // ── Bulgarian in Latin letters
    ['nula osem osem osem edno dve tri 4etiri pet 6est'],
    ['nula osemdeset i osem edno dve tri chetiri'],
    ['moqt nomer e 0 osem 8 sedem 1 2 3 4 5'],
    // ── English words
    ['zero eight eight eight one two three four five six'],
    ['oh eight double eight one two three four five'],
    ['zero eight eight 123 four five six'],
  ])('blocks %j', (text) => {
    it('as phone', () => expect(piiTypes(text)).toContain('phone'));
  });

  describe.each([
    ['I have 2 cats and 3 dogs'],
    ['имам две котки и три кучета'],
    ['imam dve kotki i tri kucheta'],
    ['в периода 2019-2023 учих в чужбина'],
    ['изпитът е на 27.11.2026 в 10:30'],
    ['the exam is on 2026-11-27 at 9:15'],
    ['I scored 95 out of 100'],
    ['платих 1 500 000 лв за апартамента'],
    ['it cost $1,250,000'],
    ['one two three, testing'],
    ['edno dve tri chetiri'],
    ['2019 2020 2021 бяха тежки години'],
    ['I am 17 and in 11th grade'],
    ['ще пиша след 5 минути'],
  ])('allows %j', (text) => {
    it('no phone', () => expect(piiTypes(text)).not.toContain('phone'));
  });
});

/* ════════════════════════════════════════════════════════════════ e-mail */
describe('e-mail addresses', () => {
  describe.each([
    ['ivan.petrov@abv.bg'],
    ['IVAN@GMAIL.COM'],
    ['ivan @ gmail . com'],
    ['ivan at gmail dot com'],
    ['ivan (at) gmail (dot) com'],
    ['ivan [at] abv [dot] bg'],
    ['ivan at abv.bg'],
    ['ivan at gmail'],
    ['ivan@gmail'],
    ['иван маймунка абв точка бг'],
    ['пиши ми на ivan маймунка gmail точка com'],
    ['ivan maymunka abv tochka bg'],
    ['ivan kliomba gmail tochka com'],
    ['i v a n @ a b v . b g'],
  ])('blocks %j', (text) => {
    it('as e-mail', () => expect(piiTypes(text)).toContain('email'));
  });

  describe.each([
    ['look at me'],
    ["I'm at home now"],
    ['they met at school. Then we went home'],
    ['имам 5 точки на теста'],
    ['точка по физика'],
    ['видях маймунка в зоопарка'],
    ['I was at work all day'],
    ['tochka po fizika'],
  ])('allows %j', (text) => {
    it('no e-mail', () => expect(piiTypes(text)).not.toContain('email'));
  });
});

/* ════════════════════════════════════════════════════════════════ links */
describe('links', () => {
  describe.each([
    ['https://example.com/page'],
    ['www.example.org'],
    ['check out mysite.com'],
    ['sait.bg/blog'],
    ['example dot com'],
    ['example . com'],
    ['example [.] net'],
    ['primer tochka com'],
    ['пример точка ком'],
    ['пример точка бг'],
    ['t.me/someone'],
    ['bit.ly/abc123'],
    ['discord.gg/abcd'],
  ])('blocks %j', (text) => {
    it('as link', () => expect(piiTypes(text)).toContain('url'));
  });

  describe.each([
    ['e.g. this one'],
    ['I love Node.js and React'],
    ['I am tired.So tired'],
    ['that was the end. me too'],
    ['ok.me too'],
    ['3.5 out of 5'],
    ['т.е. не знам'],
    ['I said no. Come on'],
  ])('allows %j', (text) => {
    it('no link', () => expect(piiTypes(text)).not.toContain('url'));
  });
});

/* ════════════════════════════════════════════════════════════ social handles */
describe('social handles', () => {
  describe.each([
    ['@quietfox'],
    ['find me @lily.rose_07'],
    ['insta: lily_07'],
    ['my snap is fox.123'],
    ['telegram -> @quiet_owl'],
    ['инстаграмът ми е maria_99'],
    ['инста: мария_07'],
    ['insta mi e maria.p01'],
  ])('blocks %j', (text) => {
    it('as handle', () => expect(piiTypes(text)).toContain('social'));
  });

  describe.each([
    ['Instagram makes me anxious'],
    ['I saw it on TikTok yesterday'],
    ['my instagram is private'],
    ['видях го в тикток'],
    ['vidyah go v tiktok'],
    ['I hate email'],
  ])('allows %j', (text) => {
    it('no handle', () => expect(piiTypes(text)).not.toContain('social'));
  });
});

/* ════════════════════════════════════════════════════════════════ addresses */
describe('street addresses', () => {
  describe.each([
    ['ул. Витоша 15'],
    ['живея на бул. България 102'],
    ['улица Шипка №3'],
    ['бл. 512 вх. Б ап. 12'],
    ['вх. Б, ап. 12'],
    ['ul. Vitosha 15'],
    ['zhiveya na bul. Bulgaria 102'],
    ['bl 512 vh B'],
    ['221B Baker Street'],
    ['I live at 12 Oak Road'],
    ['12 Main St. near the park'],
    ['apt 5, floor 3'],
  ])('blocks %j', (text) => {
    it('as address', () => expect(piiTypes(text)).toContain('address'));
  });

  describe.each([
    ['I ran 5 miles down the road'],
    ['блокирах го навсякъде'],
    ['на 3-ти етаж съм в библиотеката'],
    ['обичам улицата си'],
    ['we walked 3 blocks to the main street'],
    ['ulitsata e mnogo shumna'],
    ['I live in a small flat'],
  ])('allows %j', (text) => {
    it('no address', () => expect(piiTypes(text)).not.toContain('address'));
  });
});

/* ════════════════════════════════════════════════════════════ decision */
describe('sender feedback', () => {
  it('blocks personal info with pii_blocked and counts a strike', () => {
    const v = normal('пиши ми на 0888 123 456');
    expect(v.action).toBe('block');
    expect(v.blockCode).toBe('pii_blocked');
    expect(v.strike).toBe(true);
  });

  it('delivers an ordinary message', () => {
    const v = normal('Днес ми беше много тежко в училище и не знам какво да правя.');
    expect(v.action).toBe('deliver');
    expect(v.strike).toBe(false);
    expect(hasPii('Днес ми беше много тежко в училище и не знам какво да правя.')).toBe(false);
  });
});
