import { expect, test } from 'vitest';
import { lengthOf, parseTags } from './options';

test('count graphemes and preserve the first normalized label', () => {
  expect(lengthOf('👩🏾‍🎤e\u0301')).toBe(2);
  expect(parseTags(' ＲＯＣＫ，Rock、Live House;国风；国风,')).toEqual([
    { name: 'ROCK', key: 'rock' },
    { name: 'Live House', key: 'live house' },
    { name: '国风', key: '国风' }
  ]);
  expect(parseTags('👩🏾‍🎤'.repeat(12))).toHaveLength(1);
  expect(() => parseTags('字'.repeat(13))).toThrow();
  expect(() => parseTags('1,2,3,4,5,6,7,8,9')).toThrow();
});
