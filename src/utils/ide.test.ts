import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageFromPath, tokenizeCodeLine } from './languages';
import {
  buildFileTree,
  createVirtualNode,
  DEFAULT_STARTER_FILES,
  deleteNodeRecursive,
  normalizePath,
  renameVirtualNode,
} from './vfs';
import { autocompleteCliInput, executeShellCommand } from './cliEngine';
import {
  applyTabIndent,
  insertTextAtSelection,
  moveCursorByWord,
  moveCursorVertical,
  moveToLineBoundary,
  selectCurrentLine,
  selectCurrentWord,
} from './editorActions';

test('detectLanguageFromPath maps common extensions cleanly', () => {
  assert.equal(detectLanguageFromPath('src/app.ts'), 'typescript');
  assert.equal(detectLanguageFromPath('scripts/deploy.sh'), 'bash');
  assert.equal(detectLanguageFromPath('analyzer.py'), 'python');
  assert.equal(detectLanguageFromPath('workspace.json'), 'json');
});

test('tokenizeCodeLine identifies keywords, strings, comments, and functions', () => {
  const tokens = tokenizeCodeLine('const name = "iTermux"; // ok', 'typescript');
  assert.equal(tokens.find((t) => t.text === 'const')?.kind, 'keyword');
  assert.equal(tokens.find((t) => t.text === '"iTermux"')?.kind, 'string');
  assert.equal(tokens.find((t) => t.text === '// ok')?.kind, 'comment');
});

test('VFS path normalization, tree building, rename, and recursive delete work accurately', () => {
  assert.equal(normalizePath('/src//utils/../main.ts/'), 'src/main.ts');
  let nodes = createVirtualNode(DEFAULT_STARTER_FILES, 'app/api/route.ts', 'file', 'export const ok = true;');
  assert.ok(nodes.some((n) => n.path === 'app' && n.type === 'folder'));
  assert.ok(nodes.some((n) => n.path === 'app/api' && n.type === 'folder'));

  nodes = renameVirtualNode(nodes, 'app/api/route.ts', 'index.ts');
  assert.ok(nodes.some((n) => n.path === 'app/api/index.ts'));
  assert.ok(!nodes.some((n) => n.path === 'app/api/route.ts'));

  const tree = buildFileTree(nodes);
  assert.ok(tree.some((n) => n.name === 'app' && n.children.length > 0));

  nodes = deleteNodeRecursive(nodes, 'app');
  assert.ok(!nodes.some((n) => n.path.startsWith('app')));
});

test('CLI shell supports mkdir, cd, echo redirection, cat, and tab autocomplete', () => {
  const mk = executeShellCommand('mkdir notes', '', DEFAULT_STARTER_FILES);
  const cd = executeShellCommand('cd notes', mk.nextCwd, mk.nextNodes);
  assert.equal(cd.nextCwd, 'notes');

  const wrote = executeShellCommand('echo "hello mobile" > todo.txt', cd.nextCwd, cd.nextNodes);
  const read = executeShellCommand('cat todo.txt', wrote.nextCwd, wrote.nextNodes);
  assert.equal(read.outputs[0]?.text.trim(), 'hello mobile');

  const completed = autocompleteCliInput('cat to', wrote.nextCwd, wrote.nextNodes);
  assert.equal(completed, 'cat todo.txt');

  const tsRun = executeShellCommand('node src/main.ts', '', DEFAULT_STARTER_FILES);
  assert.equal(tsRun.outputs[0]?.kind, 'output');
  assert.ok(tsRun.outputs[0]?.text.includes('1. Sync mobile workspace'));
});

test('Editor selection and shortcut helpers handle pairs, tabs, words, lines, and vertical movement', () => {
  const paired = insertTextAtSelection('fn()', 3, 3, '"', '"');
  assert.equal(paired.value, 'fn("")');
  assert.equal(paired.selectionStart, 4);

  const wrapped = insertTextAtSelection('const x = abc;', 10, 13, '(', ')');
  assert.equal(wrapped.value, 'const x = (abc);');
  assert.equal(wrapped.selectionStart, 11);
  assert.equal(wrapped.selectionEnd, 14);

  const indented = applyTabIndent('a\nb', 0, 3, '  ');
  assert.equal(indented.value, '  a\n  b');

  const wordSel = selectCurrentWord('const value = 42;', 8);
  assert.equal('const value = 42;'.slice(wordSel.selectionStart, wordSel.selectionEnd), 'value');

  const lineSel = selectCurrentLine('first\nsecond\nthird', 8);
  assert.equal('first\nsecond\nthird'.slice(lineSel.selectionStart, lineSel.selectionEnd), 'second');

  const movedUp = moveCursorVertical('abc\ndef', 6, -1);
  assert.equal(movedUp.selectionStart, 2);

  const wordRight = moveCursorByWord('const alpha = beta;', 0, 1);
  assert.equal(wordRight.selectionStart, 6);

  const lineStart = moveToLineBoundary('hello\nworld', 9, 'start');
  assert.equal(lineStart.selectionStart, 6);

  const lineEnd = moveToLineBoundary('hello\nworld', 7, 'end');
  assert.equal(lineEnd.selectionStart, 11);
});

import {
  isGitHubAppClientId,
  isSafeWorkspaceRelPath,
  parseGitHubRepoInput,
} from '../../server/oauthHelpers';

test('GitHub repo parsing, workspace path validation, and GitHub App detection enforce safety', () => {
  assert.deepEqual(parseGitHubRepoInput('vercel/next.js'), { owner: 'vercel', repo: 'next.js' });
  assert.deepEqual(parseGitHubRepoInput('https://github.com/octocat/Hello-World.git'), {
    owner: 'octocat',
    repo: 'Hello-World',
  });
  assert.equal(parseGitHubRepoInput('https://evil.example.com/a/b'), null);
  assert.equal(parseGitHubRepoInput('../secret/repo'), null);

  assert.equal(isSafeWorkspaceRelPath('src/main.ts'), true);
  assert.equal(isSafeWorkspaceRelPath('../etc/passwd'), false);
  assert.equal(isSafeWorkspaceRelPath('.git/config'), false);

  assert.equal(isGitHubAppClientId('Iv1.8a61f9b3a7aba766'), true);
  assert.equal(isGitHubAppClientId('Iv23liABC1234567890'), true);
  assert.equal(isGitHubAppClientId('Ov23liClassicOAuth', 'my-itermux-app'), true);
  assert.equal(isGitHubAppClientId('Ov23liClassicOAuth'), false);

  const gitRes = executeShellCommand('git clone octocat/Hello-World main', '', DEFAULT_STARTER_FILES);
  assert.deepEqual(gitRes.gitAction, { type: 'clone', target: 'octocat/Hello-World', branch: 'main' });
});

