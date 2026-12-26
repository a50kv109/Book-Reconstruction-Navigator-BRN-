import type { ValidationTarget } from './bookPackageValidator';

export interface ValidatorFixture {
  id: string;
  label: string;
  target: ValidationTarget;
  description: string;
  json: string;
}

export const VALIDATOR_FIXTURES: ValidatorFixture[] = [
  {
    id: 'valid-manifest',
    label: 'Корректный manifest.json',
    target: 'manifest',
    description: 'Эталонный двуязычный пример из спецификации M0.2.',
    json: JSON.stringify(
      {
        book_id: 'book_a1b2c3d4e5f60718',
        title: 'Введение в основы механики',
        language: 'ru',
        languages: ['ru', 'en'],
        schema_version: '1.0.0',
        min_runtime_version: '1.0.0',
        package_profile: 'full',
        source_pdf_sha256:
          'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
        created_at: '2026-12-26T08:00:00Z',
        page_count: 20,
      },
      null,
      2,
    ),
  },
  {
    id: 'invalid-nodes-audit',
    label: 'Невалидные якоря (ISS-01 / ISS-02)',
    target: 'nodes',
    description: 'Пустой text_anchor и инвертированный bbox (x1 <= x0).',
    json: JSON.stringify(
      [
        {
          node_id: 'fig-01',
          type: 'figure',
          title: 'Схема сил',
          verification_status: 'unverified',
          anchors: [
            { anchor_type: 'region_anchor', page_index: 4, bbox: [0.85, 0.25, 0.15, 0.6] },
          ],
        },
        {
          node_id: 'term-01',
          type: 'term',
          title: 'Ускорение',
          verification_status: 'ambiguous',
          anchors: [{ anchor_type: 'text_anchor' }],
        },
      ],
      null,
      2,
    ),
  },
  {
    id: 'invalid-integrity-self-hash',
    label: 'Самохэш и ../ (package-integrity)',
    target: 'package-integrity',
    description: 'Проверка защиты от самохэширования и path traversal.',
    json: JSON.stringify(
      {
        algorithm: 'sha256',
        files: {
          'package-integrity.json': {
            sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
            size_bytes: 128,
          },
          '../secret.txt': {
            sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
            size_bytes: 64,
          },
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'invalid-bundle-dangling',
    label: 'Битые ссылки в bundle',
    target: 'bundle',
    description: 'toc.json ссылается на ch-99, а page_index=999 превышает page_count=20.',
    json: JSON.stringify(
      {
        manifest: {
          book_id: 'book_a1b2c3d4e5f60718',
          title: 'Тестовая книга',
          language: 'uk',
          languages: ['ru', 'en'],
          schema_version: '1.0.0',
          min_runtime_version: '1.0.0',
          package_profile: 'full',
          source_pdf_sha256:
            'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
          created_at: '2026-12-26T08:00:00Z',
          page_count: 20,
        },
        toc: [{ node_id: 'ch-99', title: 'Несуществующая глава', children: [] }],
        nodes: [
          {
            node_id: 'ch-01',
            type: 'chapter',
            verification_status: 'verified',
            anchors: [{ anchor_type: 'page_anchor', page_index: 999 }],
          },
        ],
        relations: [
          {
            relation_id: 'rel-01',
            source_node_id: 'ch-01',
            target_node_id: 'ch-01',
            type: 'references',
            verification_status: 'unverified',
          },
        ],
      },
      null,
      2,
    ),
  },
];
