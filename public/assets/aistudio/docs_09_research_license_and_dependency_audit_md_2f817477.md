# M1.3 — Аудит лицензий и зависимостей (`LICENSE_AND_DEPENDENCY_AUDIT.md`)

**Статус:** Юридический и технический скрининг (исходный код сторонних проектов не копировался).

---

| PROJECT | CODE LICENSE | MODEL LICENSE | INTEGRATION RISK | COMMENTS |
|---|---|---|---|---|
| **Verso** (`MrCroxx/Verso`) | **`UNKNOWN / NO LICENSE FILE`** | Зависит от внешнего AI | **HIGH (`LEGAL REVIEW REQUIRED`)** | В загруженном `Verso-main.zip` отсутствует файл `LICENSE`. Можно изучать архитектуру и UX, **нельзя копировать код**. |
| **Docling** (`docling-project/docling`) | **MIT** | Зависит от подключаемых моделей (проверять отдельно) | **LOW–MEDIUM** | Код удобен для интеграции; при сборке дистрибутива проверить лицензии скачиваемых весов. |
| **Marker** (`datalab-to/marker`) | **Apache-2.0** | **Отдельные ограничения весов** | **MEDIUM–HIGH (`LEGAL REVIEW REQUIRED`)** | Разрешение на код не означает автоматического разрешения на коммерческое распространение весов. |
| **Surya OCR** (`VikParuchuri/surya`) | **Apache-2.0** | **Отдельные ограничения весов** | **MEDIUM–HIGH (`LEGAL REVIEW REQUIRED`)** | Аналогично Marker: обязательно проверить лицензию весов перед включением в продукт. |
| **OCRmyPDF** (`ocrmypdf/OCRmyPDF`) | **MPL-2.0** | Tesseract (Apache-2.0) | **LOW–MEDIUM** | При использовании как отдельного CLI-процесса через `OCR Adapter` риски минимальны; изменения самого кода MPL-2.0 нужно открывать. |
| **KOReader** (`koreader/koreader`) | **AGPL-3.0** | Нет | **HIGH (`LEGAL REVIEW REQUIRED`)** | Копирование кода накладывает обязательства AGPL-3.0. Использовать только как **UX-референс**. |
| **BigOcrPDF** (`biglinux/bigocrpdf`) | `UNKNOWN / NOT VERIFIED` | Зависит от Tesseract | **MEDIUM (`LEGAL REVIEW REQUIRED`)** | Требуется проверка файла `LICENSE` перед любым заимствованием кода. |
| **PDF2Text** (`CD11b/pdf2text`) | `UNKNOWN / NOT VERIFIED` | Нет | **MEDIUM (`LEGAL REVIEW REQUIRED`)** | Использовать только как источник алгоритмических идей после проверки лицензии. |