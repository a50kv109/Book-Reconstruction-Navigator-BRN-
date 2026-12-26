import { useState } from 'react';
import { FileUp, ScanText } from 'lucide-react';
import type { PdfDocumentRecord } from '../types/factory';
import { PdfIntakeView } from './PdfIntakeView';
import { PdfStructureView } from './PdfStructureView';

type ProcessingTab = 'intake' | 'structure';

interface ProcessingViewProps {
  files: PdfDocumentRecord[];
  filesLoading: boolean;
  maxPdfSizeMb: number;
  testBookGeneratorEnabled: boolean;
  initialTab?: ProcessingTab;
  onUploaded: (doc: PdfDocumentRecord) => void;
  onDeleted: (id: string) => void;
}

export function ProcessingView({
  files,
  filesLoading,
  maxPdfSizeMb,
  testBookGeneratorEnabled,
  initialTab = 'intake',
  onUploaded,
  onDeleted,
}: ProcessingViewProps) {
  const [tab, setTab] = useState<ProcessingTab>(initialTab);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#dfe3e8] pb-4">
        <div>
          <p className="text-xs font-semibold text-[#1e40af]">
            Подсистема BOOK-TO-APP Factory · PDF Processing Pipeline
          </p>
          <h1 className="mt-1 text-[22px] font-bold tracking-tight text-[#161b22]">Processing</h1>
          <p className="mt-0.5 text-xs text-[#525d6b]">
            Приём PDF, валидация SHA-256, структурное извлечение блоков/якорей и предпросмотр маппинга M0.2.
          </p>
        </div>

        <div
          className="inline-flex rounded-[8px] border border-[#dfe3e8] bg-[#e9ecef] p-0.5"
          role="tablist"
          aria-label="Этапы обработки книг"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'intake'}
            onClick={() => setTab('intake')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'intake'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Приём PDF</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'structure'}
            onClick={() => setTab('structure')}
            className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'structure'
                ? 'bg-white text-[#161b22] shadow-xs'
                : 'text-[#525d6b] hover:text-[#161b22]'
            }`}
          >
            <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Структура и якоря</span>
          </button>
        </div>
      </div>

      {tab === 'intake' ? (
        <PdfIntakeView
          files={files}
          loading={filesLoading}
          maxPdfSizeMb={maxPdfSizeMb}
          testBookGeneratorEnabled={testBookGeneratorEnabled}
          onUploaded={onUploaded}
          onDeleted={onDeleted}
        />
      ) : (
        <PdfStructureView
          uploadedFiles={files}
          devModeEnabled={testBookGeneratorEnabled}
        />
      )}
    </div>
  );
}
