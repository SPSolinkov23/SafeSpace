import { describe, expect, it } from 'vitest';
import { normal, warnings } from './helpers';

describe('soft warnings (sender may still send)', () => {
  describe.each([
    // name
    ['my name is Ana', 'share_name'],
    ["Hi, I'm called Leo", 'share_name'],
    ['казвам се Мария', 'share_name'],
    ['Здравей, името ми е Иван', 'share_name'],
    ['kazvam se Maria', 'share_name'],
    ['imeto mi e Ivan', 'share_name'],
    // location
    ['I live in Plovdiv', 'share_location'],
    ["I'm from Varna", 'share_location'],
    ['живея в Пловдив', 'share_location'],
    ['живея близо до гарата', 'share_location'],
    ['jiveq v Plovdiv', 'share_location'],
    ['zhiveya na moreto', 'share_location'],
    // school
    ['my school is 125', 'share_school'],
    ['I go to the Second English school', 'share_school'],
    ['уча в 125 СУ', 'share_school'],
    ['u4a v 125 SU', 'share_school'],
    // work
    ['I work at a bakery downtown', 'share_work'],
    ['работя в една болница', 'share_work'],
    ['rabotq v edna bolnica', 'share_work'],
    // contact
    ['DM me', 'contact_request'],
    ['add me', 'contact_request'],
    ['пиши ми на лично', 'contact_request'],
    ['pishi mi na li4no', 'contact_request'],
    ['my insta is mariapetrova', 'contact_request'],
    ['инстаграмът ми е mariapetrova', 'contact_request'],
  ])('%j', (text, code) => {
    it(`warns ${code}`, () => expect(warnings(text)).toContain(code));
    it('asks for confirmation instead of blocking', () => expect(normal(text).action).not.toBe('deliver'));
  });

  describe.each([
    ['my name means "light"'],
    ['I live for music'],
    ['живея ден за ден'],
    ['zhiveya den za den'],
    ['училището е много стресиращо'],
    ['I work too much'],
    ['работя много и съм изморен'],
    ['I want to share more details'],
  ])('%j', (text) => {
    it('has no warning', () => expect(warnings(text)).toEqual([]));
    it('is delivered', () => expect(normal(text).action).toBe('deliver'));
  });
});
