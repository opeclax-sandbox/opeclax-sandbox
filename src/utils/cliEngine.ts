import type { ThemeMode, VirtualNode } from '../types/ide';
import {
  createVirtualNode,
  deleteNodeRecursive,
  findNodeByPath,
  normalizePath,
  resolveCommandPath,
} from './vfs';

export interface ShellExecutionResult {
  outputs: { kind: 'output' | 'error' | 'info'; text: string }[];
  nextCwd: string;
  nextNodes: VirtualNode[];
  clearTerminal?: boolean;
  openFileId?: string;
  setThemeMode?: ThemeMode;
  aiPrompt?: string;
  triggerSync?: boolean;
  gitAction?:
    | { type: 'clone'; target: string; branch?: string }
    | { type: 'pull' }
    | { type: 'push'; message: string }
    | { type: 'status' };
}

function tokenizeArgs(line: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current) args.push(current);
  return args;
}

function listDirectoryChildren(nodes: VirtualNode[], dirPath: string): VirtualNode[] {
  const norm = normalizePath(dirPath);
  return nodes
    .filter((n) => normalizePath(n.parentPath) === norm)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function stripTypeScriptAnnotations(code: string): string {
  // Remove import/export statements, multi-line interfaces, and type aliases
  let out = code
    .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
    .replace(/\bexport\s+(?=async\s+function|function|const|let|var|class|interface|type)/g, '')
    .replace(/\b(?:interface|type)\s+\w+(?:<[^>]*>)?\s*(?:=\s*[^;{]+|\{[^}]*\})\s*;?/g, '');

  // Strip variable type annotations like `const x: TaskItem[] =` or `let y: Record<string, number> =`
  out = out.replace(
    /\b(const|let|var)\s+([a-zA-Z_$][\w$]*)\s*:\s*[^=;]+(?==)/g,
    '$1 $2 ',
  );

  // Strip function return type annotations before `{` or `=>`
  out = out.replace(
    /\)\s*:\s*[a-zA-Z_$][\w$<>\[\]\|\s,&?]*(?=\s*\{|\s*=>)/g,
    ')',
  );

  // Strip parameter type annotations inside function parameter lists `(a: string, b: number)`
  out = out.replace(
    /([(,]\s*[a-zA-Z_$][\w$]*)\s*\??\s*:\s*[a-zA-Z_$][\w$<>\[\]\|\s,&?]*(?=\s*[,)=])/g,
    '$1',
  );

  return out;
}

function runSandboxedJs(code: string): { logs: string[]; error?: string } {
  const logs: string[] = [];
  const cleanCode = stripTypeScriptAnnotations(code);

  const fakeConsole = {
    log: (...args: unknown[]) =>
      logs.push(
        args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '),
      ),
    error: (...args: unknown[]) => logs.push(`[err] ${args.map(String).join(' ')}`),
    warn: (...args: unknown[]) => logs.push(`[warn] ${args.map(String).join(' ')}`),
  };

  try {
    const fn = new Function('console', `"use strict";\n${cleanCode}`);
    const result = fn(fakeConsole);
    if (result !== undefined && logs.length === 0) {
      logs.push(typeof result === 'object' ? JSON.stringify(result, null, 2) : String(result));
    }
    return { logs };
  } catch (err) {
    return { logs, error: err instanceof Error ? err.message : String(err) };
  }
}

function runSimulatedPython(code: string): string[] {
  const outputs: string[] = [];
  const printRegex = /print\s*\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = printRegex.exec(code)) !== null) {
    let expr = match[1].trim();
    if ((expr.startsWith('f"') && expr.endsWith('"')) || (expr.startsWith("f'") && expr.endsWith("'"))) {
      expr = expr.slice(2, -1);
    } else if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
      expr = expr.slice(1, -1);
    }
    outputs.push(expr);
  }
  if (outputs.length === 0) {
    outputs.push('(Python script parsed with 0 errors)');
  }
  return outputs;
}

export function executeShellCommand(
  rawInput: string,
  cwd: string,
  nodes: VirtualNode[],
): ShellExecutionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { outputs: [], nextCwd: cwd, nextNodes: nodes };
  }

  // Handle redirection: echo "..." > file or >> file
  const redirectMatch = trimmed.match(/^(.*?)\s*(>>?)\s*([^\s]+)$/);
  if (redirectMatch && redirectMatch[1].trim().startsWith('echo ')) {
    const echoArgs = tokenizeArgs(redirectMatch[1].trim()).slice(1).join(' ');
    const op = redirectMatch[2];
    const targetPath = resolveCommandPath(cwd, redirectMatch[3]);
    if (!targetPath) {
      return {
        outputs: [{ kind: 'error', text: 'echo: invalid target path' }],
        nextCwd: cwd,
        nextNodes: nodes,
      };
    }
    const existing = findNodeByPath(nodes, targetPath);
    if (existing && existing.type === 'folder') {
      return {
        outputs: [{ kind: 'error', text: `zsh: is a directory: ${targetPath}` }],
        nextCwd: cwd,
        nextNodes: nodes,
      };
    }
    let nextNodes = nodes;
    if (existing) {
      const nextContent =
        op === '>>' && existing.content
          ? `${existing.content.replace(/\n$/, '')}\n${echoArgs}\n`
          : `${echoArgs}\n`;
      nextNodes = nodes.map((n) =>
        n.id === existing.id ? { ...n, content: nextContent, updatedAtMs: Date.now() } : n,
      );
    } else {
      nextNodes = createVirtualNode(nodes, targetPath, 'file', `${echoArgs}\n`);
    }
    return {
      outputs: [{ kind: 'info', text: `Wrote ${echoArgs.length} bytes -> ${targetPath}` }],
      nextCwd: cwd,
      nextNodes,
    };
  }

  const tokens = tokenizeArgs(trimmed);
  const cmd = tokens[0];
  const args = tokens.slice(1);

  switch (cmd) {
    case 'help':
      return {
        outputs: [
          {
            kind: 'info',
            text: [
              'iTermux Shell — Built-in Commands:',
              '  ls [-la] [dir]      List directory contents',
              '  cd <dir>            Change working directory',
              '  pwd                 Print working directory',
              '  cat <file>          Print file contents',
              '  touch <file>        Create empty file',
              '  mkdir <dir>         Create directory',
              '  rm [-r] <path>      Delete file or directory',
              '  open <file>         Open file in IDE editor',
              '  echo <txt> > <file> Write text to file',
              '  grep <term> [file]  Search text across workspace',
              '  node <file>         Run JS/TS file in local sandbox',
              '  python <file>       Run Python script preview',
              '  theme <dark|light>  Switch IDE color mode',
              '  git clone <repo>    Clone GitHub repo into workspace',
              '  git status | pull   Check linked GitHub repo or pull latest',
              '  git push "<msg>"    Commit & push workspace to GitHub',
              '  sync                Force cloud sync check',
              '  ai <prompt>         Ask smart LLM CLI assistant',
              '  clear               Clear terminal output',
            ].join('\n'),
          },
        ],
        nextCwd: cwd,
        nextNodes: nodes,
      };

    case 'clear':
      return { outputs: [], nextCwd: cwd, nextNodes: nodes, clearTerminal: true };

    case 'pwd':
      return {
        outputs: [{ kind: 'output', text: cwd ? `/home/dev/${cwd}` : '/home/dev' }],
        nextCwd: cwd,
        nextNodes: nodes,
      };

    case 'whoami':
      return { outputs: [{ kind: 'output', text: 'mobile-dev' }], nextCwd: cwd, nextNodes: nodes };

    case 'uname':
      return {
        outputs: [{ kind: 'output', text: 'iTermux Darwin-arm64 iOS-Sandbox' }],
        nextCwd: cwd,
        nextNodes: nodes,
      };

    case 'ls': {
      const showLong = args.some((a) => a.startsWith('-'));
      const dirArg = args.find((a) => !a.startsWith('-'));
      const target = dirArg ? resolveCommandPath(cwd, dirArg) : cwd;
      if (target) {
        const targetNode = findNodeByPath(nodes, target);
        if (!targetNode) {
          return {
            outputs: [{ kind: 'error', text: `ls: ${dirArg}: No such file or directory` }],
            nextCwd: cwd,
            nextNodes: nodes,
          };
        }
        if (targetNode.type === 'file') {
          return {
            outputs: [{ kind: 'output', text: targetNode.path }],
            nextCwd: cwd,
            nextNodes: nodes,
          };
        }
      }
      const children = listDirectoryChildren(nodes, target);
      if (children.length === 0) {
        return { outputs: [{ kind: 'info', text: '(empty directory)' }], nextCwd: cwd, nextNodes: nodes };
      }
      const text = showLong
        ? children
            .map((c) => {
              const mode = c.type === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--';
              const size = c.type === 'folder' ? '   -' : String(c.content.length).padStart(4, ' ');
              const suffix = c.type === 'folder' ? '/' : '';
              return `${mode}  ${size} B  ${c.name}${suffix}`;
            })
            .join('\n')
        : children.map((c) => (c.type === 'folder' ? `${c.name}/` : c.name)).join('   ');
      return { outputs: [{ kind: 'output', text }], nextCwd: cwd, nextNodes: nodes };
    }

    case 'cd': {
      const targetArg = args[0] ?? '';
      if (!targetArg || targetArg === '~' || targetArg === '/') {
        return { outputs: [], nextCwd: '', nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, targetArg);
      if (!target) {
        return { outputs: [], nextCwd: '', nextNodes: nodes };
      }
      const node = findNodeByPath(nodes, target);
      if (!node) {
        return {
          outputs: [{ kind: 'error', text: `cd: no such file or directory: ${targetArg}` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      if (node.type !== 'folder') {
        return {
          outputs: [{ kind: 'error', text: `cd: not a directory: ${targetArg}` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      return { outputs: [], nextCwd: target, nextNodes: nodes };
    }

    case 'cat': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: 'usage: cat <file>' }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      const node = findNodeByPath(nodes, target);
      if (!node) {
        return {
          outputs: [{ kind: 'error', text: `cat: ${args[0]}: No such file or directory` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      if (node.type === 'folder') {
        return {
          outputs: [{ kind: 'error', text: `cat: ${args[0]}: Is a directory` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      return { outputs: [{ kind: 'output', text: node.content || '(empty file)' }], nextCwd: cwd, nextNodes: nodes };
    }

    case 'touch': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: 'usage: touch <file>' }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      if (!target) {
        return { outputs: [{ kind: 'error', text: 'touch: invalid filename' }], nextCwd: cwd, nextNodes: nodes };
      }
      const existing = findNodeByPath(nodes, target);
      if (existing) {
        return { outputs: [{ kind: 'info', text: `Updated timestamp: ${target}` }], nextCwd: cwd, nextNodes: nodes };
      }
      const nextNodes = createVirtualNode(nodes, target, 'file', '');
      const created = findNodeByPath(nextNodes, target);
      return {
        outputs: [{ kind: 'info', text: `Created ${target}` }],
        nextCwd: cwd,
        nextNodes,
        openFileId: created?.id,
      };
    }

    case 'mkdir': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: 'usage: mkdir <dir>' }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      if (!target) {
        return { outputs: [{ kind: 'error', text: 'mkdir: invalid directory' }], nextCwd: cwd, nextNodes: nodes };
      }
      if (findNodeByPath(nodes, target)) {
        return {
          outputs: [{ kind: 'error', text: `mkdir: cannot create directory '${args[0]}': File exists` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      const nextNodes = createVirtualNode(nodes, target, 'folder', '');
      return {
        outputs: [{ kind: 'info', text: `Created directory ${target}/` }],
        nextCwd: cwd,
        nextNodes,
      };
    }

    case 'rm': {
      const recursive = args.includes('-r') || args.includes('-rf');
      const targetArg = args.find((a) => !a.startsWith('-'));
      if (!targetArg) {
        return { outputs: [{ kind: 'error', text: 'usage: rm [-r] <path>' }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, targetArg);
      const node = findNodeByPath(nodes, target);
      if (!node) {
        return {
          outputs: [{ kind: 'error', text: `rm: ${targetArg}: No such file or directory` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      if (node.type === 'folder' && !recursive) {
        return {
          outputs: [{ kind: 'error', text: `rm: ${targetArg}: is a directory (use rm -r)` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      const nextNodes = deleteNodeRecursive(nodes, target);
      return {
        outputs: [{ kind: 'info', text: `Removed ${target}` }],
        nextCwd: cwd === target || cwd.startsWith(`${target}/`) ? '' : cwd,
        nextNodes,
      };
    }

    case 'open': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: 'usage: open <file>' }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      const node = findNodeByPath(nodes, target);
      if (!node || node.type === 'folder') {
        return {
          outputs: [{ kind: 'error', text: `open: ${args[0]}: File not found` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      return {
        outputs: [{ kind: 'info', text: `Opened ${node.path} in editor` }],
        nextCwd: cwd,
        nextNodes: nodes,
        openFileId: node.id,
      };
    }

    case 'echo':
      return { outputs: [{ kind: 'output', text: args.join(' ') }], nextCwd: cwd, nextNodes: nodes };

    case 'grep': {
      const term = args[0];
      if (!term) {
        return { outputs: [{ kind: 'error', text: 'usage: grep <pattern> [file]' }], nextCwd: cwd, nextNodes: nodes };
      }
      const fileFilter = args[1] ? resolveCommandPath(cwd, args[1]) : null;
      const matches: string[] = [];
      for (const node of nodes) {
        if (node.type !== 'file') continue;
        if (fileFilter && normalizePath(node.path) !== fileFilter) continue;
        const lines = node.content.split('\n');
        lines.forEach((line, idx) => {
          if (line.includes(term)) {
            matches.push(`${node.path}:${idx + 1}: ${line.trim()}`);
          }
        });
      }
      return {
        outputs: [{ kind: matches.length ? 'output' : 'info', text: matches.length ? matches.join('\n') : 'No matches found.' }],
        nextCwd: cwd,
        nextNodes: nodes,
      };
    }

    case 'node':
    case 'js':
    case 'ts-node': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: `usage: ${cmd} <file>` }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      const node = findNodeByPath(nodes, target);
      if (!node || node.type !== 'file') {
        return {
          outputs: [{ kind: 'error', text: `${cmd}: cannot find module '${args[0]}'` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      const res = runSandboxedJs(node.content);
      const outputs: { kind: 'output' | 'error' | 'info'; text: string }[] = [];
      if (res.logs.length > 0) outputs.push({ kind: 'output', text: res.logs.join('\n') });
      if (res.error) outputs.push({ kind: 'error', text: `RuntimeError: ${res.error}` });
      if (outputs.length === 0) outputs.push({ kind: 'info', text: '(exited with code 0)' });
      return { outputs, nextCwd: cwd, nextNodes: nodes };
    }

    case 'python':
    case 'python3': {
      if (!args[0]) {
        return { outputs: [{ kind: 'error', text: `usage: ${cmd} <file.py>` }], nextCwd: cwd, nextNodes: nodes };
      }
      const target = resolveCommandPath(cwd, args[0]);
      const node = findNodeByPath(nodes, target);
      if (!node || node.type !== 'file') {
        return {
          outputs: [{ kind: 'error', text: `${cmd}: can't open file '${args[0]}': No such file` }],
          nextCwd: cwd,
          nextNodes: nodes,
        };
      }
      const pyOut = runSimulatedPython(node.content);
      return { outputs: [{ kind: 'output', text: pyOut.join('\n') }], nextCwd: cwd, nextNodes: nodes };
    }

    case 'theme': {
      const mode = args[0];
      if (mode !== 'dark' && mode !== 'light') {
        return { outputs: [{ kind: 'error', text: 'usage: theme <dark|light>' }], nextCwd: cwd, nextNodes: nodes };
      }
      return {
        outputs: [{ kind: 'info', text: `Switched workspace theme to ${mode} mode.` }],
        nextCwd: cwd,
        nextNodes: nodes,
        setThemeMode: mode,
      };
    }

    case 'sync':
      return {
        outputs: [{ kind: 'info', text: 'Triggering cloud sync...' }],
        nextCwd: cwd,
        nextNodes: nodes,
        triggerSync: true,
      };

    case 'git': {
      const sub = args[0];
      if (sub === 'clone') {
        const target = args[1];
        if (!target) {
          return {
            outputs: [{ kind: 'error', text: 'usage: git clone <owner/repo | github-url> [branch]' }],
            nextCwd: cwd,
            nextNodes: nodes,
          };
        }
        return {
          outputs: [{ kind: 'info', text: `Cloning ${target} from GitHub...` }],
          nextCwd: cwd,
          nextNodes: nodes,
          gitAction: { type: 'clone', target, branch: args[2] },
        };
      }
      if (sub === 'pull') {
        return {
          outputs: [{ kind: 'info', text: 'Pulling latest changes from GitHub...' }],
          nextCwd: cwd,
          nextNodes: nodes,
          gitAction: { type: 'pull' },
        };
      }
      if (sub === 'push') {
        const msg = args.slice(1).join(' ').trim() || 'Update from opeclax-sandbox';
        return {
          outputs: [{ kind: 'info', text: `Pushing commit "${msg}" to GitHub...` }],
          nextCwd: cwd,
          nextNodes: nodes,
          gitAction: { type: 'push', message: msg },
        };
      }
      if (sub === 'status' || sub === 'remote') {
        return {
          outputs: [],
          nextCwd: cwd,
          nextNodes: nodes,
          gitAction: { type: 'status' },
        };
      }
      return {
        outputs: [
          {
            kind: 'error',
            text: 'usage: git <clone <repo> | status | pull | push "<message>">',
          },
        ],
        nextCwd: cwd,
        nextNodes: nodes,
      };
    }

    case 'ai': {
      const prompt = args.join(' ').trim();
      if (!prompt) {
        return { outputs: [{ kind: 'error', text: 'usage: ai <question or task>' }], nextCwd: cwd, nextNodes: nodes };
      }
      return {
        outputs: [],
        nextCwd: cwd,
        nextNodes: nodes,
        aiPrompt: prompt,
      };
    }

    default:
      return {
        outputs: [
          {
            kind: 'error',
            text: `zsh: command not found: ${cmd}. Type 'help' or 'ai ${trimmed}' for assistance.`,
          },
        ],
        nextCwd: cwd,
        nextNodes: nodes,
      };
  }
}

const BUILTIN_COMMANDS = [
  'ls', 'cd', 'pwd', 'cat', 'touch', 'mkdir', 'rm', 'open', 'echo', 'grep',
  'node', 'python', 'theme', 'git', 'sync', 'ai', 'clear', 'help', 'whoami', 'uname',
];

export function autocompleteCliInput(
  input: string,
  cwd: string,
  nodes: VirtualNode[],
): string {
  const parts = input.split(/\s+/);
  if (parts.length <= 1) {
    const partial = parts[0] ?? '';
    const match = BUILTIN_COMMANDS.find((c) => c.startsWith(partial));
    return match ? `${match} ` : input;
  }

  const last = parts[parts.length - 1];
  const prefixNorm = cwd ? `${cwd}/` : '';
  const candidates = nodes
    .filter((n) => normalizePath(n.parentPath) === normalizePath(cwd))
    .map((n) => (n.type === 'folder' ? `${n.name}/` : n.name));

  const fullMatch = candidates.find((name) => name.startsWith(last));
  if (fullMatch) {
    parts[parts.length - 1] = fullMatch;
    return parts.join(' ');
  }

  // Fallback check across all paths
  const pathMatch = nodes.find((n) =>
    normalizePath(n.path).startsWith(normalizePath(`${prefixNorm}${last}`)),
  );
  if (pathMatch) {
    parts[parts.length - 1] = pathMatch.path;
    return parts.join(' ');
  }
  return input;
}
