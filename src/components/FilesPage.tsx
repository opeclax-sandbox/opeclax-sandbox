import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderPlus,
  Pencil,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { VirtualNode } from '../types/ide';
import { normalizePath } from '../utils/vfs';

interface FilesPageProps {
  nodes: VirtualNode[];
  activeFileId: string;
  onOpenFile: (fileId: string) => void;
  onRunFile: (fileId: string) => void;
  onCreateNode: (path: string, type: 'file' | 'folder') => void;
  onRenameNode: (oldPath: string, newName: string) => void;
  onDeleteNode: (path: string) => void;
}

export const FilesPage: React.FC<FilesPageProps> = ({
  nodes,
  activeFileId,
  onOpenFile,
  onRunFile,
  onCreateNode,
  onRenameNode,
  onDeleteNode,
}) => {
  const [currentDir, setCurrentDir] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [createMode, setCreateMode] = useState<'file' | 'folder' | null>(null);
  const [newNameInput, setNewNameInput] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');

  const breadcrumbs = useMemo(() => {
    const clean = normalizePath(currentDir);
    if (!clean) return [];
    const parts = clean.split('/');
    return parts.map((label, idx) => ({
      label,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [currentDir]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? nodes.filter(
          (n) => n.path.toLowerCase().includes(q) || n.name.toLowerCase().includes(q),
        )
      : nodes.filter((n) => normalizePath(n.parentPath) === normalizePath(currentDir));

    return [...list].sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [nodes, currentDir, searchQuery]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newNameInput.trim().replace(/^\/+/, '');
    if (!cleaned || !createMode) return;
    const fullPath = currentDir ? `${currentDir}/${cleaned}` : cleaned;
    onCreateNode(fullPath, createMode);
    setNewNameInput('');
    setCreateMode(null);
  };

  const handleRenameSubmit = (e: React.FormEvent, oldPath: string) => {
    e.preventDefault();
    const cleaned = renameInput.trim();
    if (cleaned) {
      onRenameNode(oldPath, cleaned);
    }
    setRenamingPath(null);
    setRenameInput('');
  };

  const totalFilesCount = nodes.filter((n) => n.type === 'file').length;
  const totalFoldersCount = nodes.filter((n) => n.type === 'folder').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 overflow-hidden">
      {/* Page Header */}
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#060606] vercel-gloss flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight">File Manager</h1>
          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
            <span>{totalFilesCount} files</span>
            <span aria-hidden="true">·</span>
            <span>{totalFoldersCount} folders</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCreateMode('file');
              setNewNameInput('');
            }}
            className="px-3 min-h-[40px] rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black text-xs font-medium hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>New File</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateMode('folder');
              setNewNameInput('');
            }}
            className="px-3 min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>New Folder</span>
          </button>
        </div>
      </div>

      {/* Breadcrumbs + Search */}
      <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#030303] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <nav aria-label="Directory breadcrumb" className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs font-mono-code">
          <button
            type="button"
            onClick={() => setCurrentDir('')}
            className={`px-2.5 min-h-[34px] rounded-none border ${
              currentDir === ''
                ? 'border-black dark:border-white bg-black dark:bg-white text-white dark:text-black font-medium'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
            }`}
          >
            ~
          </button>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb.path}>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <button
                type="button"
                onClick={() => setCurrentDir(crumb.path)}
                className={`px-2.5 min-h-[34px] rounded-none border whitespace-nowrap ${
                  currentDir === crumb.path
                    ? 'border-black dark:border-white bg-black dark:bg-white text-white dark:text-black font-medium'
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {crumb.label}
              </button>
            </React.Fragment>
          ))}
        </nav>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all files..."
            aria-label="Search workspace files"
            className="w-full pl-8 pr-3 py-2 min-h-[38px] text-xs rounded-none bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white"
          />
        </div>
      </div>

      {/* Inline Create Form */}
      {createMode && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#080808] flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={newNameInput}
            onChange={(e) => setNewNameInput(e.target.value)}
            placeholder={
              createMode === 'file'
                ? `Create file in ~/${currentDir ? `${currentDir}/` : ''} (e.g. helper.ts)`
                : 'Folder name (e.g. components)'
            }
            aria-label={createMode === 'file' ? 'New file name' : 'New folder name'}
            autoFocus
            className="flex-1 min-w-0 px-3 py-2 min-h-[40px] text-xs font-mono-code rounded-none bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCreateMode(null)}
              className="px-3.5 min-h-[40px] text-xs font-medium rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-neutral-700 dark:text-neutral-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 min-h-[40px] text-xs font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* File & Folder Directory List */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-5xl mx-auto border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-[#050505]">
          {visibleItems.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                {searchQuery ? 'No matching files found' : 'This folder is empty'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Create a new file or folder above to add code to your workspace.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const isActive = item.id === activeFileId;
              const isRenaming = renamingPath === item.path;
              const lineCount = item.type === 'file' ? item.content.split('\n').length : 0;

              if (isRenaming) {
                return (
                  <form
                    key={item.id}
                    onSubmit={(e) => handleRenameSubmit(e, item.path)}
                    className="flex items-center gap-2 p-3 bg-neutral-50 dark:bg-[#0A0A0A]"
                  >
                    <input
                      type="text"
                      value={renameInput}
                      onChange={(e) => setRenameInput(e.target.value)}
                      aria-label={`New name for ${item.name}`}
                      autoFocus
                      className="flex-1 min-w-0 px-3 py-2 min-h-[40px] text-xs font-mono-code rounded-none border border-black dark:border-white bg-white dark:bg-black text-neutral-950 dark:text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3.5 min-h-[40px] text-xs font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingPath(null)}
                      aria-label={`Cancel rename ${item.name}`}
                      className="min-w-[40px] min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                    isActive
                      ? 'bg-neutral-100 dark:bg-[#101010]'
                      : 'hover:bg-neutral-50 dark:hover:bg-[#0B0B0B]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (item.type === 'folder') {
                        setSearchQuery('');
                        setCurrentDir(item.path);
                      } else {
                        onOpenFile(item.id);
                      }
                    }}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left min-h-[44px]"
                  >
                    {item.type === 'folder' ? (
                      <Folder className="w-5 h-5 shrink-0 text-neutral-800 dark:text-neutral-200" />
                    ) : (
                      <FileCode2 className="w-5 h-5 shrink-0 text-neutral-500 dark:text-neutral-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                        {searchQuery ? item.path : item.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5 whitespace-nowrap overflow-hidden">
                        {item.type === 'folder' ? (
                          <span>Folder</span>
                        ) : (
                          <>
                            <span className="font-mono-code truncate">{item.language}</span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{lineCount} lines</span>
                            <span aria-hidden="true" className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline shrink-0">{item.content.length} B</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.type === 'file' && (
                      <button
                        type="button"
                        onClick={() => onRunFile(item.id)}
                        aria-label={`Run ${item.path} in terminal`}
                        className="min-w-[40px] min-h-[40px] px-2.5 rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center gap-1 text-xs font-medium"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Run</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingPath(item.path);
                        setRenameInput(item.name);
                      }}
                      aria-label={`Rename ${item.path}`}
                      className="min-w-[40px] min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNode(item.path)}
                      aria-label={`Delete ${item.path}`}
                      className="min-w-[40px] min-h-[40px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D] text-neutral-600 dark:text-neutral-300 hover:text-rose-600 hover:border-rose-500/40 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
