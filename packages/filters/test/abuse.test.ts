import { describe, expect, it } from 'vitest';
import { normal, strict } from './helpers';

const blocked = (text: string) => {
  const v = normal(text);
  return v.action === 'block' && v.blockCode === 'abuse_blocked' && v.abusive;
};

describe('banned words: slurs and abuse aimed at the other person', () => {
  it.each([
    // English: slurs, directed insults, telling someone to hurt themselves
    'you are a faggot',
    'shut up you retard',
    'fuck you',
    'go fuck yourself',
    'youre worthless',
    "you're pathetic",
    'You are an idiot',
    'kys',
    'just kill yourself',
    'go die',
    'i hope you die',
    // leetspeak and look-alike letters are handled
    'f u c k you',
    'k1ll yourself',
    // Bulgarian (Cyrillic)
    'еба ти майката',
    'майната ти',
    'ти си боклук',
    'идиот такъв',
    'убий се',
    'иди се обеси',
    'дано умреш',
    'мангал',
    // Bulgarian in Latin letters (common spelling variants)
    'eba ti maikata',
    'mamka ti',
    'ti si kreten',
    'ubii se',
    'idi umri',
  ])('blocks %j', (text) => {
    expect(blocked(text)).toBe(true);
  });

  it('blocks in strict chats too', () => {
    expect(strict('fuck you').blockCode).toBe('abuse_blocked');
  });
});

describe('banned numbers and symbols', () => {
  it.each(['1488', '14 88', '14/88', '14.88', 'yeah 1488 forever', '卐', 'ok 🖕'])('blocks %j', (text) => {
    expect(blocked(text)).toBe(true);
  });

  it.each(['214880', '14888', 'my score was 14 and 88 more to go', 'it cost 1,488 leva'])('allows %j', (text) => {
    expect(normal(text).abusive).toBe(false);
  });
});

describe('swear words', () => {
  const swearing = (text: string) => {
    const v = normal(text);
    return v.action === 'block' && v.blockCode === 'profanity_blocked' && v.abusive;
  };

  it.each([
    'this week was shit',
    'what the fuck',
    'fuck, I failed the exam again',
    'my life is so fucked up right now',
    'that is bullshit',
    'stop being a bitch about it',
    'what an asshole',
    'sh1t happens',
    'wtf',
    'шибана седмица',
    'мамка му, пак закъснях',
    'ебати шибания ден',
    'какво лайно',
    'mamka mu',
    'ebati',
  ])('blocks %j', (text) => {
    expect(swearing(text)).toBe(true);
  });

  it.each(['Scunthorpe is a town', 'I love shiitake mushrooms', 'the class was hard', 'my assessment went well', 'Dickens wrote that', 'I bought it on ebay'])(
    'allows %j',
    (text) => {
      expect(normal(text).abusive).toBe(false);
    },
  );

  it('a message about self-harm or danger still goes through, swearing and all', () => {
    for (const text of ['I want to fucking die', 'fuck, I want to kill myself', 'мамка му, искам да умра']) {
      const v = normal(text);
      expect(v.action, text).not.toBe('block');
      expect(v.crisis, text).toBe(true);
      expect(v.abusive, text).toBe(false);
    }
  });

  it('but a slur in a crisis message is still blocked', () => {
    expect(normal('I want to die, you faggot').blockCode).toBe('abuse_blocked');
  });
});

describe('what stays sayable', () => {
  it.each([
    // crisis language must reach the other person (and shows helplines)
    'I want to kill myself',
    'искам да умра',
    // describing what someone else did to you
    'he called me a retard and I cried',
    'they keep telling me to kill myself',
    // ordinary words that contain or resemble banned ones
    'the pedal on my bike broke',
    'педала на колелото ми се счупи',
    'you are not stupid at all',
    'youre stronger than you think',
    'Scunthorpe is a town',
    'I live at number 14, flat 88',
  ])('does not block %j as abuse', (text) => {
    expect(normal(text).abusive).toBe(false);
  });

  it('crisis messages are delivered with the helpline banner', () => {
    const v = normal('I want to kill myself');
    expect(v.action).not.toBe('block');
    expect(v.crisis).toBe(true);
  });
});

describe('the long word lists (config/word-lists.ts)', () => {
  const abusive = (text: string) => normal(text).abusive;

  it.each([
    // words in any order ("~" rules)
    'еба ти майката',
    'майката ти еба',
    'ти еба майката',
    'еба ти шибаната майка ти майката',
    'майната ти',
    'боклук си ти, ти си боклук',
    // Bulgarian forms and spellings
    'заебан ден',
    'преебана работа',
    'какви шибаняци',
    'насрах се от страх',
    'zaeban den',
    'shibaniq',
    '4ekiya',
    'kopele',
    'ti si debil',
    // English compounds and variants mined from LDNOOBW
    'you cocksucking piece',
    'what a fucktard',
    'motherfvcker',
    'thundercunt',
    'shitstain',
    'dumbfuck',
    'spear chucker',
    // hate keywords
    'sieg heil',
    'kill all the jews',
    'death to immigrants',
    'зиг хайл',
    'смърт за циганите',
    'избийте евреите',
  ])('blocks %j', (text) => {
    expect(abusive(text)).toBe(true);
  });

  it.each([
    // ordinary words that contain or look like banned ones
    'a raccoon in the garden',
    'the cocoon opened',
    'we had a cocktail',
    'a peacock',
    'Scunthorpe United',
    'shiitake soup',
    'a niggardly sum',
    'I heard a snigger',
    'a pinprick of light',
    'Mr Yamashita',
    'the Cushitic languages',
    'the debugger crashed',
    'my therapist helped',
    'an assassin in the film',
    'a classic movie',
    'it is a trap',
    'pansy flowers',
    'a spooky night',
    'does your mom know',
    'my Shiba Inu',
    'bla bla bla',
    'dai gaz',
    'seria na netflix',
    // Bulgarian
    'круизен лайнер',
    'педалът на колелото',
    'мама ти знае ли',
    'духай свещите',
    'хвърли се в работата',
    'ебеново дърво',
    'кучката ни роди кученца',
    'запалихме скарата',
  ])('allows %j', (text) => {
    expect(abusive(text)).toBe(false);
  });

  it('checks a long message quickly', () => {
    const long = 'I had a really long day at school and I just want to talk to someone about it. '.repeat(25);
    const start = Date.now();
    for (let i = 0; i < 20; i++) normal(long);
    expect((Date.now() - start) / 20).toBeLessThan(50);
  });
});
