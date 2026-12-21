import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Copy, Keyboard, Plus, Trash2, X } from "lucide-react";
import {
  useAddMeasurementCheckReportMutation,
  useGetMeasurementCheckReportByIdQuery,
  useLazyGetMeasurementCheckTemplateQuery,
  useUpdateMeasurementCheckReportMutation,
} from "../../../redux/services/MeasurementCheckReportService";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import { confirmAction, confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import { DateField, gridLine } from "../InlineQualityReport/InlineQualityReportForm";
import {
  CollapsibleHeaderCard,
  LayoutSwitch,
  ReportToolbar,
  tCellInput,
  tHeadCell,
  tIconButton,
  tSmallButton,
  useCompactLayout,
} from "../ReportUi";
import ReadingKeypad from "./ReadingKeypad";
import {
  DEFAULT_PIECES,
  DEFAULT_POINTS,
  DEFAULT_SIZES,
  MAX_PIECES,
  MAX_POINTS,
  MAX_SIZES,
  REPORT_TITLE,
  SIZE_SUGGESTIONS,
  STAGE_SUGGESTIONS,
  formatDate,
  formatDeviation,
  formatNumber,
  isOutOfTolerance,
  parseMeasure,
} from "./options";
import printReport from "./printReport";

const TEXT_MAX = 191;
const COMMENTS_MAX = 1000;
const W = { sno: 36, description: 210, spec: 62, piece: 54, tolerance: 72, action: 34 };
// One size at a time (iPad portrait): fewer, wider columns.
const W_ONE_SIZE = { ...W, spec: 84, piece: 76, tolerance: 80, action: 44 };
const SIZE_LIST_ID = "measurement-size-names";
const STAGE_LIST_ID = "measurement-stages";

const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return nextKey;
};

const blankHeader = () => ({
  reportDate: todayString(),
  stage: "",
  orderNo: "",
  styleNo: "",
  colour: "",
  fabric: "",
  gsm: "",
  destination: "",
  toNo: "",
  poNo: "",
  orderQty: "",
  inspectionQty: "",
  comments: "",
});
const blankCell = () => ({ spec: "", readings: Array(MAX_PIECES).fill("") });
const newSize = (name = "") => ({ key: newKey(), name });
const newPoint = (description = "", tolerance = "") => ({ key: newKey(), description, tolerance, cells: {} });

const has = (value) => String(value ?? "").trim() !== "";
const cellOf = (point, sizeKey) => point.cells[sizeKey] || blankCell();
const cellHasData = (cell) => has(cell.spec) || cell.readings.some(has);
export const pointHasData = (point) => Object.values(point.cells).some(cellHasData);

/**
 * Add / Edit / View screen of one Measurement Check Report, laid out like the paper sheet: order details
 * above a grid of measurement points (rows) by size; under each size its spec and the deviation of each
 * sample piece (+1/4, -1/2, ✓). Readings beyond the point's tolerance are circled in red.
 */
export default function MeasurementCheckReportForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");

  const [header, setHeader] = useState(blankHeader);
  const [pieceCount, setPieceCount] = useState(DEFAULT_PIECES);
  const [sizes, setSizes] = useState(() => DEFAULT_SIZES.map((name) => newSize(name)));
  const [points, setPoints] = useState(() => DEFAULT_POINTS.map(([d, t]) => newPoint(d, formatNumber(t))));
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  // Narrow layout: one size at a time, picked with the size buttons above the grid.
  const { compact, setCompact, canSwitch, touch } = useCompactLayout();
  const [activeSizeKey, setActiveSizeKey] = useState(null);
  // Reading keypad (on by default on tablets): the reading box being filled, as "pointKey:sizeKey:piece".
  const [keypad, setKeypad] = useState(touch);
  const [activeCell, setActiveCell] = useState(null);

  const { data: singleData, isLoading: reportLoading } = useGetMeasurementCheckReportByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddMeasurementCheckReportMutation();
  const [updateReport] = useUpdateMeasurementCheckReportMutation();
  const [fetchTemplate] = useLazyGetMeasurementCheckTemplateQuery();

  // Saved sizes / points -> the grid's state (values keyed by the size column's key).
  const loadGrid = (savedSizes, savedPoints, { withReadings }) => {
    const sizeList = savedSizes.map((name) => newSize(name));
    setSizes(sizeList);
    setPoints(
      savedPoints.map((p) => {
        const point = newPoint(p.description, formatNumber(p.tolerance));
        (p.values || []).forEach((v) => {
          const size = sizeList[v.sizeNo - 1];
          if (!size) return;
          const readings = Array(MAX_PIECES).fill("");
          if (withReadings) (v.readings || []).forEach((r, i) => { if (i < MAX_PIECES) readings[i] = formatDeviation(r); });
          point.cells[size.key] = { spec: formatNumber(v.spec), readings };
        });
        return point;
      })
    );
  };

  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    const next = blankHeader();
    Object.keys(next).forEach((field) => {
      if (report[field] !== undefined && report[field] !== null) next[field] = String(report[field]);
    });
    setHeader(next);
    setPieceCount(report.pieceCount || DEFAULT_PIECES);
    loadGrid(report.sizes || [], report.points || [], { withReadings: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, singleData]);

  // ---------- derived ----------
  const summary = useMemo(() => {
    let readings = 0;
    let out = 0;
    const bySize = {}; // out-of-tolerance readings per size (the badges on the size buttons)
    points.forEach((point) => {
      const tol = parseMeasure(point.tolerance);
      sizes.forEach((size) => {
        cellOf(point, size.key).readings.slice(0, pieceCount).forEach((r) => {
          const dev = parseMeasure(r, { okMark: true });
          if (dev === null || Number.isNaN(dev)) return;
          readings += 1;
          if (isOutOfTolerance(dev, tol)) {
            out += 1;
            bySize[size.key] = (bySize[size.key] || 0) + 1;
          }
        });
      });
    });
    return { readings, out, bySize };
  }, [points, sizes, pieceCount]);

  const activeSize = sizes.find((s) => s.key === activeSizeKey) || sizes[0];
  const visibleSizes = compact && activeSize ? [activeSize] : sizes;
  const keypadOn = keypad && !readOnly;

  // ---------- edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setQty = (field) => (value) => {
    if (/^\d{0,7}$/.test(value)) setHeaderField(field)(value);
  };
  const setPointField = (key, field, value) =>
    setPoints((prev) => prev.map((p) => (p.key === key ? { ...p, [field]: value } : p)));
  const setCell = (pointKey, sizeKey, change) =>
    setPoints((prev) =>
      prev.map((p) => {
        if (p.key !== pointKey) return p;
        const cell = cellOf(p, sizeKey);
        return { ...p, cells: { ...p.cells, [sizeKey]: change(cell) } };
      })
    );
  const setSpec = (pointKey, sizeKey, value) => setCell(pointKey, sizeKey, (cell) => ({ ...cell, spec: value }));
  const setReading = (pointKey, sizeKey, piece, value) =>
    setCell(pointKey, sizeKey, (cell) => ({ ...cell, readings: cell.readings.map((r, i) => (i === piece ? value : r)) }));

  // On leaving a box, a readable value is rewritten the sheet's way: "1/4" -> "+1/4", "ok" -> "✓", "9 3/4" -> "9.75".
  // Reads the reading from the state, not the box: the keypad may have just written a new value that the
  // box does not show yet when it loses the focus (Next moves on in the same tap).
  const tidyReading = (pointKey, sizeKey, piece) =>
    setCell(pointKey, sizeKey, (cell) => {
      const n = parseMeasure(cell.readings[piece], { okMark: true });
      if (n === null || Number.isNaN(n)) return cell;
      return { ...cell, readings: cell.readings.map((r, i) => (i === piece ? formatDeviation(n) : r)) };
    });
  const tidySpec = (pointKey, sizeKey, value) => {
    const n = parseMeasure(value);
    if (n !== null && !Number.isNaN(n)) setSpec(pointKey, sizeKey, formatNumber(n));
  };
  const tidyTolerance = (pointKey, value) => {
    const n = parseMeasure(value);
    if (n !== null && !Number.isNaN(n)) setPointField(pointKey, "tolerance", formatNumber(Math.abs(n)));
  };

  const addPoint = () => {
    if (points.length >= MAX_POINTS) return;
    setPoints((prev) => [...prev, newPoint()]);
  };
  const deletePoint = (key) => setPoints((prev) => (prev.length <= 1 ? [newPoint()] : prev.filter((p) => p.key !== key)));
  const addSize = () => {
    if (sizes.length >= MAX_SIZES) return;
    const size = newSize();
    setSizes((prev) => [...prev, size]);
    setActiveSizeKey(size.key);
  };

  // ---------- reading keypad ----------
  const cellId = (pointKey, sizeKey, piece) => `${pointKey}:${sizeKey}:${piece}`;
  // Next / Prev go piece by piece, size by size (the shown sizes), then down the rows.
  const moveCell = (step) => {
    const order = points.flatMap((p) =>
      visibleSizes.flatMap((s) => Array.from({ length: pieceCount }, (_, i) => cellId(p.key, s.key, i)))
    );
    const next = order[order.indexOf(activeCell) + step];
    if (!next) return;
    setActiveCell(next);
    const el = document.querySelector(`[data-cell="${next}"]`);
    el?.focus();
    el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  const keypadTarget = (() => {
    if (!keypadOn || !activeCell) return null;
    const [pointKey, sizeKey, piece] = activeCell.split(":");
    const point = points.find((p) => String(p.key) === pointKey);
    const size = visibleSizes.find((s) => String(s.key) === sizeKey);
    if (!point || !size || Number(piece) >= pieceCount) return null;
    return { point, size, piece: Number(piece), row: points.indexOf(point) + 1 };
  })();
  const hideKeypad = () => {
    setActiveCell(null);
    if (document.activeElement?.dataset?.cell) document.activeElement.blur();
  };
  const removeSize = async (size) => {
    if (sizes.length <= 1) return;
    const used = points.some((p) => cellHasData(cellOf(p, size.key)));
    if (used && !(await confirmAction({ type: "warning", message: `Remove size ${size.name || ""} and its measurements?` }))) return;
    setSizes((prev) => prev.filter((s) => s.key !== size.key));
  };
  const changePieceCount = (value) => {
    const next = Number(value);
    const lost = points.some((p) => sizes.some((s) => cellOf(p, s.key).readings.slice(next).some(has)));
    if (lost) {
      toast.error(`Clear the readings of the pieces after piece ${next} first`);
      return;
    }
    setPieceCount(next);
  };

  // Sizes, points, tolerances and specs of the style's latest report; the readings start empty.
  const loadFromLast = async () => {
    if (!has(header.styleNo)) {
      toast.error("Select the Style first");
      return;
    }
    setLoadingTemplate(true);
    try {
      const result = await fetchTemplate({ params: { companyId, styleNo: header.styleNo, excludeId: id || undefined } }).unwrap();
      const template = result?.data;
      if (result?.statusCode === 1 || !template) {
        toast.info(result?.message || `No earlier report of style ${header.styleNo}`);
        return;
      }
      const anyData = points.some(pointHasData);
      if (
        anyData &&
        !(await confirmAction({
          type: "warning",
          message: `Replace the sizes, points and specs with those of the ${formatDate(template.reportDate)} report? The measurements entered here will be cleared.`,
        }))
      ) {
        return;
      }
      setPieceCount(template.pieceCount || DEFAULT_PIECES);
      loadGrid(template.sizes, template.points, { withReadings: false });
      toast.success(`Loaded from the ${formatDate(template.reportDate)} report`);
    } catch (err) {
      toast.error(err?.data?.message || "Could not load the last report");
    } finally {
      setLoadingTemplate(false);
    }
  };

  // ---------- save ----------
  // Returns { error } or { payload }. Size columns and rows with no spec or reading are left out.
  const buildPayload = () => {
    if (!header.reportDate || !has(header.styleNo) || !has(header.colour)) return { error: "Please fill all required fields...!" };
    const usedSizes = sizes.filter((s) => points.some((p) => cellHasData(cellOf(p, s.key))));
    const usedPoints = points.map((p, index) => ({ p, index })).filter(({ p }) => usedSizes.some((s) => cellHasData(cellOf(p, s.key))));
    if (usedSizes.length === 0 || usedPoints.length === 0) return { error: "Enter the measurements" };

    const names = new Set();
    for (const size of usedSizes) {
      const name = size.name.trim();
      if (!name) return { error: "Every size column with measurements needs a size name" };
      if (names.has(name.toUpperCase())) return { error: `Size ${name} is entered twice` };
      names.add(name.toUpperCase());
    }

    const payloadPoints = [];
    for (const { p, index } of usedPoints) {
      const at = `Row ${index + 1}`;
      if (!has(p.description)) return { error: `${at}: Description is required` };
      const tolerance = parseMeasure(p.tolerance);
      if (tolerance === null) return { error: `${at}: Tolerance is required` };
      if (Number.isNaN(tolerance) || tolerance < 0) return { error: `${at}: Tolerance must be a number` };
      const values = [];
      for (let s = 0; s < usedSizes.length; s += 1) {
        const size = usedSizes[s];
        const cell = cellOf(p, size.key);
        if (!cellHasData(cell)) continue;
        const where = `${at}, ${size.name.trim()}`;
        const spec = parseMeasure(cell.spec);
        if (spec === null) return { error: `${where}: Spec is required for its readings` };
        if (Number.isNaN(spec) || spec <= 0) return { error: `${where}: Spec must be a number above 0` };
        const readings = [];
        for (let i = 0; i < pieceCount; i += 1) {
          const dev = parseMeasure(cell.readings[i], { okMark: true });
          if (Number.isNaN(dev)) return { error: `${where}: piece ${i + 1} "${cell.readings[i]}" is not a measurement (use +1/4, -1/2, 0.25 or ✓)` };
          readings.push(dev);
        }
        values.push({ sizeNo: s + 1, spec, readings });
      }
      payloadPoints.push({ description: p.description.trim(), tolerance, values });
    }

    return {
      payload: {
        id,
        companyId,
        branchId,
        ...Object.fromEntries(Object.entries(header).map(([field, value]) => [field, String(value).trim()])),
        pieceCount,
        sizes: usedSizes.map((s) => s.name.trim()),
        points: payloadPoints,
      },
    };
  };

  const saveData = async () => {
    if (saving || readOnly) return;
    const { error, payload } = buildPayload();
    if (error) {
      toast.error(error);
      return;
    }
    if (!(await confirmSave(Boolean(id)))) return;
    setSaving(true);
    try {
      const result = await (id ? updateReport(payload) : addReport(payload)).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Something went wrong!");
        return;
      }
      toast.success(`${id ? "Updated" : "Added"} Successfully`);
      onSaved?.();
    } catch (err) {
      toast.error(err?.data?.message || "Something went wrong!");
    } finally {
      setSaving(false);
    }
  };

  // Prints the report as saved (View mode shows exactly that).
  const print = async () => {
    const saved = singleData?.data;
    if (!saved || printing) return;
    setPrinting(true);
    try {
      await printReport(saved);
    } catch (err) {
      toast.error("Could not prepare the PDF");
    } finally {
      setPrinting(false);
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === "s") {
      event.preventDefault();
      saveData();
    }
  };

  const title = !id ? "Add New Report" : readOnly ? "View Report" : "Edit Report";

  if (id && reportLoading) {
    return (
      <div className="py-10 flex justify-center">
        <Loader />
      </div>
    );
  }

  const field = (name, label, { list, onChange = setHeaderField(name), inputMode, maxLength = TEXT_MAX } = {}) => (
    <div className="w-full min-w-0">
      <label className="block text-xs font-semibold text-gray-800 mb-1.5" htmlFor={`mcr-${name}`}>{label}</label>
      <input
        id={`mcr-${name}`}
        list={list}
        inputMode={inputMode}
        maxLength={maxLength}
        value={header[name]}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-sm touch:py-2.5 touch:text-[14px] ${
          readOnly ? "bg-gray-100 text-gray-500" : "bg-white hover:border-gray-400"
        }`}
      />
    </div>
  );

  const Wv = compact ? W_ONE_SIZE : W;
  const sizeWidth = Wv.spec + pieceCount * Wv.piece;
  const tableWidth = Wv.sno + Wv.description + visibleSizes.length * sizeWidth + Wv.tolerance + (readOnly ? 0 : Wv.action);
  const sticky = (left, zIndex) => ({ position: "sticky", left, zIndex });

  return (
    <div onKeyDown={handleKeyDown} className="px-1 h-full flex flex-col">
      <ReportToolbar
        title={REPORT_TITLE}
        subtitle={title}
        readOnly={readOnly}
        isEdit={Boolean(id)}
        saving={saving}
        onClose={onClose}
        onEdit={onEdit}
        onSave={saveData}
        onPrint={readOnly ? print : undefined}
        printing={printing}
        printDisabled={!singleData?.data}
      >
        {canSwitch && (
          <LayoutSwitch
            compact={compact}
            setCompact={(value) => {
              setCompact(value);
              setActiveCell(null);
            }}
            tableLabel="All sizes"
            compactLabel="One size"
          />
        )}
      </ReportToolbar>

      <div
        className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-2"
        // the keypad belongs to the reading boxes: it hides when another box is focused
        onFocusCapture={(e) => {
          if (!e.target.dataset?.cell) setActiveCell(null);
        }}
      >
        {/* Order details, as at the top of the sheet */}
        <div className="shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
          <CollapsibleHeaderCard
            title="Report Details"
            collapsible={compact}
            summary={[header.styleNo, header.colour, header.orderNo].filter(Boolean).join(" · ")}
          >
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-2 sm:gap-x-3 gap-y-1.5 [&>div]:min-w-0 [&>div]:mb-0">
              <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
              {field("stage", "Stage", { list: STAGE_LIST_ID })}
              <StyleDropdown value={header.styleNo} setValue={setHeaderField("styleNo")} required readOnly={readOnly} />
              <ColourDropdown value={header.colour} setValue={setHeaderField("colour")} required readOnly={readOnly} />
              {field("orderNo", "Order No")}
              {field("fabric", "Fabric")}
              {field("gsm", "GSM")}
              {field("destination", "Destination")}
              {field("toNo", "TO No")}
              {field("poNo", "PO No")}
              {field("orderQty", "Order Qty", { onChange: setQty("orderQty"), inputMode: "numeric" })}
              {field("inspectionQty", "Inspection Qty", { onChange: setQty("inspectionQty"), inputMode: "numeric" })}
            </div>
            <datalist id={STAGE_LIST_ID}>
              {STAGE_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </CollapsibleHeaderCard>
        </div>

        {/* Measurement grid */}
        <div className="flex flex-col bg-white border border-sky-300 rounded shrink-0">
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 border-b border-sky-200">
              <label className="text-[12px] text-gray-700 flex items-center gap-1.5">
                Pieces per size
                <select
                  aria-label="Pieces per size"
                  value={pieceCount}
                  onChange={(e) => changePieceCount(e.target.value)}
                  className="h-7 px-1 text-[12px] border border-gray-300 rounded bg-white touch:h-11 touch:px-3 touch:text-[15px]"
                >
                  {Array.from({ length: MAX_PIECES }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={loadFromLast}
                disabled={loadingTemplate}
                title="Copy the sizes, points, tolerances and specs of this style's latest report"
                className={`flex items-center gap-1 h-7 px-3 text-[12px] border border-indigo-400 text-indigo-700 rounded bg-white hover:bg-indigo-50 disabled:opacity-50 ${tSmallButton}`}
              >
                <Copy size={14} />
                {loadingTemplate ? "Loading..." : "Load from last report"}
              </button>
              {(canSwitch || keypad) && (
                <button
                  type="button"
                  aria-pressed={keypad}
                  onClick={() => {
                    setKeypad((on) => !on);
                    setActiveCell(null);
                  }}
                  title="Enter the readings with a tap pad instead of the keyboard"
                  className={`flex items-center gap-1 h-7 px-3 text-[12px] border rounded ${tSmallButton} ${
                    keypad ? "bg-sky-700 border-sky-700 text-white" : "bg-white border-sky-400 text-sky-800 hover:bg-sky-50"
                  }`}
                >
                  <Keyboard size={14} />
                  Keypad
                </button>
              )}
              <span className="w-full sm:w-auto sm:ml-auto text-[12px] touch:text-[14px] text-gray-600" data-testid="measurement-summary">
                Readings: <b>{summary.readings}</b>
                <span className="mx-2 text-gray-300">|</span>
                Out of tolerance:{" "}
                <b className={summary.out ? "text-red-600" : "text-gray-700"}>{summary.out}</b>
              </span>
            </div>
          )}
          {compact && (
            <div role="tablist" aria-label="Sizes" className="flex flex-wrap items-center gap-2 px-2 py-2 border-b border-sky-200 bg-sky-50/60">
              {sizes.map((size, s) => {
                const on = activeSize && size.key === activeSize.key;
                const outCount = summary.bySize[size.key] || 0;
                return (
                  <button
                    key={size.key}
                    type="button"
                    role="tab"
                    aria-selected={Boolean(on)}
                    onClick={() => {
                      setActiveSizeKey(size.key);
                      setActiveCell(null);
                    }}
                    className={`relative min-w-[52px] h-9 touch:h-11 px-3 rounded-md border text-[13px] touch:text-[15px] font-semibold ${
                      on ? "bg-sky-700 border-sky-700 text-white" : "bg-white border-sky-300 text-sky-900"
                    }`}
                  >
                    {size.name || `Size ${s + 1}`}
                    {outCount > 0 && (
                      <span
                        aria-label={`${outCount} out of tolerance`}
                        className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] leading-5 text-center"
                      >
                        {outCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <div className={compact ? "overflow-x-auto custom-scrollbar" : "overflow-auto custom-scrollbar max-h-[60vh]"}>
            <table
              className="table-fixed text-[12px]"
              style={{ borderCollapse: "separate", borderSpacing: 0, width: tableWidth, minWidth: tableWidth }}
            >
              <colgroup>
                <col style={{ width: Wv.sno }} />
                <col style={{ width: Wv.description }} />
                {visibleSizes.map((size) => (
                  <React.Fragment key={size.key}>
                    <col style={{ width: Wv.spec }} />
                    {Array.from({ length: pieceCount }, (_, i) => (
                      <col key={i} style={{ width: Wv.piece }} />
                    ))}
                  </React.Fragment>
                ))}
                <col style={{ width: Wv.tolerance }} />
                {!readOnly && <col style={{ width: Wv.action }} />}
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th rowSpan={2} className={tHeadCell} style={sticky(0, 3)}>S.No</th>
                  <th rowSpan={2} className={tHeadCell} style={sticky(W.sno, 3)}>Description</th>
                  {visibleSizes.map((size) => {
                    const s = sizes.indexOf(size);
                    return (
                    <th key={size.key} colSpan={1 + pieceCount} className={`${tHeadCell} !py-0.5`}>
                      <div className="flex items-center gap-1">
                        <input
                          aria-label={`Size ${s + 1}`}
                          list={SIZE_LIST_ID}
                          placeholder="Size"
                          maxLength={20}
                          value={size.name}
                          readOnly={readOnly}
                          onChange={(e) => {
                            const name = e.target.value.toUpperCase();
                            setSizes((prev) => prev.map((x) => (x.key === size.key ? { ...x, name } : x)));
                          }}
                          className={`${tCellInput} text-center font-semibold !text-[12px] touch:!text-[14px] !text-sky-900`}
                        />
                        {!readOnly && sizes.length > 1 && (
                          <button
                            type="button"
                            title="Remove size"
                            aria-label={`Remove size ${size.name || s + 1}`}
                            onClick={() => removeSize(size)}
                            className={`${tIconButton} text-gray-400 hover:text-red-600`}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </th>
                    );
                  })}
                  <th rowSpan={2} className={tHeadCell}>Tolerance (+/-)</th>
                  {!readOnly && <th rowSpan={2} className={tHeadCell} aria-label="Delete row" />}
                </tr>
                <tr>
                  {visibleSizes.map((size) => (
                    <React.Fragment key={size.key}>
                      <th className={tHeadCell}>Spec</th>
                      {Array.from({ length: pieceCount }, (_, i) => (
                        <th key={i} className={`${tHeadCell} !font-normal`}>{i + 1}</th>
                      ))}
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {points.map((point, index) => {
                  const row = index + 1;
                  const tol = parseMeasure(point.tolerance);
                  const badTol = has(point.tolerance) && (Number.isNaN(tol) || tol < 0);
                  return (
                    <tr key={point.key}>
                      <td className={`${gridLine} bg-white text-center text-gray-600`} style={sticky(0, 2)}>{row}</td>
                      <td className={`${gridLine} bg-white px-0.5`} style={sticky(W.sno, 2)}>
                        <input
                          aria-label={`Description row ${row}`}
                          maxLength={TEXT_MAX}
                          value={point.description}
                          readOnly={readOnly}
                          onChange={(e) => setPointField(point.key, "description", e.target.value.toUpperCase())}
                          className={`${tCellInput} font-medium`}
                        />
                      </td>
                      {visibleSizes.map((size) => {
                        const cell = cellOf(point, size.key);
                        const spec = parseMeasure(cell.spec);
                        const badSpec = has(cell.spec) && (Number.isNaN(spec) || spec <= 0);
                        const sizeName = size.name || "size";
                        return (
                          <React.Fragment key={size.key}>
                            <td className={`${gridLine} px-0.5 bg-sky-50/40`}>
                              <input
                                aria-label={`Spec ${sizeName} row ${row}`}
                                inputMode="decimal"
                                value={cell.spec}
                                readOnly={readOnly}
                                onChange={(e) => setSpec(point.key, size.key, e.target.value)}
                                onBlur={(e) => !readOnly && tidySpec(point.key, size.key, e.target.value)}
                                className={`${tCellInput} text-center font-semibold ${badSpec ? "!border-red-500 !bg-red-50" : ""}`}
                              />
                            </td>
                            {Array.from({ length: pieceCount }, (_, i) => {
                              const raw = cell.readings[i];
                              const dev = parseMeasure(raw, { okMark: true });
                              const bad = has(raw) && Number.isNaN(dev);
                              const out = !bad && isOutOfTolerance(dev, tol);
                              const actual = !bad && dev !== null && spec !== null && !Number.isNaN(spec)
                                ? `Measured ${formatNumber(spec + dev)}`
                                : undefined;
                              const cid = cellId(point.key, size.key, i);
                              const editing = keypadOn && activeCell === cid;
                              return (
                                <td key={i} className={`${gridLine} px-0.5 ${out ? "bg-red-50" : ""}`}>
                                  <input
                                    aria-label={`${sizeName} piece ${i + 1} row ${row}`}
                                    data-cell={cid}
                                    inputMode={keypadOn ? "none" : undefined}
                                    onFocus={() => keypadOn && setActiveCell(cid)}
                                    title={out ? `Out of tolerance. ${actual}` : bad ? "Use +1/4, -1/2, 0.25 or ✓" : actual}
                                    data-out={out ? "true" : undefined}
                                    value={raw}
                                    readOnly={readOnly}
                                    onChange={(e) => setReading(point.key, size.key, i, e.target.value)}
                                    onBlur={() => !readOnly && tidyReading(point.key, size.key, i)}
                                    className={`${tCellInput} text-center ${
                                      out ? "!text-red-700 font-bold !border-red-500 !rounded-full ring-1 ring-red-400" : ""
                                    } ${bad ? "!border-red-500 !bg-red-50" : ""} ${dev === 0 ? "!text-green-700" : ""} ${
                                      editing ? "!border-sky-600 ring-2 ring-sky-400 !bg-sky-50" : ""
                                    }`}
                                  />
                                </td>
                              );
                            })}
                          </React.Fragment>
                        );
                      })}
                      <td className={`${gridLine} px-0.5`}>
                        <input
                          aria-label={`Tolerance row ${row}`}
                          inputMode="decimal"
                          value={point.tolerance}
                          readOnly={readOnly}
                          onChange={(e) => setPointField(point.key, "tolerance", e.target.value)}
                          onBlur={(e) => !readOnly && tidyTolerance(point.key, e.target.value)}
                          className={`${tCellInput} text-center ${badTol ? "!border-red-500 !bg-red-50" : ""}`}
                        />
                      </td>
                      {!readOnly && (
                        <td className={`${gridLine} text-center`}>
                          <button
                            type="button"
                            title="Delete row"
                            aria-label={`Delete row ${row}`}
                            onClick={() => deletePoint(point.key)}
                            className={`${tIconButton} text-red-700 hover:text-red-900`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <datalist id={SIZE_LIST_ID}>
              {SIZE_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 px-2 py-1 border-t border-sky-200">
              <button
                type="button"
                onClick={addPoint}
                disabled={points.length >= MAX_POINTS}
                className={`flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50 disabled:opacity-50 ${tSmallButton}`}
              >
                <Plus size={14} />
                Add Row
              </button>
              <button
                type="button"
                onClick={addSize}
                disabled={sizes.length >= MAX_SIZES}
                className={`flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50 disabled:opacity-50 ${tSmallButton}`}
              >
                <Plus size={14} />
                Add Size
              </button>
              <p className="text-[11px] text-gray-500">
                Readings are the difference from the spec: +1/4, -1/2, 1 1/4, 0.25, or ✓ / ok when on spec.
                <span className="ml-1 inline-block w-3 h-3 align-middle rounded-full border border-red-500 bg-red-50" /> = out of tolerance.
                Sizes and rows with no measurements are not saved.
              </p>
            </div>
          )}
          {readOnly && (
            <p className="px-2 py-1 text-[12px] text-gray-600 border-t border-sky-200">
              Readings: <b>{summary.readings}</b>
              <span className="mx-2 text-gray-300">|</span>
              Out of tolerance: <b className={summary.out ? "text-red-600" : "text-gray-700"}>{summary.out}</b>
            </p>
          )}
        </div>

        {/* Comments */}
        <div className="bg-white border border-gray-200 rounded-md p-3 shrink-0">
          <label htmlFor="mcr-comments" className="block text-[12px] font-semibold text-gray-700 uppercase tracking-wide mb-2">
            Comments
          </label>
          <textarea
            id="mcr-comments"
            rows={3}
            maxLength={COMMENTS_MAX}
            value={header.comments}
            readOnly={readOnly}
            onChange={(e) => setHeaderField("comments")(e.target.value)}
            className={`w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 touch:py-2.5 touch:text-[14px] ${
              readOnly ? "bg-gray-100 text-gray-600" : "bg-white"
            }`}
          />
        </div>
      </div>

      {keypadTarget && (() => {
        const { point, size, piece, row } = keypadTarget;
        const cell = cellOf(point, size.key);
        const raw = cell.readings[piece];
        const dev = parseMeasure(raw, { okMark: true });
        const spec = parseMeasure(cell.spec);
        const tol = parseMeasure(point.tolerance);
        const measurable = dev !== null && !Number.isNaN(dev) && spec !== null && !Number.isNaN(spec);
        return (
          <ReadingKeypad
            key={activeCell}
            value={raw}
            setValue={(text) => setReading(point.key, size.key, piece, text)}
            onNext={() => moveCell(1)}
            onPrev={() => moveCell(-1)}
            onClose={hideKeypad}
            label={`${point.description || `Row ${row}`} · ${size.name || "Size"} · piece ${piece + 1}`}
            spec={formatNumber(spec)}
            tolerance={formatNumber(tol)}
            measured={measurable ? formatNumber(spec + dev) : undefined}
            out={isOutOfTolerance(dev, tol)}
          />
        );
      })()}
    </div>
  );
}
