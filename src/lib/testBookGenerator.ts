import PDFDocument from 'pdfkit';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { renderPhysicsPlatePng } from './physicsFigures.ts';

export const TEST_BOOK_FILE_NAME = 'intro_mechanics_test_book.pdf';
export const TEST_BOOK_TITLE = 'Введение в основы механики: учебное пособие';
export const TEST_BOOK_AUTHOR = 'BOOK-TO-APP Factory (синтетический эталон)';

const FONT_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_SERIF_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf';

const MARGIN = 50;
const PAGE_W = 595.28; // A4 pt
const PAGE_H = 841.89; // A4 pt
const CONTENT_W = PAGE_W - MARGIN * 2;

const NAVY = '#0F172A';
const ACCENT = '#1E3A5F';
const SLATE = '#475569';
const MUTED = '#64748B';
const BORDER = '#CBD5E1';
const SURFACE = '#F1F5F9';
const AMBER = '#B45309';
const CRIMSON = '#991B1B';

interface TocEntry {
  number: string;
  title: string;
  page: number;
  dest: string;
  level: 1 | 2;
}

const TOC_ENTRIES: TocEntry[] = [
  { number: '1.', title: 'Введение', page: 3, dest: 'sec-intro', level: 1 },
  { number: '2.', title: 'Физические величины и единицы измерения', page: 4, dest: 'sec-units', level: 1 },
  { number: '2.1.', title: 'Основные и производные величины СИ', page: 4, dest: 'sec-units', level: 2 },
  { number: '2.2.', title: 'Десятичные приставки и перевод единиц', page: 5, dest: 'sec-units-2', level: 2 },
  { number: '3.', title: 'Скалярные и векторные величины', page: 6, dest: 'sec-vectors', level: 1 },
  { number: '3.1.', title: 'Операции над векторами и проекции', page: 6, dest: 'sec-vectors', level: 2 },
  { number: '4.', title: 'Основы кинематики', page: 8, dest: 'sec-kinematics', level: 1 },
  { number: '4.1.', title: 'Система отсчёта, путь и перемещение', page: 8, dest: 'sec-kinematics', level: 2 },
  { number: '4.2.', title: 'Движение тела, брошенного под углом к горизонту', page: 9, dest: 'sec-kinematics-2', level: 2 },
  { number: '5.', title: 'Равномерное движение', page: 10, dest: 'sec-uniform', level: 1 },
  { number: '6.', title: 'Ускорение', page: 12, dest: 'sec-accel', level: 1 },
  { number: '6.1.', title: 'Равноускоренное и криволинейное движение', page: 12, dest: 'sec-accel', level: 2 },
  { number: '7.', title: 'Основы динамики', page: 14, dest: 'sec-dynamics', level: 1 },
  { number: '7.1.', title: 'Масса, импульс и основные силы в механике', page: 14, dest: 'sec-dynamics', level: 2 },
  { number: '8.', title: 'Законы Ньютона', page: 16, dest: 'sec-newton', level: 1 },
  { number: '8.1.', title: 'Первый и второй законы Ньютона', page: 16, dest: 'sec-newton', level: 2 },
  { number: '8.2.', title: 'Третий закон Ньютона и связанные тела', page: 17, dest: 'sec-newton-2', level: 2 },
  { number: '9.', title: 'Работа и энергия', page: 19, dest: 'sec-energy', level: 1 },
  { number: '9.1.', title: 'Механическая работа и мощность', page: 19, dest: 'sec-energy', level: 2 },
  { number: '9.2.', title: 'Кинетическая и потенциальная энергия', page: 20, dest: 'sec-energy-2', level: 2 },
  { number: '10.', title: 'Итоговые вопросы и задачи', page: 22, dest: 'sec-problems', level: 1 },
  { number: '11.', title: 'Список используемых обозначений', page: 24, dest: 'sec-symbols', level: 1 },
];

export interface GeneratedTestBook {
  buffer: Buffer;
  fileName: string;
  title: string;
  author: string;
  pageCount: number;
  sizeBytes: number;
  sha256: string;
  bookId: string;
  generatedAt: string;
}

function assertFontsExist(): void {
  for (const fontPath of [FONT_REGULAR, FONT_BOLD, FONT_SERIF_BOLD, FONT_MONO]) {
    if (!fs.existsSync(fontPath)) {
      throw new Error(`Системный шрифт с поддержкой кириллицы не найден: ${fontPath}`);
    }
  }
}

export async function generateMechanicsTestBookPdf(): Promise<GeneratedTestBook> {
  assertFontsExist();

  const plates = {
    cover: renderPhysicsPlatePng('cover_field', 940, 400),
    vectors: renderPhysicsPlatePng('vector_field', 920, 440),
    projectile: renderPhysicsPlatePng('projectile_map', 920, 440),
    spacetime: renderPhysicsPlatePng('spacetime_map', 920, 440),
    centripetal: renderPhysicsPlatePng('centripetal_field', 920, 440),
    dipole: renderPhysicsPlatePng('potential_dipole', 920, 440),
    energy: renderPhysicsPlatePng('energy_landscape', 920, 440),
  };

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: 0, left: MARGIN, right: MARGIN },
    autoFirstPage: true,
    bufferPages: true,
    pdfVersion: '1.5',
    compress: true,
    info: {
      Title: TEST_BOOK_TITLE,
      Author: TEST_BOOK_AUTHOR,
      Subject: 'Синтетическое учебное пособие по классической механике для испытания PDF Intake',
      Keywords: 'механика, кинематика, динамика, законы Ньютона, работа, энергия, тестовый PDF',
      Creator: 'BOOK-TO-APP Factory Test Book Generator',
      Producer: 'PDFKit (Node.js)',
    },
  });

  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);
  doc.registerFont('SerifBold', FONT_SERIF_BOLD);
  doc.registerFont('Mono', FONT_MONO);

  const chunks: Buffer[] = [];
  const finishPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const totalPages = 24;
  let currentPage = 1;
  const pageRefs: unknown[] = [];

  function registerCurrentPageRef() {
    pageRefs[currentPage] = doc.page;
  }

  function drawHeaderFooter(pageNum: number, runningTitle: string) {
    if (pageNum === 1) return;
    doc.save();
    doc.font('Regular').fontSize(8).fillColor(MUTED);
    doc.text(TEST_BOOK_TITLE, MARGIN, 24, { width: CONTENT_W * 0.62, align: 'left', lineBreak: false });
    doc.text(runningTitle, MARGIN + CONTENT_W * 0.58, 24, { width: CONTENT_W * 0.42, align: 'right', lineBreak: false });
    doc.moveTo(MARGIN, 38).lineTo(PAGE_W - MARGIN, 38).lineWidth(0.5).strokeColor(BORDER).stroke();

    doc.moveTo(MARGIN, PAGE_H - 38).lineTo(PAGE_W - MARGIN, PAGE_H - 38).lineWidth(0.5).strokeColor(BORDER).stroke();
    doc.font('Regular').fontSize(8.5).fillColor(MUTED);
    doc.text(`BOOK-TO-APP Factory · Синтетический тестовый PDF`, MARGIN, PAGE_H - 30, { width: 320, align: 'left', lineBreak: false });
    doc.font('Bold').fillColor(SLATE);
    doc.text(`Стр. ${pageNum} из ${totalPages}`, PAGE_W - MARGIN - 110, PAGE_H - 30, { width: 110, align: 'right', lineBreak: false });
    doc.restore();
  }

  function nextPage(runningTitle: string, dest?: string): void {
    doc.addPage();
    currentPage++;
    registerCurrentPageRef();
    if (dest) {
      doc.addNamedDestination(dest);
    }
    drawHeaderFooter(currentPage, runningTitle);
    doc.x = MARGIN;
    doc.y = MARGIN + 6;
  }

  function heading1(label: string) {
    doc.font('SerifBold').fontSize(19).fillColor(NAVY).text(label, MARGIN, doc.y, { width: CONTENT_W });
    doc.moveTo(MARGIN, doc.y + 4).lineTo(MARGIN + 90, doc.y + 4).lineWidth(1.5).strokeColor(ACCENT).stroke();
    doc.y += 14;
  }

  function heading2(label: string) {
    doc.y += 6;
    doc.font('Bold').fontSize(12.5).fillColor(ACCENT).text(label, MARGIN, doc.y, { width: CONTENT_W });
    doc.y += 5;
  }

  function paragraph(text: string) {
    doc.font('Regular').fontSize(9.8).fillColor(NAVY).text(text, MARGIN, doc.y, {
      width: CONTENT_W,
      align: 'justify',
      lineGap: 2.5,
    });
    doc.y += 6;
  }

  function definitionBox(title: string, text: string) {
    const startY = doc.y;
    const textH = doc.font('Regular').fontSize(9.3).heightOfString(text, { width: CONTENT_W - 24, lineGap: 2 });
    const boxH = textH + 30;
    doc.save();
    doc.roundedRect(MARGIN, startY, CONTENT_W, boxH, 4).fillAndStroke(SURFACE, BORDER);
    doc.font('Bold').fontSize(9.5).fillColor(ACCENT).text(title, MARGIN + 12, startY + 8, { width: CONTENT_W - 24 });
    doc.font('Regular').fontSize(9.3).fillColor(NAVY).text(text, MARGIN + 12, startY + 22, {
      width: CONTENT_W - 24,
      lineGap: 2,
    });
    doc.restore();
    doc.y = startY + boxH + 8;
  }

  function formulaBox(formula: string, note: string) {
    const startY = doc.y;
    const boxH = 42;
    doc.save();
    doc.roundedRect(MARGIN, startY, CONTENT_W, boxH, 4).fillAndStroke('#F8FAFC', BORDER);
    doc.font('Mono').fontSize(12.5).fillColor(NAVY).text(formula, MARGIN + 14, startY + 8, { width: CONTENT_W - 28, align: 'center' });
    doc.font('Regular').fontSize(8.2).fillColor(SLATE).text(note, MARGIN + 14, startY + 26, { width: CONTENT_W - 28, align: 'center' });
    doc.restore();
    doc.y = startY + boxH + 8;
  }

  function drawTable(headers: string[], rows: string[][], colWidths: number[]) {
    let y = doc.y;
    const headerH = 22;
    doc.save();
    doc.rect(MARGIN, y, CONTENT_W, headerH).fill(ACCENT);
    let x = MARGIN;
    for (let i = 0; i < headers.length; i++) {
      doc.font('Bold').fontSize(8.5).fillColor('#FFFFFF').text(headers[i], x + 6, y + 6, { width: colWidths[i] - 12 });
      x += colWidths[i];
    }
    y += headerH;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      let maxH = 18;
      for (let c = 0; c < row.length; c++) {
        const h = doc.font('Regular').fontSize(8.3).heightOfString(row[c], { width: colWidths[c] - 12 });
        if (h + 10 > maxH) maxH = h + 10;
      }
      doc.rect(MARGIN, y, CONTENT_W, maxH).fill(r % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
      doc.rect(MARGIN, y, CONTENT_W, maxH).lineWidth(0.4).strokeColor(BORDER).stroke();
      let cx = MARGIN;
      for (let c = 0; c < row.length; c++) {
        doc.font(c === 0 ? 'Bold' : 'Regular').fontSize(8.3).fillColor(NAVY).text(row[c], cx + 6, y + 5, { width: colWidths[c] - 12 });
        cx += colWidths[c];
      }
      y += maxH;
    }
    doc.restore();
    doc.y = y + 10;
  }

  function addPlate(buf: Buffer, caption: string, h = 195) {
    const startY = doc.y;
    doc.image(buf, MARGIN, startY, { width: CONTENT_W, height: h });
    doc.y = startY + h + 4;
    doc.font('Regular').fontSize(8.2).fillColor(SLATE).text(caption, MARGIN, doc.y, {
      width: CONTENT_W,
      align: 'center',
    });
    doc.y += 10;
  }

  function drawArrow(x1: number, y1: number, x2: number, y2: number, color: string, width = 1.6) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 7;
    doc.save();
    doc.strokeColor(color).fillColor(color).lineWidth(width);
    doc.moveTo(x1, y1).lineTo(x2, y2).stroke();
    doc.moveTo(x2, y2)
      .lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6))
      .lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6))
      .closePath()
      .fill();
    doc.restore();
  }

  function addInternalBackLink(label: string, dest: string) {
    const y = doc.y;
    doc.font('Regular').fontSize(8.5).fillColor(ACCENT).text(label, MARGIN, y, {
      underline: true,
      width: 200,
    });
    doc.goTo(MARGIN, y, 200, 14, dest);
    doc.y = y + 14;
  }

  // ===== PAGE 1: TITLE PAGE =====
  registerCurrentPageRef();
  doc.save();
  doc.rect(0, 0, PAGE_W, 14).fill(NAVY);
  doc.font('Bold').fontSize(10).fillColor(ACCENT).text('BOOK-TO-APP FACTORY · ТЕХНИЧЕСКИЙ ЭТАЛОН', MARGIN, 72, { width: CONTENT_W, align: 'center' });
  doc.font('SerifBold').fontSize(28).fillColor(NAVY).text(TEST_BOOK_TITLE, MARGIN, 128, { width: CONTENT_W, align: 'center', lineGap: 6 });
  doc.font('Regular').fontSize(12.5).fillColor(SLATE).text('Классическая кинематика, динамика, законы Ньютона,\nработа и энергия с формулами, таблицами и графиками', MARGIN, 232, { width: CONTENT_W, align: 'center', lineGap: 4 });
  doc.moveTo(PAGE_W / 2 - 70, 290).lineTo(PAGE_W / 2 + 70, 290).lineWidth(2).strokeColor(ACCENT).stroke();

  doc.image(plates.cover, MARGIN, 326, { width: CONTENT_W, height: 210 });
  doc.font('Regular').fontSize(8).fillColor(MUTED).text('Иллюстрация на обложке: суперпозиция волновых и силовых полей (синтетический векторно-растровый график).', MARGIN, 542, { width: CONTENT_W, align: 'center' });

  doc.roundedRect(MARGIN, 610, CONTENT_W, 92, 5).fillAndStroke(SURFACE, BORDER);
  doc.font('Bold').fontSize(9.5).fillColor(NAVY).text('Назначение документа', MARGIN + 16, 624);
  doc.font('Regular').fontSize(9).fillColor(SLATE).text(
    'Данная книга создана полностью синтетически внутри проекта BOOK-TO-APP Factory для сквозной проверки ' +
    'приёма PDF (PDF Intake), расчёта SHA-256, извлечения кириллического текста и метаданных, ' +
    'внутренних ссылок оглавления, таблиц и графических ресурсов. Не содержит заимствованных фрагментов сторонних изданий.',
    MARGIN + 16, 642, { width: CONTENT_W - 32, lineGap: 2.5 },
  );

  doc.font('Regular').fontSize(9.5).fillColor(MUTED).text(`${TEST_BOOK_AUTHOR}\n2026 · Формат A4 · 24 страницы · Кодировка UTF-8 / TrueType DejaVu`, MARGIN, 756, { width: CONTENT_W, align: 'center', lineGap: 3 });
  doc.restore();

  // ===== PAGE 2: TABLE OF CONTENTS (WITH INTERNAL LINKS) =====
  nextPage('Оглавление', 'sec-toc');
  heading1('Оглавление');
  paragraph('Нажмите на любой пункт оглавления в PDF-просмотрщике, чтобы перейти к соответствующему разделу (встроены внутренние ссылки goTo и закладки структуры PDF).');

  let tocY = doc.y + 4;
  for (const item of TOC_ENTRIES) {
    const indent = item.level === 2 ? 18 : 0;
    const isMain = item.level === 1;
    doc.font(isMain ? 'Bold' : 'Regular').fontSize(isMain ? 10 : 9.2).fillColor(isMain ? NAVY : SLATE);
    const labelText = `${item.number} ${item.title}`;
    doc.text(labelText, MARGIN + indent, tocY, { width: CONTENT_W - indent - 45 });
    doc.font('Mono').fontSize(isMain ? 9.5 : 8.8).fillColor(ACCENT).text(String(item.page), PAGE_W - MARGIN - 36, tocY, { width: 36, align: 'right' });

    // Subtle leader line
    const textW = doc.font(isMain ? 'Bold' : 'Regular').fontSize(isMain ? 10 : 9.2).widthOfString(labelText);
    const lx1 = MARGIN + indent + textW + 8;
    const lx2 = PAGE_W - MARGIN - 42;
    if (lx2 > lx1 + 10) {
      doc.save().moveTo(lx1, tocY + 9).lineTo(lx2, tocY + 9).dash(1.5, { space: 2.5 }).lineWidth(0.5).strokeColor(BORDER).stroke().restore();
    }

    // Real PDF internal link annotation
    doc.goTo(MARGIN + indent, tocY - 1, CONTENT_W - indent, 15, item.dest);
    tocY += isMain ? 22 : 17;
  }

  doc.y = tocY + 18;
  definitionBox(
    'Примечание о структуре учебного пособия',
    'Все разделы снабжены нумерованными подразделами, определениями, математически точными формулами, таблицами численных данных, векторными схемами и научными иллюстрациями высокого разрешения. В конце приведены итоговые задачи с ответами (раздел 10) и сводная таблица обозначений (раздел 11).',
  );

  // ===== PAGE 3: 1. ВВЕДЕНИЕ =====
  nextPage('1. Введение', 'sec-intro');
  heading1('1. Введение');
  paragraph('Механика — один из фундаментальных разделов физики, изучающий законы движения материальных тел и взаимодействия между ними. Понимание основ механики необходимо для проектирования инженерных конструкций, расчёта траекторий транспортных средств, работы с робототехникой, авиацией и космической техникой.');
  paragraph('Классическая (ньютоновская) механика успешно описывает движения тел, скорости которых много меньше скорости света в вакууме (v << c, где c ≈ 3·10⁸ м/с), а характерные размеры существенно превышают атомные масштабы. В этом диапазоне пространства и времени выполняются законы Ньютона и принципы сохранения энергии и импульса.');

  heading2('1.1. Основные разделы классической механики');
  drawTable(
    ['Раздел', 'Ключевой вопрос', 'Базовые понятия'],
    [
      ['Кинематика', 'Как движется тело?', 'Координата, путь, перемещение, скорость, ускорение'],
      ['Динамика', 'Почему меняется движение?', 'Сила, масса, импульс, инерция, законы Ньютона'],
      ['Статика', 'Когда тело находится в равновесии?', 'Момент силы, центр масс, условия равновесия'],
      ['Энергетика', 'Как передаётся движение?', 'Работа, мощность, кинетическая и потенциальная энергия'],
    ],
    [110, 175, CONTENT_W - 285],
  );

  heading2('1.2. Модель материальной точки');
  definitionBox(
    'Определение 1.1. Материальная точка',
    'Материальной точкой называют идеализированное тело, размерами и формой которого в условиях данной задачи можно пренебречь. Например, планета Земля при расчёте её годового обращения вокруг Солнца может считаться материальной точкой, но при изучении смены дня и ночи — нет.',
  );
  paragraph('Переход к модели материальной точки резко упрощает математическое описание движения: вместо бесконечного числа точек твёрдого тела достаточно следить за тремя координатами (x, y, z) в выбранной системе отсчёта как функциями времени t.');
  paragraph('Пособие также служит эталонным примером многоуровневой книги для системы BOOK-TO-APP Factory. Каждая глава включает текст, пригодный для адаптивного режима чтения (Reflow), а также графики и формулы, сохраняющие точную геометрию в режиме просмотра оригинальных страниц PDF.');
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 4: 2. ФИЗИЧЕСКИЕ ВЕЛИЧИНЫ И ЕДИНИЦЫ ИЗМЕРЕНИЯ =====
  nextPage('2. Физические величины', 'sec-units');
  heading1('2. Физические величины и единицы измерения');
  heading2('2.1. Основные и производные величины СИ');
  paragraph('Измерить физическую величину — значит сравнить её с однородной величиной, принятой за единицу. С 1960 года в науке и технике принята Международная система единиц (СИ, SI — Système International d’Unités), обеспечивающая единую воспроизводимую шкалу измерений.');

  drawTable(
    ['Величина', 'Обозначение', 'Единица СИ', 'Краткое обозначение', 'Размерность'],
    [
      ['Длина (путь)', 'l, s, x', 'метр', 'м', 'L'],
      ['Масса', 'm', 'килограмм', 'кг', 'M'],
      ['Время', 't', 'секунда', 'с', 'T'],
      ['Скорость', 'v', 'метр в секунду', 'м/с', 'L·T⁻¹'],
      ['Ускорение', 'a', 'метр на секунду²', 'м/с²', 'L·T⁻²'],
      ['Сила', 'F', 'ньютон', 'Н = кг·м/с²', 'M·L·T⁻²'],
      ['Работа, энергия', 'A, E, W', 'джоуль', 'Дж = Н·м', 'M·L²·T⁻²'],
      ['Мощность', 'P, N', 'ватт', 'Вт = Дж/с', 'M·L²·T⁻³'],
      ['Давление', 'p', 'паскаль', 'Па = Н/м²', 'M·L⁻¹·T⁻²'],
    ],
    [110, 80, 105, 110, CONTENT_W - 405],
  );

  definitionBox(
    'Определение 2.1. Анализ размерностей',
    'В любом физически корректном уравнении размерности левой и правой частей обязаны совпадать. Например, в формуле s = v₀·t + a·t²/2 слагаемое v₀·t имеет размерность (L/T)·T = L, а слагаемое a·t²/2 — размерность (L/T²)·T² = L.',
  );

  formulaBox('[F] = [m] · [a] = кг · (м / с²) = 1 Н', 'Проверка размерности второго закона Ньютона в системе СИ');
  paragraph('Если при решении задачи численные значения даны в километрах, граммах, сантиметрах или часах, их рекомендуется предварительно переводить в основные единицы СИ. Это исключает ошибки в коэффициентах и гарантирует получение результата в стандартных единицах.');

  // ===== PAGE 5: 2.2 ПРИСТАВКИ СИ =====
  nextPage('2. Физические величины', 'sec-units-2');
  heading2('2.2. Десятичные приставки и перевод единиц');
  paragraph('В инженерной практике часто встречаются величины, различающиеся на много порядков — от нанометров в микроэлектронике до мегаджоулей в энергетике. Для компактной записи применяют стандартные десятичные приставки СИ.');

  drawTable(
    ['Приставка', 'Множитель', 'Обозначение', 'Пример из механики'],
    [
      ['гига-', '10⁹', 'Г', 'Модуль Юнга стали: E ≈ 200 ГПа'],
      ['мега-', '10⁶', 'М', 'Кинетическая энергия поезда: ≈ 50 МДж'],
      ['кило-', '10³', 'к', 'Средняя скорость автомобиля: 72 км/ч = 20 м/с'],
      ['санти-', '10⁻²', 'с', 'Радиус лабораторного блока: 5 см = 0.05 м'],
      ['милли-', '10⁻³', 'м', 'Толщина стальной пластины: 4 мм = 0.004 м'],
      ['микро-', '10⁻⁶', 'мк', 'Допуск точности подшипника: 10 мкм'],
    ],
    [90, 90, 90, CONTENT_W - 270],
  );

  heading2('2.3. Правила быстрого перевода скоростей');
  formulaBox('1 м/с = 3.6 км/ч    |    v [м/с] = v [км/ч] / 3.6', 'Точный коэффициент перевода между км/ч и м/с');
  paragraph('Пример: поезд движется со скоростью 108 км/ч. Переведём значение в единицы СИ: v = 108 / 3.6 = 30 м/с. Обратно: бегун со скоростью 10 м/с развивает 10 · 3.6 = 36 км/ч.');

  // Draw a crisp vector scale comparison bar diagram
  const sy = doc.y + 10;
  doc.save();
  doc.roundedRect(MARGIN, sy, CONTENT_W, 130, 4).fillAndStroke('#FFFFFF', BORDER);
  doc.font('Bold').fontSize(9.5).fillColor(ACCENT).text('Рис. 1. Логарифмическая шкала характерных скоростей в природе и технике (м/с)', MARGIN + 14, sy + 12);
  const barY = sy + 64;
  doc.moveTo(MARGIN + 30, barY).lineTo(PAGE_W - MARGIN - 30, barY).lineWidth(2).strokeColor(NAVY).stroke();
  const marks = [
    { pos: 0.05, label: '10⁻³ м/с\nулитка' },
    { pos: 0.25, label: '1.4 м/с\nпешеход' },
    { pos: 0.48, label: '30 м/с\nавтомобиль' },
    { pos: 0.70, label: '340 м/с\nзвук в воздухе' },
    { pos: 0.92, label: '7.9 км/с\n1-я косм.' },
  ];
  for (const m of marks) {
    const px = MARGIN + 30 + (CONTENT_W - 60) * m.pos;
    doc.circle(px, barY, 4).fill(ACCENT);
    doc.font('Mono').fontSize(7.5).fillColor(NAVY).text(m.label, px - 36, barY + 12, { width: 72, align: 'center' });
  }
  doc.restore();
  doc.y = sy + 144;
  paragraph('Вывод: переход к логарифмическому масштабу позволяет на одном чертеже сопоставлять процессы, отличающиеся по скорости более чем в миллион раз.');

  // ===== PAGE 6: 3. СКАЛЯРНЫЕ И ВЕКТОРНЫЕ ВЕЛИЧИНЫ =====
  nextPage('3. Векторы и скаляры', 'sec-vectors');
  heading1('3. Скалярные и векторные величины');
  heading2('3.1. Операции над векторами и проекции');

  definitionBox(
    'Определение 3.1. Скаляр и вектор',
    'Скалярная величина полностью задаётся одним числовым значением (с учётом единицы измерения): масса m, время t, температура T, работа A, энергия E. Векторная величина дополнительно характеризуется направлением в пространстве: перемещение r, скорость v, ускорение a, сила F, импульс p.',
  );

  paragraph('На чертежах вектор изображают направленным отрезком, длина которого пропорциональна модулю величины. Для вычислений векторы раскладывают на прямоугольные проекции вдоль осей координат X и Y:');
  formulaBox('aₓ = |a| · cos(α)    |    aᵧ = |a| · sin(α)    |    |a| = √(aₓ² + aᵧ²)', 'Прямоугольные проекции и модуль плоского вектора a');
  formulaBox('c = a + b  ⇒  cₓ = aₓ + bₓ,   cᵧ = aᵧ + bᵧ', 'Сложение векторов по координатам (правило треугольника / параллелограмма)');

  // Vector addition diagram
  const vy = doc.y + 6;
  doc.save();
  doc.roundedRect(MARGIN, vy, CONTENT_W, 185, 4).fillAndStroke('#FFFFFF', BORDER);
  const ox = MARGIN + 70;
  const oy = vy + 145;
  drawArrow(ox, oy, ox + 360, oy, MUTED, 1);
  drawArrow(ox, oy, ox, oy - 115, MUTED, 1);
  doc.font('Mono').fontSize(9).fillColor(MUTED).text('x', ox + 366, oy - 5);
  doc.text('y', ox - 12, oy - 120);
  // Vector a
  drawArrow(ox, oy, ox + 170, oy - 40, ACCENT, 2.2);
  doc.font('Bold').fontSize(9.5).fillColor(ACCENT).text('a = (aₓ, aᵧ)', ox + 65, oy - 18);
  // Vector b
  drawArrow(ox + 170, oy - 40, ox + 265, oy - 102, AMBER, 2.2);
  doc.font('Bold').fontSize(9.5).fillColor(AMBER).text('b', ox + 225, oy - 68);
  // Resultant c = a + b
  drawArrow(ox, oy, ox + 265, oy - 102, CRIMSON, 2.4);
  doc.font('Bold').fontSize(9.5).fillColor(CRIMSON).text('c = a + b', ox + 95, oy - 80);
  // Dashed projections
  doc.moveTo(ox + 265, oy - 102).lineTo(ox + 265, oy).dash(3, { space: 3 }).lineWidth(0.7).strokeColor(BORDER).stroke();
  doc.font('Mono').fontSize(8).fillColor(SLATE).text('cₓ', ox + 260, oy + 6);
  doc.restore();
  doc.y = vy + 193;
  doc.font('Regular').fontSize(8.2).fillColor(SLATE).text('Рис. 2. Геометрическое сложение векторов по правилу треугольника и проекция суммы cₓ на ось X.', MARGIN, doc.y, { width: CONTENT_W, align: 'center' });
  doc.y += 14;
  paragraph('Скалярное произведение двух векторов определяется выражением a·b = |a|·|b|·cos(θ) = aₓ·bₓ + aᵧ·bᵧ. Именно через скалярное произведение задаётся механическая работа постоянной силы: A = F·s.');

  // ===== PAGE 7: VECTOR FIELD PLATE =====
  nextPage('3. Векторы и скаляры');
  heading2('3.2. Понятие векторного поля');
  paragraph('Если каждой точке пространства поставлен в соответствие свой вектор (например, скорость потока жидкости или вектор напряжённости гравитационного поля), говорят о векторном поле. Линии, касательные к которым в каждой точке совпадают с направлением вектора поля, называют линиями поля или линиями тока.');
  addPlate(plates.vectors, 'Рис. 3. Иллюстрация двумерного векторного поля с изолиниями модуля и линиями тока (синтетическая расчётная карта).', 235);
  drawTable(
    ['Операция', 'Вход', 'Результат', 'Пример в механике'],
    [
      ['Умножение на скаляр', 'k ∈ R, вектор v', 'вектор k·v', 'Импульс p = m·v'],
      ['Сложение векторов', 'a, b', 'вектор a + b', 'Равнодействующая сила R = ∑Fᵢ'],
      ['Скалярное произведение', 'a, b', 'число |a|·|b|·cos θ', 'Работа A = F·s·cos α'],
      ['Векторное произведение', 'r, F', 'вектор r × F', 'Момент силы M = r × F'],
    ],
    [130, 105, 110, CONTENT_W - 345],
  );
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 8: 4. ОСНОВЫ КИНЕМАТИКИ =====
  nextPage('4. Основы кинематики', 'sec-kinematics');
  heading1('4. Основы кинематики');
  heading2('4.1. Система отсчёта, путь и перемещение');
  paragraph('Движение всегда относительно: чтобы указать положение тела, необходимо выбрать тело отсчёта, связать с ним систему координат и договориться о способе измерения времени. Совокупность этих трёх элементов образует систему отсчёта.');

  definitionBox(
    'Определение 4.1. Траектория, путь и перемещение',
    'Траектория — линия, вдоль которой движется материальная точка. Путь s — скалярная длина пройденного участка траектории (s ≥ 0). Перемещение Δr = r₂ − r₁ — вектор, соединяющий начальную и конечную точки траектории. В общем случае |Δr| ≤ s.',
  );

  formulaBox('v_ср = s / Δt    |    v(t) = lim (Δr / Δt) = dr / dt', 'Средняя путевая скорость и мгновенная векторная скорость');
  paragraph('Мгновенная скорость всегда направлена по касательной к траектории в рассматриваемой точке. При криволинейном движении направление вектора скорости непрерывно меняется, даже если её модуль остаётся постоянным.');

  drawTable(
    ['Вид траектории', 'Пример', 'Соотношение |Δr| и s'],
    [
      ['Прямая (без разворота)', 'Старт поезда на прямом участке', '|Δr| = s'],
      ['Прямая (с возвратом)', 'Движение мяча вверх и обратно', '|Δr| = 0, но s = 2h'],
      ['Окружность (1 оборот)', 'Точка на ободе колеса', '|Δr| = 0, но s = 2πR'],
      ['Парабола', 'Полёт камня, брошенного под углом', '|Δr| < s'],
    ],
    [150, 200, CONTENT_W - 350],
  );

  // ===== PAGE 9: 4.2 PROJECTILE MOTION =====
  nextPage('4. Основы кинематики', 'sec-kinematics-2');
  heading2('4.2. Движение тела, брошенного под углом к горизонту');
  paragraph('При отсутствии сопротивления воздуха тело, брошенное с начальной скоростью v₀ под углом θ к горизонту, участвует одновременно в двух независимых движениях: равномерном по оси X (aₓ = 0) и равноускоренном по оси Y (aᵧ = −g).');
  formulaBox('x(t) = v₀·cos(θ)·t    |    y(t) = v₀·sin(θ)·t − (g·t²)/2', 'Параметрические уравнения параболической траектории (g ≈ 9.81 м/с²)');
  formulaBox('L = (v₀² · sin 2θ) / g    |    H_max = (v₀² · sin²θ) / (2g)', 'Дальность полёта L и максимальная высота подъёма H_max');
  addPlate(plates.projectile, 'Рис. 4. Семейство параболических траекторий при v₀ = 30 м/с для углов 20°, 30°, 45° (оптимум), 60°, 75° и огибающая.', 235);
  paragraph('Максимальная дальность полёта по горизонтали достигается при θ = 45° (так как sin 90° = 1). Для пары дополнительных углов, например 30° и 60°, дальность оказывается одинаковой, но время полёта и высота различаются.');

  // ===== PAGE 10: 5. РАВНОМЕРНОЕ ДВИЖЕНИЕ =====
  nextPage('5. Равномерное движение', 'sec-uniform');
  heading1('5. Равномерное движение');
  definitionBox(
    'Определение 5.1. Равномерное прямолинейное движение',
    'Движение материальной точки называется равномерным прямолинейным, если за любые равные промежутки времени тело совершает одинаковые перемещения. Вектор скорости при этом постоянен по модулю и направлению: v = const, a = 0.',
  );

  formulaBox('x(t) = x₀ + vₓ · t    |    s = |vₓ| · t', 'Закон движения и пройденный путь при равномерном движении');
  paragraph('Графиком зависимости координаты x(t) является прямая линия, наклон которой равен проекции скорости vₓ. Площадь прямоугольника под графиком vₓ(t) на интервале [t₁, t₂] численно равна перемещению Δx.');

  drawTable(
    ['Время t, с', 'x₁(t) = 4t, м', 'x₂(t) = 8t, м', 'x₃(t) = 20 + 6t, м', 'Разность x₃ − x₂, м'],
    [
      ['0', '0', '0', '20', '+20'],
      ['2', '8', '16', '32', '+16'],
      ['4', '16', '32', '44', '+12'],
      ['6', '24', '48', '56', '+8'],
      ['8', '32', '64', '68', '+4'],
      ['10', '40', '80', '80', '0 (встреча)'],
    ],
    [80, 95, 95, 115, CONTENT_W - 385],
  );
  paragraph('Из таблицы видно, что второе и третье тела встречаются в момент t = 10 с в координате x = 80 м, так как их уравнения совпадают: 8t = 20 + 6t ⇒ 2t = 20 ⇒ t = 10 с.');

  // ===== PAGE 11: SPACETIME MAP =====
  nextPage('5. Равномерное движение');
  heading2('5.1. Пространственно-временные диаграммы x(t)');
  paragraph('Представление нескольких движений на одной координатной плоскости (t, x) позволяет мгновенно определять моменты обгона, точки встречи и относительную скорость тел по взаимному наклону прямых.');
  addPlate(plates.spacetime, 'Рис. 5. Диаграмма x(t) для трёх равномерных движений (v = 4, 8, 12 м/с) и движения с начальным смещением x₀ = 20 м.', 245);
  paragraph('Принцип относительности Галилея утверждает, что законы механики одинаковы во всех инерциальных системах отсчёта. Если система K’ движется относительно K со скоростью u, то скорость тела преобразуется по формуле v = v’ + u.');
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 12: 6. УСКОРЕНИЕ =====
  nextPage('6. Ускорение', 'sec-accel');
  heading1('6. Ускорение');
  heading2('6.1. Равноускоренное и криволинейное движение');

  definitionBox(
    'Определение 6.1. Ускорение',
    'Ускорение a — векторная физическая величина, характеризующая быстроту изменения вектора скорости во времени. Измеряется в м/с².',
  );

  formulaBox('a = Δv / Δt = dv / dt    |    v(t) = v₀ + a · t', 'Определение ускорения и закон изменения скорости при a = const');
  formulaBox('s = v₀·t + (a·t²)/2    |    v² − v₀² = 2·a·s', 'Путь при равноускоренном движении и формула без времени');
  paragraph('При равноускоренном торможении автомобиля до полной остановки (v = 0) тормозной путь пропорционален квадрату начальной скорости: s_торм = v₀² / (2|a|). Поэтому увеличение скорости в 2 раза увеличивает тормозной путь в 4 раза.');

  drawTable(
    ['Начальная скорость v₀', 'Скорость в м/с', 's при a = −4 м/с²', 's при a = −7 м/с²'],
    [
      ['36 км/ч', '10.0 м/с', '12.5 м', '7.1 м'],
      ['54 км/ч', '15.0 м/с', '28.1 м', '16.1 м'],
      ['72 км/ч', '20.0 м/с', '50.0 м', '28.6 м'],
      ['108 км/ч', '30.0 м/с', '112.5 м', '64.3 м'],
    ],
    [130, 110, 125, CONTENT_W - 365],
  );

  // ===== PAGE 13: CENTRIPETAL ACCELERATION =====
  nextPage('6. Ускорение');
  heading2('6.2. Тангенциальное и нормальное (центростремительное) ускорение');
  paragraph('При движении по произвольной кривой полное ускорение раскладывают на две взаимно перпендикулярные составляющие: тангенциальную a_τ (меняет модуль скорости) и нормальную a_n (меняет направление вектора скорости и направлена к центру кривизны).');
  formulaBox('a_n = v² / R = ω² · R    |    |a| = √(a_τ² + a_n²)', 'Центростремительное ускорение и модуль полного ускорения');
  addPlate(plates.centripetal, 'Рис. 6. Радиальное поле центростремительного ускорения a_n(R) при постоянной угловой скорости ω.', 235);
  paragraph('Даже при равномерном движении по окружности (v = const, a_τ = 0) ускорение отлично от нуля: вектор скорости непрерывно поворачивается к центру окружности.');

  // ===== PAGE 14: 7. ОСНОВЫ ДИНАМИКИ =====
  nextPage('7. Основы динамики', 'sec-dynamics');
  heading1('7. Основы динамики');
  heading2('7.1. Масса, импульс и основные силы в механике');
  paragraph('Динамика отвечает на вопрос о причинах изменения скорости тел. Мерой инертности тела (способности сохранять состояние движения) служит скалярная величина — масса m. Векторной мерой количества движения является импульс p = m·v.');

  drawTable(
    ['Вид силы', 'Расчётная формула', 'Направление действия'],
    [
      ['Сила тяжести', 'F_тяж = m · g', 'Вертикально вниз к центру Земли'],
      ['Сила реакции опоры', 'N (из условия равновесия)', 'Перпендикулярно поверхности опоры'],
      ['Сила упругости (Гука)', 'F_упр = −k · Δx', 'Против деформации пружины/стержня'],
      ['Сила трения скольжения', 'F_тр = μ · N', 'Против относительной скорости скольжения'],
      ['Закон всемирного тяготения', 'F = G · m₁·m₂ / r²', 'Вдоль прямой, соединяющей центры тел'],
    ],
    [155, 160, CONTENT_W - 315],
  );

  definitionBox(
    'Определение 7.1. Инерциальная система отсчёта (ИСО)',
    'Система отсчёта называется инерциальной, если в ней свободное тело (на которое не действуют силы или их равнодействующая равна нулю) сохраняет состояние покоя или равномерного прямолинейного движения.',
  );

  // ===== PAGE 15: INCLINED PLANE VECTOR DIAGRAM =====
  nextPage('7. Основы динамики');
  heading2('7.2. Силы на наклонной плоскости');
  paragraph('Классическая задача динамики — скольжение бруска массой m по наклонной плоскости с углом α и коэффициентом трения μ. Удобно направить ось X вдоль ската, а ось Y — перпендикулярно поверхности опоры.');

  const iy = doc.y + 8;
  doc.save();
  doc.roundedRect(MARGIN, iy, CONTENT_W, 195, 4).fillAndStroke('#FFFFFF', BORDER);
  const bx1 = MARGIN + 95;
  const by1 = iy + 165;
  const bx2 = bx1 + 290;
  const bx3 = bx2;
  const by3 = by1 - 125;
  doc.moveTo(bx1, by1).lineTo(bx2, by1).lineTo(bx3, by3).closePath().fillAndStroke('#F1F5F9', NAVY);
  doc.font('Bold').fontSize(9.5).fillColor(NAVY).text('α', bx1 + 36, by1 - 16);

  // Block on ramp
  const midX = bx1 + 165;
  const midY = by1 - 71;
  doc.save();
  doc.translate(midX, midY);
  doc.rotate((-Math.atan2(125, 290) * 180) / Math.PI);
  doc.rect(-24, -30, 48, 30).fillAndStroke('#E2E8F0', NAVY);
  doc.restore();

  const cmX = midX - 6;
  const cmY = midY - 14;
  drawArrow(cmX, cmY, cmX, cmY + 78, CRIMSON, 2.2); // mg
  doc.font('Bold').fontSize(9).fillColor(CRIMSON).text('mg', cmX + 6, cmY + 62);
  drawArrow(cmX, cmY, cmX - 24, cmY - 56, ACCENT, 2.2); // N
  doc.font('Bold').fontSize(9).fillColor(ACCENT).text('N', cmX - 38, cmY - 56);
  drawArrow(cmX, cmY, cmX + 54, cmY - 23, AMBER, 2.2); // Fтр
  doc.font('Bold').fontSize(9).fillColor(AMBER).text('F_тр', cmX + 56, cmY - 28);
  doc.restore();
  doc.y = iy + 203;
  doc.font('Regular').fontSize(8.2).fillColor(SLATE).text('Рис. 7. Расстановка сил на наклонной плоскости: сила тяжести mg, реакция опоры N и трение F_тр.', MARGIN, doc.y, { width: CONTENT_W, align: 'center' });
  doc.y += 12;
  formulaBox('N = m·g·cos α    |    a = g · (sin α − μ·cos α)', 'Ускорение скольжения вниз по шероховатой наклонной плоскости (при tan α > μ)');
  paragraph('Равновесие перед началом соскальзывания нарушается при критическом угле α₀, для которого выполняется равенство tan α₀ = μ_пок.');

  // ===== PAGE 16: 8. ЗАКОНЫ НЬЮТОНА =====
  nextPage('8. Законы Ньютона', 'sec-newton');
  heading1('8. Законы Ньютона');
  heading2('8.1. Первый и второй законы Ньютона');
  definitionBox(
    'Первый закон Ньютона (закон инерции)',
    'Существуют такие системы отсчёта (инерциальные), относительно которых поступательно движущееся тело сохраняет свою скорость постоянной, если на него не действуют другие тела или действие других тел скомпенсировано.',
  );
  definitionBox(
    'Второй закон Ньютона (основной закон динамики)',
    'В инерциальной системе отсчёта ускорение, которое получает материальная точка, прямо пропорционально равнодействующей всех приложенных к ней сил и обратно пропорционально её массе.',
  );
  formulaBox('∑ Fᵢ = m · a    |    F = dp / dt', 'Классическая и обобщённая (импульсная) формы второго закона Ньютона');
  drawTable(
    ['Масса m, кг', 'Сила F, Н', 'Ускорение a, м/с²', 'Δv за 5 с, м/с'],
    [
      ['2', '10', '5.0', '25.0'],
      ['5', '20', '4.0', '20.0'],
      ['10', '15', '1.5', '7.5'],
      ['1200 (авто)', '3600', '3.0', '15.0'],
      ['50000 (вагон)', '25000', '0.5', '2.5'],
    ],
    [115, 110, 125, CONTENT_W - 350],
  );
  paragraph('Важное следствие: сила вызывает не саму скорость, а изменение скорости (ускорение). Если суммарная сила внезапно исчезает, тело продолжает двигаться равномерно по инерции.');

  // ===== PAGE 17: 8.2 NEWTON'S THIRD LAW =====
  nextPage('8. Законы Ньютона', 'sec-newton-2');
  heading2('8.2. Третий закон Ньютона и связанные тела');
  definitionBox(
    'Третий закон Ньютона (закон действия и противодействия)',
    'Два тела действуют друг на друга с силами, равными по модулю, противоположными по направлению и направленными вдоль одной прямой. Эти силы имеют одинаковую физическую природу и приложены к РАЗНЫМ телам, поэтому не уравновешивают друг друга.',
  );
  formulaBox('F₁₂ = −F₂₁    ⇒    p₁ + p₂ = const (в замкнутой системе)', 'Третий закон Ньютона и вытекающий закон сохранения импульса');

  // Action-reaction schematic
  const nyBox = doc.y + 8;
  doc.save();
  doc.roundedRect(MARGIN, nyBox, CONTENT_W, 130, 4).fillAndStroke('#FFFFFF', BORDER);
  doc.circle(MARGIN + 150, nyBox + 65, 28).fillAndStroke('#DBEAFE', ACCENT);
  doc.font('Bold').fontSize(11).fillColor(NAVY).text('m₁', MARGIN + 140, nyBox + 58);
  doc.circle(PAGE_W - MARGIN - 150, nyBox + 65, 22).fillAndStroke('#FEF3C7', AMBER);
  doc.font('Bold').fontSize(11).fillColor(NAVY).text('m₂', PAGE_W - MARGIN - 159, nyBox + 58);
  drawArrow(MARGIN + 180, nyBox + 65, MARGIN + 235, nyBox + 65, CRIMSON, 2.2);
  drawArrow(PAGE_W - MARGIN - 174, nyBox + 65, PAGE_W - MARGIN - 229, nyBox + 65, ACCENT, 2.2);
  doc.font('Bold').fontSize(9).fillColor(CRIMSON).text('F₂₁', MARGIN + 195, nyBox + 46);
  doc.font('Bold').fontSize(9).fillColor(ACCENT).text('F₁₂ = −F₂₁', PAGE_W - MARGIN - 235, nyBox + 46);
  doc.restore();
  doc.y = nyBox + 140;
  doc.font('Regular').fontSize(8.2).fillColor(SLATE).text('Рис. 8. Взаимодействие двух тел по третьему закону Ньютона: силы приложены к разным объектам.', MARGIN, doc.y, { width: CONTENT_W, align: 'center' });
  doc.y += 14;
  paragraph('Если два тела взаимодействуют только друг с другом, геометрическая сумма их импульсов остаётся неизменной (закон сохранения импульса). На этом принципе основано реактивное движение ракет и работа газовых турбин.');

  // ===== PAGE 18: FORCE POTENTIAL PLATE =====
  nextPage('8. Законы Ньютона');
  heading2('8.3. Силовые поля и линии взаимодействия');
  paragraph('Когда силы, действующие на тело, определяются его положением в пространстве, удобно описывать их с помощью потенциальной карты. Сила направлена в сторону наиболее быстрого убывания потенциала (отрицательный градиент): F = −∇U.');
  addPlate(plates.dipole, 'Рис. 9. Эквипотенциальные линии и градиентная карта взаимодействия двух силовых центров (модель дипольного поля).', 250);
  paragraph('Анализ силовых линий позволяет качественно оценивать устойчивость положений равновесия и находить области наибольшей напряжённости поля ещё до численного интегрирования уравнений движения.');
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 19: 9. РАБОТА И ЭНЕРГИЯ =====
  nextPage('9. Работа и энергия', 'sec-energy');
  heading1('9. Работа и энергия');
  heading2('9.1. Механическая работа и мощность');
  definitionBox(
    'Определение 9.1. Механическая работа',
    'Работой постоянной силы F на перемещении s называют скалярную величину, равную произведению модулей силы и перемещения на косинус угла α между ними. Работа положительна при α < 90°, равна нулю при α = 90° и отрицательна при α > 90°.',
  );
  formulaBox('A = F · s · cos α    |    P = A / t = F · v · cos α', 'Механическая работа (Дж) и мгновенная мощность (Вт)');

  drawTable(
    ['Угол α между F и s', 'Значение cos α', 'Знак работы', 'Физический пример'],
    [
      ['0°', '+1', 'A > 0', 'Сила тяги двигателя при разгоне'],
      ['60°', '+0.5', 'A > 0', 'Буксировка санок за верёвку'],
      ['90°', '0', 'A = 0', 'Сила реакции опоры на ровной дороге'],
      ['180°', '−1', 'A < 0', 'Сила трения при торможении'],
    ],
    [115, 95, 90, CONTENT_W - 300],
  );
  paragraph('Если сила изменяется вдоль пути, работа вычисляется как определённый интеграл A = ∫ Fₓ(x) dx и геометрически равна площади криволинейной трапеции под графиком силы от координаты.');

  // ===== PAGE 20: 9.2 KINETIC AND POTENTIAL ENERGY =====
  nextPage('9. Работа и энергия', 'sec-energy-2');
  heading2('9.2. Кинетическая и потенциальная энергия');
  formulaBox('E_k = (m · v²) / 2    |    E_p(тяж) = m · g · h    |    E_p(упр) = (k · x²) / 2', 'Основные выражения механической энергии в классической физике');
  definitionBox(
    'Теорема о кинетической энергии и закон сохранения',
    'Изменение кинетической энергии тела равно работе всех сил, действующих на него: ΔE_k = A_полн. В консервативной системе (при отсутствии сил трения и сопротивления) полная механическая энергия остаётся постоянной: E_полн = E_k + E_p = const.',
  );

  drawTable(
    ['Высота h, м', 'E_p = mgh, Дж', 'E_k = E − E_p, Дж', 'Скорость v, м/с', 'Сумма E_k + E_p, Дж'],
    [
      ['20.0', '392.4', '0.0', '0.00', '392.4'],
      ['15.0', '294.3', '98.1', '9.90', '392.4'],
      ['10.0', '196.2', '196.2', '14.01', '392.4'],
      ['5.0', '98.1', '294.3', '17.16', '392.4'],
      ['0.0', '0.0', '392.4', '19.81', '392.4'],
    ],
    [75, 100, 105, 95, CONTENT_W - 375],
  );
  paragraph('Таблица рассчитана для свободного падения тела массой m = 2 кг с высоты h₀ = 20 м при g = 9.81 м/с² без учёта сопротивления воздуха. Сумма энергий строго постоянна на каждом уровне.');

  // ===== PAGE 21: ENERGY LANDSCAPE PLATE =====
  nextPage('9. Работа и энергия');
  heading2('9.3. Потенциальные ямы и барьеры');
  paragraph('График потенциальной энергии U(x) позволяет определить разрешённые области движения при заданной полной энергии E: физически возможное движение происходит только там, где E ≥ U(x), так как кинетическая энергия E_k = E − U(x) не может быть отрицательной.');
  addPlate(plates.energy, 'Рис. 10. Двухъямный потенциальный рельеф U(x) с тремя уровнями полной энергии E₁, E₂, E₃.', 245);
  paragraph('Локальным минимумам функции U(x) соответствуют положения устойчивого равновесия (возвращающая сила толкает тело обратно в яму), а локальным максимумам — положения неустойчивого равновесия.');
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 22: 10. ИТОГОВЫЕ ВОПРОСЫ И ЗАДАЧИ =====
  nextPage('10. Вопросы и задачи', 'sec-problems');
  heading1('10. Итоговые вопросы и задачи');
  heading2('10.1. Контрольные вопросы');
  const questions = [
    '1. В каких случаях реальное протяжённое тело можно моделировать материальной точкой?',
    '2. Чем отличается вектор перемещения Δr от скалярного пути s?',
    '3. Почему для угла броска θ = 45° дальность полёта без сопротивления воздуха максимальна?',
    '4. Что выражает тангенс угла наклона прямой на графике x(t) равномерного движения?',
    '5. Как изменяется тормозной путь автомобиля при увеличении начальной скорости в 3 раза?',
    '6. Почему тело, движущееся равномерно по окружности, обладает отличным от нуля ускорением?',
    '7. Сформулируйте различие между инерциальными и неинерциальными системами отсчёта.',
    '8. Почему силы действия и противодействия в третьем законе Ньютона не компенсируют друг друга?',
    '9. В каком случае постоянная сила совершает нулевую механическую работу?',
    '10. При каком условии сохраняется полная механическая энергия системы тел?',
  ];
  for (const q of questions) {
    doc.font('Regular').fontSize(9.5).fillColor(NAVY).text(q, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
    doc.y += 4;
  }

  heading2('10.2. Расчётные задачи');
  const problems = [
    'Задача 1. Поезд движется равномерно со скоростью 90 км/ч. Какой путь он пройдёт за 40 секунд?',
    'Задача 2. Автомобиль разгоняется с места с постоянным ускорением 2.5 м/с². Найдите его скорость и путь через 8 с.',
    'Задача 3. Камень брошен под углом 30° к горизонту со скоростью 20 м/с (g = 10 м/с²). Найдите время полёта и дальность.',
    'Задача 4. На тело массой 4 кг действуют две взаимно перпендикулярные силы 12 Н и 16 Н. Определите ускорение тела.',
  ];
  for (const p of problems) {
    doc.font('Regular').fontSize(9.5).fillColor(NAVY).text(p, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
    doc.y += 5;
  }

  // ===== PAGE 23: MORE PROBLEMS + ANSWERS =====
  nextPage('10. Вопросы и задачи');
  const problems2 = [
    'Задача 5. Брусок массой 5 кг скользит по горизонтальной поверхности при μ = 0.2 (g = 9.81 м/с²). Найдите силу трения скольжения.',
    'Задача 6. Кран равномерно поднимает груз массой 400 кг на высоту 15 м за 20 с (g = 9.81 м/с²). Найдите работу и мощность.',
    'Задача 7. Определите кинетическую энергию велосипедиста общей массой 70 кг при скорости 10 м/с.',
    'Задача 8. Пружина жёсткостью k = 200 Н/м сжата на 0.1 м. Какую потенциальную энергию она накопила?',
  ];
  for (const p of problems2) {
    doc.font('Regular').fontSize(9.5).fillColor(NAVY).text(p, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2 });
    doc.y += 5;
  }

  heading2('10.3. Ответы для самопроверки');
  drawTable(
    ['Задача', 'Ключевая формула', 'Точный ответ'],
    [
      ['Задача 1', 'v = 90/3.6 = 25 м/с; s = v·t', '1000 м (1 км)'],
      ['Задача 2', 'v = a·t; s = a·t²/2', 'v = 20 м/с; s = 80 м'],
      ['Задача 3', 'T = 2v₀sin30°/g; L = v₀²sin60°/g', 'T = 2.0 с; L ≈ 34.64 м'],
      ['Задача 4', 'R = √(12² + 16²) = 20 Н; a = R/m', 'a = 5.0 м/с²'],
      ['Задача 5', 'F_тр = μ·m·g', 'F_тр ≈ 9.81 Н'],
      ['Задача 6', 'A = m·g·h; P = A/t', 'A = 58.86 кДж; P = 2.943 кВт'],
      ['Задача 7', 'E_k = m·v²/2', 'E_k = 3500 Дж (3.5 кДж)'],
      ['Задача 8', 'E_p = k·x²/2', 'E_p = 1.0 Дж'],
    ],
    [80, 215, CONTENT_W - 295],
  );
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // ===== PAGE 24: 11. СПИСОК ИСПОЛЬЗУЕМЫХ ОБОЗНАЧЕНИЙ =====
  nextPage('11. Обозначения', 'sec-symbols');
  heading1('11. Список используемых обозначений');
  paragraph('Сводный справочник символов, физических величин и их единиц измерения в системе СИ, используемых в настоящем учебном пособии.');

  drawTable(
    ['Символ', 'Физическая величина', 'Тип', 'Единица СИ'],
    [
      ['x, y, z', 'Декартовы координаты точки', 'скаляр', 'м'],
      ['r, Δr', 'Радиус-вектор и перемещение', 'вектор', 'м'],
      ['s', 'Пройденный путь', 'скаляр', 'м'],
      ['t, Δt', 'Время и интервал времени', 'скаляр', 'с'],
      ['v, v₀', 'Мгновенная и начальная скорость', 'вектор / скаляр', 'м/с'],
      ['a, a_n, a_τ', 'Полное, нормальное и тангенциальное ускорение', 'вектор', 'м/с²'],
      ['ω', 'Угловая скорость вращения', 'вектор / скаляр', 'рад/с'],
      ['m', 'Масса тела', 'скаляр', 'кг'],
      ['p = m·v', 'Импульс тела', 'вектор', 'кг·м/с'],
      ['F, R, N', 'Сила, равнодействующая, реакция опоры', 'вектор', 'Н'],
      ['F_тр, μ', 'Сила трения и коэффициент трения', 'вектор / безразм.', 'Н / —'],
      ['g', 'Ускорение свободного падения (9.81)', 'вектор / константа', 'м/с²'],
      ['G', 'Гравитационная постоянная (6.674·10⁻¹¹)', 'константа', 'Н·м²/кг²'],
      ['k', 'Жёсткость пружины', 'скаляр', 'Н/м'],
      ['A', 'Механическая работа', 'скаляр', 'Дж'],
      ['P', 'Мощность', 'скаляр', 'Вт'],
      ['E_k, E_p, U', 'Кинетическая и потенциальная энергия', 'скаляр', 'Дж'],
      ['α, θ', 'Угол наклона или угол между векторами', 'скаляр', 'рад / °'],
    ],
    [78, 225, 105, CONTENT_W - 408],
  );

  doc.y += 12;
  definitionBox(
    'Выходные сведения тестового экземпляра',
    'Синтетический документ для технического тестирования BOOK-TO-APP Factory. Содержит 24 страницы A4, 11 нумерованных разделов, 10 научных иллюстраций/диаграмм (7 встроенных высокодетальных PNG-карт и 3 векторные схемы), 11 таблиц, математические формулы, внутренние ссылки оглавления и извлекаемый кириллический текстовый слой.',
  );
  addInternalBackLink('← Вернуться к оглавлению', 'sec-toc');

  // Add PDF Document Outline bookmarks for external viewers
  const outlineRoot = doc.outline;
  outlineRoot.addItem('Оглавление');
  outlineRoot.addItem('1. Введение');
  outlineRoot.addItem('2. Физические величины и единицы измерения');
  outlineRoot.addItem('3. Скалярные и векторные величины');
  outlineRoot.addItem('4. Основы кинематики');
  outlineRoot.addItem('5. Равномерное движение');
  outlineRoot.addItem('6. Ускорение');
  outlineRoot.addItem('7. Основы динамики');
  outlineRoot.addItem('8. Законы Ньютона');
  outlineRoot.addItem('9. Работа и энергия');
  outlineRoot.addItem('10. Итоговые вопросы и задачи');
  outlineRoot.addItem('11. Список используемых обозначений');

  doc.end();
  const buffer = await finishPromise;

  const sha256 = createHash('sha256').update(buffer).digest('hex');
  return {
    buffer,
    fileName: TEST_BOOK_FILE_NAME,
    title: TEST_BOOK_TITLE,
    author: TEST_BOOK_AUTHOR,
    pageCount: totalPages,
    sizeBytes: buffer.length,
    sha256,
    bookId: `book_${sha256.slice(0, 16)}`,
    generatedAt: new Date().toISOString(),
  };
}
