import { test, expect } from 'vitest';
import { latestTag, compareTags } from './releases';
test('choose stable tags numerically, including paginated results', async () => {
  const tags = Array.from({ length: 100 }, () => ({ name: 'v1.9.9' }));
  const batches = [tags, [{ name: 'v2.0.0-rc.1' }, { name: 'v1.10.0' }, { name: 'v01.20.0' }]];
  expect(await latestTag(async () => Response.json(batches.shift()))).toBe('v1.10.0');
  expect(compareTags('v2.0.0', 'v1.99.99')).toBeGreaterThan(0);
  await expect(latestTag(async () => Response.json({}, { status: 403 }))).rejects.toThrow();
});
