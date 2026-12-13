import type { LanguageId, TreeNode, VirtualNode } from '../types/ide';
import { detectLanguageFromPath } from './languages';

export function normalizePath(rawPath: string): string {
  const cleaned = rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
  if (!cleaned) return '';
  const parts = cleaned.split('/').filter((seg) => seg && seg !== '.');
  const stack: string[] = [];
  for (const seg of parts) {
    if (seg === '..') {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  return stack.join('/');
}

export function getParentPath(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

export function getBaseName(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? norm : norm.slice(idx + 1);
}

export function makeSafeDocId(prefix: string, seed?: string): string {
  const cleanSeed = (seed ?? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return `${prefix}_${cleanSeed}`;
}

export function resolveCommandPath(cwd: string, target: string): string {
  const trimmed = target.trim();
  if (!trimmed || trimmed === '~') return '';
  if (trimmed.startsWith('/')) {
    const withoutRoot = trimmed.replace(/^\/home\/dev\/?/, '').replace(/^\/+/, '');
    return normalizePath(withoutRoot);
  }
  const base = cwd ? `${cwd}/${trimmed}` : trimmed;
  return normalizePath(base);
}

export function findNodeByPath(nodes: VirtualNode[], rawPath: string): VirtualNode | undefined {
  const norm = normalizePath(rawPath);
  return nodes.find((n) => normalizePath(n.path) === norm);
}

export function buildFileTree(nodes: VirtualNode[]): TreeNode[] {
  const sorted = [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const map = new Map<string, TreeNode>();
  for (const node of sorted) {
    map.set(normalizePath(node.path), { ...node, children: [] });
  }

  const roots: TreeNode[] = [];
  for (const item of map.values()) {
    const parent = normalizePath(item.parentPath);
    if (parent && map.has(parent)) {
      map.get(parent)!.children.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

export function createVirtualNode(
  nodes: VirtualNode[],
  rawPath: string,
  type: 'file' | 'folder',
  content = '',
  language?: LanguageId,
): VirtualNode[] {
  const norm = normalizePath(rawPath);
  if (!norm) return nodes;
  if (findNodeByPath(nodes, norm)) return nodes;

  const next = [...nodes];
  // Ensure parent folders exist
  const segments = norm.split('/');
  for (let i = 1; i < segments.length; i++) {
    const folderPath = segments.slice(0, i).join('/');
    if (!findNodeByPath(next, folderPath)) {
      next.push({
        id: makeSafeDocId('dir', folderPath),
        path: folderPath,
        name: segments[i - 1],
        parentPath: segments.slice(0, i - 1).join('/'),
        type: 'folder',
        language: 'plaintext',
        content: '',
        updatedAtMs: Date.now(),
      });
    }
  }

  const detectedLang = type === 'folder' ? 'plaintext' : (language ?? detectLanguageFromPath(norm));
  next.push({
    id: makeSafeDocId(type === 'folder' ? 'dir' : 'file', norm),
    path: norm,
    name: getBaseName(norm),
    parentPath: getParentPath(norm),
    type,
    language: detectedLang,
    content,
    updatedAtMs: Date.now(),
  });
  return next;
}

export function deleteNodeRecursive(nodes: VirtualNode[], targetPath: string): VirtualNode[] {
  const norm = normalizePath(targetPath);
  if (!norm) return nodes;
  return nodes.filter((n) => {
    const p = normalizePath(n.path);
    return p !== norm && !p.startsWith(`${norm}/`);
  });
}

export function renameVirtualNode(
  nodes: VirtualNode[],
  oldPath: string,
  newName: string,
): VirtualNode[] {
  const normOld = normalizePath(oldPath);
  const cleanName = newName.trim().replace(/[\\/]/g, '');
  if (!normOld || !cleanName) return nodes;
  const parent = getParentPath(normOld);
  const normNew = parent ? `${parent}/${cleanName}` : cleanName;
  if (normOld === normNew || findNodeByPath(nodes, normNew)) return nodes;

  return nodes.map((n) => {
    const p = normalizePath(n.path);
    if (p === normOld) {
      return {
        ...n,
        path: normNew,
        name: cleanName,
        language: n.type === 'file' ? detectLanguageFromPath(normNew) : n.language,
        updatedAtMs: Date.now(),
      };
    }
    if (p.startsWith(`${normOld}/`)) {
      const suffix = p.slice(normOld.length);
      const updatedPath = `${normNew}${suffix}`;
      return {
        ...n,
        path: updatedPath,
        parentPath: getParentPath(updatedPath),
        updatedAtMs: Date.now(),
      };
    }
    return n;
  });
}

export const DEFAULT_STARTER_FILES: VirtualNode[] = [
  {
    id: 'dir_src',
    path: 'src',
    name: 'src',
    parentPath: '',
    type: 'folder',
    language: 'plaintext',
    content: '',
    updatedAtMs: 1734000000000,
  },
  {
    id: 'file_src_main_ts',
    path: 'src/main.ts',
    name: 'main.ts',
    parentPath: 'src',
    type: 'file',
    language: 'typescript',
    content: `// iTermux Mobile Workspace Entry
interface TaskItem {
  id: string;
  title: string;
  priority: number;
}

export function formatSummary(tasks: TaskItem[]): string {
  const sorted = [...tasks].sort((a, b) => b.priority - a.priority);
  return sorted.map((item, idx) => \`\${idx + 1}. \${item.title}\`).join('\\n');
}

const sample: TaskItem[] = [
  { id: 't1', title: 'Sync mobile workspace', priority: 2 },
  { id: 't2', title: 'Run quick deploy script', priority: 1 },
];

console.log(formatSummary(sample));
`,
    updatedAtMs: 1734000000000,
  },
  {
    id: 'file_src_analyzer_py',
    path: 'src/analyzer.py',
    name: 'analyzer.py',
    parentPath: 'src',
    type: 'file',
    language: 'python',
    content: `# Mobile CLI Metric Helper
def compute_throughput(bytes_sent: int, seconds: float) -> float:
    if seconds <= 0:
        return 0.0
    return round((bytes_sent / 1024.0) / seconds, 2)

if __name__ == "__main__":
    kbps = compute_throughput(65536, 1.25)
    print(f"Sync throughput: {kbps} KB/s")
`,
    updatedAtMs: 1734000000000,
  },
  {
    id: 'dir_scripts',
    path: 'scripts',
    name: 'scripts',
    parentPath: '',
    type: 'folder',
    language: 'plaintext',
    content: '',
    updatedAtMs: 1734000000000,
  },
  {
    id: 'file_scripts_deploy_sh',
    path: 'scripts/deploy.sh',
    name: 'deploy.sh',
    parentPath: 'scripts',
    type: 'file',
    language: 'bash',
    content: `#!/bin/bash
set -euo pipefail

PROJECT_DIR="src"
echo "Checking workspace files in $PROJECT_DIR..."
ls -la "$PROJECT_DIR"
echo "Workspace ready for cloud sync."
`,
    updatedAtMs: 1734000000000,
  },
  {
    id: 'file_package_json',
    path: 'workspace.json',
    name: 'workspace.json',
    parentPath: '',
    type: 'file',
    language: 'json',
    content: `{
  "name": "mobile-lab",
  "runtime": "itermux-ios",
  "sync": true,
  "entry": "src/main.ts"
}
`,
    updatedAtMs: 1734000000000,
  },
  {
    id: 'file_readme_md',
    path: 'README.md',
    name: 'README.md',
    parentPath: '',
    type: 'file',
    language: 'markdown',
    content: `# Mobile Lab

Workspace mặc định trên **iTermux IDE**.

- Chạm **Tab**, **Esc** hoặc các cặp ngoặc trên thanh phím tắt để gõ lệnh nhanh.
- Nhập \`help\` trong CLI để xem danh sách lệnh tích hợp hoặc \`ai <yêu cầu>\` để hỏi trợ lý dòng lệnh.
`,
    updatedAtMs: 1734000000000,
  },
];
