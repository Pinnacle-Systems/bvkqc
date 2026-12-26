import React, { useEffect, useMemo, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Check, Info, Plus, Trash2 } from "lucide-react";
import {
  useAddInlineQualityReportMutation,
  useGetInlineQualityReportByIdQuery,
  useUpdateInlineQualityReportMutation,
} from "../../../redux/services/InlineQualityReportService";
import { useGetLineMasterQuery } from "../../../redux/services/LineMasterService";
import { useGetMachineQuery } from "../../../redux/services/MachineMasterService";
import { useGetEmployeeQuery } from "../../../redux/services/EmployeeMasterService";
import { useGetEmployeeCategoryQuery } from "../../../redux/services/EmployeeCategoryMasterService";
import { useGetProcessMasterQuery } from "../../../redux/uniformService/ProcessMasterService";
import { useGetDefectQuery } from "../../../redux/services/DefectMasterService";
import { useGetDefectGroupQuery } from "../../../redux/services/DefectGroupMasterService";
import { SearchableDropdown, TextInput } from "../../../Inputs";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import Modal from "../../../UiComponents/Modal";
import LineMaster from "../LineMaster";
import MachineMaster from "../MachineMaster";
import EmployeeMaster from "../EmployeeMaster";
import ProcessMaster from "../ProcessMaster";
import DefectReasonsModal from "./DefectReasonsModal";
import DefectMaster from "../DefectMaster";
import CellSelect from "./CellSelect";
import TimeInput12h from "./TimeInput12h";

// Master data that decides which defects / employees each column offers. The names are matched
// case-insensitively against Defect Group and Employee Category names (ids differ per database).
export const CAP_GROUP = "CAP";
// Defect Group the hourly cells' "Defect Reasons" popup picks from.
export const DEFECT_REASON_GROUP = "INLINE QUALITY";
export const OPERATOR_CATEGORY = "OPERATOR";

// The hourly windows of the paper report. Slot numbers are what the server stores; each window holds a whole number.
export const TIME_SLOTS = [
  { slot: 1, label: "8:30 - 9:30" },
  { slot: 2, label: "9:30 - 10:30" }, 
  { slot: 3, label: "10:45 - 11:45" },
  { slot: 4, label: "11:45 - 12:45" },
  { slot: 5, label: "12:45 - 2:30" },
  { slot: 6, label: "2:30 - 3:30" },
  { slot: 7, label: "3:45 - 4:45" },
  { slot: 8, label: "4:45 - 5:30" },
];

// Fixed choices of the SPI / needle columns. Needle types are stored in capitals, like the older typed ones.
const sameLabel = (values) => values.map((value) => ({ value, show: value }));
const SPI_OPTIONS = sameLabel(["10", "11", "12", "13", "14"]);
const NEEDLE_SIZE_OPTIONS = sameLabel(["7", "8", "9", "10", "11", "12"]);
const NEEDLE_TYPE_OPTIONS = ["O/L", "S/N", "F/L", "F/S", "Button Hole", "Button", "Bartack", "M/N Chain Stitch"]
  .map((show) => ({ value: show.toUpperCase(), show }));

// Largest number an hourly cell takes. Keep in step with MAX_SLOT_COUNT in inlineQualityReport.service.js.
const MAX_SLOT_VALUE = 7;
// Hourly cell colour: empty or 0 green, 1 - 2 yellow, more than 2 red.
const slotTone = (value) => {
  const count = Number(value) || 0;
  if (count === 0) return "bg-green-200 border-green-400 text-green-900";
  if (count <= 2) return "bg-yellow-300 border-yellow-500 text-yellow-900";
  return "bg-red-500 border-red-600 text-white font-semibold";
};

// Blank machine rows the sheet starts with, like the printed form; more can be added.
const DEFAULT_ROWS = 10;

const W = { sno: 44, machine: 170, operator: 170, operation: 170, spi: 84, needleType: 140, needleSize: 84, needleTime: 190, slot: 75, fault: 130, cap: 160, action: 40 };
// Without the Fault column, whose width follows its longest text.
const FIXED_WIDTH =
  W.sno + W.machine + W.operator + W.operation + W.spi + W.needleType + W.needleSize + W.needleTime +
  W.slot * TIME_SLOTS.length + W.cap + W.action;

export const norm = (value) => String(value ?? "").trim().toUpperCase();

const todayString = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
};

const emptyHeader = () => ({
  reportDate: todayString(),
  lineId: "",
  style: "",
  ioNo: "",
  colour: "",
  product: "",
  buyerName: "",
  capDefectId: "",
});

let rowKey = 0;
const blankRow = () => {
  rowKey += 1;
  return {
    key: rowKey,
    machineId: "",
    operatorId: "",
    operationId: "",
    spi: "",
    needleType: "",
    needleSize: "",
    needleChangeTime: "",
    slots: {},
    // Defect reasons behind each hourly number: { [slot]: [{ defectId, count }] }
    slotDefects: {},
    fault: "",
    capDefectId: "",
  };
};
const blankRows = (count) => Array.from({ length: count }, blankRow);

const isBlankRow = (row) =>
  !row.machineId && !row.operatorId && !row.operationId &&
  !row.spi && !row.needleType && !row.needleSize && !row.needleChangeTime &&
  !row.fault && !row.capDefectId &&
  Object.values(row.slots).every((value) => value === "");

// Options for a dropdown: the items that qualify and are active, plus anything already chosen
// (a saved report keeps showing a defect / machine that was made inactive since).
export const buildOptions = (items, { qualifies, chosen, valueOf, labelOf, activeOf }) =>
  items
    .filter((item) => (qualifies(item) && activeOf(item)) || chosen.has(String(valueOf(item))))
    .map((item) => ({
      value: valueOf(item),
      show: `${labelOf(item)}${activeOf(item) ? "" : " - Inactive"}`,
    }));

export const cellInput =
  "w-full h-6 px-1 text-[11px] border border-gray-200 rounded bg-white focus:outline-none focus:border-blue-500 read-only:bg-gray-50 read-only:text-gray-600";
export const cellSelect = "!py-0.5 !text-[11px] !rounded !shadow-none !px-1.5";
const slotInput = "w-full h-6 px-1 text-[11px] border rounded focus:outline-none focus:border-blue-500";
export const gridLine = "border-r border-b border-sky-300";
export const headCell = `${gridLine} bg-sky-50 text-sky-900 font-semibold text-[11px] text-center px-1 py-1`;

export const HeaderCard = ({ title, children }) => (
  <div className="bg-white border border-gray-200 rounded-md p-3">
    <h3 className="text-[12px] font-semibold text-gray-700 uppercase tracking-wide mb-2">{title}</h3>
    {children}
  </div>
);

export const DateField = ({ value, setValue, readOnly }) => (
  <div className="mb-3 w-full">
    <label className="block text-xs font-medium text-gray-600 mb-1.5">
      Date<span className="text-red-500">*</span>
    </label>
    <input
      type="date"
      value={value}
      readOnly={readOnly}
      disabled={readOnly}
      onChange={(e) => setValue(e.target.value)}
      className={`w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-sm touch:py-2.5 touch:text-[14px] touch:min-h-[42px] ${
        readOnly ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "bg-white hover:border-gray-400"
      }`}
    />
  </div>
);

/**
 * Add / Edit / View screen of one Inline Quality 7 Point Report: the header section
 * (order details) above the machine / operator / operation grid.
 * `id` empty = new report. onClose() leaves the screen; onSaved() after a successful save.
 */
export default function InlineQualityReportForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  // Lines are stored against the branch id (see Line Master / Machine Master).
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");

  const [header, setHeader] = useState(emptyHeader);
  const [rows, setRows] = useState(() => blankRows(DEFAULT_ROWS));
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);

  const { data: singleData, isLoading: reportLoading } = useGetInlineQualityReportByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddInlineQualityReportMutation();
  const [updateReport] = useUpdateInlineQualityReportMutation();

  // Existing master APIs, same calls as the master screens (so their cached results are shared).
  // The real Line Master "Add New Line" form, opened in a modal on top of this report.
  const [lineDialog, setLineDialog] = useState(false);
  // Row index whose "+ Add New Machine" modal is open (null = closed); the new machine is picked on that row.
  const [machineDialogRow, setMachineDialogRow] = useState(null);
  // Same for "+ Add New Employee" on the Operator Name column.
  const [operatorDialogRow, setOperatorDialogRow] = useState(null);
  // Same for "+ Add New Process" on the Operation Name column.
  const [processDialogRow, setProcessDialogRow] = useState(null);
  // Same for "+ Add New Defect" on the CAP column.
  const [capDialogRow, setCapDialogRow] = useState(null);
  const { data: lineData } = useGetLineMasterQuery({ params: { companyId: branchId }, searchParams: "" });
  const { data: machineData } = useGetMachineQuery({ params: { companyId }, searchParams: "" });
  const { data: employeeData } = useGetEmployeeQuery({ params: { companyId, branchId }, searchParams: "" });
  const { data: processData } = useGetProcessMasterQuery({ params: { companyId }, searchParams: "" });
  const { data: defectData } = useGetDefectQuery({ params: { companyId }, searchParams: "" });
  const { data: defectGroupData } = useGetDefectGroupQuery({ params: { companyId }, searchParams: "" });

  // Fill the form from the saved report.
  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    setHeader({
      reportDate: report.reportDate || todayString(),
      lineId: report.lineId ?? "",
      style: report.style || "",
      ioNo: report.ioNo || "",
      colour: report.colour || "",
      product: report.product || "",
      buyerName: report.buyerName || "",
      capDefectId: report.capDefectId ?? "",
    });
    // Saved rows first, then blank rows up to the usual 10 (more than 10 saved rows are all kept).
    const saved = (report.rows || []).map((row) => ({
        ...blankRow(),
        machineId: row.machineId ?? "",
        operatorId: row.operatorId ?? "",
        operationId: row.operationId ?? "",
        spi: row.spi || "",
        needleType: row.needleType || "",
        needleSize: row.needleSize || "",
        needleChangeTime: row.needleChangeTime || "",
        slots: Object.fromEntries(Object.entries(row.slots || {}).map(([slot, value]) => [slot, String(value)])),
        slotDefects: row.slotDefects || {},
        fault: row.fault || "",
        capDefectId: row.capDefectId ?? "",
    }));
    setRows([...saved, ...blankRows(Math.max(0, DEFAULT_ROWS - saved.length))]);
  }, [id, singleData]);

  // ---------- dropdown options ----------
  const chosen = useMemo(() => {
    const pick = (field) => new Set(rows.map((r) => String(r[field])).filter((v) => v && v !== "undefined"));
    return {
      machine: pick("machineId"),
      operator: pick("operatorId"),
      operation: pick("operationId"),
      cap: new Set([...pick("capDefectId"), String(header.capDefectId)].filter(Boolean)),
      line: new Set([String(header.lineId)].filter(Boolean)),
    };
  }, [rows, header.lineId, header.capDefectId]);

  const lineOptions = useMemo(
    () =>
      buildOptions(lineData?.data || [], {
        qualifies: () => true,
        chosen: chosen.line,
        valueOf: (l) => l.id,
        labelOf: (l) => l.lineNo || l.lineName || `Line ${l.id}`,
        activeOf: (l) => l.active,
      }),
    [lineData, chosen.line]
  );
  const machineOptions = useMemo(
    () =>
      buildOptions(machineData?.data || [], {
        qualifies: () => true,
        chosen: chosen.machine,
        valueOf: (m) => m.id,
        labelOf: (m) => (m.code && m.name ? `${m.code} - ${m.name}` : m.code || m.name),
        activeOf: (m) => m.active,
      }),
    [machineData, chosen.machine]
  );
  // Employees added from the Operator Name column start in the Operator category.
  const { data: categoryData } = useGetEmployeeCategoryQuery({ params: companyId });
  const operatorCategoryId =
    (categoryData?.data || []).find((c) => norm(c.name) === OPERATOR_CATEGORY)?.id ?? "";
  const operatorOptions = useMemo(
    () =>
      buildOptions(employeeData?.data || [], {
        qualifies: (e) => norm(e.EmployeeCategory?.name) === OPERATOR_CATEGORY,
        chosen: chosen.operator,
        valueOf: (e) => e.id,
        labelOf: (e) => e.name,
        activeOf: (e) => e.active !== false,
      }),
    [employeeData, chosen.operator]
  );
  const operationOptions = useMemo(
    () =>
      buildOptions(processData?.data || [], {
        qualifies: () => true,
        chosen: chosen.operation,
        valueOf: (p) => p.id,
        labelOf: (p) => p.name,
        activeOf: (p) => p.active,
      }),
    [processData, chosen.operation]
  );
  const defectsOfGroup = (group, chosenSet) =>
    buildOptions(defectData?.data || [], {
      qualifies: (d) => norm(d.DefectGroup?.name) === group,
      chosen: chosenSet,
      valueOf: (d) => d.id,
      labelOf: (d) => d.name,
      activeOf: (d) => d.active,
    });
  const capDefectOptions = useMemo(
    () => defectsOfGroup(CAP_GROUP, chosen.cap),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defectData, chosen.cap]
  );

  // Fault: the codes of every defect behind the row's hourly numbers, without repeats, like SB/DS/OL
  // (the name for a defect without a code). A row with no hourly defects keeps the fault it was saved with.
  const defectLabels = useMemo(
    () => new Map((defectData?.data || []).map((d) => [String(d.id), String(d.code || d.name || "").trim()])),
    [defectData]
  );
  const faultOf = (row) => {
    const labels = TIME_SLOTS.flatMap(({ slot }) => row.slotDefects[slot] || [])
      .map((reason) => defectLabels.get(String(reason.defectId)))
      .filter(Boolean);
    return labels.length ? [...new Set(labels)].join("/") : row.fault;
  };
  // Wide enough for the longest fault, so none is cut off.
  const faultWidth = Math.max(W.fault, ...rows.map((row) => Math.ceil(faultOf(row).length * 8.5) + 20));
  const tableWidth = FIXED_WIDTH + faultWidth;

  // ---------- row edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setRowField = (index, field, value) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  // Time-slot cells take one digit from 0 to MAX_SLOT_VALUE; anything else typed or pasted is ignored.
  const setRowSlot = (index, slot, value) => {
    if (!/^\d?$/.test(value) || Number(value) > MAX_SLOT_VALUE) return;
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, slots: { ...row.slots, [slot]: value } };
        // No quantity left in the cell, so there is nothing for its defect reasons to add up to.
        if (!Number(value) && row.slotDefects[slot]) {
          const { [slot]: dropped, ...rest } = row.slotDefects;
          next.slotDefects = rest;
        }
        return next;
      })
    );
  };
  // Defect Reasons popup: { row, slot } of the cell being edited (null = closed).
  const [defectCell, setDefectCell] = useState(null);
  const saveDefectReasons = (reasons) => {
    const { row: rowIndex, slot } = defectCell;
    setRows((prev) =>
      prev.map((row, i) => (i === rowIndex ? { ...row, slotDefects: { ...row.slotDefects, [slot]: reasons } } : row))
    );
    setDefectCell(null);
  };
  const blockNonDigitKey = (event) => {
    if (["e", "E", "+", "-", ".", ","].includes(event.key)) event.preventDefault();
  };
  const addRow = () => setRows((prev) => [...prev, blankRow()]);
  const deleteRow = (index) =>
    setRows((prev) => (prev.length <= 1 ? blankRows(1) : prev.filter((_, i) => i !== index)));

  // ---------- save ----------
  const showError = (message) => {
    toast.error(message);
  };

  const saveData = async () => {
    if (saving || readOnly) return;

    if (
      !header.reportDate || !header.lineId || !header.style.trim() ||
      !header.product.trim() || !header.buyerName.trim()
    ) {
      showError("Please fill all required fields...!");
      return;
    }

    const filled = rows.map((row, index) => ({ row, index })).filter(({ row }) => !isBlankRow(row));
    if (filled.length === 0) {
      showError("Add at least one machine row");
      return;
    }
    const incomplete = filled.find(({ row }) => !row.machineId || !row.operatorId || !row.operationId);
    if (incomplete) {
      showError(`Row ${incomplete.index + 1}: Machine No, Operator Name and Operation Name are required`);
      return;
    }

    // Defect reasons saved on a cell must still add up to the number now typed in that cell.
    for (const { row, index } of filled) {
      for (const { slot, label } of TIME_SLOTS) {
        const quantity = Number(row.slots[slot]) || 0;
        if (quantity <= 0) continue;
        // Only reports saved before the limit can still hold a larger number.
        if (quantity > MAX_SLOT_VALUE) {
          showError(`Row ${index + 1}, ${label}: the hourly entry must be from 0 to ${MAX_SLOT_VALUE}`);
          return;
        }
        const reasons = row.slotDefects[slot];
        // A quantity in an hourly cell makes its defect reasons mandatory (the red info icon).
        if (!reasons?.length) {
          showError(`Row ${index + 1}, ${label}: defect reasons are mandatory for the quantity entered. Click the red info icon to add them.`);
          return;
        }
        const reasonTotal = reasons.reduce((sum, r) => sum + Number(r.count), 0);
        if (reasonTotal !== quantity) {
          showError(`Row ${index + 1}, ${label}: defect reasons add up to ${reasonTotal} but the quantity is ${quantity}. Open the info icon to fix it.`);
          return;
        }
      }
    }

    if (!await confirmSave(Boolean(id))) return;

    const payload = {
      id,
      companyId,
      reportDate: header.reportDate,
      lineId: header.lineId,
      style: header.style.trim(),
      ioNo: header.ioNo.trim(),
      colour: header.colour.trim(),
      product: header.product.trim(),
      buyerName: header.buyerName.trim(),
      capDefectId: header.capDefectId || null,
      rows: filled.map(({ row }) => ({
        machineId: row.machineId,
        operatorId: row.operatorId,
        operationId: row.operationId,
        spi: row.spi,
        needleType: row.needleType,
        needleSize: row.needleSize,
        needleChangeTime: row.needleChangeTime,
        fault: faultOf(row),
        capDefectId: row.capDefectId || null,
        slots: Object.fromEntries(
          Object.entries(row.slots).filter(([, value]) => value !== "").map(([slot, value]) => [slot, Number(value)])
        ),
        slotDefects: Object.fromEntries(
          Object.entries(row.slotDefects).filter(([, reasons]) => reasons?.length)
        ),
      })),
    };

    setSaving(true);
    try {
      const result = await (id ? updateReport(payload) : addReport(payload)).unwrap();
      if (result?.statusCode === 1) {
        showError(result?.message || "Something went wrong!");
        return;
      }
      toast.success(`${id ? "Updated" : "Added"} Successfully`);
      onSaved?.();
    } catch (error) {
      showError(error?.data?.message || "Something went wrong!");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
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

  return (
    <div onKeyDown={handleKeyDown} ref={formRef} className="px-1 h-full flex flex-col">
      {/* Title and actions */}
      <div className="w-full flex flex-wrap justify-between gap-2 my-1 md:my-2 py-1 bg-white px-2 items-center shrink-0">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[17px] font-bold text-gray-800">Inline Quality 7 Point Report</h1>
          <span className="text-[12px] text-gray-500">{title}</span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-red-600 hover:bg-red-600 hover:text-white border border-red-600 text-xs rounded"
          >
            {readOnly ? "Close" : "Cancel"}
          </button>
          {readOnly ? (
            <button
              type="button"
              onClick={onEdit}
              className="px-3 py-1 hover:bg-green-600 hover:text-white rounded text-green-700 border border-green-600 text-xs"
            >
              Edit
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={saveData}
              className="px-3 py-1 hover:bg-blue-600 hover:text-white rounded text-blue-600 border border-blue-600 flex items-center gap-1 text-xs disabled:opacity-50"
            >
              <Check size={14} />
              {id ? "Update" : "Save"}
            </button>
          )}
        </div>
      </div>

      {/* Header: one full-width order details card. Desktop (lg+): all 7 fields in one equal-width row;
          tablet (md, 768-1023px): exactly 4 per row; mobile: exactly 3 per row
          (scrolls sideways only on very narrow screens). */}
      <div className="mb-2 shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
        <HeaderCard title="Order Details">
          <div className="overflow-x-auto">
          <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] md:grid-cols-[repeat(4,minmax(0,1fr))] lg:grid-cols-[repeat(7,minmax(0,1fr))] gap-x-2 sm:gap-x-3 lg:gap-x-2 min-w-[320px] [&>div]:min-w-0 [&>div]:mb-2">
            <StyleDropdown name="Style" value={header.style} setValue={setHeaderField("style")} required readOnly={readOnly} />
            <TextInput name="PO No" value={header.ioNo} setValue={setHeaderField("ioNo")} readOnly={readOnly} />
            <ColourDropdown name="Colour" value={header.colour} setValue={setHeaderField("colour")} readOnly={readOnly} />
            <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
            <SearchableDropdown
              name="Line No"
              placeholder="Select line"
              addNewLabel="+ Add New Line"
              onAddNew={() => setLineDialog(true)}
              options={lineOptions}
              value={header.lineId}
              setValue={setHeaderField("lineId")}
              required
              readOnly={readOnly}
            />
            <TextInput name="Product" value={header.product} setValue={setHeaderField("product")} required readOnly={readOnly} />
            <TextInput name="Buyer Name" value={header.buyerName} setValue={setHeaderField("buyerName")} required readOnly={readOnly} />
          </div>
          </div>
        </HeaderCard>
      </div>

      {/* Machine / operator / operation grid: scrolls both ways; S.No and Machine No stay on the left. */}
      <div className="flex flex-col bg-white border border-sky-300 rounded flex-1 min-h-[220px]">
        <div className="flex-1 overflow-auto custom-scrollbar">
          <table
            className="table-fixed text-[12px]"
            style={{ borderCollapse: "separate", borderSpacing: 0, width: tableWidth, minWidth: tableWidth }}
          >
            <colgroup>
              <col style={{ width: W.sno }} />
              <col style={{ width: W.machine }} />
              <col style={{ width: W.operator }} />
              <col style={{ width: W.operation }} />
              <col style={{ width: W.spi }} />
              <col style={{ width: W.needleType }} />
              <col style={{ width: W.needleSize }} />
              <col style={{ width: W.needleTime }} />
              {TIME_SLOTS.map(({ slot }) => (
                <col key={slot} style={{ width: W.slot }} />
              ))}
              <col style={{ width: faultWidth }} />
              <col style={{ width: W.cap }} />
              <col style={{ width: W.action }} />
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr>
                <th className={headCell} style={{ position: "sticky", left: 0, zIndex: 3 }}>S.No</th>
                <th className={headCell} style={{ position: "sticky", left: W.sno, zIndex: 3 }}>Machine No</th>
                <th className={headCell}>Operator Name</th>
                <th className={headCell}>Operation Name</th>
                <th className={headCell}>SPI</th>
                <th className={headCell}>Needle Type</th>
                <th className={headCell}>Needle Size</th>
                <th className={headCell}>Needle Change Time</th>
                {TIME_SLOTS.map(({ slot, label }) => (
                  <th key={slot} className={headCell}>{label}</th>
                ))}
                <th className={headCell}>Fault</th>
                <th className={headCell}>CAP</th>
                <th className={headCell} aria-label="Delete row" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.key} className="group">
                  <td
                    className={`${gridLine} bg-white px-1 text-center text-gray-600`}
                    style={{ position: "sticky", left: 0, zIndex: 2 }}
                  >
                    {index + 1}
                  </td>
                  <td
                    className={`${gridLine} bg-white px-0.5 [&>div>div]:mb-0`}
                    style={{ position: "sticky", left: W.sno, zIndex: 2 }}
                  >
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select machine"
                        addNewLabel="+ Add New Machine No"
                        onAddNew={() => setMachineDialogRow(index)}
                        options={machineOptions}
                        value={row.machineId}
                        setValue={(v) => setRowField(index, "machineId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select operator"
                        addNewLabel="+ Add New Employee"
                        onAddNew={() => setOperatorDialogRow(index)}
                        options={operatorOptions}
                        value={row.operatorId}
                        setValue={(v) => setRowField(index, "operatorId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select operation"
                        addNewLabel="+ Add New Process"
                        onAddNew={() => setProcessDialogRow(index)}
                        options={operationOptions}
                        value={row.operationId}
                        setValue={(v) => setRowField(index, "operationId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <CellSelect
                      label={`SPI row ${index + 1}`}
                      value={row.spi}
                      options={SPI_OPTIONS}
                      readOnly={readOnly}
                      onChange={(v) => setRowField(index, "spi", v)}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <CellSelect
                      label={`Needle type row ${index + 1}`}
                      value={row.needleType}
                      options={NEEDLE_TYPE_OPTIONS}
                      readOnly={readOnly}
                      onChange={(v) => setRowField(index, "needleType", v)}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <CellSelect
                      label={`Needle size row ${index + 1}`}
                      value={row.needleSize}
                      options={NEEDLE_SIZE_OPTIONS}
                      readOnly={readOnly}
                      onChange={(v) => setRowField(index, "needleSize", v)}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <TimeInput12h
                      label={`Needle change time row ${index + 1}`}
                      value={row.needleChangeTime}
                      readOnly={readOnly}
                      onChange={(v) => setRowField(index, "needleChangeTime", v)}
                      className={cellInput}
                    />
                  </td>
                  {TIME_SLOTS.map(({ slot, label }) => (
                    <td key={slot} className={`${gridLine} px-0.5`}>
                      <div className="flex items-center gap-0.5">
                        <input
                          type="number"
                          min="0"
                          max={MAX_SLOT_VALUE}
                          step="1"
                          inputMode="numeric"
                          aria-label={`${label} row ${index + 1}`}
                          value={row.slots[slot] ?? ""}
                          readOnly={readOnly}
                          onKeyDown={blockNonDigitKey}
                          // selected on entry, so typing a digit replaces the one already there
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setRowSlot(index, slot, e.target.value)}
                          className={`${slotInput} ${slotTone(row.slots[slot])}`}
                        />
                        {Number(row.slots[slot]) > 0 && (() => {
                          const reasons = row.slotDefects[slot] || [];
                          const reasonTotal = reasons.reduce((sum, r) => sum + Number(r.count), 0);
                          // red: reasons still mandatory (none yet, or they no longer add up to the quantity);
                          // blue: reasons complete. Read-only screens never ask for anything.
                          const complete = reasons.length > 0 && reasonTotal === Number(row.slots[slot]);
                          const tone = complete
                            ? "text-sky-600"
                            : readOnly
                              ? "text-gray-400 hover:text-sky-700"
                              : "text-red-600 hover:text-red-700";
                          return (
                            <button
                              type="button"
                              title={
                                complete || readOnly
                                  ? "View Defect Reasons"
                                  : reasons.length
                                    ? `Mandatory: defect reasons must add up to ${row.slots[slot]}. Click to fix.`
                                    : `Mandatory: enter the defect reasons for this quantity (total ${row.slots[slot]}). Click to add.`
                              }
                              aria-label={`Defect reasons ${label} row ${index + 1}`}
                              onClick={() => setDefectCell({ row: index, slot })}
                              className={`shrink-0 p-0.5 rounded hover:bg-sky-50 ${tone}`}
                            >
                              <Info size={15} />
                            </button>
                          );
                        })()}
                      </div>
                    </td>
                  ))}
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      aria-label={`Fault row ${index + 1}`}
                      title="Filled from the defect reasons of the hourly entries"
                      value={faultOf(row)}
                      readOnly
                      className={cellInput}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select CAP"
                        addNewLabel="+ Add New Defect"
                        onAddNew={() => setCapDialogRow(index)}
                        options={capDefectOptions}
                        value={row.capDefectId}
                        setValue={(v) => setRowField(index, "capDefectId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} text-center`}>
                    {!readOnly && (
                      <button
                        type="button"
                        title="Delete row"
                        aria-label={`Delete row ${index + 1}`}
                        onClick={() => deleteRow(index)}
                        className="text-red-700 hover:text-red-900"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!readOnly && (
            <button
              type="button"
              onClick={addRow}
              className="sticky left-0 m-1.5 flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50"
            >
              <Plus size={14} />
              Add Row
            </button>
          )}
        </div>
      </div>

      {operatorDialogRow !== null && (
        // The real Employee Master "Add New Employee" form. Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <EmployeeMaster
            startNew
            defaultCategoryId={operatorCategoryId}
            onSaved={(newEmployeeId) => setRowField(operatorDialogRow, "operatorId", newEmployeeId)}
            onClose={() => setOperatorDialogRow(null)}
          />
        </div>
      )}

      {defectCell && (() => {
        const cellRow = rows[defectCell.row];
        const slotLabel = TIME_SLOTS.find((t) => t.slot === defectCell.slot)?.label;
        const saved = cellRow?.slotDefects[defectCell.slot] || [];
        return (
          // Ctrl+S inside the popup must not also save the report behind it.
          <div onKeyDown={(e) => e.stopPropagation()}>
            <DefectReasonsModal
              title="Defect Reasons"
              subtitle={`Machine: ${machineOptions.find((m) => String(m.value) === String(cellRow?.machineId))?.show || `Row ${defectCell.row + 1}`} · ${slotLabel}`}
              requiredTotal={Number(cellRow?.slots[defectCell.slot]) || 0}
              reasons={saved}
              defectOptions={defectsOfGroup(DEFECT_REASON_GROUP, new Set(saved.map((r) => String(r.defectId))))}
              defectGroupId={(defectGroupData?.data || []).find((g) => norm(g.name) === DEFECT_REASON_GROUP)?.id ?? ""}
              readOnly={readOnly}
              onSave={saveDefectReasons}
              onClose={() => setDefectCell(null)}
            />
          </div>
        );
      })()}

      {capDialogRow !== null && (
        // The real Defect Master "Add New Defect" modal, starting in the CAP group so the defect is offered here.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <DefectMaster
            startNew
            defaultGroupId={(defectGroupData?.data || []).find((g) => norm(g.name) === CAP_GROUP)?.id ?? ""}
            onSaved={(newDefectId) => setRowField(capDialogRow, "capDefectId", newDefectId)}
            onClose={() => setCapDialogRow(null)}
          />
        </div>
      )}

      {processDialogRow !== null && (
        // The real Process Master "Add New Process" modal. Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <ProcessMaster
            startNew
            onSaved={(newProcessId) => setRowField(processDialogRow, "operationId", newProcessId)}
            onClose={() => setProcessDialogRow(null)}
          />
        </div>
      )}

      {machineDialogRow !== null && (
        <Modal isOpen onClose={() => setMachineDialogRow(null)} widthClass="w-[92%] max-w-[560px] h-auto">
          <MachineMaster
            fitContent
            defaultLineId={header.lineId}
            onSuccess={(newMachineId) => {
              if (newMachineId) setRowField(machineDialogRow, "machineId", newMachineId);
              setMachineDialogRow(null);
            }}
            onClose={() => setMachineDialogRow(null)}
          />
        </Modal>
      )}

      {lineDialog && (
        <Modal isOpen={lineDialog} onClose={() => setLineDialog(false)} widthClass="w-[92%] max-w-[560px] h-auto">
          <LineMaster
            fitContent
            onSuccess={(newLineId) => {
              // The saved line is already in the Line No list (Line Master saves refresh it); pick it.
              if (newLineId) setHeader((prev) => ({ ...prev, lineId: newLineId }));
              setLineDialog(false);
            }}
            onClose={() => setLineDialog(false)}
          />
        </Modal>
      )}
    </div>
  );
}
