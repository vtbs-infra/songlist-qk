import { expect, test } from 'vitest';
import { quotaMessage } from './quota';

test('D1 quota responses describe the account limit without exposing database details', () => {
  const failure = new Error(
    "D1_ERROR: Your account has exceeded D1's free tier daily row write limit. details"
  );
  const message = quotaMessage(new Error('batch failed', { cause: failure }));
  expect(message).toContain('写入');
  expect(message).toContain('UTC 00:00');
  expect(message).not.toContain('details');
  expect(quotaMessage(new Error('D1_ERROR: no such table'))).toBeUndefined();
});
