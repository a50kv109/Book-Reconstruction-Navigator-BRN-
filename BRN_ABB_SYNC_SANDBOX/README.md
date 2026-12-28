# BRN_ABB_SYNC_SANDBOX

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **Дата:** `2026-12-28`  
> **Назначение:** изолированная песочница синхронизации контракта и анализа производственной готовности BRN (станок №1) относительно актуального состояния ABB (станок №2, коммит `f95bfb446c734b6be7aaac149da01c6fe1e8b33c`).  
> **Изоляция:** производственный код BRN (`src/`, `schemas/`, `docs/`, `package.json`, `tsconfig.json`) и прежняя песочница `/ABB_SANDBOX/` **не изменялись**.

## Пять аналитических документов

1. [`CONTRACT_ANALYSIS/BRN_ABB_INTEGRATION_CURRENT_STATE.md`](CONTRACT_ANALYSIS/BRN_ABB_INTEGRATION_CURRENT_STATE.md) — фактическое состояние BRN (`Stage 1`), ABB (`ABB-0a.0`, `0` строк Kotlin/импортёра) и срез по областям A–E.
2. [`CONTRACT_ANALYSIS/BRN_ABB_REQUIREMENTS_DELTA.md`](CONTRACT_ANALYSIS/BRN_ABB_REQUIREMENTS_DELTA.md) — дельта утверждённых решений (`ABB-D06..D10`), предложений `Draft rev. 3` (`G0-01b..G0-17`) и найденных багов в схемах ABB rev. 2.
3. [`PROPOSED_CHANGES/BRN_PRODUCTION_CHANGE_PROPOSAL.md`](PROPOSED_CHANGES/BRN_PRODUCTION_CHANGE_PROPOSAL.md) — приоритизированные предложения `CHG-01..CHG-10` и `PROP-BRN-01..06` (без внесения изменений в код).
4. [`CONTRACT_ANALYSIS/BRN_BPKG_COMPATIBILITY_MATRIX.md`](CONTRACT_ANALYSIS/BRN_BPKG_COMPATIBILITY_MATRIX.md) — построчная матрица совместимости всех `.bpkg`-файлов BRN `Stage 1` с `Draft rev. 2` и проектом `Draft rev. 3`.
5. [`TEST_RESULTS/BRN_ABB_INTEGRATION_TEST_PLAN.md`](TEST_RESULTS/BRN_ABB_INTEGRATION_TEST_PLAN.md) — эмпирические результаты прогонов и целевой план приёмочных тестов `T-01..T-12`.

## Артефакты и данные песочницы

- [`SYNC_MANIFEST.json`](SYNC_MANIFEST.json) — машиночитаемый паспорт среза, контрольные суммы фикстур, границы изоляции и раскрытие ограничений (`ajvRuntimeAvailable: false`).
- [`ABB_SNAPSHOT/`](ABB_SNAPSHOT/) — неизменённый снимок репозитория `Android-Book-Builder-ABB` @ `f95bfb446c734b6be7aaac149da01c6fe1e8b33c` (`.git` удалён).
- [`BPKG_FIXTURES/`](BPKG_FIXTURES/) — два реальных `.bpkg` пакета BRN `Stage 1`, собранных из `examples/fixtures/intro_mechanics_test_book.pdf` (с `search.db` и без).
- [`TEST_RESULTS/run-empirical-sync-check.mjs`](TEST_RESULTS/run-empirical-sync-check.mjs) — воспроизводимый read-only скрипт проверки.
- [`TEST_RESULTS/EMPIRICAL_CHECK_RESULTS.json`](TEST_RESULTS/EMPIRICAL_CHECK_RESULTS.json) — сырой JSON-отчёт измерений, прямой сверки со схемами rev. 2 и теста на `50 MB PDF`.
