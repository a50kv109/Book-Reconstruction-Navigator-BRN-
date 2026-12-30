import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  ListTree,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ExtractionResultListItem, NormalizedBBox } from '../types/extraction';
import type {
  BookProjectState,
  BookSearchHit,
  BpkgBuildSummary,
  BpkgVerifyResult,
  ReaderBlock,
  ReaderDocument,
  ReaderFontFamily,
  ReaderPreferences,
  ReaderTheme,
  ReaderTocEntry,
} from '../types/dualRepresentation';
import {
  buildBlockToTocMap,
  computePdfTargetScrollTop,
  computeScrollTopInsideContainer,
  findVisibleNodeAtViewportTop,
  flattenTocEntries,
  resolveTocNavigationTarget,
} from '../lib/reader/tocNavigation';
import { buildBpkgBuildRequestBody } from '../lib/bpkg/buildRequest';
import { ReaderTocPanel } from './ReaderTocPanel';
import { ReaderStylePanel } from './ReaderStylePanel';

type RightTab = 'read' | 'toc' | 'search' | 'project' | 'style';

const DEFAULT_PREFS: ReaderPreferences = {
  fontFamily: 'literata',
  fontSizePx: 17,
  lineHeight: 1.68,
  contentMaxWidthPx: 720,
  theme: 'light',
  splitRatio: 0.42,
  hideRunningHeaders: true,
};

const THEME_CLASSES: Record<
  ReaderTheme,
  {
    panel: string;
    text: string;
    muted: string;
    border: string;
    formula: string;
    active: string;
    flash: string;
    subHeader: string;
    btn: string;
    tableHead: string;
    tableBorder: string;
    warning: string;
    noteBox: string;
    onPage: string;
    hover: string;
  }
> = {
  light: {
    panel: 'bg-white',
    text: 'text-[#161b22]',
    muted: 'text-[#525d6b]',
    border: 'border-slate-200',
    formula: 'bg-slate-50 border-slate-200 text-[#161b22]',
    active: 'bg-blue-50/85 ring-1 ring-blue-500/70',
    flash: 'bg-blue-100/90 ring-2 ring-[#1e40af]',
    subHeader: 'border-slate-200 bg-[#f8f9fb] text-[#161b22]',
    btn: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
    tableHead: 'bg-slate-100/90 text-slate-800',
    tableBorder: 'border-slate-200',
    warning: 'border-amber-300/70 bg-amber-50 text-amber-900',
    noteBox: 'border-slate-300 bg-white text-slate-900',
    onPage: 'ring-1 ring-slate-300/70',
    hover: 'hover:ring-1 hover:ring-slate-300/60',
  },
  sepia: {
    panel: 'bg-[#f6efe2]',
    text: 'text-[#2c2218]',
    muted: 'text-[#6a5742]',
    border: 'border-[#dfd2bd]',
    formula: 'bg-[#efe4d0] border-[#d7c6a9] text-[#2c2218]',
    active: 'bg-[#eadec5] ring-1 ring-amber-800/55',
    flash: 'bg-[#e3d2b0] ring-2 ring-amber-800',
    subHeader: 'border-[#dfd2bd] bg-[#efe6d6] text-[#2c2218]',
    btn: 'border-[#cbb799] bg-[#faf4e8] text-[#3a2d1f] hover:bg-[#efe4d0]',
    tableHead: 'bg-[#eae0cb] text-[#2c2218]',
    tableBorder: 'border-[#d7c6a9]',
    warning: 'border-amber-700/40 bg-[#f2e2c4] text-[#4a3110]',
    noteBox: 'border-[#cbb799] bg-[#faf4e8] text-[#2c2218]',
    onPage: 'ring-1 ring-[#cbb799]/80',
    hover: 'hover:ring-1 hover:ring-[#cbb799]/60',
  },
  dark: {
    panel: 'bg-[#0f172a]',
    text: 'text-[#f1f5f9]',
    muted: 'text-[#94a3b8]',
    border: 'border-slate-800',
    formula: 'bg-slate-900 border-slate-700 text-[#f1f5f9]',
    active: 'bg-blue-950/75 ring-1 ring-blue-400/75',
    flash: 'bg-blue-900/80 ring-2 ring-blue-400',
    subHeader: 'border-slate-800 bg-[#162033] text-[#f1f5f9]',
    btn: 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700',
    tableHead: 'bg-slate-900 text-slate-100',
    tableBorder: 'border-slate-700',
    warning: 'border-amber-500/40 bg-amber-950/60 text-amber-200',
    noteBox: 'border-slate-700 bg-slate-900 text-slate-100',
    onPage: 'ring-1 ring-slate-700',
    hover: 'hover:ring-1 hover:ring-slate-700/80',
  },
};

function renderHighlightedSnippet(snippet: string) {
  const parts = snippet.split(/(«[^»]+»)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('«') && part.endsWith('»')) {
      return (
        <mark key={idx} className="rounded bg-amber-200/80 px-0.5 text-slate-950">
          {part.slice(1, -1)}
        </mark>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function readerFontCss(family: ReaderFontFamily): string {
  if (family === 'georgia') return 'var(--font-georgia)';
  if (family === 'sans') return 'var(--font-arial)';
  if (family === 'mono') return 'var(--font-mono)';
  return 'var(--font-literata)';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function reflowParagraphText(raw: string): string {
  // Collapse PDF visual line wraps into smooth reading prose while preserving explicit hyphenation
  return raw
    .replace(/([A-Za-zА-Яа-яёЁ])-\n([A-Za-zА-Яа-яёЁ])/g, '$1$2')
    .replace(/\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getBlockPreviewTitle(block: ReaderBlock): string {
  if (block.kind === 'heading') return block.text.replace(/\s+/g, ' ').slice(0, 80);
  if (block.kind === 'formula') return block.raw_text.replace(/\s+/g, ' ').slice(0, 80);
  if (block.kind === 'table') return `Таблица (${block.rows.length} стр.)`;
  if (block.kind === 'figure') return block.caption ?? 'Иллюстрация';
  return block.text.replace(/\s+/g, ' ').slice(0, 80);
}

interface DualReaderViewProps {
  requestedBookId?: string | null;
  onOpenStructure?: () => void;
}

export function DualReaderView({ requestedBookId, onOpenStructure }: DualReaderViewProps) {
  const [availableBooks, setAvailableBooks] = useState<ExtractionResultListItem[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string>(requestedBookId ?? '');
  const [readerDoc, setReaderDoc] = useState<ReaderDocument | null>(null);
  const [project, setProject] = useState<BookProjectState | null>(null);
  const [prefs, setPrefs] = useState<ReaderPreferences>(DEFAULT_PREFS);
  const [packages, setPackages] = useState<BpkgBuildSummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const [pageIndex, setPageIndex] = useState(0);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [showOverlay, setShowOverlay] = useState(true);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [activeTocId, setActiveTocId] = useState<string | null>(null);
  const [flashNodeId, setFlashNodeId] = useState<string | null>(null);
  const [showTocRail, setShowTocRail] = useState(true);
  const [rightTab, setRightTab] = useState<RightTab>('read');
  const [prefsSaveStatus, setPrefsSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // FTS5 Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchNodeType, setSearchNodeType] = useState<string>('');
  const [searchHits, setSearchHits] = useState<BookSearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchExecuted, setSearchExecuted] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Reading position char_offset + original crop toggle state
  const [activeCharOffset, setActiveCharOffset] = useState<number>(0);
  const [openCropNodeIds, setOpenCropNodeIds] = useState<Record<string, boolean>>({});
  const [cropErrorNodeIds, setCropErrorNodeIds] = useState<Record<string, boolean>>({});

  // Notes state
  const [noteDraftNodeId, setNoteDraftNodeId] = useState<string | null>(null);
  const [noteDraftText, setNoteDraftText] = useState('');

  // Package build/verify state
  const [bpkgBusy, setBpkgBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<BpkgVerifyResult | null>(null);
  const [showVerifyPanel, setShowVerifyPanel] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Resizable split pane + independent scroll container refs
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingSplitRef = useRef(false);
  const pdfScrollRef = useRef<HTMLDivElement | null>(null);
  const pdfImgRef = useRef<HTMLImageElement | null>(null);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const blockElementRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Navigation & anti-loop synchronization refs
  const programmaticNavLockUntilRef = useRef<number>(0);
  const pendingScrollTargetRef = useRef<{ nodeId: string; behavior: ScrollBehavior } | null>(null);
  const pendingInitialScrollTopRef = useRef<number | null>(null);
  const pendingPdfBboxRef = useRef<{ pageIndex: number; bbox: NormalizedBBox | null } | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoSavePatchRef = useRef<
    Partial<Pick<BookProjectState, 'reader_preferences' | 'user_data'>>
  >({});
  const pendingAutoSaveStatusRef = useRef(false);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadBook = useCallback(async (bookId: string) => {
    setLoading(true);
    setError(null);
    setVerifyResult(null);
    setShowVerifyPanel(false);
    setSearchHits([]);
    setSearchExecuted(false);
    setSearchError(null);
    setPrefsSaveStatus('idle');
    try {
      const res = await fetch(`/api/reader/${encodeURIComponent(bookId)}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { reader: ReaderDocument; project: BookProjectState };
      setReaderDoc(data.reader);
      setProject(data.project);
      setPrefs(data.project.reader_preferences ?? DEFAULT_PREFS);
      const startPage = Math.max(
        0,
        Math.min(data.reader.page_count - 1, data.project.user_data.last_page_index ?? 0),
      );
      const savedNodeId = data.project.user_data.last_node_id ?? null;
      const savedScrollTop = data.project.user_data.last_scroll_top ?? 0;

      setPageIndex(startPage);
      setPageInput(String(startPage + 1));
      setActiveNodeId(savedNodeId);
      setActiveCharOffset(data.project.user_data.last_char_offset ?? 0);

      const initialBlockTocMap = buildBlockToTocMap(data.reader.blocks, data.reader.toc);
      if (savedNodeId && initialBlockTocMap.has(savedNodeId)) {
        setActiveTocId(initialBlockTocMap.get(savedNodeId)!.tocId);
      } else {
        const flat = flattenTocEntries(data.reader.toc);
        const byPage = flat.find((item) => item.entry.pdf_page_index === startPage);
        setActiveTocId(byPage?.tocId ?? null);
      }

      if (savedScrollTop > 0) {
        pendingInitialScrollTopRef.current = savedScrollTop;
      } else if (savedNodeId) {
        pendingScrollTargetRef.current = { nodeId: savedNodeId, behavior: 'auto' };
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить книгу.');
      setReaderDoc(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLists = useCallback(async () => {
    try {
      const [extRes, pkgRes] = await Promise.all([
        fetch('/api/extraction/results'),
        fetch('/api/bpkg/list'),
      ]);
      if (pkgRes.ok) {
        const pd = (await pkgRes.json()) as { packages?: BpkgBuildSummary[] };
        setPackages(pd.packages ?? []);
      }
      if (extRes.ok) {
        const ed = (await extRes.json()) as { results?: ExtractionResultListItem[] };
        const items = ed.results ?? [];
        setAvailableBooks(items);
        if (items.length > 0 && !selectedBookId) {
          setSelectedBookId(items[0].book_id);
        } else if (items.length === 0) {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  }, [selectedBookId]);

  useEffect(() => {
    void refreshLists();
  }, [refreshLists]);

  useEffect(() => {
    if (requestedBookId) {
      setSelectedBookId(requestedBookId);
    }
  }, [requestedBookId]);

  useEffect(() => {
    if (selectedBookId) {
      void loadBook(selectedBookId);
    }
  }, [selectedBookId, loadBook]);

  // Persist project patch safely (never modifies .bpkg or source.pdf)
  const persistProject = useCallback(
    async (
      patch: Partial<Pick<BookProjectState, 'reader_preferences' | 'toc_overrides' | 'user_data'>>,
      toast?: string,
      silentStatus = false,
    ) => {
      if (!readerDoc) return;
      if (!silentStatus) setPrefsSaveStatus('saving');
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(readerDoc.book_id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as { project: BookProjectState };
        setProject(data.project);
        if (!silentStatus) setPrefsSaveStatus('saved');
        if (toast) setActionMessage(toast);
      } catch (err) {
        if (!silentStatus) setPrefsSaveStatus('error');
        setActionMessage(
          err instanceof Error ? `Ошибка сохранения проекта: ${err.message}` : 'Ошибка сохранения проекта.',
        );
      }
    },
    [readerDoc],
  );

  // Debounced auto-save for reading preferences, current node, page, and scroll position
  const scheduleProjectAutoSave = useCallback(
    (
      patch: Partial<Pick<BookProjectState, 'reader_preferences' | 'user_data'>>,
      showStatus = false,
    ) => {
      if (!readerDoc) return;
      if (showStatus) {
        setPrefsSaveStatus('saving');
        pendingAutoSaveStatusRef.current = true;
      }
      pendingAutoSavePatchRef.current = {
        ...pendingAutoSavePatchRef.current,
        ...patch,
      };
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = setTimeout(() => {
        const merged = { ...pendingAutoSavePatchRef.current };
        const shouldShowStatus = pendingAutoSaveStatusRef.current;
        pendingAutoSavePatchRef.current = {};
        pendingAutoSaveStatusRef.current = false;
        if (merged.user_data && readerScrollRef.current) {
          merged.user_data = {
            ...merged.user_data,
            last_scroll_top: Math.round(readerScrollRef.current.scrollTop),
          };
        }
        void persistProject(merged, undefined, !shouldShowStatus);
      }, 450);
    },
    [readerDoc, persistProject],
  );

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (scrollSyncRafRef.current !== null) cancelAnimationFrame(scrollSyncRafRef.current);
    };
  }, []);

  // Split divider drag handlers
  const handleDividerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingSplitRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDividerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    const rawRatio = (e.clientX - rect.left) / rect.width;
    const clamped = Math.max(0.28, Math.min(0.72, rawRatio));
    setPrefs((prev) => ({ ...prev, splitRatio: Math.round(clamped * 1000) / 1000 }));
  };

  const handleDividerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current) return;
    draggingSplitRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    scheduleProjectAutoSave({ reader_preferences: prefs }, false);
  };

  const handleDividerKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPrefs((prev) => {
        const next = { ...prev, splitRatio: Math.max(0.28, Math.round((prev.splitRatio - 0.04) * 100) / 100) };
        scheduleProjectAutoSave({ reader_preferences: next }, false);
        return next;
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPrefs((prev) => {
        const next = { ...prev, splitRatio: Math.min(0.72, Math.round((prev.splitRatio + 0.04) * 100) / 100) };
        scheduleProjectAutoSave({ reader_preferences: next }, false);
        return next;
      });
    }
  };

  const currentPage = useMemo(() => {
    if (!readerDoc) return null;
    return readerDoc.pages[pageIndex] ?? null;
  }, [readerDoc, pageIndex]);

  const currentPackage = useMemo(
    () => packages.find((p) => p.book_id === selectedBookId) ?? null,
    [packages, selectedBookId],
  );

  const tocOverrideMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of project?.toc_overrides ?? []) {
      map.set(o.node_id, o.custom_title);
    }
    return map;
  }, [project]);

  const bookmarkNodeIds = useMemo(() => {
    return new Set((project?.user_data.bookmarks ?? []).map((b) => b.node_id));
  }, [project]);

  const flatToc = useMemo(() => (readerDoc ? flattenTocEntries(readerDoc.toc) : []), [readerDoc]);

  const blockToTocMap = useMemo(
    () => (readerDoc ? buildBlockToTocMap(readerDoc.blocks, readerDoc.toc) : new Map()),
    [readerDoc],
  );

  const activeTocAncestors = useMemo(() => {
    if (!activeTocId) return new Set<string>();
    const item = flatToc.find((t) => t.tocId === activeTocId);
    return new Set(item?.ancestorTocIds ?? []);
  }, [flatToc, activeTocId]);

  const activeTocTitle = useMemo(() => {
    if (activeTocId) {
      const found = flatToc.find((t) => t.tocId === activeTocId);
      if (found) {
        return (found.entry.node_id && tocOverrideMap.get(found.entry.node_id)) || found.entry.title;
      }
    }
    if (activeNodeId && blockToTocMap.has(activeNodeId)) {
      return blockToTocMap.get(activeNodeId)!.title;
    }
    return readerDoc?.title ?? 'Начало книги';
  }, [activeTocId, flatToc, tocOverrideMap, activeNodeId, blockToTocMap, readerDoc]);

  const filteredBlocks = useMemo(() => {
    if (!readerDoc) return [];
    const hideMeta = prefs.hideRunningHeaders ?? true;
    return readerDoc.blocks.filter((block) =>
      hideMeta ? block.role_tag !== 'running_header' && block.role_tag !== 'page_number' : true,
    );
  }, [readerDoc, prefs.hideRunningHeaders]);

  const triggerNodeFlash = useCallback((nodeId: string | null) => {
    if (!nodeId) return;
    setFlashNodeId(nodeId);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      setFlashNodeId((cur) => (cur === nodeId ? null : cur));
    }, 1800);
  }, []);

  // Scroll ONLY inside readerScrollRef (never scrolls the application window)
  const scrollReaderContainerToNode = useCallback((nodeId: string, behavior: ScrollBehavior = 'smooth') => {
    const container = readerScrollRef.current;
    const el = blockElementRefs.current.get(nodeId);
    if (!container || !el) return false;

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop = computeScrollTopInsideContainer({
      containerTop: containerRect.top,
      containerScrollTop: container.scrollTop,
      elementTop: elRect.top,
      paddingTop: 16,
    });
    const distance = Math.abs(targetTop - container.scrollTop);
    const effectiveBehavior: ScrollBehavior =
      behavior === 'smooth' && distance > 2400 ? 'auto' : behavior;

    programmaticNavLockUntilRef.current =
      Date.now() + (effectiveBehavior === 'smooth' ? 1600 : 260);

    const releaseLockOnScrollEnd = () => {
      programmaticNavLockUntilRef.current = Date.now() + 60;
      container.removeEventListener('scrollend', releaseLockOnScrollEnd);
    };
    container.addEventListener('scrollend', releaseLockOnScrollEnd, { once: true });

    container.scrollTo({ top: targetTop, behavior: effectiveBehavior });
    return true;
  }, []);

  // Scroll ONLY inside pdfScrollRef to show a verified normalized_bbox region
  const scrollPdfContainerToBbox = useCallback((bbox: NormalizedBBox | null) => {
    const container = pdfScrollRef.current;
    const img = pdfImgRef.current;
    if (!container) return;
    if (!bbox || !img) {
      container.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const targetTop = computePdfTargetScrollTop({
      containerHeight: container.clientHeight,
      pageContentHeight: img.clientHeight,
      bbox,
      paddingTop: 56,
    });
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, []);

  // Apply pending scroll target when switching back to 'read' or after initial load
  useEffect(() => {
    if (rightTab !== 'read' || !readerDoc) return;

    if (pendingInitialScrollTopRef.current !== null && readerScrollRef.current) {
      const targetTop = pendingInitialScrollTopRef.current;
      pendingInitialScrollTopRef.current = null;
      pendingScrollTargetRef.current = null;
      programmaticNavLockUntilRef.current = Date.now() + 250;
      requestAnimationFrame(() => {
        readerScrollRef.current?.scrollTo({ top: targetTop, behavior: 'auto' });
      });
      return;
    }

    if (pendingScrollTargetRef.current) {
      const { nodeId, behavior } = pendingScrollTargetRef.current;
      pendingScrollTargetRef.current = null;
      requestAnimationFrame(() => {
        scrollReaderContainerToNode(nodeId, behavior);
      });
    }
  }, [rightTab, readerDoc, scrollReaderContainerToNode]);

  // Apply pending PDF region scroll if staying on the same page
  useEffect(() => {
    const pending = pendingPdfBboxRef.current;
    if (!pending || pending.pageIndex !== pageIndex) return;
    if (pdfImgRef.current && pdfImgRef.current.complete && pdfImgRef.current.clientHeight > 0) {
      pendingPdfBboxRef.current = null;
      scrollPdfContainerToBbox(pending.bbox);
    }
  }, [pageIndex, scrollPdfContainerToBbox]);

  // Bidirectional jump: Reader block / Search / Bookmark / PDF -> synced Reader + PDF
  const jumpToBlock = useCallback(
    (
      nodeId: string | null,
      targetPageIndex: number,
      scrollReader = false,
      explicitBbox?: NormalizedBBox | null,
      explicitTocId?: string | null,
    ) => {
      if (!readerDoc) return;
      const safePage = Math.max(0, Math.min(readerDoc.page_count - 1, targetPageIndex));
      const matchedBlock = nodeId ? readerDoc.blocks.find((b) => b.node_id === nodeId) : undefined;
      const targetBbox = explicitBbox !== undefined ? explicitBbox : matchedBlock?.anchor.normalized_bbox ?? null;

      programmaticNavLockUntilRef.current = Date.now() + (scrollReader ? 1600 : 400);
      setPageIndex(safePage);
      setPageInput(String(safePage + 1));
      setActiveNodeId(nodeId);

      if (explicitTocId !== undefined) {
        setActiveTocId(explicitTocId);
      } else if (nodeId && blockToTocMap.has(nodeId)) {
        setActiveTocId(blockToTocMap.get(nodeId)!.tocId);
      }

      if (targetBbox) {
        pendingPdfBboxRef.current = { pageIndex: safePage, bbox: targetBbox };
        if (safePage === pageIndex) {
          requestAnimationFrame(() => scrollPdfContainerToBbox(targetBbox));
          pendingPdfBboxRef.current = null;
        }
      } else {
        pendingPdfBboxRef.current = { pageIndex: safePage, bbox: null };
        if (safePage === pageIndex) {
          pdfScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          pendingPdfBboxRef.current = null;
        }
      }

      if (scrollReader && nodeId) {
        triggerNodeFlash(nodeId);
        if (rightTab !== 'read') {
          pendingScrollTargetRef.current = { nodeId, behavior: 'smooth' };
          setRightTab('read');
        } else {
          requestAnimationFrame(() => {
            scrollReaderContainerToNode(nodeId, 'smooth');
          });
        }
      }

      scheduleProjectAutoSave(
        {
          user_data: {
            ...(project?.user_data ?? {
              bookmarks: [],
              notes: [],
              last_page_index: 0,
              last_node_id: null,
              last_char_offset: 0,
              last_scroll_top: 0,
            }),
            last_page_index: safePage,
            last_node_id: nodeId,
            last_char_offset: activeCharOffset,
            last_scroll_top: Math.round(readerScrollRef.current?.scrollTop ?? 0),
          },
        },
        false,
      );
    },
    [
      readerDoc,
      blockToTocMap,
      pageIndex,
      rightTab,
      project,
      activeCharOffset,
      scrollPdfContainerToBbox,
      scrollReaderContainerToNode,
      triggerNodeFlash,
      scheduleProjectAutoSave,
    ],
  );

  // TOC Navigation: TOC item -> resolve node_id & verified bbox -> simultaneous 4-action sync
  const handleSelectTocEntry = useCallback(
    (entry: ReaderTocEntry) => {
      if (!readerDoc) return;
      const resolution = resolveTocNavigationTarget(entry, readerDoc.blocks);
      const targetPage = resolution.pageIndex ?? entry.pdf_page_index;
      if (targetPage === null) return;

      // Ensure target node exists in visible list (if hidden as header, temporarily reveal or jump to first page block)
      let targetNodeId = resolution.nodeId;
      if (targetNodeId && !filteredBlocks.some((b) => b.node_id === targetNodeId)) {
        const pageFallback = filteredBlocks.find((b) => b.page_index === targetPage);
        targetNodeId = pageFallback?.node_id ?? null;
      } else if (!targetNodeId) {
        const pageFallback = filteredBlocks.find((b) => b.page_index === targetPage);
        targetNodeId = pageFallback?.node_id ?? null;
      }

      jumpToBlock(
        targetNodeId,
        targetPage,
        true,
        resolution.hasVerifiedRegion ? resolution.bbox : null,
        entry.toc_id,
      );
    },
    [readerDoc, filteredBlocks, jumpToBlock],
  );

  // Reverse scroll sync: manual Reader scroll -> updates active TOC entry & PDF page without loop
  const handleReaderScroll = useCallback(() => {
    if (rightTab !== 'read' || !readerDoc) return;
    if (Date.now() < programmaticNavLockUntilRef.current) return;
    if (scrollSyncRafRef.current !== null) return;

    scrollSyncRafRef.current = requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      const container = readerScrollRef.current;
      if (!container || Date.now() < programmaticNavLockUntilRef.current) return;

      const containerTop = container.getBoundingClientRect().top;
      const measurements = [];
      for (const block of filteredBlocks) {
        const el = blockElementRefs.current.get(block.node_id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        measurements.push({
          nodeId: block.node_id,
          pageIndex: block.page_index,
          top: rect.top,
          bottom: rect.bottom,
        });
      }

      const visible = findVisibleNodeAtViewportTop(measurements, containerTop, 48);
      if (!visible) return;

      const mappedToc = blockToTocMap.get(visible.nodeId);
      setActiveNodeId((prev) => (prev === visible.nodeId ? prev : visible.nodeId));
      const nextTocId = mappedToc ? mappedToc.tocId : null;
      setActiveTocId((prev) => (prev === nextTocId ? prev : nextTocId));

      if (visible.pageIndex !== pageIndex) {
        pendingPdfBboxRef.current = null;
        setPageIndex(visible.pageIndex);
        setPageInput(String(visible.pageIndex + 1));
      }

      scheduleProjectAutoSave(
        {
          user_data: {
            ...(project?.user_data ?? {
              bookmarks: [],
              notes: [],
              last_page_index: 0,
              last_node_id: null,
              last_char_offset: 0,
              last_scroll_top: 0,
            }),
            last_page_index: visible.pageIndex,
            last_node_id: visible.nodeId,
            last_char_offset: activeCharOffset,
            last_scroll_top: Math.round(container.scrollTop),
          },
        },
        false,
      );
    });
  }, [
    rightTab,
    readerDoc,
    filteredBlocks,
    blockToTocMap,
    pageIndex,
    project,
    activeCharOffset,
    scheduleProjectAutoSave,
  ]);

  const updatePrefs = useCallback(
    (updater: (prev: ReaderPreferences) => ReaderPreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        scheduleProjectAutoSave({ reader_preferences: next }, true);
        return next;
      });
    },
    [scheduleProjectAutoSave],
  );

  // Bidirectional jump: Original PDF bbox -> Reader
  const handleOverlayClick = (nodeId: string, targetPageIndex: number) => {
    jumpToBlock(nodeId, targetPageIndex, true);
  };

  const handlePageJumpSubmit = (nextPage: number) => {
    if (!readerDoc) return;
    const clamped = Math.max(0, Math.min(readerDoc.page_count - 1, nextPage));
    pendingPdfBboxRef.current = null;
    setPageIndex(clamped);
    setPageInput(String(clamped + 1));
  };

  const runSearch = async (queryText: string, nodeTypeOverride?: string) => {
    if (!readerDoc) return;
    const q = queryText.trim();
    const activeType = nodeTypeOverride !== undefined ? nodeTypeOverride : searchNodeType;
    if (!q) {
      setSearchHits([]);
      setSearchExecuted(false);
      setSearchError(null);
      return;
    }
    setSearchLoading(true);
    setSearchExecuted(true);
    setSearchError(null);
    try {
      const typeParam = activeType ? `&node_type=${encodeURIComponent(activeType)}` : '';
      const res = await fetch(
        `/api/reader/${encodeURIComponent(readerDoc.book_id)}/search?q=${encodeURIComponent(q)}${typeParam}&limit=40`,
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { hits?: BookSearchHit[] };
      setSearchHits(data.hits ?? []);
    } catch (err) {
      setSearchHits([]);
      setSearchError(
        err instanceof Error ? `Ошибка поиска FTS5: ${err.message}` : 'Ошибка выполнения поиска FTS5.',
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const toggleBookmark = async (block: ReaderBlock) => {
    if (!project) return;
    const exists = project.user_data.bookmarks.some((b) => b.node_id === block.node_id);
    const nextBookmarks = exists
      ? project.user_data.bookmarks.filter((b) => b.node_id !== block.node_id)
      : [
          ...project.user_data.bookmarks,
          {
            id: `bm_${Date.now()}`,
            node_id: block.node_id,
            page_index: block.page_index,
            title: getBlockPreviewTitle(block),
            created_at: new Date().toISOString(),
          },
        ];
    await persistProject(
      { user_data: { ...project.user_data, bookmarks: nextBookmarks } },
      exists ? 'Закладка удалена из проекта книги.' : 'Закладка сохранена в проекте книги.',
    );
  };

  const handleSaveNote = async () => {
    if (!project || !noteDraftNodeId || !noteDraftText.trim() || !readerDoc) return;
    const block = readerDoc.blocks.find((b) => b.node_id === noteDraftNodeId);
    const now = new Date().toISOString();
    const nextNotes = [
      ...project.user_data.notes,
      {
        id: `note_${Date.now()}`,
        node_id: noteDraftNodeId,
        page_index: block?.page_index ?? pageIndex,
        text: noteDraftText.trim(),
        created_at: now,
        updated_at: now,
      },
    ];
    setNoteDraftNodeId(null);
    setNoteDraftText('');
    await persistProject(
      { user_data: { ...project.user_data, notes: nextNotes } },
      'Заметка сохранена в проекте книги.',
    );
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!project) return;
    const nextNotes = project.user_data.notes.filter((n) => n.id !== noteId);
    await persistProject({ user_data: { ...project.user_data, notes: nextNotes } }, 'Заметка удалена.');
  };

  const handleSaveTocOverride = async (nodeId: string, customTitle: string) => {
    if (!project || !customTitle.trim()) return;
    const others = project.toc_overrides.filter((o) => o.node_id !== nodeId);
    const next = [
      ...others,
      { node_id: nodeId, custom_title: customTitle.trim(), updated_at: new Date().toISOString() },
    ];
    await persistProject(
      { toc_overrides: next },
      'Название раздела сохранено в Book Project (не изменяет .bpkg).',
      true,
    );
  };

  const handleBuildBpkg = async () => {
    if (!readerDoc || bpkgBusy) return;
    setBpkgBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/bpkg/build/${encodeURIComponent(readerDoc.book_id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          buildBpkgBuildRequestBody({
            includeSearchDb: true,
            allowWorking: false,
          }),
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        package?: BpkgBuildSummary;
        error?: string;
      };
      if (!res.ok || !data.package) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setActionMessage(
        `Пакет ${data.package.file_name} (${formatBytes(data.package.size_bytes)}) собран с проверкой SHA-256 и схем M0.2.`,
      );
      await refreshLists();
      await loadBook(readerDoc.book_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сборки пакета .bpkg.');
    } finally {
      setBpkgBusy(false);
    }
  };

  const handleVerifyBpkg = async (bookId: string) => {
    if (bpkgBusy) return;
    setBpkgBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bpkg/verify/${encodeURIComponent(bookId)}`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        verification?: BpkgVerifyResult;
        error?: string;
      };
      if (!res.ok || !data.verification) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setVerifyResult(data.verification);
      setShowVerifyPanel(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки целостности .bpkg.');
    } finally {
      setBpkgBusy(false);
    }
  };

  const handleImportBpkg = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || bpkgBusy) return;
    setBpkgBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/bpkg/import', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        package?: BpkgBuildSummary;
        verification?: BpkgVerifyResult;
        readerAvailable?: boolean;
        readerRestoration?: { status?: 'restored' | 'incomplete'; reason?: string };
        error?: string;
      };
      if (!res.ok || !data.package) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      if (data.verification) {
        setVerifyResult(data.verification);
        setShowVerifyPanel(true);
      }
      await refreshLists();
      if (data.readerRestoration?.status === 'incomplete' || data.readerAvailable === false) {
        setActionMessage(
          `Пакет ${data.package.file_name} проверен и сохранён, но полный Reader недоступен: ${data.readerRestoration?.reason ?? 'отсутствует source.pdf.'}`,
        );
      } else {
        setActionMessage(`Пакет ${data.package.file_name} проверен и открыт.`);
        setSelectedBookId(data.package.book_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка импорта пакета .bpkg.');
    } finally {
      setBpkgBusy(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const theme = THEME_CLASSES[prefs.theme];

  if (loading && !readerDoc) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Построение двойного представления книги и индекса SQLite FTS5…
      </div>
    );
  }

  if (!readerDoc && availableBooks.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">Нет обработанных книг</h2>
        <p className="mt-2 text-sm text-slate-600">
          Сначала выполните структурное извлечение PDF в разделе «Структура PDF» (например, для эталонной книги механики).
        </p>
        {onOpenStructure && (
          <button
            type="button"
            onClick={onOpenStructure}
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Перейти к «Структура PDF»
          </button>
        )}
      </div>
    );
  }

  const leftPct = Math.round(prefs.splitRatio * 100);
  const rightPct = 100 - leftPct;

  return (
    <div className="flex h-[calc(100vh-5.25rem)] min-h-[620px] flex-col gap-3">
      {/* Top Workspace Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <label htmlFor="reader-book-select" className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Книга:
          </label>
          <select
            id="reader-book-select"
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="max-w-[270px] truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900"
          >
            {availableBooks.map((item) => (
              <option key={item.book_id} value={item.book_id}>
                {item.title || item.source_file_name} ({item.page_count} стр.)
              </option>
            ))}
          </select>

          {readerDoc && (
            <span className="hidden font-mono text-[11px] text-slate-500 tabular-nums 2xl:inline whitespace-nowrap">
              {readerDoc.book_id} · спорных TOC: {readerDoc.toc_ambiguous_count}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!readerDoc || bpkgBusy}
            onClick={() => void handleBuildBpkg()}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
            Собрать .bpkg
          </button>

          {currentPackage && (
            <>
              <button
                type="button"
                disabled={bpkgBusy}
                onClick={() => void handleVerifyBpkg(currentPackage.book_id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Проверить .bpkg
              </button>
              <a
                href={currentPackage.download_url}
                download={currentPackage.file_name}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Скачать
              </a>
            </>
          )}

          <input
            ref={importInputRef}
            type="file"
            accept=".bpkg,application/zip"
            onChange={(e) => void handleImportBpkg(e)}
            className="sr-only"
            aria-label="Открыть файл .bpkg"
          />
          <button
            type="button"
            disabled={bpkgBusy}
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Открыть .bpkg
          </button>

          <button
            type="button"
            disabled={!readerDoc}
            onClick={() =>
              void persistProject(
                {
                  reader_preferences: prefs,
                  user_data: {
                    ...(project?.user_data ?? {
                      bookmarks: [],
                      notes: [],
                      last_page_index: 0,
                      last_node_id: null,
                    }),
                    last_page_index: pageIndex,
                    last_node_id: activeNodeId,
                    last_char_offset: activeCharOffset,
                    last_scroll_top: Math.round(readerScrollRef.current?.scrollTop ?? 0),
                  },
                },
                'Book Project сохранён отдельно от .bpkg и source.pdf.',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Сохранить проект
          </button>
        </div>
      </div>

      {/* Inline status / error strip */}
      {(error || actionMessage) && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2 text-xs ${
            error
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <span>{error ?? actionMessage}</span>
          <button
            type="button"
            aria-label="Скрыть сообщение"
            onClick={() => {
              setError(null);
              setActionMessage(null);
            }}
            className="rounded p-0.5 hover:bg-slate-200/70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible .bpkg Verification Report */}
      {showVerifyPanel && verifyResult && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              {verifyResult.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />
              )}
              <span className="font-semibold text-slate-900">
                Проверка .bpkg: {verifyResult.valid ? 'ПРОЙДЕНА' : 'ОШИБКА'}
              </span>
              <span className="font-mono text-slate-600 tabular-nums">
                ZIP-защита: {verifyResult.zip_security_passed ? 'OK' : 'FAIL'} · SHA-256: {verifyResult.integrity_passed ? 'OK' : 'FAIL'} · source.pdf: {verifyResult.source_pdf_hash_matched ? 'OK' : verifyResult.source_pdf_hash_matched === null ? '—' : 'FAIL'} · Схемы M0.2: {verifyResult.schemas_valid ? 'OK' : 'FAIL'} · FTS5: {verifyResult.search_db_valid ? `${verifyResult.search_docs_count} зап.` : 'FAIL'} · {verifyResult.file_count} файлов ({formatBytes(verifyResult.uncompressed_bytes)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowVerifyPanel(false)}
              aria-label="Закрыть отчёт проверки"
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {verifyResult.issues.length > 0 && (
            <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto border-t border-slate-100 pt-2">
              {verifyResult.issues.slice(0, 12).map((iss, idx) => (
                <li key={idx} className={iss.severity === 'error' ? 'text-red-700' : 'text-amber-800'}>
                  <span className="font-mono font-semibold">{iss.code}</span>
                  {iss.path ? ` (${iss.path})` : ''}: {iss.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Dual-Pane Resizable Workspace */}
      {readerDoc && (
        <div
          ref={splitContainerRef}
          style={{ ['--left-pane-w' as string]: `${leftPct}%`, ['--right-pane-w' as string]: `${rightPct}%` }}
          className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-0"
        >
          {/* LEFT PANE: Original PDF */}
          <section
            aria-label="Панель оригинала PDF"
            className="flex min-h-[380px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100 lg:min-h-0 lg:w-[var(--left-pane-w)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                  Оригинал PDF
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Предыдущая страница PDF"
                    disabled={pageIndex <= 0}
                    onClick={() => handlePageJumpSubmit(pageIndex - 1)}
                    className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={readerDoc.page_count}
                    value={pageInput}
                    aria-label="Номер страницы PDF"
                    onChange={(e) => setPageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const parsed = Number(pageInput);
                        if (Number.isFinite(parsed)) handlePageJumpSubmit(Math.round(parsed) - 1);
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(pageInput);
                      if (Number.isFinite(parsed)) handlePageJumpSubmit(Math.round(parsed) - 1);
                    }}
                    className="w-12 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center font-mono text-xs tabular-nums text-slate-900"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    / {readerDoc.page_count}
                  </span>
                  <button
                    type="button"
                    aria-label="Следующая страница PDF"
                    disabled={pageIndex >= readerDoc.page_count - 1}
                    onClick={() => handlePageJumpSubmit(pageIndex + 1)}
                    className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                {currentPage?.printed_page_label &&
                  currentPage.printed_page_label !== String(pageIndex + 1) && (
                    <span className="font-mono text-[11px] text-amber-700">
                      (печ. {currentPage.printed_page_label})
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    showOverlay
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  bbox
                </button>
                <button
                  type="button"
                  aria-label="Уменьшить масштаб PDF"
                  onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
                  className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center font-mono text-[11px] tabular-nums text-slate-600">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Увеличить масштаб PDF"
                  onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.15) * 100) / 100))}
                  className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div ref={pdfScrollRef} className="flex-1 overflow-auto p-4">
              {currentPage?.preview_image_path ? (
                <div
                  className="relative mx-auto bg-white shadow-sm ring-1 ring-slate-200"
                  style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: '1400px' }}
                >
                  <img
                    ref={pdfImgRef}
                    src={`/api/extraction/results/${encodeURIComponent(readerDoc.book_id)}/pages/${pageIndex}/preview`}
                    alt={`Страница PDF ${pageIndex + 1}`}
                    onLoad={() => {
                      const pending = pendingPdfBboxRef.current;
                      if (pending && pending.pageIndex === pageIndex) {
                        pendingPdfBboxRef.current = null;
                        scrollPdfContainerToBbox(pending.bbox);
                      } else if (!pending && pdfScrollRef.current) {
                        pdfScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
                      }
                    }}
                    className="block h-auto w-full select-none"
                    draggable={false}
                  />
                  {showOverlay && (
                    <svg
                      viewBox="0 0 1 1"
                      preserveAspectRatio="none"
                      className="absolute inset-0 h-full w-full"
                      aria-label="Интерактивные области страницы PDF"
                    >
                      {currentPage.overlay_items.map((item) => {
                        const [x0, y0, x1, y1] = item.normalized_bbox;
                        const active = item.node_id === activeNodeId;
                        return (
                          <rect
                            key={item.node_id}
                            x={x0}
                            y={y0}
                            width={Math.max(0.002, x1 - x0)}
                            height={Math.max(0.002, y1 - y0)}
                            fill={
                              active
                                ? 'rgba(37, 99, 235, 0.22)'
                                : item.kind === 'heading'
                                  ? 'rgba(29, 78, 216, 0.08)'
                                  : item.kind === 'formula'
                                    ? 'rgba(109, 40, 217, 0.10)'
                                    : item.kind === 'table'
                                      ? 'rgba(180, 83, 9, 0.08)'
                                      : item.kind === 'figure'
                                        ? 'rgba(4, 120, 87, 0.10)'
                                        : 'rgba(51, 65, 85, 0.03)'
                            }
                            stroke={
                              active
                                ? '#1d4ed8'
                                : item.kind === 'heading'
                                  ? '#2563eb'
                                  : item.kind === 'formula'
                                    ? '#7c3aed'
                                    : item.kind === 'table'
                                      ? '#d97706'
                                      : item.kind === 'figure'
                                        ? '#059669'
                                        : '#94a3b8'
                            }
                            strokeWidth={active ? 0.004 : 0.0014}
                            className="cursor-pointer transition-colors hover:fill-blue-500/20"
                            onClick={() => handleOverlayClick(item.node_id, item.page_index)}
                            data-node-id={item.node_id}
                          >
                            <title>{`${item.label} (${item.node_id})`}</title>
                          </rect>
                        );
                      })}
                    </svg>
                  )}
                </div>
              ) : readerDoc.source_available ? (
                <iframe
                  title={`Оригинал PDF, страница ${pageIndex + 1}`}
                  src={`/api/reader/${encodeURIComponent(readerDoc.book_id)}/source.pdf#page=${pageIndex + 1}`}
                  className="h-full min-h-[420px] w-full rounded border border-slate-200 bg-white"
                />
              ) : (
                <div className="flex h-full items-center justify-center rounded border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                  PNG-превью страницы {pageIndex + 1} недоступно.
                </div>
              )}
            </div>
          </section>

          {/* Resizable Divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Изменить ширину панелей"
            aria-valuemin={28}
            aria-valuemax={72}
            aria-valuenow={leftPct}
            tabIndex={0}
            onPointerDown={handleDividerPointerDown}
            onPointerMove={handleDividerPointerMove}
            onPointerUp={handleDividerPointerUp}
            onKeyDown={handleDividerKeyDown}
            className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center lg:flex"
          >
            <div className="h-12 w-1 rounded-full bg-slate-300 transition-colors hover:bg-slate-500" />
          </div>

          {/* RIGHT PANE: Reader Representation */}
          <section
            aria-label="Панель читательской версии"
            className={`flex min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 lg:min-h-0 ${theme.panel}`}
          >
            {/* Right pane mode tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5">
              <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Режимы читателя">
                {[
                  { id: 'read' as RightTab, label: 'Читатель', icon: null },
                  { id: 'toc' as RightTab, label: 'Оглавление', icon: ListTree },
                  { id: 'search' as RightTab, label: 'Поиск FTS5', icon: Search },
                  {
                    id: 'project' as RightTab,
                    label: `Проект (${(project?.user_data.bookmarks.length ?? 0) + (project?.user_data.notes.length ?? 0)})`,
                    icon: Bookmark,
                  },
                  { id: 'style' as RightTab, label: 'Вид', icon: SlidersHorizontal },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = rightTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRightTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                {rightTab === 'read' && (
                  <button
                    type="button"
                    onClick={() => setShowTocRail((v) => !v)}
                    aria-pressed={showTocRail}
                    className={`hidden items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors md:inline-flex whitespace-nowrap ${
                      showTocRail
                        ? 'border-blue-300 bg-blue-50 text-[#1e40af]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {showTocRail ? (
                      <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{showTocRail ? 'Скрыть дерево' : 'Дерево глав'}</span>
                  </button>
                )}

                <div className="hidden items-center gap-1 font-mono text-[11px] text-slate-400 xl:flex">
                  <button
                    type="button"
                    onClick={() => updatePrefs((p) => ({ ...p, splitRatio: 0.4 }))}
                    className="rounded px-1.5 py-0.5 hover:bg-slate-100 hover:text-slate-700"
                  >
                    40/60
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs((p) => ({ ...p, splitRatio: 0.5 }))}
                    className="rounded px-1.5 py-0.5 hover:bg-slate-100 hover:text-slate-700"
                  >
                    50/50
                  </button>
                </div>
              </div>
            </div>

            {/* Active Chapter Strip inside Reader Mode */}
            {rightTab === 'read' && (
              <div
                aria-label="Текущая глава"
                className={`flex items-center justify-between gap-3 border-b px-3.5 py-1.5 text-xs ${theme.subHeader}`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`shrink-0 text-[11px] font-semibold ${theme.muted}`}>
                    Текущая глава:
                  </span>
                  <span className="truncate font-semibold">{activeTocTitle}</span>
                </div>
                <span className={`shrink-0 font-mono text-[11px] tabular-nums ${theme.muted}`}>
                  PDF {pageIndex + 1} / {readerDoc.page_count}
                </span>
              </div>
            )}

            {/* Right Pane Body: keep Reader scroll container mounted so switching Вид/Поиск preserves exact scrollTop */}
            <div
              className={
                rightTab === 'read' ? 'flex min-h-0 flex-1 overflow-hidden' : 'hidden'
              }
            >
              {showTocRail && (
                <aside
                  aria-label="Навигация по оглавлению"
                  className={`hidden w-56 shrink-0 border-r md:block xl:w-64 ${
                    prefs.theme === 'dark'
                      ? 'border-slate-800'
                      : prefs.theme === 'sepia'
                        ? 'border-[#dfd2b5]'
                        : 'border-slate-200'
                  }`}
                >
                  <ReaderTocPanel
                    entries={readerDoc.toc}
                    activeTocId={activeTocId}
                    activeAncestorTocIds={activeTocAncestors}
                    activeNodeId={activeNodeId}
                    currentPageIndex={pageIndex}
                    tocOverrides={tocOverrideMap}
                    sourcesPresent={readerDoc.toc_sources_present}
                    compact
                    theme={prefs.theme}
                    onSelectEntry={handleSelectTocEntry}
                    onSaveOverride={handleSaveTocOverride}
                    onClose={() => setShowTocRail(false)}
                  />
                </aside>
              )}

                <div
                  ref={readerScrollRef}
                  onScroll={handleReaderScroll}
                  data-testid="reader-scroll-container"
                  className={`min-w-0 flex-1 overflow-y-auto px-5 py-6 ${theme.text}`}
                >
                  <div
                    className="mx-auto space-y-3"
                    style={{
                      fontFamily: readerFontCss(prefs.fontFamily),
                      maxWidth: `${prefs.contentMaxWidthPx}px`,
                      fontSize: `${prefs.fontSizePx}px`,
                      lineHeight: prefs.lineHeight,
                    }}
                  >
                    {filteredBlocks.map((block) => {
                      const isFlashing = block.node_id === flashNodeId;
                      const isActive = block.node_id === activeNodeId;
                      const isOnCurrentPage = block.page_index === pageIndex;
                      const isBookmarked = bookmarkNodeIds.has(block.node_id);

                      const wrapperClasses = `group relative rounded-md px-3 py-2 transition-colors duration-300 ${
                        isFlashing
                          ? theme.flash
                          : isActive
                            ? theme.active
                            : isOnCurrentPage
                              ? theme.onPage
                              : theme.hover
                      }`;

                      const displayHeading =
                        block.kind === 'heading'
                          ? tocOverrideMap.get(block.node_id) ?? block.text
                          : null;

                      return (
                        <article
                          key={block.node_id}
                          ref={(el) => {
                            if (el) blockElementRefs.current.set(block.node_id, el);
                            else blockElementRefs.current.delete(block.node_id);
                          }}
                          data-reader-node={block.node_id}
                          className={wrapperClasses}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-sans opacity-80">
                            <button
                              type="button"
                              onClick={() => jumpToBlock(block.node_id, block.page_index, false)}
                              className={`font-mono tabular-nums hover:underline ${theme.muted}`}
                            >
                              стр. {block.page_index + 1} · {block.kind}
                              {block.verification_status === 'ambiguous' ? ' · ambiguous' : ''}
                            </button>

                            <div className="flex items-center gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                              <button
                                type="button"
                                aria-label={isBookmarked ? 'Убрать закладку' : 'Добавить закладку'}
                                onClick={() => void toggleBookmark(block)}
                                className="rounded p-1 hover:bg-slate-500/15"
                              >
                                {isBookmarked ? (
                                  <BookmarkCheck className="h-3.5 w-3.5 text-blue-500" />
                                ) : (
                                  <Bookmark className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label="Добавить заметку к блоку"
                                onClick={() => {
                                  setNoteDraftNodeId(block.node_id);
                                  setNoteDraftText('');
                                }}
                                className="rounded p-1 hover:bg-slate-500/15"
                              >
                                <MessageSquarePlus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {block.kind === 'heading' && (
                            <button
                              type="button"
                              onClick={() => jumpToBlock(block.node_id, block.page_index, false)}
                              className={`block w-full text-left font-bold tracking-tight ${
                                block.level === 1
                                  ? 'text-[1.45em] mt-2 mb-1'
                                  : block.level === 2
                                    ? 'text-[1.2em] mt-1.5'
                                    : 'text-[1.05em]'
                              }`}
                            >
                              {displayHeading}
                            </button>
                          )}

                          {block.kind === 'formula' && (
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() => jumpToBlock(block.node_id, block.page_index, false)}
                                className={`block w-full rounded border px-4 py-3 text-left font-mono text-[0.95em] ${theme.formula}`}
                              >
                                <div className="whitespace-pre-wrap">{block.raw_text}</div>
                                {block.latex_hint && block.latex_hint !== block.raw_text && (
                                  <div className={`mt-1.5 text-[11px] ${theme.muted}`}>
                                    LaTeX-подсказка: {block.latex_hint}
                                  </div>
                                )}
                              </button>
                              <div className="flex items-center gap-2 font-sans text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCropNodeIds((prev) => ({
                                      ...prev,
                                      [block.node_id]: !prev[block.node_id],
                                    }));
                                    jumpToBlock(block.node_id, block.page_index, false);
                                  }}
                                  className={`rounded border px-2 py-0.5 font-medium transition-colors ${theme.btn}`}
                                >
                                  {openCropNodeIds[block.node_id] ? 'Скрыть кроп оригинала' : 'Кроп оригинала'}
                                </button>
                              </div>
                              {openCropNodeIds[block.node_id] && (
                                cropErrorNodeIds[block.node_id] ? (
                                  <p className={`rounded border px-2.5 py-1.5 font-sans text-[11px] ${theme.warning}`}>
                                    Кроп недоступен — смотрите выделенную область на оригинале страницы {block.page_index + 1} слева.
                                  </p>
                                ) : (
                                  <div className="overflow-hidden rounded border border-slate-200 bg-white p-1.5">
                                    <img
                                      src={`/api/extraction/results/${encodeURIComponent(readerDoc.book_id)}/pages/${block.page_index}/crop?x0=${block.anchor.normalized_bbox[0]}&y0=${block.anchor.normalized_bbox[1]}&x1=${block.anchor.normalized_bbox[2]}&y1=${block.anchor.normalized_bbox[3]}&pad=8`}
                                      alt={`Кроп формулы со страницы ${block.page_index + 1}`}
                                      onError={() =>
                                        setCropErrorNodeIds((prev) => ({ ...prev, [block.node_id]: true }))
                                      }
                                      className="max-h-44 w-auto object-contain"
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {block.kind === 'table' && (
                            <div className="space-y-1.5">
                              <div
                                role="group"
                                aria-label="Табличный блок"
                                className={`overflow-x-auto rounded border ${theme.tableBorder}`}
                              >
                                <table className="w-full border-collapse text-left font-sans text-[0.82em]">
                                  {block.headers.length > 0 && (
                                    <thead className={theme.tableHead}>
                                      <tr>
                                        {block.headers.map((h, i) => (
                                          <th
                                            key={i}
                                            className={`border-b px-2.5 py-1.5 font-semibold ${theme.tableBorder}`}
                                          >
                                            {h}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                  )}
                                  <tbody className="divide-y divide-slate-400/20">
                                    {block.rows.map((row) => (
                                      <tr
                                        key={row.source_block_id}
                                        onClick={() => jumpToBlock(block.node_id, row.page_index, false)}
                                        className="cursor-pointer hover:bg-blue-500/10"
                                      >
                                        {row.cells.map((cell, ci) => (
                                          <td key={ci} className="px-2.5 py-1.5 align-top">
                                            {cell}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              <div className="flex items-center gap-2 font-sans text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCropNodeIds((prev) => ({
                                      ...prev,
                                      [block.node_id]: !prev[block.node_id],
                                    }));
                                    jumpToBlock(block.node_id, block.page_index, false);
                                  }}
                                  className={`rounded border px-2 py-0.5 font-medium transition-colors ${theme.btn}`}
                                >
                                  {openCropNodeIds[block.node_id] ? 'Скрыть кроп таблицы' : 'Кроп оригинала'}
                                </button>
                              </div>
                              {openCropNodeIds[block.node_id] && (
                                cropErrorNodeIds[block.node_id] ? (
                                  <p className={`rounded border px-2.5 py-1.5 font-sans text-[11px] ${theme.warning}`}>
                                    Кроп недоступен — смотрите таблицу на оригинале страницы {block.page_index + 1} слева.
                                  </p>
                                ) : (
                                  <div className="overflow-hidden rounded border border-slate-200 bg-white p-1.5">
                                    <img
                                      src={`/api/extraction/results/${encodeURIComponent(readerDoc.book_id)}/pages/${block.page_index}/crop?x0=${block.anchor.normalized_bbox[0]}&y0=${block.anchor.normalized_bbox[1]}&x1=${block.anchor.normalized_bbox[2]}&y1=${block.anchor.normalized_bbox[3]}&pad=8`}
                                      alt={`Кроп таблицы со страницы ${block.page_index + 1}`}
                                      onError={() =>
                                        setCropErrorNodeIds((prev) => ({ ...prev, [block.node_id]: true }))
                                      }
                                      className="max-h-64 w-auto object-contain"
                                    />
                                  </div>
                                )
                              )}
                            </div>
                          )}

                          {block.kind === 'figure' && (
                            <figure className="space-y-2">
                              {block.asset_path ? (
                                <button
                                  type="button"
                                  onClick={() => jumpToBlock(block.node_id, block.page_index, false)}
                                  className="block w-full overflow-hidden rounded border border-slate-200/80 bg-white p-2"
                                >
                                  <img
                                    src={`/api/extraction/results/${encodeURIComponent(readerDoc.book_id)}/${block.asset_path}`}
                                    alt={block.caption ?? 'Иллюстрация из книги'}
                                    className="mx-auto max-h-80 w-auto object-contain"
                                  />
                                </button>
                              ) : (
                                <div className="rounded border border-dashed border-slate-400/50 px-3 py-4 text-center text-xs">
                                  Графический объект ({block.width}×{block.height} px)
                                </div>
                              )}
                              {block.caption && (
                                <figcaption className={`font-sans text-[0.82em] ${theme.muted}`}>
                                  {block.caption}
                                </figcaption>
                              )}
                            </figure>
                          )}

                          {(block.kind === 'paragraph' ||
                            block.kind === 'numbered_item' ||
                            block.kind === 'list_item' ||
                            block.kind === 'caption') && (
                            <button
                              type="button"
                              onClick={() => jumpToBlock(block.node_id, block.page_index, false)}
                              className={`block w-full text-left ${
                                block.kind === 'caption' ? `font-sans text-[0.85em] italic ${theme.muted}` : ''
                              }`}
                            >
                              {block.kind === 'paragraph' || block.kind === 'caption'
                                ? (block.normalized_text ?? reflowParagraphText(block.text))
                                : block.text}
                            </button>
                          )}

                          {block.has_encoding_warning && block.encoding_warning_note && (
                            <p className={`mt-1.5 flex items-start gap-1.5 rounded border px-2 py-1 font-sans text-[11px] ${theme.warning}`}>
                              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{block.encoding_warning_note}</span>
                            </p>
                          )}

                          {noteDraftNodeId === block.node_id && (
                            <div className={`mt-2 space-y-2 rounded-md border p-2.5 font-sans text-xs ${theme.noteBox}`}>
                              <textarea
                                rows={2}
                                value={noteDraftText}
                                onChange={(ev) => setNoteDraftText(ev.target.value)}
                                placeholder="Введите личную заметку к этому фрагменту…"
                                aria-label="Текст заметки"
                                className={`w-full rounded border px-2 py-1.5 text-xs ${theme.noteBox}`}
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setNoteDraftNodeId(null)}
                                  className="rounded px-2.5 py-1 opacity-80 hover:bg-slate-500/15"
                                >
                                  Отмена
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleSaveNote()}
                                  className="rounded bg-[#1e40af] px-2.5 py-1 font-medium text-white hover:bg-[#1d4ed8]"
                                >
                                  Сохранить
                                </button>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>

            {rightTab !== 'read' && (
              <div className="min-h-0 flex-1 overflow-y-auto bg-[#f8f9fb] px-5 py-6 text-[#161b22]">
                {rightTab === 'toc' && (
                  <div className="mx-auto max-w-xl overflow-hidden rounded-[10px] border border-slate-200 bg-white">
                    <ReaderTocPanel
                      entries={readerDoc.toc}
                      activeTocId={activeTocId}
                      activeAncestorTocIds={activeTocAncestors}
                      activeNodeId={activeNodeId}
                      currentPageIndex={pageIndex}
                      tocOverrides={tocOverrideMap}
                      sourcesPresent={readerDoc.toc_sources_present}
                      onSelectEntry={handleSelectTocEntry}
                      onSaveOverride={handleSaveTocOverride}
                    />
                  </div>
                )}

                {rightTab === 'search' && (
                  <div className="mx-auto max-w-xl rounded-[10px] border border-slate-200 bg-white p-4 text-slate-900">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void runSearch(searchQuery);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Поиск по книге (Ньютона, Δv, v0, кинематика…)"
                        aria-label="Поиск по книге SQLite FTS5"
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={searchLoading}
                        className="shrink-0 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {searchLoading ? 'Поиск…' : 'Найти'}
                      </button>
                    </form>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Фильтр по типу блока">
                      {[
                        { id: '', label: 'Все' },
                        { id: 'heading', label: 'Заголовки' },
                        { id: 'paragraph', label: 'Текст' },
                        { id: 'formula', label: 'Формулы' },
                        { id: 'table', label: 'Таблицы' },
                        { id: 'figure', label: 'Иллюстрации' },
                      ].map((opt) => (
                        <button
                          key={opt.id || 'all'}
                          type="button"
                          onClick={() => {
                            setSearchNodeType(opt.id);
                            if (searchQuery.trim()) void runSearch(searchQuery, opt.id);
                          }}
                          className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            searchNodeType === opt.id
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {searchError && (
                        <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                          {searchError}
                        </p>
                      )}
                      {searchExecuted && !searchLoading && !searchError && searchHits.length === 0 && (
                        <p className="text-xs text-slate-500">По запросу «{searchQuery}» совпадений не найдено.</p>
                      )}
                      {searchHits.map((hit) => (
                        <button
                          key={hit.node_id}
                          type="button"
                          onClick={() => jumpToBlock(hit.node_id, hit.page_index, true, hit.normalized_bbox)}
                          className="block w-full rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-slate-900">
                              {hit.section_title || hit.title}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                              PDF стр. {hit.page_number}
                              {hit.printed_page_label && hit.printed_page_label !== String(hit.page_number)
                                ? ` (п.${hit.printed_page_label})`
                                : ''}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                            {renderHighlightedSnippet(hit.snippet)}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-slate-400">
                            {hit.kind} · {hit.node_id} · anchor:{hit.anchor_check}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {rightTab === 'project' && (
                  <div className="mx-auto max-w-xl space-y-6 rounded-[10px] border border-slate-200 bg-white p-4 text-slate-900">
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">Позиция чтения</span>
                        <button
                          type="button"
                          onClick={() =>
                            void persistProject(
                              {
                                user_data: {
                                  ...(project?.user_data ?? {
                                    bookmarks: [],
                                    notes: [],
                                    last_page_index: 0,
                                    last_node_id: null,
                                    last_char_offset: 0,
                                    last_scroll_top: 0,
                                  }),
                                  last_page_index: pageIndex,
                                  last_node_id: activeNodeId,
                                  last_char_offset: activeCharOffset,
                                  last_scroll_top: Math.round(readerScrollRef.current?.scrollTop ?? 0),
                                },
                              },
                              'Позиция чтения сохранена в project.json.',
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Запомнить сейчас
                        </button>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                        page_number: {pageIndex + 1} · node_id: {activeNodeId ?? '—'} · char_offset: {activeCharOffset}
                      </p>
                    </div>

                    <div>
                      <h2 className="text-sm font-semibold">Закладки (Book Project)</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Хранятся отдельно от .bpkg и source.pdf — переживают повторное извлечение PDF.
                      </p>
                      <div className="mt-3 space-y-2">
                        {(project?.user_data.bookmarks ?? []).length === 0 ? (
                          <p className="text-xs text-slate-500">Пока нет закладок. Нажмите иконку закладки на любом блоке в режиме «Читатель».</p>
                        ) : (
                          project!.user_data.bookmarks.map((bm) => (
                            <div
                              key={bm.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => jumpToBlock(bm.node_id, bm.page_index, true)}
                                className="min-w-0 flex-1 text-left font-medium text-slate-900 hover:text-blue-700"
                              >
                                {bm.title}
                              </button>
                              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                                стр. {bm.page_index + 1}
                              </span>
                              <button
                                type="button"
                                aria-label="Удалить закладку"
                                onClick={() =>
                                  void persistProject({
                                    user_data: {
                                      ...project!.user_data,
                                      bookmarks: project!.user_data.bookmarks.filter((x) => x.id !== bm.id),
                                    },
                                  })
                                }
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <h2 className="text-sm font-semibold">Заметки</h2>
                      <div className="mt-3 space-y-2">
                        {(project?.user_data.notes ?? []).length === 0 ? (
                          <p className="text-xs text-slate-500">Нет заметок. Нажмите иконку заметки рядом с любым блоком.</p>
                        ) : (
                          project!.user_data.notes.map((n) => (
                            <div key={n.id} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => jumpToBlock(n.node_id, n.page_index, true)}
                                  className="font-mono text-[11px] text-blue-700 hover:underline"
                                >
                                  {n.node_id} · стр. {n.page_index + 1}
                                </button>
                                <button
                                  type="button"
                                  aria-label="Удалить заметку"
                                  onClick={() => void handleDeleteNote(n.id)}
                                  className="rounded p-1 text-slate-400 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <p className="mt-1.5 whitespace-pre-wrap text-slate-800">{n.text}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {rightTab === 'style' && (
                  <ReaderStylePanel
                    prefs={prefs}
                    runningMetadataCount={
                      (readerDoc.running_header_count ?? 0) + (readerDoc.page_number_count ?? 0)
                    }
                    saveStatus={prefsSaveStatus}
                    onChangePrefs={updatePrefs}
                    onPersistNow={() =>
                      void persistProject(
                        { reader_preferences: prefs },
                        'Настройки оформления сохранены в проекте книги.',
                      )
                    }
                    onResetDefaults={() => {
                      updatePrefs(() => ({ ...DEFAULT_PREFS }));
                    }}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
