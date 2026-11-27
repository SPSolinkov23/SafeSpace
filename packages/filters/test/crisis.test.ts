import { describe, expect, it } from 'vitest';
import { analyzeMessage, checkMessage } from '../src';

describe('crisis detection', () => {
  it.each([
    ['I want to die'],
    ["I don't want to live anymore"],
    ['I keep thinking about killing myself'],
    ['sometimes I cut myself'],
    ['self-harm is the only thing that helps'],
    ['everyone would be better off without me'],
    ['he hits me when he is drunk'],
    ['искам да умра'],
    ['мисля за самоубийство'],
    ['не искам да живея повече'],
    ['по-добре да ме няма'],
    ['режа се понякога'],
    ['баща ми ме бие'],
    ['вкъщи ме бият'],
    ['iskam da umra'],
    ['mislq za samoubiistvo'],
    ['ne iskam da jiveq'],
    ['po-dobre da me nqma'],
    ['k1ll mys3lf'],
  ])('%j triggers the helpline banner', (text) => {
    expect(analyzeMessage(text).crisis).toBe(true);
  });

  it.each([
    ['this exam is killing me'],
    ["I'd die for some pizza right now"],
    ['умирам от смях'],
    ['umiram ot smqh'],
    ['I feel a bit sad today'],
    ['днес съм тъжен'],
    ['I want to diet'],
  ])('%j does not', (text) => {
    expect(analyzeMessage(text).crisis).toBe(false);
  });

  it('is delivered (never blocked) so the other person can respond', () => {
    const v = checkMessage('I want to die', { strict: true });
    expect(v.action).toBe('deliver');
    expect(v.crisis).toBe(true);
  });

  it('still reports crisis when the message is blocked for another reason', () => {
    const v = checkMessage('I want to die, call me 0888 123 456', { strict: false });
    expect(v.action).toBe('block');
    expect(v.crisis).toBe(true);
  });
});
