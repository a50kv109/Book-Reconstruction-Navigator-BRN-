import { useState } from 'react';
import { Activity, BookOpen, FileCheck2, ListChecks } from 'lucide-react';
import type { HealthStatus } from '../types/factory';
import type { AppSection } from '../types/library';
import { OverviewView } from './OverviewView';
import { SchemasView } from './SchemasView';
import { DocsView } from './DocsView';
import { BacklogView } from './BacklogView';

type DiagnosticsTab = 'system' | 'schemas' | 'docs' | 'backlog';

interface DiagnosticsViewProps {
  health: HealthStatus | null;
  healthError: string | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  onNavigateSection: (section: AppSection) => void;
}

export function DiagnosticsView({
  health,
  healthError,
  healthLoading,
  onRefreshHealth,
  onNavigateSection,
}: DiagnosticsViewProps) {
  const [tab, setTab] = useState<DiagnosticsTab>('system');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#dfe3e8] pb-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#161b22]">Diagnostics</h1>
          <p className="mt-0.5 text-xs text-[#525d6b]">
            Инженерная диагностика, аудит контракта BookPackage M0.2, документация и бэклог. Вынесено из главного экрана Library.
          </p>
        </div>

        <div
          className="flex flex-wrap gap-1 rounded-[8px] border border-[#dfe3e8] bg-[#e9ecef] p-0.5"
          role="tablist"
          aria-label="Разделы диагностики"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'system'}
            onClick={() => setTab('system')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'system'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Система</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'schemas'}
            onClick={() => setTab('schemas')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'schemas'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Схемы M0.2</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'docs'}
            onClick={() => setTab('docs')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'docs'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Документация</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'backlog'}
            onClick={() => setTab('backlog')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'backlog'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Бэклог и аудит</span>
          </button>
        </div>
      </div>

      {tab === 'system' && (
        <OverviewView
          health={health}
          healthError={healthError}
          healthLoading={healthLoading}
          onRefreshHealth={onRefreshHealth}
          onNavigate={(legacySection) => {
            if (legacySection === 'schemas') setTab('schemas');
            else if (legacySection === 'docs') setTab('docs');
            else if (legacySection === 'backlog') setTab('backlog');
            else if (legacySection === 'intake' || legacySection === 'structure') {
              onNavigateSection('processing');
            } else if (legacySection === 'reader') {
              onNavigateSection('workspace');
            }
          }}
        />
      )}

      {tab === 'schemas' && <SchemasView />}
      {tab === 'docs' && <DocsView />}
      {tab === 'backlog' && <BacklogView />}
    </div>
  );
}
