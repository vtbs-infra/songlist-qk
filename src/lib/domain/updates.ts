import template from '../../../ops/update.yml?raw';
import { upstream } from './releases';

export const caller = template.replaceAll('\r\n', '\n');
export const callerPath = '.github/workflows/update.yml';

// Accept a repository, never a URL containing credentials, parameters or a branch.
export function deploymentRepo(input: string) {
  const match =
    /^(?:https:\/\/github\.com\/)?([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([a-z0-9_.-]{1,104})\/?$/i.exec(
      input.trim()
    );
  if (!match) return null;
  const name = match[2].replace(/\.git$/i, '');
  if (!name || name.length > 100 || name === '.' || name === '..') return null;
  const repo = match[1] + '/' + name;
  return repo.toLowerCase() === upstream.toLowerCase() ? null : repo;
}

export function updateLinks(input: string) {
  const repo = deploymentRepo(input);
  if (!repo) return null;
  const root = 'https://github.com/' + repo;
  const file = root + '/new/main?filename=' + encodeURIComponent(callerPath);
  return {
    repo,
    file,
    prefilled: file + '&value=' + encodeURIComponent(caller),
    actions: root + '/actions'
  };
}
