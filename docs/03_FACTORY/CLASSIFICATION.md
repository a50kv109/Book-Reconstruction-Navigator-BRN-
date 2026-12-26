# Классификация книг и профили интерфейса

**Статус:** схема зафиксирована в `schemas/bookpackage/classification.schema.json`; реализация запланирована на **M2**.

## Принцип multi-label

Категории не взаимоисключающие. Книга по истории авиации может одновременно иметь теги `scientific`, `technical` и `historical`.

Базовые теги `classification.schema.json`:
- `fiction`, `educational`, `scientific`, `technical`, `reference`, `historical`, `publicistic`, `encyclopedic`, `custom`.

Источники метки (`source`):
- `rule_based` — детерминированные эвристики;
- `llm` — анализ через Gemini API (только с явного согласия пользователя);
- `human` — ручное подтверждение редактором в мастерской.

## Декларативный `ui_profile`

Определяет, какие модули включает `Universal Android Runtime`:
`reader_reflow`, `reader_pdf`, `toc`, `figures_registry`, `tables_registry`, `equations_registry`, `definitions_cards`, `timeline`, `search`, `bookmarks`.

При низкой уверенности или противоречии источников выставляются `uncertainty_flags` — мастерская должна запросить подтверждение человека.
