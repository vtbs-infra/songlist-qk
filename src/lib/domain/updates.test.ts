import { expect, test } from 'vitest';
import { caller, callerPath, deploymentRepo, updateLinks } from './updates';
import { upstream } from './releases';

test('prefill and manual fallback use the same caller, with no credentials', () => {
  const links = updateLinks(' https://github.com/Owner/songs.qk.git/ ')!;
  expect(links.repo).toBe('Owner/songs.qk');
  expect(links).toEqual(updateLinks('Owner/songs.qk'));
  const url = new URL(links.prefilled);
  expect(url.origin + url.pathname).toBe('https://github.com/Owner/songs.qk/new/main');
  expect(url.searchParams.get('filename')).toBe(callerPath);
  expect(url.searchParams.get('value')).toBe(caller);
  expect(new URL(links.file).searchParams.has('value')).toBe(false);
  expect(links.actions).toBe('https://github.com/Owner/songs.qk/actions');
  expect(caller).toContain('uses: ' + upstream + '/.github/workflows/sync.yml@main');
  expect(caller).toContain('contents: write');
  expect(caller).toContain(callerPath);
  expect(caller).toContain('workflow_dispatch:');
  expect(caller).toContain('schedule:');
  expect(caller).not.toMatch(/secrets|inherit|pull_request/i);
});

test('never build a write link for an upstream, path, branch, query or non-GitHub origin', () => {
  for (const value of [
    upstream,
    'https://github.com/' + upstream.toUpperCase() + '.git',
    'https://token@github.com/u/songs',
    'https://github.com.evil.invalid/u/songs',
    'javascript:alert(1)',
    'https://example.org/u/f',
    'u/..',
    'u/.',
    'u/.git',
    'u/repo?value=secret',
    'u/%2e%2e',
    'u/repo/tree/main',
    'u/repo#fragment',
    'u//r',
    ''
  ]) {
    expect(deploymentRepo(value), value).toBeNull();
    expect(updateLinks(value), value).toBeNull();
  }
});
