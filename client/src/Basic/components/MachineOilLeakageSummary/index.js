import React, { useMemo, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, ClipboardList,
  Clock, Columns, Download, Droplet, PauseCircle, RotateCcw, Settings, Wrench, X,
} from "lucide-react";
import { useGetOilLeakageReportQuery } from "../../../redux/services/MachineOilLeakageService";
import { DropdownInputWithSearchNew } from "../../../Inputs";
import useOutsideClick from "../../../CustomHooks/handleOutsideClick";
import Loader from "../Loader";
import { STATUS_BY_VALUE } from "../MachineOilLeakage/statusOptions";
import {
  COLUMNS, COLUMN_BY_KEY, REPORT_TITLE, allGroupPaths, buildGroups, flatten, formatDate,
  formatNumber, moveKey, sortRows, statusLabel, totalsOf, withLeakRate,
} from "./reportData";
import { exportExcel } from "./exportExcel";

const SNO_WIDTH = 50;
const EXPAND_WIDTH = 32;
const DEFAULT_ORDER = COLUMNS.map((c) => c.key);
const DEFAULT_GROUPS = ["branch", "line"];
const NO_ROWS = [];

const toDateString = (date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const percentOf = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");

// Every day from one date to another, both "YYYY-MM-DD".
const datesBetween = (from, to) => {
  const dates = [];
  const end = new Date(`${to}T00:00:00Z`);
  for (const d = new Date(`${from}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
};

const toggled = (set, key) => {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
};

const StatusChip = ({ status }) => (
  <span
    className={`inline-block px-2 rounded-full border text-[11px] ${STATUS_BY_VALUE[status]?.chip ?? "bg-white border-gray-300 text-gray-500"}`}
  >
    {statusLabel(status)}
  </span>
);

// Opened machine row: its mark for each day of the period.
const DayMarks = ({ row, dates }) => {
  const byDate = new Map(row.entries.map((e) => [e.date, e]));
  return (
    <div className="flex flex-wrap gap-1 py-1.5">
      {dates.map((date) => {
        const entry = byDate.get(date);
        const status = STATUS_BY_VALUE[entry?.status];
        return (
          <div
            key={date}
            title={`${formatDate(date)}: ${statusLabel(entry?.status)}${entry?.by ? ` (${entry.by})` : ""}`}
            className="w-10 border border-gray-300 rounded overflow-hidden text-center bg-white"
          >
            <div className="text-[9px] leading-4 bg-gray-200 text-gray-600">{formatDate(date).slice(0, 5)}</div>
            <div className={`h-5 leading-5 text-[11px] ${status?.cell ?? "text-gray-300"}`}>{status?.mark ?? "-"}</div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Machine Oil Leakage Summary Report: compares branches, lines and machines over a period.
 * Drag a column header to the bar above the table to group by it, or onto another header to
 * reorder the columns. The cards both summarise and filter the list.
 */
export default function MachineOilLeakageSummary() {
  const today = toDateString(new Date());
  const [fromDate, setFromDate] = useState(`${today.slice(0, 8)}01`);
  const [toDate, setToDate] = useState(today);
  const [branchId, setBranchId] = useState("");
  const [lineId, setLineId] = useState("");
  const [search, setSearch] = useState("");
  const [card, setCard] = useState("");
  const [sort, setSort] = useState(null);
  const [groupBy, setGroupBy] = useState(DEFAULT_GROUPS);
  const [order, setOrder] = useState(DEFAULT_ORDER);
  const [hidden, setHidden] = useState(() => new Set());
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [opened, setOpened] = useState(() => new Set());
  const [showColumns, setShowColumns] = useState(false);
  const [dropTarget, setDropTarget] = useState("");
  const dragged = useRef("");
  const columnsRef = useOutsideClick(() => setShowColumns(false));

  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const validPeriod = Boolean(fromDate && toDate && fromDate <= toDate);
  const { currentData, isFetching, isError, refetch } = useGetOilLeakageReportQuery(
    { params: { companyId, fromDate, toDate } },
    { skip: !companyId || !validPeriod, refetchOnMountOrArgChange: true }
  );
  const report = validPeriod && currentData?.statusCode === 0 ? currentData.data : null;
  const message = !validPeriod
    ? "Select a From date that is not after the To date"
    : isError
      ? "Unable to load the report"
      : currentData?.statusCode === 1
        ? currentData.message
        : "No Data Found...!";

  const allRows = useMemo(() => (report?.rows || NO_ROWS).map(withLeakRate), [report]);
  const dates = useMemo(() => (report?.days ? datesBetween(report.fromDate, report.toDate) : []), [report]);

  // ---------- Filters ----------
  const optionsOf = (rows, key, label) =>
    [...new Map(rows.map((r) => [String(r[key] ?? "none"), label(r)]))]
      .map(([value, show]) => ({ value, show }))
      .sort((a, b) => a.show.localeCompare(b.show, undefined, { numeric: true }));
  const inBranch = (row) => !branchId || String(row.branchId ?? "none") === branchId;
  const inLine = (row) => !lineId || String(row.lineId ?? "none") === lineId;

  const branchOptions = [
    { value: "", show: "All Branches" },
    ...optionsOf(allRows, "branchId", COLUMN_BY_KEY.branch.value),
  ];
  const lineOptions = [
    { value: "", show: "All Lines" },
    ...optionsOf(allRows.filter(inBranch), "lineId", (r) =>
      `${COLUMN_BY_KEY.line.value(r)}${!branchId && r.branchName ? ` (${r.branchName})` : ""}`
    ),
  ];

  const query = search.trim().toLowerCase();
  // What the cards count; the chosen card then narrows the list further.
  const filteredRows = allRows.filter(
    (row) =>
      inBranch(row) &&
      inLine(row) &&
      (!query || COLUMNS.some((c) => !c.numeric && String(c.value(row)).toLowerCase().includes(query)))
  );
  const totals = totalsOf(filteredRows);
  const machinesWith = (key) => filteredRows.filter((row) => row[key] > 0).length;
  const shownRows = sortRows(card ? filteredRows.filter((row) => row[card] > 0) : filteredRows, sort);

  const cards = [
    { key: "", title: "Total Machines", icon: Settings, value: totals.machines, note: `(${machinesWith("checked")} Checked)`, color: "bg-indigo-600" },
    ...[
      { key: "leak", title: "Machines With Leak", icon: Droplet, color: "bg-red-600", unit: "Leak Days" },
      { key: "underRepair", title: "Under Repair", icon: Wrench, color: "bg-amber-500", unit: "Days" },
      { key: "notRunning", title: "Not Running", icon: PauseCircle, color: "bg-gray-500", unit: "Days" },
      { key: "pending", title: "Pending To Check", icon: Clock, color: "bg-sky-600", unit: "Checks" },
    ].map((c) => ({
      ...c,
      value: `${machinesWith(c.key)} / ${totals.machines}`,
      percent: percentOf(machinesWith(c.key), totals.machines),
      note: `(${totals[c.key]} ${c.unit})`,
    })),
  ];

  // ---------- Grouping and columns ----------
  const columns = order
    .map((key) => COLUMN_BY_KEY[key])
    .filter((c) => !hidden.has(c.key) && !groupBy.includes(c.key));
  const groups = buildGroups(shownRows, groupBy, sort);
  const items = flatten(shownRows, groups, collapsed);
  const groupPaths = allGroupPaths(groups);
  const allCollapsed = groupPaths.length > 0 && groupPaths.every((path) => collapsed.has(path));
  const tableWidth = SNO_WIDTH + EXPAND_WIDTH + columns.reduce((sum, c) => sum + c.width, 0);
  // A group's name covers the columns before the first count, whose totals line up below.
  const firstNumeric = columns.findIndex((c) => c.numeric);
  const labelSpan = firstNumeric === -1 ? columns.length : firstNumeric;

  const addGroup = (key) => {
    const column = COLUMN_BY_KEY[key];
    if (!column || groupBy.includes(key)) return;
    if (!column.groupable) {
      toast.info(`${column.header} cannot be used for grouping`);
      return;
    }
    setGroupBy((prev) => [...prev, key]);
  };
  const removeGroup = (key) => setGroupBy((prev) => prev.filter((k) => k !== key));

  const dragProps = (key) => ({
    draggable: true,
    onDragStart: (event) => {
      dragged.current = key;
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", key); // Firefox needs data to start a drag
      }
    },
    onDragEnd: () => {
      dragged.current = "";
      setDropTarget("");
    },
  });
  const dropProps = (target, onDropKey) => ({
    onDragOver: (event) => {
      if (!dragged.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (dropTarget !== target) setDropTarget(target);
    },
    onDragLeave: () => setDropTarget((prev) => (prev === target ? "" : prev)),
    onDrop: (event) => {
      if (!dragged.current) return;
      event.preventDefault();
      event.stopPropagation();
      onDropKey(dragged.current);
      dragged.current = "";
      setDropTarget("");
    },
  });

  // Ascending, descending, then back to the normal order.
  const toggleSort = (key) =>
    setSort((prev) => {
      if (prev?.key !== key) return { key, direction: "asc" };
      return prev.direction === "asc" ? { key, direction: "desc" } : null;
    });

  const resetReport = () => {
    setBranchId("");
    setLineId("");
    setSearch("");
    setCard("");
    setSort(null);
    setGroupBy(DEFAULT_GROUPS);
    setOrder(DEFAULT_ORDER);
    setHidden(new Set());
    setCollapsed(new Set());
    setOpened(new Set());
    if (companyId && validPeriod) refetch();
  };

  const downloadExcel = () => {
    const nameOf = (options, value) => options.find((o) => o.value === value)?.show ?? "";
    const subtitle = [
      `Period: ${formatDate(report.fromDate)} to ${formatDate(report.toDate)}`,
      `Branch: ${nameOf(branchOptions, branchId)}`,
      `Line: ${nameOf(lineOptions, lineId)}`,
      card && `Showing: ${cards.find((c) => c.key === card).title}`,
      query && `Search: ${search.trim()}`,
    ].filter(Boolean).join("   |   ");
    try {
      exportExcel(
        { rows: shownRows, groups, columns, groupBy, subtitle },
        `Machine Oil Leakage Summary ${report.fromDate} to ${report.toDate}.xlsx`
      );
    } catch (error) {
      console.error("Excel export failed:", error);
      toast.error("Unable to create the Excel file");
    }
  };

  const fieldLabel = "block mb-0.5 text-[11px] leading-3 font-semibold text-gray-700";
  const control = "h-7 touch:h-9 text-[12px] border border-gray-300 rounded bg-white text-gray-700";
  const cell = "border-r border-b border-gray-200 px-2";
  const head = "sticky top-0 z-10 bg-gray-200 border-r border-b border-gray-300 px-2 h-8 touch:h-10 text-[12px] font-semibold text-gray-800";

  return (
    <div className="h-full min-h-[520px] flex flex-col gap-1.5 px-1 py-1">
      {/* Title, filters and actions */}
      <div className="flex flex-wrap items-end gap-x-2 gap-y-1.5 bg-white rounded px-2 py-1.5">
        <div className="mr-auto pr-2">
          <h1 className="text-[15px] font-bold text-gray-800">{REPORT_TITLE}</h1>
          <p className="text-[11px] text-gray-500">Compare oil leakage by branch, line and machine</p>
        </div>
        <label className={fieldLabel}>
          From
          <input type="date" value={fromDate} max={toDate || today} onChange={(e) => setFromDate(e.target.value)} className={`${control} block mt-0.5 px-1 w-[118px] font-normal`} />
        </label>
        <label className={fieldLabel}>
          To
          <input type="date" value={toDate} min={fromDate} max={today} onChange={(e) => setToDate(e.target.value)} className={`${control} block mt-0.5 px-1 w-[118px] font-normal`} />
        </label>
        <div className="mb-0.5">
          <span className={fieldLabel}>Branch</span>
          <DropdownInputWithSearchNew
            options={branchOptions}
            value={branchId}
            setValue={(value) => {
              setBranchId(value);
              setLineId("");
            }}
            placeholder="Search branch"
            containerClassName=""
            width="w-[150px]"
            className="h-7 touch:h-9 block rounded"
          />
        </div>
        <div className="mb-0.5">
          <span className={fieldLabel}>Line</span>
          <DropdownInputWithSearchNew
            options={lineOptions}
            value={lineId}
            setValue={setLineId}
            placeholder="Search line"
            containerClassName=""
            width="w-[150px]"
            className="h-7 touch:h-9 block rounded"
          />
        </div>
        <label className={fieldLabel}>
          Search
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Machine, code, user..." className={`${control} block mt-0.5 px-2 w-[150px] font-normal`} />
        </label>
        <button
          type="button"
          onClick={downloadExcel}
          disabled={!report || shownRows.length === 0 || isFetching}
          className="h-7 touch:h-9 mb-0.5 px-3 flex items-center gap-1.5 text-[12px] border border-indigo-600 rounded text-indigo-600 bg-white hover:bg-indigo-600 hover:text-white disabled:opacity-50 disabled:pointer-events-none"
        >
          <Download size={14} /> Download Excel
        </button>
        <button type="button" onClick={resetReport} title="Refresh and reset the layout" className={`${control} mb-0.5 w-7 touch:w-9 flex items-center justify-center hover:bg-gray-100`}>
          <RotateCcw size={14} />
        </button>
      </div>

      {/* Cards: click one to list only those machines */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5">
        {cards.map(({ key, title, icon: Icon, value, percent, note, color }) => {
          const selected = card === key;
          return (
            <button
              key={title}
              type="button"
              aria-pressed={selected}
              onClick={() => setCard(selected ? "" : key)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left ${selected ? "bg-indigo-800 border-indigo-800 text-white" : "bg-white border-gray-300 text-gray-800 hover:border-indigo-400"}`}
            >
              <span className={`w-8 h-8 shrink-0 rounded-md flex items-center justify-center ${selected ? "bg-white text-indigo-800" : `${color} text-white`}`}>
                <Icon size={17} />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold truncate">{title}</span>
                <span className="block whitespace-nowrap">
                  <span className="text-[15px] font-bold">{value}</span>
                  {percent && <span className="ml-1.5 text-[11px] font-semibold">{percent}</span>}
                  <span className={`ml-1 text-[10px] ${selected ? "text-indigo-100" : "text-gray-500"}`}>{note}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* List heading, column picker */}
      <div className="flex items-center gap-2 px-1">
        <ClipboardList size={15} className="text-indigo-700" />
        <h2 className="text-[13px] font-bold text-gray-800">List of Machines</h2>
        <span className="text-[11px] text-gray-500">({shownRows.length} records)</span>
        <div className="ml-auto flex items-center gap-1.5">
          {groupPaths.length > 0 && (
            <button type="button" onClick={() => setCollapsed(new Set(allCollapsed ? [] : groupPaths))} className={`${control} px-2 hover:bg-gray-100`}>
              {allCollapsed ? "Expand All" : "Collapse All"}
            </button>
          )}
          <div ref={columnsRef} className="relative">
            <button type="button" onClick={() => setShowColumns((prev) => !prev)} className={`${control} px-2 flex items-center gap-1 hover:bg-gray-100`}>
              <Columns size={13} /> Columns
            </button>
            {showColumns && (
              <div className="absolute right-0 top-full mt-1 z-30 w-48 max-h-72 overflow-auto bg-white border border-gray-300 rounded shadow-lg py-1">
                {order.map((key) => (
                  <label key={key} className="flex items-center gap-2 px-3 py-1 touch:py-2 text-[12px] text-gray-700 hover:bg-gray-100 cursor-pointer">
                    <input type="checkbox" checked={!hidden.has(key)} onChange={() => setHidden((prev) => toggled(prev, key))} />
                    {COLUMN_BY_KEY[key].header}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Group bar: drop a column header here */}
      <div
        data-testid="group-bar"
        {...dropProps("bar", addGroup)}
        className={`flex flex-wrap items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg border border-dashed text-[12px] ${dropTarget === "bar" ? "border-indigo-600 bg-indigo-50" : "border-gray-400 bg-white"}`}
      >
        {groupBy.length === 0 && (
          <span className="text-gray-500">Drag a column header here to group (e.g. Branch, Line, Machine Name)</span>
        )}
        {groupBy.map((key, index) => (
          <React.Fragment key={key}>
            {index > 0 && <ChevronRight size={13} className="text-gray-400" />}
            <span
              {...dragProps(key)}
              {...dropProps(`chip:${key}`, (from) =>
                groupBy.includes(from) ? setGroupBy((prev) => moveKey(prev, from, key)) : addGroup(from)
              )}
              className={`flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full border cursor-move bg-indigo-50 text-indigo-800 ${dropTarget === `chip:${key}` ? "border-indigo-700" : "border-indigo-300"}`}
            >
              {COLUMN_BY_KEY[key].header}
              <button type="button" aria-label={`Remove ${COLUMN_BY_KEY[key].header} group`} onClick={() => removeGroup(key)} className="p-0.5 touch:p-1.5 rounded-full hover:bg-indigo-200">
                <X size={12} />
              </button>
            </span>
          </React.Fragment>
        ))}
        {/* The same without dragging, for touch screens and the keyboard */}
        <select aria-label="Add group" value="" onChange={(e) => addGroup(e.target.value)} className={`${control} ml-auto px-1`}>
          <option value="">+ Group by</option>
          {COLUMNS.filter((c) => c.groupable && !groupBy.includes(c.key)).map((c) => (
            <option key={c.key} value={c.key}>{c.header}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-[200px] overflow-auto custom-scrollbar bg-white border border-gray-300 rounded">
        <table className="table-fixed text-[12px]" style={{ borderCollapse: "separate", borderSpacing: 0, width: tableWidth, minWidth: "100%" }}>
          <colgroup>
            <col style={{ width: SNO_WIDTH }} />
            <col style={{ width: EXPAND_WIDTH }} />
            {columns.map((c) => <col key={c.key} style={{ width: c.width }} />)}
          </colgroup>
          <thead>
            <tr>
              <th className={head}>S.No</th>
              <th className={head} aria-label="Details" />
              {columns.map((c) => {
                const direction = sort?.key === c.key ? sort.direction : "";
                const SortIcon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <th
                    key={c.key}
                    {...dragProps(c.key)}
                    {...dropProps(`head:${c.key}`, (from) =>
                      groupBy.includes(from) ? removeGroup(from) : setOrder((prev) => moveKey(prev, from, c.key))
                    )}
                    onClick={() => toggleSort(c.key)}
                    aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}
                    title="Click to sort. Drag to the bar above to group, or onto another column to move."
                    className={`${head} cursor-pointer select-none hover:bg-gray-300 ${dropTarget === `head:${c.key}` ? "!bg-indigo-200" : ""}`}
                  >
                    <span className="flex items-center justify-center gap-1">
                      <span className="truncate">{c.header}</span>
                      <SortIcon size={11} className={`shrink-0 ${direction ? "text-indigo-700" : "text-gray-400"}`} />
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {isFetching ? (
              <tr><td colSpan={columns.length + 2} className="py-8"><Loader /></td></tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 2} className="py-6 text-center text-gray-600">
                  {!report && <AlertTriangle size={14} className="inline mr-1.5 text-amber-500" />}
                  {message}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                if (item.type === "group") {
                  const { group } = item;
                  const isCollapsed = collapsed.has(group.path);
                  const Arrow = isCollapsed ? ChevronRight : ChevronDown;
                  const toggle = () => setCollapsed((prev) => toggled(prev, group.path));
                  return (
                    <tr key={group.path} onClick={toggle} className={`h-8 touch:h-10 cursor-pointer font-semibold text-gray-800 ${group.depth === 0 ? "bg-indigo-100" : "bg-indigo-50"}`}>
                      <td colSpan={labelSpan + 2} className={`${cell} truncate`} style={{ paddingLeft: 8 + group.depth * 18 }} title={group.label}>
                        <button type="button" aria-expanded={!isCollapsed} className="inline-flex items-center gap-1">
                          <Arrow size={14} />
                          <span className="font-normal text-gray-600">{group.column.header}:</span>
                          {group.label}
                          <span className="font-normal text-gray-500">({group.rows.length})</span>
                        </button>
                      </td>
                      {columns.slice(labelSpan).map((c) => (
                        <td key={c.key} className={`${cell} text-center`}>{c.numeric ? formatNumber(c, group.totals) : ""}</td>
                      ))}
                    </tr>
                  );
                }

                const { row, sno } = item;
                const isOpen = opened.has(row.machineId);
                return (
                  <React.Fragment key={row.machineId}>
                    <tr className={`h-[29px] touch:h-10 hover:bg-gray-100 ${row.lastStatus === "LEAK" ? "bg-red-50" : "bg-white"}`}>
                      <td className={`${cell} text-center text-gray-500`}>{sno}</td>
                      <td className={`${cell} !px-0 text-center`}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={`Daily marks of ${row.name} ${row.code}`}
                          onClick={() => setOpened((prev) => toggled(prev, row.machineId))}
                          className="p-1 touch:p-2 align-middle text-gray-500 hover:text-indigo-700"
                        >
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      </td>
                      {columns.map((c) =>
                        c.numeric ? (
                          <td key={c.key} className={`${cell} text-center ${["leak", "leakRate"].includes(c.key) && row.leak > 0 ? "text-red-600 font-semibold" : "text-gray-800"}`}>
                            {formatNumber(c, row)}
                          </td>
                        ) : (
                          <td key={c.key} className={`${cell} truncate text-gray-900`} title={c.value(row)}>
                            {c.key === "lastStatus" ? <StatusChip status={row.lastStatus} /> : c.value(row) || "-"}
                          </td>
                        )
                      )}
                    </tr>
                    {isOpen && (
                      <tr className="bg-gray-50">
                        <td colSpan={columns.length + 2} className="border-b border-gray-200 px-3">
                          <DayMarks row={row} dates={dates} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
