# Протокол инженерного аудита `vanin_verified.bpkg` (M0.2)

После локального запуска скрипта:
```bash
pip install pymupdf pillow
python3 scripts/build_verified_vanin_bpkg.py Inz_graf_Vanin.pdf vanin_verified.bpkg
```

Вы получаете **все 4 проверяемых артефакта**:
1. **Настоящий SHA-256** исходного `Inz_graf_Vanin.pdf` (в `manifest.json -> source_pdf_sha256` и `book_id`) и каждого файла внутри архива (`package-integrity.json`, без самохэширования).
2. **Реальные вырезки (PNG 150 DPI)** в `assets/figures/` и `assets/tables/` (включая `eq-03-01.png` со стр. 61 для проверки `x_n` vs `x^n`).
3. **Полный реестр обнаруженных объектов** (`nodes.json` + `toc.json` + `relations.json`) со ссылками `page_anchor` и `region_anchor`.
4. **Проверяемый архив `vanin_verified.bpkg`**, в котором `source.pdf` лежит методом `STORE` без сжатия.