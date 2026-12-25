import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ShortcutActionType, ToolbarShortcut } from '../types/ide';
import { DEFAULT_TOOLBAR_SHORTCUTS } from '../utils/editorActions';
import { makeSafeDocId } from '../utils/vfs';

interface ShortcutsPageProps {
  shortcuts: ToolbarShortcut[];
  onUpdateShortcuts: (next: ToolbarShortcut[]) => void;
}

export const ShortcutsPage: React.FC<ShortcutsPageProps> = ({
  shortcuts,
  onUpdateShortcuts,
}) => {
  const [label, setLabel] = useState('');
  const [actionType, setActionType] = useState<ShortcutActionType>('insert');
  const [value, setValue] = useState('');
  const [closeValue, setCloseValue] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel || !value) return;

    const newItem: ToolbarShortcut = {
      id: makeSafeDocId('sc'),
      label: cleanLabel.slice(0, 20),
      type: actionType,
      value,
      ...(actionType === 'pair' && closeValue ? { closeValue } : {}),
      category: actionType === 'command' ? 'snippet' : 'symbol',
    };
    onUpdateShortcuts([...shortcuts, newItem].slice(0, 40));
    setLabel('');
    setValue('');
    setCloseValue('');
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= shortcuts.length) return;
    const copy = [...shortcuts];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    onUpdateShortcuts(copy);
  };

  const removeItem = (id: string) => {
    onUpdateShortcuts(shortcuts.filter((s) => s.id !== id));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#060606] vercel-gloss flex items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Quick Toolbar Shortcuts</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Configure the virtual-keyboard accessory keys, symbols, and CLI commands
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateShortcuts(DEFAULT_TOOLBAR_SHORTCUTS)}
          className="px-3 min-h-[38px] rounded-none border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0C0C0C] text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restore Defaults</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <form
            onSubmit={handleAdd}
            className="p-4 rounded-none bg-neutral-50 dark:bg-[#050505] border border-neutral-200 dark:border-neutral-800 space-y-3"
          >
            <h2 className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Add New Shortcut Key
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sc-page-label"
                  className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                >
                  Button Label
                </label>
                <input
                  id="sc-page-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. :: or git st"
                  className="w-full px-3 py-2 min-h-[40px] text-xs rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              <div>
                <label
                  htmlFor="sc-page-type"
                  className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                >
                  Action Type
                </label>
                <select
                  id="sc-page-type"
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as ShortcutActionType)}
                  className="w-full px-3 py-2 min-h-[40px] text-xs rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                >
                  <option value="insert">Insert Text / Symbol</option>
                  <option value="pair">Wrap Pair (Open + Close)</option>
                  <option value="command">Run CLI Command</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sc-page-value"
                  className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                >
                  {actionType === 'command' ? 'Command to Run' : 'Inserted Text'}
                </label>
                <input
                  id="sc-page-value"
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={actionType === 'command' ? 'node src/main.ts' : 'console.log()'}
                  className="w-full px-3 py-2 min-h-[40px] font-mono-code text-xs rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                />
              </div>

              {actionType === 'pair' && (
                <div>
                  <label
                    htmlFor="sc-page-close"
                    className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                  >
                    Closing Text
                  </label>
                  <input
                    id="sc-page-close"
                    type="text"
                    value={closeValue}
                    onChange={(e) => setCloseValue(e.target.value)}
                    placeholder=">"
                    className="w-full px-3 py-2 min-h-[40px] font-mono-code text-xs rounded-none bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 outline-none focus:border-black dark:focus:border-white"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 min-h-[40px] text-xs font-medium rounded-none border border-black dark:border-white bg-black dark:bg-white text-white dark:text-black hover:opacity-90 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Shortcut</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              Active Toolbar Keys ({shortcuts.length}/40)
            </span>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
              {shortcuts.map((sc, idx) => (
                <div
                  key={sc.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-[#050505]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="px-2.5 py-1 rounded-none border border-neutral-200 dark:border-neutral-800 font-mono-code text-xs font-medium bg-neutral-100 dark:bg-[#0D0D0D] text-neutral-950 dark:text-white shrink-0">
                      {sc.label}
                    </span>
                    <div className="min-w-0 text-xs text-neutral-500 dark:text-neutral-400 truncate">
                      {sc.type} · <span className="font-mono-code">{sc.value}</span>
                      {sc.closeValue ? ` ... ${sc.closeValue}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${sc.label} up`}
                      className="min-w-[36px] min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === shortcuts.length - 1}
                      aria-label={`Move ${sc.label} down`}
                      className="min-w-[36px] min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(sc.id)}
                      aria-label={`Delete shortcut ${sc.label}`}
                      className="min-w-[36px] min-h-[36px] rounded-none border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-500 hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
