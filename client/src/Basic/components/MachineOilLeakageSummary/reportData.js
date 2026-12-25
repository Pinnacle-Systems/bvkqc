import { STATUS_BY_VALUE } from "../MachineOilLeakage/statusOptions";

export const REPORT_TITLE = "Machine Oil Leakage Summary Report";

// "YYYY-MM-DD" -> "DD/MM/YYYY"
export const formatDate = (value) => (value ? value.split("-").reverse().join("/") : "");

export const statusLabel = (value) => STATUS_BY_VALUE[value]?.label ?? "Not Checked";

const text = (key, blank = "") => (row) => row[key] || blank;

/**
 * Report columns, in their starting order.
 *   value(row)  what is shown, sorted, searched and exported
 *   groupId     for columns that can be grouped: identifies the group (default: the value)
 *   numeric     counts; group rows show their total
 *   sortValue   when the shown text does not sort properly (dates)
 */
export const COLUMNS = [
  { key: "branch", header: "Branch", width: 150, groupable: true, value: text("branchName", "No Branch"), groupId: (r) => r.branchId ?? "" },
  { key: "line", header: "Line", width: 130, groupable: true, value: text("lineName", "No Line"), groupId: (r) => r.lineId ?? "" },
  { key: "name", header: "Machine Name / Type", width: 200, groupable: true, value: text("name") },
  { key: "code", header: "Machine Code", width: 120, value: text("code") },
  { key: "lastStatus", header: "Last Status", width: 120, groupable: true, value: (r) => statusLabel(r.lastStatus) },
  { key: "lastCheckedDate", header: "Last Checked", width: 110, value: (r) => formatDate(r.lastCheckedDate), sortValue: text("lastCheckedDate") },
  { key: "checked", header: "Days Checked", width: 100, numeric: true },
  { key: "noLeak", header: "No Leak", width: 90, numeric: true },
  { key: "leak", header: "Leak", width: 80, numeric: true },
  { key: "underRepair", header: "Under Repair", width: 100, numeric: true },
  { key: "notRunning", header: "Not Running", width: 100, numeric: true },
  { key: "pending", header: "Pending", width: 90, numeric: true },
  { key: "leakRate", header: "Leak %", width: 80, numeric: true, percent: true },
  { key: "lastLeakDate", header: "Last Leak", width: 110, value: (r) => formatDate(r.lastLeakDate), sortValue: text("lastLeakDate") },
  { key: "lastCheckedBy", header: "Checked By", width: 130, groupable: true, value: text("lastCheckedBy", "-") },
  { key: "machineStatus", header: "Machine Status", width: 120, groupable: true, value: (r) => (r.machineActive ? "Active" : "Inactive") },
];
export const COLUMN_BY_KEY = Object.fromEntries(COLUMNS.map((c) => [c.key, c]));

const COUNT_KEYS = ["checked", "noLeak", "leak", "underRepair", "notRunning", "pending"];

// Totals for a set of rows. leakRate = leak days out of the days checked (null: nothing checked).
export const totalsOf = (rows) => {
  const totals = { machines: rows.length };
  COUNT_KEYS.forEach((key) => (totals[key] = rows.reduce((sum, row) => sum + row[key], 0)));
  totals.leakRate = totals.checked ? (totals.leak / totals.checked) * 100 : null;
  return totals;
};

export const withLeakRate = (row) => ({
  ...row,
  leakRate: row.checked ? (row.leak / row.checked) * 100 : null,
});

// What a numeric column shows for a row or a set of totals.
export const formatNumber = (column, source) => {
  const value = source[column.key];
  if (value === null || value === undefined) return "-";
  return column.percent ? `${value.toFixed(1)}%` : value;
};

const compare = (a, b) => {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
};

// Blank values stay at the bottom whichever way the column is sorted.
const compareWith = (getValue, direction) => (a, b) => {
  const x = getValue(a);
  const y = getValue(b);
  const xBlank = x === null || x === undefined || x === "";
  const yBlank = y === null || y === undefined || y === "";
  if (xBlank || yBlank) return xBlank - yBlank;
  return compare(x, y) * (direction === "desc" ? -1 : 1);
};

export const sortRows = (rows, sort) => {
  const column = COLUMN_BY_KEY[sort?.key];
  if (!column) return rows;
  const getValue = column.numeric ? (r) => r[column.key] : column.sortValue || column.value;
  return [...rows].sort(compareWith(getValue, sort.direction));
};

/**
 * Nested groups: [{ path, column, label, depth, rows, totals, children }]. When the report is
 * sorted by a count the groups are ordered by their total too, so the worst branch or line
 * comes first; otherwise they are in name order.
 */
export const buildGroups = (rows, groupBy, sort, depth = 0, parentPath = "") => {
  if (depth >= groupBy.length) return null;
  const column = COLUMN_BY_KEY[groupBy[depth]];
  const buckets = new Map();
  rows.forEach((row) => {
    const id = String(column.groupId ? column.groupId(row) : column.value(row));
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id).push(row);
  });

  // Two branches can each have a "LINE 1": say which, unless the branch is already above it.
  const showBranch = column.key === "line" && !groupBy.slice(0, depth).includes("branch");
  const groups = [...buckets].map(([id, groupRows]) => {
    const path = `${parentPath}/${column.key}:${id}`;
    const [first] = groupRows;
    return {
      path,
      column,
      depth,
      label: `${column.value(first)}${showBranch && first.branchName ? ` (${first.branchName})` : ""}`,
      rows: groupRows,
      totals: totalsOf(groupRows),
      children: buildGroups(groupRows, groupBy, sort, depth + 1, path),
    };
  });

  const byLabel = compareWith((g) => g.label, "asc");
  const sortColumn = COLUMN_BY_KEY[sort?.key];
  if (!sortColumn?.numeric) return groups.sort(byLabel);
  const byTotal = compareWith((g) => g.totals[sortColumn.key], sort.direction);
  return groups.sort((a, b) => byTotal(a, b) || byLabel(a, b));
};

// Groups and rows as one list, top to bottom, skipping what is inside collapsed groups.
export const flatten = (rows, groups, collapsed = new Set()) => {
  const items = [];
  let sno = 0;
  const addRows = (list) => list.forEach((row) => items.push({ type: "row", row, sno: ++sno }));
  const walk = (list) =>
    list.forEach((group) => {
      items.push({ type: "group", group });
      if (collapsed.has(group.path)) {
        sno += group.rows.length;
        return;
      }
      if (group.children) walk(group.children);
      else addRows(group.rows);
    });
  if (groups) walk(groups);
  else addRows(rows);
  return items;
};

export const allGroupPaths = (groups) =>
  (groups || []).flatMap((g) => [g.path, ...allGroupPaths(g.children)]);

// Moves a key to the position of another one (used for columns and for group chips).
export const moveKey = (keys, key, targetKey) => {
  const from = keys.indexOf(key);
  const to = keys.indexOf(targetKey);
  if (from === -1 || to === -1 || from === to) return keys;
  const next = keys.filter((k) => k !== key);
  next.splice(to, 0, key);
  return next;
};
