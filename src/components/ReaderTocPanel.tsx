import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Pencil, X } from 'lucide-react';
import type { ReaderTocEntry } from '../types/dualRepresentation';
import { computeScrollTopInsideContainer } from '../lib/reader/tocNavigation';

interface ReaderTocPanelProps {
  entries: ReaderTocEntry[];
  activeTocId: string | null;
  activeAncestorTocIds: Set<string>;
  activeNodeId: string | null;
  currentPageIndex: number;
  tocOverrides: Map<string, string>;
  sourcesPresent: string[];
  compact?: boolean;
  theme?: 'light' | 'sepia' | 'dark';
  onSelectEntry: (entry: ReaderTocEntry) => void;
  onSaveOverride: (nodeId: string, customTitle: string) => Promise<void>;
  onClose?: () => void;
}

const TOC_THEME_TOKENS = {
  light: {
    shell: 'bg-white text-[#161b22]',
    headerBorder: 'border-slate-200',
    headerTitle: 'text-[#161b22]',
    muted: 'text-slate-500',
    closeBtn: 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
    chevron: 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-700',
    activeRow: 'bg-[#eff4ff] text-[#161b22] ring-1 ring-[#1e40af]/35',
    ancestorRow: 'bg-slate-100/80 text-[#161b22]',
    idleRow: 'text-[#334155] hover:bg-slate-100/75',
    activeDot: 'bg-[#1e40af]',
    ancestorDot: 'bg-[#1e40af]/50',
    idleDot: 'bg-slate-300',
    activeText: 'font-semibold text-[#1e40af]',
    level1Text: 'font-semibold text-[#161b22]',
    level2Text: 'font-medium text-[#334155]',
    activeBadge: 'text-[#1e40af]',
    mismatchPage: 'text-amber-700',
  },
  sepia: {
    shell: 'bg-[#f4ecd8] text-[#3d2e1e]',
    headerBorder: 'border-[#dfd2b5]',
    headerTitle: 'text-[#3d2e1e]',
    muted: 'text-[#7b6750]',
    closeBtn: 'text-[#7b6750] hover:bg-[#eadfc6] hover:text-[#3d2e1e]',
    chevron: 'text-[#7b6750] hover:bg-[#eadfc6] hover:text-[#3d2e1e]',
    activeRow: 'bg-[#eadfc6] text-[#3d2e1e] ring-1 ring-[#b45309]/40',
    ancestorRow: 'bg-[#efe6cf] text-[#3d2e1e]',
    idleRow: 'text-[#4e3d2b] hover:bg-[#efe6cf]',
    activeDot: 'bg-[#b45309]',
    ancestorDot: 'bg-[#b45309]/50',
    idleDot: 'bg-[#cbbba0]',
    activeText: 'font-semibold text-[#92400e]',
    level1Text: 'font-semibold text-[#3d2e1e]',
    level2Text: 'font-medium text-[#5c4832]',
    activeBadge: 'text-[#92400e]',
    mismatchPage: 'text-amber-800',
  },
  dark: {
    shell: 'bg-[#0f172a] text-slate-100',
    headerBorder: 'border-slate-800',
    headerTitle: 'text-slate-100',
    muted: 'text-slate-400',
    closeBtn: 'text-slate-400 hover:bg-slate-800 hover:text-slate-100',
    chevron: 'text-slate-400 hover:bg-slate-800 hover:text-slate-100',
    activeRow: 'bg-[#172554]/80 text-slate-50 ring-1 ring-blue-400/50',
    ancestorRow: 'bg-slate-800/70 text-slate-100',
    idleRow: 'text-slate-300 hover:bg-slate-800/75',
    activeDot: 'bg-blue-400',
    ancestorDot: 'bg-blue-400/55',
    idleDot: 'bg-slate-600',
    activeText: 'font-semibold text-blue-300',
    level1Text: 'font-semibold text-slate-100',
    level2Text: 'font-medium text-slate-300',
    activeBadge: 'text-blue-300',
    mismatchPage: 'text-amber-300',
  },
} as const;

export function ReaderTocPanel({
  entries,
  activeTocId,
  activeAncestorTocIds,
  activeNodeId,
  currentPageIndex: _currentPageIndex,
  tocOverrides,
  sourcesPresent,
  compact = false,
  theme = 'light',
  onSelectEntry,
  onSaveOverride,
  onClose,
}: ReaderTocPanelProps) {
  const tokens = TOC_THEME_TOKENS[theme];
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const itemRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Ensure ancestors of the active TOC item stay expanded automatically
  useEffect(() => {
    if (activeAncestorTocIds.size === 0) return;
    setCollapsedIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of activeAncestorTocIds) {
        if (next.delete(id)) changed = true;
      }
      return changed ? next : prev;
    });
  }, [activeAncestorTocIds]);

  // Keep active TOC entry visible inside the TOC scroll container (without scrolling window)
  useEffect(() => {
    if (!activeTocId) return;
    const container = listScrollRef.current;
    const row = itemRowRefs.current.get(activeTocId);
    if (!container || !row) return;

    const containerRect = container.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < containerRect.top + 8 || rowRect.bottom > containerRect.bottom - 8) {
      const targetTop = computeScrollTopInsideContainer({
        containerTop: containerRect.top,
        containerScrollTop: container.scrollTop,
        elementTop: rowRect.top,
        paddingTop: Math.max(24, Math.round(containerRect.height * 0.3)),
      });
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [activeTocId]);

  function toggleExpand(tocId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tocId)) next.delete(tocId);
      else next.add(tocId);
      return next;
    });
  }

  async function handleCommitEdit(nodeId: string) {
    if (!editingTitle.trim()) return;
    await onSaveOverride(nodeId, editingTitle.trim());
    setEditingNodeId(null);
    setEditingTitle('');
  }

  const renderNodes = (items: ReaderTocEntry[]) => (
    <ul className="space-y-0.5" role={compact ? undefined : 'group'}>
      {items.map((entry) => {
        const displayTitle = (entry.node_id && tocOverrides.get(entry.node_id)) || entry.title;
        const hasChildren = entry.children.length > 0;
        const isCollapsed = collapsedIds.has(entry.toc_id);

        const isExactActive =
          activeTocId !== null
            ? activeTocId === entry.toc_id
            : Boolean(entry.node_id && entry.node_id === activeNodeId);
        const isAncestorActive = !isExactActive && activeAncestorTocIds.has(entry.toc_id);
        const isEditing = Boolean(entry.node_id && editingNodeId === entry.node_id);
        const canJump = entry.pdf_page_index !== null || entry.node_id !== null;
        const pageMismatch =
          entry.printed_page_label &&
          entry.pdf_page_index !== null &&
          entry.printed_page_label !== String(entry.pdf_page_index + 1);

        const indentRem = compact
          ? Math.max(0.35, (entry.level - 1) * 0.75 + 0.35)
          : Math.max(0.6, (entry.level - 1) * 1.1 + 0.6);

        return (
          <li key={entry.toc_id}>
            <div
              ref={(el) => {
                if (el) itemRowRefs.current.set(entry.toc_id, el);
                else itemRowRefs.current.delete(entry.toc_id);
              }}
              data-toc-id={entry.toc_id}
              data-toc-active={isExactActive ? 'true' : 'false'}
              className={`group rounded-[7px] pr-2 py-1.5 transition-colors ${
                isExactActive
                  ? tokens.activeRow
                  : isAncestorActive
                    ? tokens.ancestorRow
                    : tokens.idleRow
              }`}
              style={{ paddingLeft: `${indentRem}rem` }}
            >
              {isEditing ? (
                <div className="flex items-center gap-1.5 py-0.5">
                  <input
                    type="text"
                    value={editingTitle}
                    onChange={(ev) => setEditingTitle(ev.target.value)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter' && entry.node_id) void handleCommitEdit(entry.node_id);
                      if (ev.key === 'Escape') setEditingNodeId(null);
                    }}
                    aria-label="Новое название раздела"
                    className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => entry.node_id && void handleCommitEdit(entry.node_id)}
                    className="rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white"
                  >
                    Ок
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNodeId(null)}
                    aria-label="Отменить переименование"
                    className="rounded p-1 text-slate-500 hover:bg-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start gap-1.5">
                  {/* Expand / collapse chevron */}
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(entry.toc_id)}
                      aria-label={isCollapsed ? `Развернуть «${displayTitle}»` : `Свернуть «${displayTitle}»`}
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded ${tokens.chevron}`}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    <span className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}

                  {/* Active dot indicator */}
                  <span
                    className="mt-1.5 flex h-2.5 w-2.5 shrink-0 items-center justify-center"
                    aria-hidden="true"
                  >
                    {isExactActive ? (
                      <span className={`h-2 w-2 rounded-full ${tokens.activeDot}`} />
                    ) : isAncestorActive ? (
                      <span className={`h-1.5 w-1.5 rounded-full ${tokens.ancestorDot}`} />
                    ) : (
                      <span className={`h-1 w-1 rounded-full ${tokens.idleDot}`} />
                    )}
                  </span>

                  <button
                    type="button"
                    disabled={!canJump}
                    aria-current={isExactActive ? 'location' : undefined}
                    onClick={() => onSelectEntry(entry)}
                    className={`min-w-0 flex-1 text-left text-[12px] leading-snug transition-colors ${
                      isExactActive
                        ? tokens.activeText
                        : entry.level === 1
                          ? tokens.level1Text
                          : tokens.level2Text
                    } disabled:opacity-50`}
                  >
                    <span className="block break-words">{displayTitle}</span>
                    {isExactActive && (
                      <span className={`mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium ${tokens.activeBadge}`}>
                        <span>Текущий раздел</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                  </button>

                  <div className={`flex shrink-0 items-center gap-1.5 pt-0.5 font-mono text-[10.5px] tabular-nums ${tokens.muted}`}>
                    {entry.pdf_page_index !== null && (
                      <span
                        className={
                          isExactActive
                            ? tokens.activeText
                            : pageMismatch
                              ? `font-semibold ${tokens.mismatchPage}`
                              : ''
                        }
                        title="Фактическая страница PDF"
                      >
                        {compact ? `${entry.pdf_page_index + 1}` : `PDF ${entry.pdf_page_index + 1}`}
                      </span>
                    )}
                    {!compact && entry.node_id && (
                      <button
                        type="button"
                        aria-label={`Переименовать раздел «${displayTitle}»`}
                        onClick={() => {
                          setEditingNodeId(entry.node_id);
                          setEditingTitle(displayTitle);
                        }}
                        className="rounded p-0.5 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-200 hover:text-slate-700"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!compact && entry.ambiguity_note && (
                <p className="mt-1 pl-7 text-[10.5px] leading-snug text-amber-800">
                  {entry.sources.join(', ')} · {entry.ambiguity_note}
                </p>
              )}
            </div>

            {hasChildren && !isCollapsed && <div className="mt-0.5">{renderNodes(entry.children)}</div>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className={`flex h-full min-h-0 flex-col ${tokens.shell}`}>
      <div className={`flex items-center justify-between gap-2 border-b px-3 py-2 ${tokens.headerBorder}`}>
        <div className="min-w-0">
          <h2 className={`truncate text-xs font-bold ${tokens.headerTitle}`}>Оглавление</h2>
          {!compact && (
            <p className={`mt-0.5 truncate text-[11px] ${tokens.muted}`}>
              Источники: {sourcesPresent.join(', ') || 'heading'}
            </p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Скрыть оглавление"
            className={`rounded p-1 ${tokens.closeBtn}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div ref={listScrollRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
        {entries.length > 0 ? (
          renderNodes(entries)
        ) : (
          <p className={`px-2 py-4 text-xs ${tokens.muted}`}>Оглавление не обнаружено.</p>
        )}
      </div>
    </div>
  );
}
