import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { ChevronLeft, ChevronRight, Eraser, Plus, RotateCcw } from "lucide-react";
import {
  useGetMonthlyOilLeakageQuery,
  useSaveMonthlyOilLeakageMutation,
} from "../../../redux/services/MachineOilLeakageService";
import { useGetLineMasterQuery } from "../../../redux/services/LineMasterService";
import { useGetBranchByIdQuery } from "../../../redux/services/BranchMasterService";
import Loader from "../Loader";
import { confirmAction, confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import SearchableTableCellSelect from "../../../ReusableComponents/SearchableTableCellSelect";
import { MachineMaster } from "..";
import LineMaster from "../LineMaster";
import { DropdownInputWithSearchNew } from "../../../Inputs";
import { STATUS_BY_VALUE, STATUS_OPTIONS } from "./statusOptions";

const ERASER = "";

// Today and this many days before it can be edited; older days are view only.
// Keep in step with EDITABLE_PAST_DAYS in machineOilLeakage.service.js.
const EDITABLE_PAST_DAYS = 2;

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

// Blank machine rows the sheet starts with, like the printed form; more can be added.
const DEFAULT_ROWS = 15;
const emptySlots = () => Array(DEFAULT_ROWS).fill("");

// Grid geometry; the first three columns stay put while the days scroll sideways.
// Touch screens (tablets) get cells just big enough for a finger, and narrow screens
// slimmer fixed columns, so as many days as possible fit on screen.
const getGeometry = ({ isTouch, isNarrow, isSmall }) => ({
  sno: isNarrow ? 30 : 36,
  name: isSmall ? 104 : isNarrow ? 118 : isTouch ? 140 : 170,
  code: isSmall ? 60 : isNarrow ? 72 : 96,
  day: isTouch ? 36 : 30,
  total: isTouch ? 42 : 44,
  rowHeight: isTouch ? "h-9" : "h-7",
});

// Columns the user can drag wider or narrower: [min, max] in px. The chosen widths are kept
// in this browser, so the sheet opens the same way next time.
const RESIZABLE_COLUMNS = { name: [80, 480], code: [40, 240] };
const COLUMN_WIDTHS_KEY = "machineOilLeakage.columnWidths";
// Line picked on the sheet, kept in this browser.
const LINE_KEY = "machineOilLeakage.lineId";
const loadLineId = () => {
  try {
    return localStorage.getItem(LINE_KEY) || "";
  } catch {
    return "";
  }
};

const loadColumnWidths = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMN_WIDTHS_KEY)) || {};
    return Object.fromEntries(
      Object.entries(saved).filter(
        ([key, width]) => RESIZABLE_COLUMNS[key] && Number.isFinite(width)
      )
    );
  } catch {
    return {};
  }
};

// Drag handle on the right edge of a header cell. Works with mouse, pen and touch;
// double-click puts the column back to its default width.
const ColumnResizer = ({ width, limits: [min, max], onResize, onReset }) => {
  const startResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    const startX = event.clientX;
    handle.setPointerCapture?.(event.pointerId);

    const move = (e) =>
      onResize(Math.min(max, Math.max(min, Math.round(width + e.clientX - startX))));
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  return (
    <span
      role="separator"
      aria-orientation="vertical"
      title="Drag to resize, double-click to reset"
      onPointerDown={startResize}
      onDoubleClick={onReset}
      className="absolute top-0 right-0 h-full w-2 cursor-col-resize touch-none hover:bg-sky-300/70 active:bg-sky-400/80"
    />
  );
};

// Tracks a CSS media query, e.g. "(pointer: coarse)" for touch screens.
const useMediaQuery = (query) => {
  const get = () => typeof window !== "undefined" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
};

// Height left between the element's top and the bottom of the window, kept up to date when
// the window resizes or the header above wraps onto more lines (tablet portrait).
const useFillHeight = (ref, bottomGap = 8) => {
  const [height, setHeight] = useState(null);
  useLayoutEffect(() => {
    const update = () => {
      if (!ref.current) return;
      const top = ref.current.getBoundingClientRect().top;
      setHeight(Math.max(300, window.innerHeight - top - bottomGap));
    };
    update();
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    if (ref.current?.parentElement) observer.observe(ref.current.parentElement);
    return () => {
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [ref, bottomGap]);
  return height;
};

// "YYYY-MM-DD" in the browser's own timezone (toISOString alone would give the UTC day).
const toDateString = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const shiftMonth = (monthString, months) => {
  const [y, m] = monthString.split("-").map(Number);
  return toDateString(new Date(y, m - 1 + months, 1)).slice(0, 7);
};

const cellKey = (machineId, day) => `${machineId}-${day}`;

const daysInMonthOf = (monthString) => {
  const [y, m] = monthString.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};

export default function MachineOilLeakage() {
  const todayString = toDateString(new Date());
  const currentMonth = todayString.slice(0, 7);
  const todayDay = Number(todayString.slice(8, 10));
  const firstEditableDate = toDateString(
    new Date(new Date().setDate(new Date().getDate() - EDITABLE_PAST_DAYS))
  );

  const [month, setMonth] = useState(currentMonth);
  const [changes, setChanges] = useState({});
  const [brush, setBrush] = useState("NO_LEAK");
  const [dragValue, setDragValue] = useState(null);
  const [slots, setSlots] = useState(emptySlots);

  const isTouch = useMediaQuery("(pointer: coarse)");
  const isNarrow = useMediaQuery("(max-width: 1023px)");
  const isSmall = useMediaQuery("(max-width: 639px)");

  const [columnWidths, setColumnWidths] = useState(loadColumnWidths);
  const geo = { ...getGeometry({ isTouch, isNarrow, isSmall }), ...columnWidths };
  const resizeColumn = (key, width) => setColumnWidths((prev) => ({ ...prev, [key]: width }));
  const resetColumn = (key) =>
    setColumnWidths(({ [key]: _removed, ...rest }) => rest);

  useEffect(() => {
    try {
      localStorage.setItem(COLUMN_WIDTHS_KEY, JSON.stringify(columnWidths));
    } catch {
    }
  }, [columnWidths]);
  const gridRef = useRef(null);
  const gridHeight = useFillHeight(gridRef);
  const lastPointerType = useRef("mouse");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );
  const userId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userId"
  );

  // Line whose machines the sheet shows ("" only until the lines have loaded, or if there are none).
  const [lineId, setLineId] = useState(loadLineId);
  // Lines are stored against the branch id (see Line Master).
  const lineCompanyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "currentBranchId"
  );
  const { data: branchData } = useGetBranchByIdQuery(lineCompanyId, { skip: !lineCompanyId });
  const branchName = branchData?.data?.branchName;
  const {
    data: lineData,
    isSuccess: linesLoaded,
    isFetching: linesFetching,
  } = useGetLineMasterQuery({
    params: { companyId: lineCompanyId },
    searchParams: "",
  });
  // Active lines (plus the chosen one even if it was made inactive).
  const lineOptions = useMemo(
    () =>
      (lineData?.data || [])
        .filter((line) => line.active || String(line.id) === String(lineId))
        .map((line) => ({
          value: String(line.id),
          show: `${line.lineName || line.lineNo}${line.active ? "" : " - Inactive"}`,
        })),
    [lineData, lineId]
  );

  // No line picked yet, or a remembered line that no longer exists: use the first line.
  // Waits for a refetch in progress, so a line just added here is not mistaken for a missing one.
  useEffect(() => {
    if (!linesLoaded || linesFetching) return;
    if (!lineOptions.some((option) => option.value === String(lineId))) {
      setLineId(lineOptions[0]?.value ?? "");
    }
  }, [linesLoaded, linesFetching, lineOptions, lineId]);

  useEffect(() => {
    try {
      localStorage.setItem(LINE_KEY, lineId);
    } catch {
      // Storage blocked; the line still applies for this visit.
    }
  }, [lineId]);

  const { data: monthlyData, isLoading, isFetching } = useGetMonthlyOilLeakageQuery(
    { params: { companyId, month, lineId } },
    { skip: !companyId || !month || !lineId, refetchOnMountOrArgChange: true }
  );
  const [saveMonthly, { isLoading: isSaving }] = useSaveMonthlyOilLeakageMutation();

  useEffect(() => {
    if (monthlyData?.statusCode === 1) toast.error(monthlyData?.message);
  }, [monthlyData]);

  useEffect(() => {
    const stopPainting = () => setDragValue(null);
    window.addEventListener("pointerup", stopPainting);
    window.addEventListener("pointercancel", stopPainting);
    return () => {
      window.removeEventListener("pointerup", stopPainting);
      window.removeEventListener("pointercancel", stopPainting);
    };
  }, []);

  const isLoaded =
    monthlyData?.statusCode === 0 &&
    monthlyData?.data?.month === month &&
    String(monthlyData?.data?.lineId ?? "") === String(lineId || "");
  // Every machine that can be picked, each with its saved marks for the month.
  const machines = useMemo(
    () => (isLoaded ? monthlyData.data.rows || [] : []),
    [isLoaded, monthlyData]
  );
  const machineById = useMemo(
    () => new Map(machines.map((m) => [m.machineId, m])),
    [machines]
  );
  const daysInMonth = daysInMonthOf(month);
  // The table is exactly as wide as its columns. Without this the browser squeezes the
  // columns to fit a narrow screen and the fixed left columns slide over the days.
  const tableWidth = geo.sno + geo.name + geo.code + daysInMonth * geo.day + geo.total;

  // Machines that already have marks this month take a row of their own (blank rows first,
  // then new rows); rows the user has picked stay where they are.
  useEffect(() => {
    if (!isLoaded) return;
    const withEntries = machines
      .filter((m) => Object.keys(m.days || {}).length > 0)
      .map((m) => m.machineId);
    setSlots((prev) => {
      const next = prev.filter((id) => id === "" || machineById.has(id));
      withEntries.forEach((id) => {
        if (next.includes(id)) return;
        const blank = next.indexOf("");
        if (blank === -1) next.push(id);
        else next[blank] = id;
      });
      while (next.length < DEFAULT_ROWS) next.push("");
      return next;
    });
  }, [isLoaded, machines, machineById]);

  // The sheet rows that have a machine picked.
  const rows = slots.map((id) => machineById.get(id)).filter(Boolean);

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
        isLocked: `${month}-${String(day).padStart(2, "0")}` < firstEditableDate,
      };
    });
  }, [month, daysInMonth, currentMonth, todayDay, firstEditableDate]);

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

  // Clicking or tapping a cell paints the chosen status; doing it on a cell that already has
  // it clears it. With a mouse, holding the button and dragging paints across cells. On a
  // touch screen a swipe scrolls the grid instead, so touch marks on tap (click) only.
  const toggleValue = (row, day) => (currentStatus(row, day) === brush ? ERASER : brush);

  const handleCellPointerDown = (row, day, event) => {
    lastPointerType.current = event.pointerType;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    event.preventDefault();
    const value = toggleValue(row, day);
    setDragValue(value);
    applyEdits([{ row, day, value }]);
  };

  const handleCellPointerEnter = (row, day, event) => {
    if (dragValue === null || event.pointerType !== "mouse") return;
    applyEdits([{ row, day, value: dragValue }]);
  };

  const handleCellClick = (row, day) => {
    if (lastPointerType.current === "mouse") return; // already handled on pointer down
    applyEdits([{ row, day, value: toggleValue(row, day) }]);
  };

  // Right-click (or long-press on a tablet that supports it) clears a cell.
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
    const edits = rows
      .filter((row) => !currentStatus(row, day))
      .map((row) => ({ row, day, value: brush }));
    if (edits.length === 0) {
      toast.info(
        rows.length === 0
          ? "Select machines in the rows first"
          : `All machines are already checked for day ${day}`
      );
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
    setSlots(emptySlots());
    setMonth(newMonth);
  };

  const changeLine = async (newLineId) => {
    if (!newLineId || String(newLineId) === String(lineId)) return;
    if (
      unsavedCount > 0 &&
      !await confirmAction({ type: "warning", message: `${unsavedCount} unsaved change(s) will be lost. Continue?`, confirmText: "Yes, Continue" })
    ) {
      return;
    }
    setChanges({});
    setSlots(emptySlots());
    setLineId(String(newLineId));
  };

  const hasSavedEntries = (row) => Object.keys(row?.days || {}).length > 0;
  const unsavedKeysOf = (machineId) =>
    Object.keys(changes).filter((key) => key.startsWith(`${machineId}-`));

  // Picking a machine for a sheet row. A row whose machine already has saved marks this
  // month is locked, so saved marks never disappear from the sheet.
  const changeSlotMachine = (index, value) => {
    const previous = slots[index];
    const next = value === "" || value === null || value === undefined ? "" : Number(value);
    if (previous === next) return;
    if (previous !== "") {
      const dropped = unsavedKeysOf(previous);
      if (
        dropped.length > 0 &&
        !window.confirm(`${dropped.length} unsaved mark(s) for this row will be lost. Continue?`)
      ) {
        return;
      }
      if (dropped.length > 0) {
        setChanges((prev) => {
          const updated = { ...prev };
          dropped.forEach((key) => delete updated[key]);
          return updated;
        });
      }
    }
    setSlots((prev) => prev.map((id, i) => (i === index ? next : id)));
  };

  const addRow = () => setSlots((prev) => [...prev, ""]);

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
        lineId: lineId || undefined,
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

  const lockedNote = `Only today and the past ${EDITABLE_PAST_DAYS} days can be edited`;

  const cellTitle = (row, day, status) => {
    const label = STATUS_BY_VALUE[status]?.label ?? "Pending to check";
    const saved = row.days?.[day];
    const savedBy =
      saved?.updatedBy && status === saved.status
        ? ` (saved by ${saved.updatedBy} on ${new Date(saved.updatedAt).toLocaleString()})`
        : "";
    return `${row.name} ${row.code} · Day ${day}: ${label}${savedBy}`;
  };

  // Controls stay finger-sized on touch screens but compact everywhere.
  const ctl = isTouch ? "h-9 text-[12px]" : "h-7 text-[12px]";
  const navBtn = `${isTouch ? "w-9 h-9" : "w-7 h-7"} flex items-center justify-center rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed`;
  const fieldLabel = "block mb-0.5 text-[11px] leading-3 font-semibold text-gray-700";
  const gridLine = "border-r border-b border-sky-300";
  const headCell = `${gridLine} bg-sky-50 text-sky-900 font-semibold text-[11px] text-center`;
  const stickyLeft = (left) => ({ position: "sticky", left, zIndex: 2 });
  const hover = (cls) => (isTouch ? "" : cls); // hover styles stick after a tap on tablets
  const iconSize = isTouch ? 18 : 16;

  return (
    <div onKeyDown={handleKeyDown} className="px-1">
      {/* One toolbar: title, month, branch, line, marks, save. Always a single line on a PC or tablet in
          landscape (a long title or branch name is cut short); smaller screens wrap.
          Controls line up at the bottom, as Branch and Line have a label above. */}
      <div className="w-full flex flex-wrap lg:flex-nowrap items-end gap-x-2 gap-y-1.5 my-1.5 bg-white px-2 py-1.5 rounded">
        <div className="min-w-0 pb-1">
          <h1 className="text-[14px] font-bold text-gray-800 truncate">
            {isSmall ? "Oil Maintenance" : "Oil Maintenance Report"}
          </h1>
        </div>

        {/* Month */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button className={navBtn} title="Previous month" onClick={() => changeMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={iconSize} />
          </button>
          <input
            type="month"
            value={month}
            max={currentMonth}
            onChange={(e) => changeMonth(e.target.value)}
            className={`${ctl} w-[136px] px-1 border border-gray-300 rounded focus:outline-none focus:border-blue-500`}
          />
          <button
            className={navBtn}
            title="Next month"
            disabled={month >= currentMonth}
            onClick={() => changeMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={iconSize} />
          </button>
        </div>

        {/* Branch the user is logged in to; view only. */}
        <div className={`${isSmall ? "w-[140px]" : "w-[150px]"} min-w-[80px]`}>
          <label htmlFor="oil-branch" className={fieldLabel}>Branch</label>
          <input
            id="oil-branch"
            type="text"
            value={branchName ?? ""}
            title={branchName}
            readOnly
            className={`${ctl} block w-full px-2 border border-gray-300 rounded bg-gray-100 text-gray-700 truncate cursor-default focus:outline-none`}
          />
        </div>

        {/* Line: the sheet shows only that line's machines. Search, or add a new line. */}
        <div className="shrink-0">
          <span className={fieldLabel}>Line</span>
          <DropdownInputWithSearchNew
            options={lineOptions}
            value={lineId}
            setValue={(nextLineId) => changeLine(String(nextLineId ?? ""))}
            placeholder="Search line"
            containerClassName=""
            width={isSmall ? "w-[140px]" : "w-[160px]"}
            className={`${ctl} block rounded`}
            childComponent={LineMaster}
            addNewLabel="+ Add New Line"
          />
        </div>

        {/* Marks: a segmented picker that is also the legend; the badge is this month's count. */}
        <div className="flex items-center shrink-0 rounded border border-gray-300 overflow-hidden">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setBrush(option.value)}
              title={option.label}
              className={`${ctl} flex items-center gap-1 px-1.5 border-r border-gray-300 ${brush === option.value ? option.brush : `bg-white text-gray-700 ${hover("hover:bg-gray-50")}`
                }`}
            >
              <span className="font-bold text-[12px] min-w-[12px] text-center">{option.mark}</span>
              {!isSmall && <span className="whitespace-nowrap text-[11px] lg:hidden xl:inline">{option.label}</span>}
              <span
                className={`text-[10px] leading-4 px-1 rounded-full ${brush === option.value ? "bg-white/25" : "bg-gray-100 text-gray-600"
                  }`}
              >
                {counts[option.value]}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setBrush(ERASER)}
            title="Clear: tap or click a cell to empty it"
            className={`${ctl} flex items-center gap-1 px-1.5 ${brush === ERASER ? "bg-gray-700 text-white" : `bg-white text-gray-700 ${hover("hover:bg-gray-50")}`
              }`}
          >
            <Eraser size={isTouch ? 15 : 14} />
            {!isSmall && <span className="text-[11px] lg:hidden xl:inline">Clear</span>}
          </button>
        </div>

        {/* Save */}
        <div className="flex items-center gap-1 ml-auto shrink-0">
          <span className="text-[11px] text-gray-600 whitespace-nowrap mr-1" title="Pending to check">
            Pending <span className="font-bold">{counts.pending}</span>
          </span>
          {unsavedCount > 0 && (
            <button
              onClick={discardChanges}
              title="Discard unsaved changes"
              className={`${navBtn} text-gray-700`}
            >
              <RotateCcw size={isTouch ? 16 : 15} />
            </button>
          )}
          <button
            onClick={saveData}
            disabled={isSaving || unsavedCount === 0}
            className={`${ctl} px-3 border border-indigo-600 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap`}
          >
            {isSaving ? "Saving..." : `Save${unsavedCount > 0 ? ` (${unsavedCount})` : ""}`}
          </button>
        </div>
      </div>

      {/* Monthly grid: machines down, days across. Fills the rest of the screen and scrolls
          both ways; S.No, machine and code stay fixed on the left. */}
      <div
        ref={gridRef}
        style={{ height: gridHeight ?? undefined }}
        className="flex flex-col bg-white min-h-[300px] border border-sky-300 rounded"
      >
        {isLoading || (isFetching && !isLoaded) ? (
          <div className="py-10 flex justify-center">
            <Loader />
          </div>
        ) : (
          <div
            className="flex-1 overflow-auto custom-scrollbar select-none"
            style={{ WebkitOverflowScrolling: "touch", overscrollBehavior: "contain" }}
          >
            <table
              className="table-fixed text-[12px]"
              style={{ borderCollapse: "separate", borderSpacing: 0, width: tableWidth, minWidth: tableWidth }}
            >
              <colgroup>
                <col style={{ width: geo.sno }} />
                <col style={{ width: geo.name }} />
                <col style={{ width: geo.code }} />
                {days.map(({ day }) => (
                  <col key={day} style={{ width: geo.day }} />
                ))}
                <col style={{ width: geo.total }} />
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className={`${headCell} px-0.5 py-0.5`} style={{ ...stickyLeft(0), zIndex: 3 }}>
                    S.No
                  </th>
                  <th className={`${headCell} px-1 py-0.5`} style={{ ...stickyLeft(geo.sno), zIndex: 3 }}>
                    Machine Name / Type
                    <ColumnResizer
                      width={geo.name}
                      limits={RESIZABLE_COLUMNS.name}
                      onResize={(width) => resizeColumn("name", width)}
                      onReset={() => resetColumn("name")}
                    />
                  </th>
                  <th className={`${headCell} px-0.5 py-0.5`} style={{ ...stickyLeft(geo.sno + geo.name), zIndex: 3 }}>
                    Machine Code
                    <ColumnResizer
                      width={geo.code}
                      limits={RESIZABLE_COLUMNS.code}
                      onResize={(width) => resizeColumn("code", width)}
                      onReset={() => resetColumn("code")}
                    />
                  </th>
                  {days.map(({ day, weekdayLetter, isSunday, isFuture, isToday, isLocked }) => (
                    <th
                      key={day}
                      onClick={() => !isFuture && !isLocked && fillDay(day)}
                      title={isFuture ? undefined : isLocked ? lockedNote : `Mark all unchecked machines for day ${day}`}
                      className={`${headCell} py-0.5 ${isFuture ? "text-gray-400 cursor-not-allowed" : isLocked ? "cursor-not-allowed" : `cursor-pointer ${hover("hover:bg-sky-200")}`
                        } ${isSunday ? "bg-rose-50" : ""} ${isToday ? "bg-sky-200" : ""}`}
                    >
                      <div className="text-[12px] leading-4">{day}</div>
                      <div className={`text-[9px] leading-3 font-normal ${isSunday ? "text-rose-600" : "text-gray-500"}`}>
                        {weekdayLetter}
                      </div>
                    </th>
                  ))}
                  <th className={`${headCell} py-0.5 text-[10px]`} title="Leak entries this month">
                    Leaks
                  </th>
                </tr>
              </thead>
              <tbody>
                {slots.map((machineId, index) => {
                  const row = machineById.get(machineId);
                  const takenByOtherRows = new Set(slots.filter((id, i) => i !== index && id !== ""));
                  const locked = hasSavedEntries(row);
                  const fixedCell = `${gridLine} bg-white ${hover("group-hover:bg-sky-50")}`;

                  let leakCount = 0;
                  const dayCells = days.map(({ day, isSunday, isFuture, isLocked }) => {
                    if (!row || isFuture) {
                      return (
                        <td
                          key={day}
                          className={`${gridLine} ${geo.rowHeight} ${isFuture ? "bg-gray-100" : isSunday ? "bg-rose-50/60" : ""
                            }`}
                        />
                      );
                    }
                    const status = currentStatus(row, day);
                    const option = STATUS_BY_VALUE[status];
                    const isChanged = cellKey(row.machineId, day) in changes;
                    if (status === "LEAK") leakCount += 1;
                    if (isLocked) {
                      return (
                        <td
                          key={day}
                          title={isTouch ? undefined : `${cellTitle(row, day, status)}. ${lockedNote}`}
                          className={`${gridLine} ${geo.rowHeight} p-0 text-center cursor-not-allowed ${option ? option.cell : isSunday ? "bg-rose-50/60" : "bg-gray-50"
                            }`}
                        >
                          {option?.mark}
                        </td>
                      );
                    }
                    return (
                      <td
                        key={day}
                        onPointerDown={(e) => handleCellPointerDown(row, day, e)}
                        onPointerEnter={(e) => handleCellPointerEnter(row, day, e)}
                        onClick={() => handleCellClick(row, day)}
                        onContextMenu={(e) => clearCell(row, day, e)}
                        title={isTouch ? undefined : cellTitle(row, day, status)}
                        className={`${gridLine} ${geo.rowHeight} p-0 text-center cursor-pointer ${option ? option.cell : isSunday ? "bg-rose-50/60" : ""
                          } ${isChanged ? "ring-2 ring-inset ring-yellow-400" : ""} ${option ? "" : hover("hover:bg-sky-100")
                          }`}
                      >
                        {option?.mark}
                      </td>
                    );
                  });

                  return (
                    <tr key={index} className="group">
                      <td className={`${fixedCell} px-1 text-center text-gray-600`} style={stickyLeft(0)}>
                        {index + 1}
                      </td>
                      {/* Machine picker. While it is open its cell is raised above the rows
                          below and the header, so the option list is not hidden behind them. */}
                      <td
                        className={`${fixedCell} px-0.5 z-[2] focus-within:z-30`}
                        style={{ position: "sticky", left: geo.sno }}
                        title={
                          locked
                            ? "This machine has saved marks this month; clear them to change the machine"
                            : row
                              ? row.name
                              : undefined
                        }
                      >
                        <div
                          className={`${isTouch ? "h-8" : "h-6"} pl-1 pr-4 rounded border ${locked ? "border-transparent" : "border-gray-200 bg-white"
                            }`}
                        >
                          <SearchableTableCellSelect
                            value={machineId}
                            options={machines
                              .filter((m) => m.machineId === machineId || !takenByOtherRows.has(m.machineId))
                              .map((m) => ({
                                value: m.machineId,
                                label: `${m.name}${m.machineActive ? "" : " - Inactive"}`,
                              }))}
                            disabled={locked}
                            placeholder={machines.length === 0 ? "Add a machine" : "Select machine"}
                            onChange={(nextValue) => changeSlotMachine(index, nextValue)}
                            addNewModalWidth="w-[92%] max-w-[420px] h-[400px]"
                            dropdownClassName="w-[200px]"
                            childComponent={MachineMaster}
                            childProps={{ defaultLineId: lineId }}
                            addNewLabel="+ Add New Machine"
                          />
                        </div>
                      </td>
                      <td
                        className={`${fixedCell} px-1 text-center text-gray-700 font-mono truncate`}
                        style={stickyLeft(geo.sno + geo.name)}
                        title={row?.code}
                      >
                        {row?.code}
                      </td>
                      {dayCells}
                      <td
                        className={`${gridLine} text-center font-semibold ${leakCount > 0 ? "text-red-600" : "text-gray-400"
                          }`}
                      >
                        {row ? leakCount : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button
              type="button"
              onClick={addRow}
              className={`sticky left-0 m-1.5 flex items-center gap-1 ${isTouch ? "h-9 px-3" : "h-7 px-3"
                } text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50`}
            >
              <Plus size={14} />
              Add Row
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
