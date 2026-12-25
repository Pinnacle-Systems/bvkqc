import { utils, writeFile } from "xlsx-js-style";
import { REPORT_TITLE, flatten, totalsOf } from "./reportData";

const HEAD_STYLE = { font: { bold: true }, fill: { fgColor: { rgb: "E5E7EB" } }, alignment: { horizontal: "center" } };
const GROUP_STYLES = ["E0E7FF", "EEF2FF", "F9FAFB"].map((rgb) => ({ font: { bold: true }, fill: { fgColor: { rgb } } }));

const cellOf = (column, source) => {
  const value = source[column.key];
  if (value === null || value === undefined) return "-";
  return column.percent ? Number(value.toFixed(1)) : value;
};

// The report as shown (same filters, sorting, grouping and columns), with every group open.
export const buildSheetRows = ({ rows, groups, columns, groupBy, subtitle }) => {
  const labels = ["S.No", ...(groupBy.length ? ["Group"] : []), ...columns.map((c) => c.header)];
  const counts = (source) => columns.map((c) => (c.numeric ? cellOf(c, source) : ""));
  const lines = [
    { cells: [REPORT_TITLE], style: { font: { bold: true, sz: 14 } } },
    { cells: [subtitle] },
    { cells: [] },
    { cells: labels, style: HEAD_STYLE },
  ];
  flatten(rows, groups).forEach((item) => {
    if (item.type === "group") {
      const { group } = item;
      const label = `${"    ".repeat(group.depth)}${group.column.header}: ${group.label} (${group.rows.length})`;
      lines.push({ cells: ["", label, ...counts(group.totals)], style: GROUP_STYLES[Math.min(group.depth, 2)] });
      return;
    }
    const cells = columns.map((c) => (c.numeric ? cellOf(c, item.row) : c.value(item.row)));
    lines.push({ cells: [item.sno, ...(groupBy.length ? [""] : []), ...cells] });
  });
  lines.push({
    cells: ["Total", ...(groupBy.length ? [`${rows.length} machines`] : []), ...counts(totalsOf(rows))],
    style: HEAD_STYLE,
  });
  return lines;
};

export const exportExcel = (report, fileName) => {
  const lines = buildSheetRows(report);
  const sheet = utils.aoa_to_sheet(lines.map((line) => line.cells));
  lines.forEach(({ cells, style }, r) => {
    if (!style) return;
    cells.forEach((_, c) => {
      const cell = sheet[utils.encode_cell({ r, c })];
      if (cell) cell.s = style;
    });
  });
  sheet["!cols"] = [
    { wch: 7 },
    ...(report.groupBy.length ? [{ wch: 36 }] : []),
    ...report.columns.map((c) => ({ wch: Math.round(c.width / 7) })),
  ];
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "Oil Leakage");
  writeFile(book, fileName);
};
