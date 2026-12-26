export interface HealthStatus {
  status: 'ok';
  service: string;
  version: string;
  runtime: string;
  uptimeSeconds: number;
  maxPdfSizeMb: number;
  uploadStorageDir: string;
  externalAiEnabled: boolean;
  fastApiConfigured: boolean;
  testBookGeneratorEnabled: boolean;
  uploadedCount: number;
  schemaCount: number;
  docCount: number;
  storageReady: boolean;
  timestamp: string;
}

export interface PdfDocumentRecord {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  bookId: string;
  pdfVersion: string;
  estimatedPageCount: number | null;
  pageCountSource: 'pages_tree_count' | 'regex_estimate' | 'unavailable';
  isEncrypted: boolean;
  hasEofMarker: boolean;
  hasXref: boolean;
  metadata: {
    title?: string;
    author?: string;
    subject?: string;
    creator?: string;
    producer?: string;
  };
  uploadedAt: string;
  duplicateOfExisting: boolean;
}

export interface TestBookSummary {
  fileName: string;
  title: string;
  author: string;
  sizeBytes: number;
  pageCount: number;
  sha256: string;
  bookId: string;
  generatedAt: string;
  downloadUrl: string;
}

export interface SchemaFileSummary {
  name: string;
  title: string;
  description: string;
  sizeBytes: number;
  path: string;
}

export interface SchemaFileDetail extends SchemaFileSummary {
  content: string;
  parsed: Record<string, unknown>;
}

export interface DocFileSummary {
  slug: string;
  section: string;
  fileName: string;
  title: string;
  path: string;
  sizeBytes: number;
}

export interface DocFileDetail extends DocFileSummary {
  content: string;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  level: 1 | 2;
  severity: ValidationSeverity;
  code: string;
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  strictPassed: boolean;
  target: string;
  issues: ValidationIssue[];
  checkedRules: string[];
}

export interface BacklogItem {
  id: string;
  stage: 'Bootstrap' | 'M0.2.1' | 'M0.3' | 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'Аудит';
  title: string;
  dependencies: string;
  expectedResult: string;
  acceptanceCriteria: string;
  status: 'Реализовано' | 'Запланировано' | 'Предложено';
}

export interface SchemaAuditIssue {
  id: string;
  schema: string;
  severity: 'Высокая' | 'Средняя' | 'Низкая';
  problem: string;
  recommendation: string;
}

export interface SourceMaterialEntry {
  name: string;
  logicalName: string;
  category: 'Спецификация' | 'JSON Schema' | 'Проектный документ' | 'Legacy-репозиторий';
  status: 'Получен' | 'Отсутствует';
  versionOrNote: string;
  applicability: string;
}
