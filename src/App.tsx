import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Columns2,
  Cpu,
  FlaskConical,
  Library,
  Menu,
  PackageCheck,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { HealthStatus, PdfDocumentRecord } from './types/factory';
import type { ExtractionResultListItem } from './types/extraction';
import type { BookProjectState, BpkgBuildSummary } from './types/dualRepresentation';
import type {
  AppSection,
  AppUiSettings,
  LibraryBook,
  LibraryCollection,
  LibrarySortMode,
  LibraryViewMode,
} from './types/library';
import { buildLibraryCatalog } from './lib/libraryCatalog';
import { LibraryView } from './components/LibraryView';
import { AddBookModal } from './components/AddBookModal';
import { BookWorkspaceView } from './components/BookWorkspaceView';
import { ProcessingView } from './components/ProcessingView';
import { DiagnosticsView } from './components/DiagnosticsView';
import { SettingsView } from './components/SettingsView';

const SETTINGS_STORAGE_KEY = 'brn_ui_settings_v1';

const DEFAULT_UI_SETTINGS: AppUiSettings = {
  defaultLibraryView: 'grid',
  defaultLibrarySort: 'recent',
  showTestFixturesInAll: true,
};

function loadSavedUiSettings(): AppUiSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppUiSettings>;
    return {
      defaultLibraryView: parsed.defaultLibraryView === 'list' ? 'list' : 'grid',
      defaultLibrarySort:
        parsed.defaultLibrarySort === 'title' ||
        parsed.defaultLibrarySort === 'author' ||
        parsed.defaultLibrarySort === 'status'
          ? parsed.defaultLibrarySort
          : 'recent',
      showTestFixturesInAll:
        typeof parsed.showTestFixturesInAll === 'boolean' ? parsed.showTestFixturesInAll : true,
    };
  } catch {
    return DEFAULT_UI_SETTINGS;
  }
}

export default function App() {
  const [uiSettings, setUiSettings] = useState<AppUiSettings>(() => loadSavedUiSettings());
  const [section, setSection] = useState<AppSection>('library');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Library state
  const [collection, setCollection] = useState<LibraryCollection>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<LibraryViewMode>(() => loadSavedUiSettings().defaultLibraryView);
  const [sortMode, setSortMode] = useState<LibrarySortMode>(() => loadSavedUiSettings().defaultLibrarySort);
  const [addBookOpen, setAddBookOpen] = useState(false);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [processingInitialTab, setProcessingInitialTab] = useState<'intake' | 'structure'>('intake');

  // Server data
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [files, setFiles] = useState<PdfDocumentRecord[]>([]);
  const [extractions, setExtractions] = useState<ExtractionResultListItem[]>([]);
  const [packages, setPackages] = useState<BpkgBuildSummary[]>([]);
  const [projectsByBookId, setProjectsByBookId] = useState<Record<string, BookProjectState>>({});
  const [catalogLoading, setCatalogLoading] = useState(true);

  const globalSearchRef = useRef<HTMLInputElement | null>(null);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as HealthStatus;
      setHealth(data);
    } catch (err) {
      setHealthError(
        err instanceof Error
          ? `Ошибка подключения к /api/health (${err.message})`
          : 'Backend недоступен.',
      );
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [filesRes, extRes, pkgRes] = await Promise.all([
        fetch('/api/intake/files'),
        fetch('/api/extraction/results'),
        fetch('/api/bpkg/list'),
      ]);

      const nextFiles = filesRes.ok
        ? (((await filesRes.json()) as { files?: PdfDocumentRecord[] }).files ?? [])
        : [];
      const nextExtractions = extRes.ok
        ? (((await extRes.json()) as { results?: ExtractionResultListItem[] }).results ?? [])
        : [];
      const nextPackages = pkgRes.ok
        ? (((await pkgRes.json()) as { packages?: BpkgBuildSummary[] }).packages ?? [])
        : [];

      setFiles(nextFiles);
      setExtractions(nextExtractions);
      setPackages(nextPackages);

      // Load isolated Book Project state for extracted books (reading position & bookmarks)
      if (nextExtractions.length > 0) {
        const projectEntries = await Promise.all(
          nextExtractions.map(async (item) => {
            try {
              const pRes = await fetch(`/api/projects/${encodeURIComponent(item.book_id)}`);
              if (!pRes.ok) return null;
              const pData = (await pRes.json()) as { project?: BookProjectState };
              return pData.project ? ([item.book_id, pData.project] as const) : null;
            } catch {
              return null;
            }
          }),
        );
        const map: Record<string, BookProjectState> = {};
        for (const entry of projectEntries) {
          if (entry) map[entry[0]] = entry[1];
        }
        setProjectsByBookId(map);
      } else {
        setProjectsByBookId({});
      }
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    void refreshCatalog();
  }, [refreshHealth, refreshCatalog]);

  // Ctrl+K shortcut focuses search bar
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearchRef.current?.focus();
        globalSearchRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const books = useMemo(
    () =>
      buildLibraryCatalog({
        intakeFiles: files,
        extractions,
        packages,
        projectsByBookId,
      }),
    [files, extractions, packages, projectsByBookId],
  );

  // Sync activeBookId if none selected yet
  useEffect(() => {
    if (!activeBookId && books.length > 0) {
      const preferred = books.find((b) => b.hasExtraction) ?? books[0];
      setActiveBookId(preferred.bookId);
    }
  }, [activeBookId, books]);

  const counts = useMemo(
    () => ({
      all: books.filter((b) => uiSettings.showTestFixturesInAll || !b.isTestFixture).length,
      userBooks: books.filter((b) => !b.isTestFixture).length,
      needsProcessing: books.filter((b) => b.processingState === 'uploaded').length,
      bpkgReady: books.filter((b) => b.hasBpkg).length,
      testFixtures: books.filter((b) => b.isTestFixture).length,
    }),
    [books, uiSettings.showTestFixturesInAll],
  );

  function handleNavigate(next: AppSection) {
    setSection(next);
    setMobileMenuOpen(false);
    if (next === 'library') {
      void refreshCatalog();
    }
  }

  function handleSelectCollection(nextCollection: LibraryCollection) {
    setCollection(nextCollection);
    setSection('library');
    setMobileMenuOpen(false);
  }

  function handleOpenBook(book: LibraryBook) {
    setActiveBookId(book.bookId);
    setSection('workspace');
    setMobileMenuOpen(false);
  }

  function handleProcessBook(book: LibraryBook) {
    setActiveBookId(book.bookId);
    setProcessingInitialTab(book.hasExtraction ? 'structure' : 'intake');
    setSection('processing');
    setMobileMenuOpen(false);
  }

  function handlePdfUploaded(doc: PdfDocumentRecord) {
    setActiveBookId(doc.bookId);
    void refreshCatalog();
    void refreshHealth();
  }

  function handlePdfDeleted() {
    void refreshCatalog();
    void refreshHealth();
  }

  function handleUpdateSettings(patch: Partial<AppUiSettings>) {
    setUiSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      if (patch.defaultLibraryView) setViewMode(patch.defaultLibraryView);
      if (patch.defaultLibrarySort) setSortMode(patch.defaultLibrarySort);
      return next;
    });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-4 px-2.5 py-3.5">
      <div className="space-y-5">
        <div>
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#748090]">Навигация</p>
          <nav aria-label="Основные разделы BRN" className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleNavigate('library')}
              className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
                section === 'library'
                  ? 'bg-[#eff4ff] font-semibold text-[#1e40af]'
                  : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Library className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Library</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{counts.all}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('workspace')}
              className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
                section === 'workspace'
                  ? 'bg-[#eff4ff] font-semibold text-[#1e40af]'
                  : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Columns2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Book Workspace</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('processing')}
              className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
                section === 'processing'
                  ? 'bg-[#eff4ff] font-semibold text-[#1e40af]'
                  : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Processing</span>
              </span>
              {counts.needsProcessing > 0 && (
                <span className="font-mono text-[11px] text-[#9a5200] tabular-nums">
                  {counts.needsProcessing}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div>
          <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#748090]">Коллекции</p>
          <div className="space-y-0.5">
            {(
              [
                { id: 'all', label: 'Все книги', count: counts.all, icon: BookOpen },
                { id: 'user_books', label: 'Ваши книги', count: counts.userBooks, icon: UserCheck },
                {
                  id: 'needs_processing',
                  label: 'Ожидают обработки',
                  count: counts.needsProcessing,
                  icon: Clock,
                },
                {
                  id: 'bpkg_ready',
                  label: 'Готовые .bpkg',
                  count: counts.bpkgReady,
                  icon: PackageCheck,
                },
                {
                  id: 'test_fixtures',
                  label: 'Тестовый эталон',
                  count: counts.testFixtures,
                  icon: FlaskConical,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = section === 'library' && collection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCollection(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-[12.5px] transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white font-semibold text-[#161b22] shadow-xs ring-1 ring-[#dfe3e8]'
                      : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#748090] tabular-nums">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-t border-[#ebeef2] pt-3 space-y-0.5">
        <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#748090]">Инструменты</p>
        <button
          type="button"
          onClick={() => handleNavigate('diagnostics')}
          className={`flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
            section === 'diagnostics'
              ? 'bg-[#eff4ff] font-semibold text-[#1e40af]'
              : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
          }`}
        >
          <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Diagnostics</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavigate('settings')}
          className={`flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
            section === 'settings'
              ? 'bg-[#eff4ff] font-semibold text-[#1e40af]'
              : 'font-medium text-[#525d6b] hover:bg-[#eef1f5] hover:text-[#161b22]'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Settings</span>
        </button>

        <div className="mt-2 px-2.5 pt-2 text-[11px] leading-snug text-[#748090]">
          <p className="font-semibold text-[#525d6b]">BOOK-TO-APP Factory</p>
          <p>Подсистема сборки · Linux Desktop</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-[#161b22]">
      {/* Top Application Header Bar */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-4 border-b border-[#dfe3e8] bg-white px-4">
        <div className="flex min-w-0 items-center gap-2.5 shrink-0">
          <button
            type="button"
            aria-label="Открыть меню навигации"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-[6px] p-1.5 text-[#525d6b] hover:bg-[#f3f4f6] lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('library')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <span className="grid h-6 w-6 place-items-center rounded-[6px] bg-[#161b22] text-[10px] font-bold tracking-tight text-white">
              BRN
            </span>
            <span className="font-display text-[13.5px] font-bold tracking-tight text-[#161b22]">
              Book Reconstruction Navigator
            </span>
          </button>
        </div>

        <div className="hidden max-w-md flex-1 items-center sm:flex">
          <div className="relative w-full">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#748090]"
              aria-hidden="true"
            />
            <input
              ref={globalSearchRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (section !== 'library') setSection('library');
              }}
              placeholder="Поиск по названию, автору или ID книги…"
              aria-label="Глобальный поиск по библиотеке"
              className="h-8 w-full rounded-[7px] border border-[#dfe3e8] bg-[#f8f9fb] pl-8 pr-14 text-xs text-[#161b22] placeholder:text-[#748090] focus:border-[#1e40af] focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10.5px] text-[#748090]">
              Ctrl+K
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {section !== 'library' && (
            <button
              type="button"
              onClick={() => handleNavigate('library')}
              className="hidden h-8 items-center gap-1.5 rounded-[7px] border border-[#dfe3e8] bg-white px-3 text-xs font-semibold text-[#161b22] hover:bg-[#f8f9fb] sm:inline-flex whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Library</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddBookOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[#161b22] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#27303d] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Book</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Закрыть меню"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#161b22]/40"
          />
          <aside className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-[#dfe3e8] bg-[#f8f9fb] shadow-xl">
            <div className="flex h-12 items-center justify-between border-b border-[#dfe3e8] bg-white px-4">
              <span className="font-display text-sm font-bold text-[#161b22]">BRN</span>
              <button
                type="button"
                aria-label="Закрыть меню"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-[#525d6b] hover:bg-[#f3f4f6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Desktop Body: Left Sidebar + Main Area */}
      <div className="flex min-h-[calc(100vh-3rem)]">
        <aside
          aria-label="Боковая панель"
          className="hidden w-56 shrink-0 border-r border-[#dfe3e8] bg-[#f8f9fb] lg:block"
        >
          <div className="sticky top-12 h-[calc(100vh-3rem)] overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        <main
          className={
            section === 'workspace'
              ? 'min-w-0 flex-1 p-3 sm:p-4'
              : 'min-w-0 flex-1 px-5 py-5 sm:px-7 lg:px-8 lg:py-6'
          }
        >
          <div className={section === 'workspace' ? 'w-full' : 'mx-auto w-full max-w-[1280px]'}>
            {section === 'library' && (
              <LibraryView
                books={books}
                loading={catalogLoading}
                collection={collection}
                searchQuery={searchQuery}
                viewMode={viewMode}
                sortMode={sortMode}
                showTestFixturesInAll={uiSettings.showTestFixturesInAll}
                onCollectionChange={setCollection}
                onSearchChange={setSearchQuery}
                onViewModeChange={setViewMode}
                onSortModeChange={setSortMode}
                onAddBook={() => setAddBookOpen(true)}
                onOpenBook={handleOpenBook}
                onProcessBook={handleProcessBook}
              />
            )}

            {section === 'workspace' && (
              <BookWorkspaceView
                books={books}
                selectedBookId={activeBookId}
                onSelectBook={(id) => setActiveBookId(id)}
                onBackToLibrary={() => handleNavigate('library')}
                onOpenProcessing={() => {
                  setProcessingInitialTab('structure');
                  handleNavigate('processing');
                }}
                onAddBook={() => setAddBookOpen(true)}
                onExtractionCompleted={() => {
                  void refreshCatalog();
                  void refreshHealth();
                }}
              />
            )}

            {section === 'processing' && (
              <ProcessingView
                files={files}
                filesLoading={catalogLoading}
                maxPdfSizeMb={health?.maxPdfSizeMb ?? 50}
                testBookGeneratorEnabled={health?.testBookGeneratorEnabled ?? false}
                initialTab={processingInitialTab}
                onUploaded={handlePdfUploaded}
                onDeleted={handlePdfDeleted}
              />
            )}

            {section === 'diagnostics' && (
              <DiagnosticsView
                health={health}
                healthError={healthError}
                healthLoading={healthLoading}
                onRefreshHealth={() => void refreshHealth()}
                onNavigateSection={handleNavigate}
              />
            )}

            {section === 'settings' && (
              <SettingsView
                settings={uiSettings}
                health={health}
                onUpdateSettings={handleUpdateSettings}
              />
            )}
          </div>
        </main>
      </div>

      <AddBookModal
        open={addBookOpen}
        maxPdfSizeMb={health?.maxPdfSizeMb ?? 50}
        onClose={() => setAddBookOpen(false)}
        onPdfUploaded={handlePdfUploaded}
        onBpkgImported={() => {
          void refreshCatalog();
          void refreshHealth();
        }}
        onOpenProcessing={() => {
          setAddBookOpen(false);
          setProcessingInitialTab('structure');
          handleNavigate('processing');
        }}
      />
    </div>
  );
}
