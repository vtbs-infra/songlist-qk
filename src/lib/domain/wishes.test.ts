import { expect, test } from 'vitest';
import { cleanWish } from './wishes';

test('a wish needs only a title and cannot set internal review fields', () => {
  expect(cleanWish({ title: '  小半  ', status: 'accepted', songId: 'x' })).toEqual({
    title: '小半',
    artist: '',
    nickname: '',
    language: null,
    message: ''
  });
  expect(
    cleanWish({ title: 'A', language: 'yue', artist: '  B ', nickname: ' K ', message: ' a\nb ' })
  ).toEqual({ title: 'A', language: 'yue', artist: 'B', nickname: 'K', message: 'a\nb' });
});
test('reject missing, invalid and oversized wish fields', () => {
  for (const change of [
    { title: '  ' },
    { title: 'x'.repeat(257) },
    { artist: {} },
    { language: 'abc' },
    { message: 'a'.repeat(301) },
    { nickname: 'a'.repeat(41) },
    { artist: 'a\0b' }
  ]) {
    expect(() => cleanWish({ title: 'x', ...change })).toThrow();
  }
});
