import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { ChevronLeft, ChevronRight, Eraser } from "lucide-react";
import {
  useGetMonthlyOilLeakageQuery,
  useSaveMonthlyOilLeakageMutation,
} from "../../../redux/services/MachineOilLeakageService";
import Loader from "../Loader";
import { confirmAction, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

// Status codes are stored as-is; keep in step with STATUSES in machineOilLeakage.service.js.
// mark/cell: what a day cell shows, like the marks on the paper Oil Maintenance Report.
const STATUS_OPTIONS = [
  { value: "NO_LEAK", label: "No Leak", mark: "✓", cell: "text-green-700 font-bold text-[14px]", chip: "bg-green-50 border-green-300 text-green-800", brush: "bg-green-600 border-green-600 text-white" },
  { value: "LEAK", label: "Leak", mark: "L", cell: "bg-red-500 text-white font-bold", chip: "bg-red-50 border-red-300 text-red-800", brush: "bg-red-600 border-red-600 text-white" },
  { value: "UNDER_REPAIR", label: "Under Repair", mark: "R", cell: "bg-amber-400 text-white font-bold", chip: "bg-amber-50 border-amber-300 text-amber-800", brush: "bg-amber-500 border-amber-500 text-white" },
  { value: "NOT_RUNNING", label: "Not Running", mark: "NR", cell: "bg-gray-300 text-gray-700 text-[10px] font-semibold", chip: "bg-gray-50 border-gray-300 text-gray-700", brush: "bg-gray-500 border-gray-500 text-white" },
];
const STATUS_BY_VALUE = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.value, s]));
const ERASER = "";

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

// Grid geometry; the first three columns stay put while the days scroll sideways.
const COL_SNO = 40;
const COL_NAME = 130;
const COL_CODE = 80;
const COL_DAY = 32;
const COL_TOTAL = 48;

// "YYYY-MM-DD" in the browser's own timezone (toISOString alone would give the UTC day).
const toDateString = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const shiftMonth = (monthString, months) => {
  const [y, m] = monthString.split("-").map(Number);
  return toDateString(new Date(y, m - 1 + months, 1)).slice(0, 7);
};

const formatMonth = (monthString) => {
  const [y, m] = monthString.split("-").map(Number);
  return new Date(y, m - 1, 1)
    .toLocaleDateString("en-GB", { month: "short", year: "numeric" })
    .toUpperCase();
};

const cellKey = (machineId, day) => `${machineId}-${day}`;

export default function MachineOilLeakage() {
  const todayString = toDateString(new Date());
  const currentMonth = todayString.slice(0, 7);
  const todayDay = Number(todayString.slice(8, 10));

  const [month, setMonth] = useState(currentMonth);
  // Unsaved edits for the shown month: { "machineId-day": status } ("" = cleared back to not checked).
  const [changes, setChanges] = useState({});
  const [brush, setBrush] = useState("NO_LEAK");
  // While the mouse is held down, the value being painted across cells (null = not painting).
  const [dragValue, setDragValue] = useState(null);
  const [searchValue, setSearchValue] = useState("");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );
  const userId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userId"
  );

  const { data: monthlyData, isLoading, isFetching } = useGetMonthlyOilLeakageQuery(
    { params: { companyId, month } },
    { skip: !companyId || !month, refetchOnMountOrArgChange: true }
  );
  const [saveMonthly, { isLoading: isSaving }] = useSaveMonthlyOilLeakageMutation();

  useEffect(() => {
    if (monthlyData?.statusCode === 1) toast.error(monthlyData?.message);
  }, [monthlyData]);

  useEffect(() => {
    const stopPainting = () => setDragValue(null);
    window.addEventListener("mouseup", stopPainting);
    return () => window.removeEventListener("mouseup", stopPainting);
  }, []);

  const isLoaded = monthlyData?.statusCode === 0 && monthlyData?.data?.month === month;
  const rows = isLoaded ? monthlyData.data.rows || [] : [];
  const daysInMonth = isLoaded ? monthlyData.data.daysInMonth : 0;

  const days = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const weekday = new Date(y, m - 1, day).getDay();
      return {
        day,
        weekdayLetter: WEEKDAY_LETTERS[weekday],
        isSunday: weekday === 0,
        isFuture: month > currentMonth || (month === currentMonth && day > todayDay),
        isToday: month === currentMonth && day === todayDay,
      };
    });
  }, [month, daysInMonth, currentMonth, todayDay]);

  const savedStatus = (row, day) => row.days?.[day]?.status ?? "";
  const currentStatus = (row, day) => {
    const key = cellKey(row.machineId, day);
    return key in changes ? changes[key] : savedStatus(row, day);
  };

  const unsavedItems = useMemo(
    () =>
      Object.entries(changes).map(([key, status]) => {
        const [machineId, day] = key.split("-").map(Number);
        return { machineId, day, status };
      }),
    [changes]
  );
  const unsavedCount = unsavedItems.length;

  const counts = useMemo(() => {
    const result = { pending: 0 };
    STATUS_OPTIONS.forEach((s) => (result[s.value] = 0));
    rows.forEach((row) =>
      days.forEach(({ day, isFuture }) => {
        if (isFuture) return;
        const key = cellKey(row.machineId, day);
        const status = key in changes ? changes[key] : row.days?.[day]?.status ?? "";
        if (status) result[status] += 1;
        else result.pending += 1;
      })
    );
    return result;
  }, [rows, days, changes]);

  const visibleRows = rows.filter((row) => {
    const search = searchValue.trim().toLowerCase();
    return (
      !search ||
      row.name.toLowerCase().includes(search) ||
      row.code.toLowerCase().includes(search)
    );
  });

  // Applies a set of { row, day, value } edits, dropping any that match what is already saved.
  const applyEdits = (edits) => {
    setChanges((prev) => {
      const updated = { ...prev };
      edits.forEach(({ row, day, value }) => {
        const key = cellKey(row.machineId, day);
        if (value === savedStatus(row, day)) delete updated[key];
        else updated[key] = value;
      });
      return updated;
    });
  };

  // Clicking a cell paints the chosen status; clicking a cell that already has it clears it.
  // Holding the mouse and dragging paints the same value across cells.
  const startPaint = (row, day, event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const value = currentStatus(row, day) === brush ? ERASER : brush;
    setDragValue(value);
    applyEdits([{ row, day, value }]);
  };

  const continuePaint = (row, day) => {
    if (dragValue === null) return;
    applyEdits([{ row, day, value: dragValue }]);
  };

  const clearCell = (row, day, event) => {
    event.preventDefault();
    applyEdits([{ row, day, value: ERASER }]);
  };

  // Day header click: every not-yet-checked machine shown gets the chosen status for that day.
  const fillDay = (day) => {
    if (brush === ERASER) {
      toast.info("Pick a status first, then click the day to fill it");
      return;
    }
    const edits = visibleRows
      .filter((row) => !currentStatus(row, day))
      .map((row) => ({ row, day, value: brush }));
    if (edits.length === 0) {
      toast.info(`All machines are already checked for day ${day}`);
      return;
    }
    applyEdits(edits);
  };

  const changeMonth = async (newMonth) => {
    if (!newMonth || newMonth === month) return;
    if (newMonth > currentMonth) {
      toast.error("Future months cannot be entered");
      return;
    }
    if (
      unsavedCount > 0 &&
      !await confirmAction({ type: "warning", message: `${unsavedCount} unsaved change(s) will be lost. Continue?`, confirmText: "Yes, Continue" })
    ) {
      return;
    }
    setChanges({});
    setMonth(newMonth);
  };

  const saveData = async () => {
    if (unsavedCount === 0) {
      toast.info("No changes to save");
      return;
    }
    if (!await confirmSave(false)) return;

    try {
      // Only changed cells are sent, so another user's entries for the same month are not overwritten.
      const result = await saveMonthly({
        companyId,
        month,
        userId,
        items: unsavedItems,
      }).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return;
      }
      setChanges({});
      toast.success("Saved Successfully");
    } catch (error) {
      console.error("Save error:", error);
      toast.error("Operation failed");
    }
  };

  const discardChanges = async () => {
    if (unsavedCount === 0) return;
    if (!await confirmAction({ type: "warning", message: "Discard all unsaved changes?", confirmText: "Yes, Discard" })) return;
    setChanges({});
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (!isSaving) saveData();
    }
  };

  const cellTitle = (row, day, status) => {
    const label = STATUS_BY_VALUE[status]?.label ?? "Not checked";
    const saved = row.days?.[day];
    const savedBy =
      saved?.updatedBy && status === saved.status
        ? ` (saved by ${saved.updatedBy} on ${new Date(saved.updatedAt).toLocaleString()})`
        : "";
    return `${row.name} ${row.code} · Day ${day}: ${label}${savedBy}`;
  };

  const navBtn =
    "w-7 h-7 flex items-center justify-center rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed";
  const gridLine = "border-r border-b border-sky-300";
  const headCell = `${gridLine} bg-sky-50 text-sky-900 font-semibold text-[11px] text-center`;
  const stickyLeft = (left) => ({ position: "sticky", left, zIndex: 2 });

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {/* Header: title, month picker, actions */}
      <div className="w-full flex flex-wrap gap-2 justify-between my-2 bg-white mx-1 p-2 items-center">
        <div>
          <h1 className="text-[17px] font-bold text-gray-800">Oil Maintenance Report</h1>
          <p className="text-[12px] text-gray-500">Machine oil leakage check, month {formatMonth(month)}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-sky-900 mr-1">MONTH :</span>
          <button className={navBtn} title="Previous month" onClick={() => changeMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={16} />
          </button>
          <input
            type="month"
            value={month}
            max={currentMonth}
            onChange={(e) => changeMonth(e.target.value)}
            className="px-2 py-1 text-[13px] border border-gray-300 rounded focus:outline-none focus:border-blue-500"
          />
          <button
            className={navBtn}
            title="Next month"
            disabled={month >= currentMonth}
            onClick={() => changeMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={16} />
          </button>
          <button
            onClick={() => changeMonth(currentMonth)}
            disabled={month === currentMonth}
            className="ml-1 text-[13px] px-3 py-1 border border-gray-400 text-gray-700 rounded bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            This Month
          </button>
        </div>

        <div className="flex items-center gap-2">
          {unsavedCount > 0 && (
            <button
              onClick={discardChanges}
              className="text-[13px] px-3 py-1 border border-gray-400 text-gray-700 rounded bg-white hover:bg-gray-100"
            >
              Discard
            </button>
          )}
          <button
            onClick={saveData}
            disabled={isSaving || unsavedCount === 0}
            className="text-[13px] px-4 py-1 border border-indigo-600 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? "Saving..." : `Save${unsavedCount > 0 ? ` (${unsavedCount})` : ""}`}
          </button>
        </div>
      </div>

      {/* Status picker (also the legend) and month summary */}
      <div className="flex flex-wrap items-center gap-2 mx-1 mb-2">
        <span className="text-[12px] text-gray-600">Mark with:</span>
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setBrush(option.value)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] ${
              brush === option.value ? option.brush : option.chip
            }`}
          >
            <span className="font-bold w-4 text-center">{option.mark}</span>
            {option.label}
            <span className="font-bold">({counts[option.value]})</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setBrush(ERASER)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] ${
            brush === ERASER ? "bg-gray-700 border-gray-700 text-white" : "bg-white border-gray-300 text-gray-700"
          }`}
        >
          <Eraser size={13} />
          Clear
        </button>
        <div className="px-2.5 py-1 rounded border text-[12px] bg-white border-gray-300 text-gray-700">
          Not Checked: <span className="font-bold">{counts.pending}</span>
        </div>
        {unsavedCount > 0 && (
          <div className="px-2.5 py-1 rounded border text-[12px] bg-yellow-50 border-yellow-400 text-yellow-800">
            {unsavedCount} unsaved change(s)
          </div>
        )}
        <span className="text-[11px] text-gray-500">
          Click or drag across cells to mark · click a marked cell again or right-click to clear · click a day number to fill that day
        </span>
      </div>

      {/* Monthly grid: machines down, days 1-31 across */}
      <div className="flex flex-col bg-white h-[calc(100vh-220px)] min-h-[320px] mx-1 border border-sky-300">
        {isLoading || isFetching ? (
          <div className="py-10 flex justify-center">
            <Loader />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-gray-500 text-[13px]">
            No machines found. Add machines in Machine Master.
          </div>
        ) : (
          <div className="flex-1 overflow-auto custom-scrollbar select-none">
            <table
              className="table-fixed text-[12px]"
              style={{ borderCollapse: "separate", borderSpacing: 0 }}
            >
              <colgroup>
                <col style={{ width: COL_SNO }} />
                <col style={{ width: COL_NAME }} />
                <col style={{ width: COL_CODE }} />
                {days.map(({ day }) => (
                  <col key={day} style={{ width: COL_DAY }} />
                ))}
                <col style={{ width: COL_TOTAL }} />
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className={`${headCell} px-1 py-1`} style={{ ...stickyLeft(0), zIndex: 3 }}>
                    S.No
                  </th>
                  <th className={`${headCell} px-1 py-1`} style={{ ...stickyLeft(COL_SNO), zIndex: 3 }}>
                    <div>M/C Name</div>
                    <input
                      value={searchValue}
                      onChange={(e) => setSearchValue(e.target.value)}
                      placeholder="Search"
                      className="mt-1 w-full px-1 py-0.5 text-[11px] font-normal border border-gray-300 rounded bg-white text-gray-700 focus:outline-none focus:border-blue-500"
                    />
                  </th>
                  <th className={`${headCell} px-1 py-1`} style={{ ...stickyLeft(COL_SNO + COL_NAME), zIndex: 3 }}>
                    Machine
                  </th>
                  {days.map(({ day, weekdayLetter, isSunday, isFuture, isToday }) => (
                    <th
                      key={day}
                      onClick={() => !isFuture && fillDay(day)}
                      title={isFuture ? undefined : `Mark all unchecked machines for day ${day}`}
                      className={`${headCell} py-1 ${
                        isFuture ? "text-gray-400 cursor-not-allowed" : "cursor-pointer hover:bg-sky-200"
                      } ${isSunday ? "bg-rose-50" : ""} ${isToday ? "bg-sky-200" : ""}`}
                    >
                      <div className="text-[12px]">{day}</div>
                      <div className={`text-[9px] font-normal ${isSunday ? "text-rose-600" : "text-gray-500"}`}>
                        {weekdayLetter}
                      </div>
                    </th>
                  ))}
                  <th className={`${headCell} py-1`} title="Leak entries this month">
                    Leaks
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={days.length + 4} className="py-10 text-center text-gray-500">
                      No machines match the search.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row, index) => {
                    let leakCount = 0;
                    const dayCells = days.map(({ day, isSunday, isFuture }) => {
                      const status = currentStatus(row, day);
                      const option = STATUS_BY_VALUE[status];
                      const isChanged = cellKey(row.machineId, day) in changes;
                      if (status === "LEAK") leakCount += 1;

                      if (isFuture) {
                        return <td key={day} className={`${gridLine} bg-gray-100`} />;
                      }
                      return (
                        <td
                          key={day}
                          onMouseDown={(e) => startPaint(row, day, e)}
                          onMouseEnter={() => continuePaint(row, day)}
                          onContextMenu={(e) => clearCell(row, day, e)}
                          title={cellTitle(row, day, status)}
                          className={`${gridLine} h-7 p-0 text-center cursor-pointer ${
                            option ? option.cell : isSunday ? "bg-rose-50/60" : ""
                          } ${isChanged ? "ring-2 ring-inset ring-yellow-400" : ""} ${
                            option ? "" : "hover:bg-sky-100"
                          }`}
                        >
                          {option?.mark}
                        </td>
                      );
                    });

                    return (
                      <tr key={row.machineId} className="group">
                        <td
                          className={`${gridLine} px-1 text-center text-gray-600 bg-white group-hover:bg-sky-50`}
                          style={stickyLeft(0)}
                        >
                          {index + 1}
                        </td>
                        <td
                          className={`${gridLine} px-1.5 text-gray-800 truncate bg-white group-hover:bg-sky-50`}
                          style={stickyLeft(COL_SNO)}
                          title={row.name}
                        >
                          {row.name}
                          {!row.machineActive && (
                            <span className="ml-1 text-[10px] text-red-500">(Inactive)</span>
                          )}
                        </td>
                        <td
                          className={`${gridLine} px-1.5 text-gray-700 font-mono truncate bg-white group-hover:bg-sky-50`}
                          style={stickyLeft(COL_SNO + COL_NAME)}
                          title={row.code}
                        >
                          {row.code}
                        </td>
                        {dayCells}
                        <td
                          className={`${gridLine} text-center font-semibold ${
                            leakCount > 0 ? "text-red-600" : "text-gray-400"
                          }`}
                        >
                          {leakCount}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
