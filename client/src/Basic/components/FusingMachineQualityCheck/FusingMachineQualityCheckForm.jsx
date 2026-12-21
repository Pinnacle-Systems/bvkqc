import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Plus, Trash2 } from "lucide-react";
import {
  useAddFusingMachineQualityCheckMutation,
  useGetFusingMachineQualityCheckByIdQuery,
  useUpdateFusingMachineQualityCheckMutation,
} from "../../../redux/services/FusingMachineQualityCheckService";
import { useGetLineMasterQuery } from "../../../redux/services/LineMasterService";
import { useGetMachineQuery } from "../../../redux/services/MachineMasterService";
import { useGetEmployeeQuery } from "../../../redux/services/EmployeeMasterService";
import { useGetEmployeeCategoryQuery } from "../../../redux/services/EmployeeCategoryMasterService";
import { SearchableDropdown } from "../../../Inputs";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import Modal from "../../../UiComponents/Modal";
import LineMaster from "../LineMaster";
import MachineMaster from "../MachineMaster";
import EmployeeMaster from "../EmployeeMaster";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import { DateField, OPERATOR_CATEGORY, buildOptions, gridLine, norm } from "../InlineQualityReport/InlineQualityReportForm";
import {
  CardField,
  CollapsibleHeaderCard,
  LayoutSwitch,
  ReportToolbar,
  RowCard,
  cardInput,
  cardSelect,
  tCellInput,
  tCellSelect,
  tHeadCell,
  tIconButton,
  tSmallButton,
  useCompactLayout,
} from "../ReportUi";
import {
  READING_FIELDS,
  READING_GROUPS,
  REPORT_TITLE,
  RESULTS,
  differsFromReq,
  shortTime,
  showReading,
} from "./options";
import printReport from "./printReport";

// Blank rows the sheet starts with (about one per working hour); more can be added.
const DEFAULT_ROWS = 10;
const TEXT_MAX = 191;

const W = {
  sno: 40, machine: 150, operator: 150, hour: 190, style: 140, colour: 140,
  tempReq: 58, tempAct: 58, tempSample: 64, pressureReq: 58, pressureAct: 58, pressureSample: 64,
  timeReq: 58, timeAct: 58, remarks: 150, result: 90, correctiveAction: 180, action: 36,
};
const TABLE_WIDTH = Object.values(W).reduce((sum, width) => sum + width, 0);

// Values a new row takes over from the filled row above it, as the operators write them down the sheet.
const CARRY_FIELDS = ["machineId", "operatorId", "styleNo", "colour", "tempReq", "pressureReq", "timeReq"];

const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

let rowKey = 0;
const blankRow = () => {
  rowKey += 1;
  return {
    key: rowKey,
    machineId: "",
    operatorId: "",
    hourFrom: "",
    hourTo: "",
    styleNo: "",
    colour: "",
    ...Object.fromEntries(READING_FIELDS.map(({ field }) => [field, ""])),
    remarks: "",
    result: "",
    correctiveAction: "",
  };
};
const blankRows = (count) => Array.from({ length: count }, blankRow);

export const isBlankRow = (row) =>
  Object.entries(row).every(([field, value]) => field === "key" || String(value ?? "").trim() === "");

// A row being started gets the carry fields of the nearest filled row above it, and starts at the hour
// that row ended. Only empty fields are filled, and never the field being typed in.
export const startRow = (rows, index, field) => {
  const row = rows[index];
  if (!isBlankRow(row)) return row;
  const source = rows.slice(0, index).reverse().find((r) => !isBlankRow(r));
  if (!source) return row;
  const next = { ...row };
  CARRY_FIELDS.forEach((f) => {
    if (f !== field && next[f] === "") next[f] = source[f];
  });
  if (field !== "hourFrom" && next.hourFrom === "") next.hourFrom = source.hourTo || "";
  return next;
};

/**
 * Add / Edit / View screen of one Fusing Machine Quality Check: date and team (line) above the grid of
 * hourly machine checks. `id` empty = new report. onClose() leaves the screen; onSaved() after a save.
 */
export default function FusingMachineQualityCheckForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");

  const [header, setHeader] = useState(() => ({ reportDate: todayString(), lineId: "" }));
  const [rows, setRows] = useState(() => blankRows(DEFAULT_ROWS));
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const { compact, setCompact, canSwitch } = useCompactLayout();
  // The real masters' Add New forms, opened on top of the report (row index, or true for the header).
  const [lineDialog, setLineDialog] = useState(false);
  const [machineDialogRow, setMachineDialogRow] = useState(null);
  const [employeeDialogRow, setEmployeeDialogRow] = useState(null);

  const { data: singleData, isLoading: reportLoading } = useGetFusingMachineQualityCheckByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddFusingMachineQualityCheckMutation();
  const [updateReport] = useUpdateFusingMachineQualityCheckMutation();

  // Same master calls as the other reports (so their cached results are shared).
  const { data: lineData } = useGetLineMasterQuery({ params: { companyId: branchId }, searchParams: "" });
  const { data: machineData } = useGetMachineQuery({ params: { companyId }, searchParams: "" });
  const { data: employeeData } = useGetEmployeeQuery({ params: { companyId, branchId }, searchParams: "" });
  const { data: categoryData } = useGetEmployeeCategoryQuery({ params: companyId });
  const operatorCategoryId = (categoryData?.data || []).find((c) => norm(c.name) === OPERATOR_CATEGORY)?.id ?? "";

  // Fill the form from the saved report: saved rows first, then blank rows up to the usual count.
  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    setHeader({ reportDate: report.reportDate || todayString(), lineId: report.lineId ?? "" });
    const saved = (report.rows || []).map((row) => ({
      ...blankRow(),
      machineId: row.machineId ?? "",
      operatorId: row.operatorId ?? "",
      hourFrom: row.hourFrom || "",
      hourTo: row.hourTo || "",
      styleNo: row.styleNo || "",
      colour: row.colour || "",
      ...Object.fromEntries(READING_FIELDS.map(({ field }) => [field, showReading(row[field])])),
      remarks: row.remarks || "",
      result: row.result || "",
      correctiveAction: row.correctiveAction || "",
    }));
    setRows([...saved, ...blankRows(Math.max(0, DEFAULT_ROWS - saved.length))]);
  }, [id, singleData]);

  // ---------- dropdown options ----------
  const chosenMachines = useMemo(() => new Set(rows.map((r) => String(r.machineId)).filter(Boolean)), [rows]);
  const chosenOperators = useMemo(() => new Set(rows.map((r) => String(r.operatorId)).filter(Boolean)), [rows]);

  const lineOptions = useMemo(
    () =>
      buildOptions(lineData?.data || [], {
        qualifies: () => true,
        chosen: new Set([String(header.lineId)].filter(Boolean)),
        valueOf: (l) => l.id,
        labelOf: (l) => l.lineNo || l.lineName || `Line ${l.id}`,
        activeOf: (l) => l.active,
      }),
    [lineData, header.lineId]
  );
  const machines = machineData?.data || [];
  // Only the machines of the chosen team's line (and machines not put on a line yet).
  const onTeam = (m) => !header.lineId || !m.lineId || String(m.lineId) === String(header.lineId);
  const machineOptions = useMemo(
    () =>
      buildOptions(machines, {
        qualifies: onTeam,
        chosen: chosenMachines,
        valueOf: (m) => m.id,
        labelOf: (m) => (m.code && m.name ? `${m.code} - ${m.name}` : m.code || m.name),
        activeOf: (m) => m.active,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [machineData, chosenMachines, header.lineId]
  );
  const operatorOptions = useMemo(
    () =>
      buildOptions(employeeData?.data || [], {
        qualifies: () => true,
        chosen: chosenOperators,
        valueOf: (e) => e.id,
        labelOf: (e) => e.name,
        activeOf: (e) => e.active !== false,
      }),
    [employeeData, chosenOperators]
  );

  // ---------- edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setRowField = (index, field, value) =>
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const base = value === "" ? row : startRow(prev, index, field);
        return { ...base, [field]: value };
      })
    );
  // Readings: up to 4 digits and 2 decimals (DECIMAL(6, 2)); anything else typed or pasted is ignored.
  const setRowReading = (index, field, value) => {
    if (!/^\d{0,4}(\.\d{0,2})?$/.test(value)) return;
    setRowField(index, field, value);
  };
  const addRow = () => setRows((prev) => [...prev, blankRow()]);
  const deleteRow = (index) =>
    setRows((prev) => (prev.length <= 1 ? blankRows(1) : prev.filter((_, i) => i !== index)));

  // ---------- save ----------
  const showError = (message) => toast.error(message);

  // Returns an error message, or null when the sheet can be saved.
  const validate = (filled) => {
    if (!header.reportDate || !header.lineId) return "Please fill all required fields...!";
    if (filled.length === 0) return "Add at least one machine check row";
    const seen = new Set();
    for (const { row, index } of filled) {
      const at = `Row ${index + 1}`;
      if (!row.machineId) return `${at}: Machine No is required`;
      const machine = machines.find((m) => String(m.id) === String(row.machineId));
      if (machine && !onTeam(machine)) return `${at}: Machine ${machine.code || machine.name} is not on the selected Team No`;
      if (!row.operatorId) return `${at}: Operator Name is required`;
      if (!row.hourFrom || !row.hourTo) return `${at}: Time (from and to) is required`;
      if (row.hourTo <= row.hourFrom) return `${at}: Time end must be after the start`;
      const key = `${row.machineId}|${row.hourFrom}-${row.hourTo}`;
      if (seen.has(key)) return `${at}: this machine is already checked at ${shortTime(row.hourFrom)} - ${shortTime(row.hourTo)}`;
      seen.add(key);
      if (!row.styleNo.trim()) return `${at}: Style No is required`;
      if (!row.colour.trim()) return `${at}: Colour is required`;
      for (const { field, name, required } of READING_FIELDS) {
        if (required && row[field] === "") return `${at}: ${name} is required`;
        if (row[field] !== "" && Number.isNaN(Number(row[field]))) return `${at}: ${name} must be a number`;
      }
      if (!row.result) return `${at}: Result is required`;
      if (row.result === "NOT_OK" && !row.correctiveAction.trim()) {
        return `${at}: Corrective Action is required when the result is Not OK`;
      }
    }
    return null;
  };

  const saveData = async () => {
    if (saving || readOnly) return;
    const filled = rows.map((row, index) => ({ row, index })).filter(({ row }) => !isBlankRow(row));
    const error = validate(filled);
    if (error) {
      showError(error);
      return;
    }
    if (!(await confirmSave(Boolean(id)))) return;

    const payload = {
      id,
      companyId,
      branchId,
      reportDate: header.reportDate,
      lineId: header.lineId,
      rows: filled.map(({ row }) => ({
        machineId: row.machineId,
        operatorId: row.operatorId,
        hourFrom: row.hourFrom,
        hourTo: row.hourTo,
        styleNo: row.styleNo.trim(),
        colour: row.colour.trim(),
        ...Object.fromEntries(READING_FIELDS.map(({ field }) => [field, row[field]])),
        remarks: row.remarks.trim(),
        result: row.result,
        correctiveAction: row.correctiveAction.trim(),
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
    } catch (err) {
      showError(err?.data?.message || "Something went wrong!");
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
      showError("Could not prepare the PDF");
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

  // ---------- row fields (the same inputs in the grid and in the cards) ----------
  const readingInput = (row, index, { field, name }, inputClass) => {
    const off = differsFromReq(row, field);
    return (
      <input
        type="text"
        inputMode="decimal"
        aria-label={`${name} row ${index + 1}`}
        title={off ? "Does not match the required value" : undefined}
        value={row[field]}
        readOnly={readOnly}
        onChange={(e) => setRowReading(index, field, e.target.value.trim())}
        className={`${inputClass} text-center ${off ? "!bg-amber-50 !border-amber-400" : ""}`}
      />
    );
  };
  const readingCell = (row, index, reading) => (
    <td key={reading.field} className={`${gridLine} px-0.5 ${differsFromReq(row, reading.field) ? "bg-amber-100" : ""}`}>
      {readingInput(row, index, reading, tCellInput)}
    </td>
  );
  const machineSelect = (row, index, selectClass) => (
    <SearchableDropdown
      width=""
      placeholder="Select machine"
      addNewLabel="+ Add New Machine"
      onAddNew={() => setMachineDialogRow(index)}
      options={machineOptions}
      value={row.machineId}
      setValue={(v) => setRowField(index, "machineId", v)}
      readOnly={readOnly}
      className={selectClass}
    />
  );
  const operatorSelect = (row, index, selectClass) => (
    <SearchableDropdown
      width=""
      placeholder="Select operator"
      addNewLabel="+ Add New Employee"
      onAddNew={() => setEmployeeDialogRow(index)}
      options={operatorOptions}
      value={row.operatorId}
      setValue={(v) => setRowField(index, "operatorId", v)}
      readOnly={readOnly}
      className={selectClass}
    />
  );
  const timeInputs = (row, index, inputClass) => (
    <div className="flex items-center gap-1">
      <input
        type="time"
        aria-label={`Time from row ${index + 1}`}
        value={row.hourFrom}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(e) => setRowField(index, "hourFrom", e.target.value)}
        className={inputClass}
      />
      <span className="text-gray-500">-</span>
      <input
        type="time"
        aria-label={`Time to row ${index + 1}`}
        value={row.hourTo}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(e) => setRowField(index, "hourTo", e.target.value)}
        className={inputClass}
      />
    </div>
  );
  const styleSelect = (row, index, selectClass) => (
    <StyleDropdown
      name=""
      width=""
      className={selectClass}
      value={row.styleNo}
      setValue={(v) => setRowField(index, "styleNo", v)}
      readOnly={readOnly}
    />
  );
  const colourSelect = (row, index, selectClass) => (
    <ColourDropdown
      name=""
      width=""
      className={selectClass}
      value={row.colour}
      setValue={(v) => setRowField(index, "colour", v)}
      readOnly={readOnly}
    />
  );
  const remarksInput = (row, index, inputClass) => (
    <input
      aria-label={`Remarks row ${index + 1}`}
      maxLength={TEXT_MAX}
      value={row.remarks}
      readOnly={readOnly}
      onChange={(e) => setRowField(index, "remarks", e.target.value)}
      className={inputClass}
    />
  );
  const correctiveInput = (row, index, inputClass) => {
    const notOk = row.result === "NOT_OK";
    const actionMissing = notOk && !row.correctiveAction.trim();
    return (
      <input
        aria-label={`Corrective Action row ${index + 1}`}
        maxLength={TEXT_MAX}
        placeholder={notOk && !readOnly ? "Required when Not OK" : ""}
        value={row.correctiveAction}
        readOnly={readOnly}
        onChange={(e) => setRowField(index, "correctiveAction", e.target.value)}
        className={`${inputClass} ${actionMissing ? "!border-red-400" : ""}`}
      />
    );
  };
  // Cards: OK / Not OK as two large buttons (tap the chosen one again to clear it).
  const resultButtons = (row, index) => (
    <div role="radiogroup" aria-label={`Result row ${index + 1}`} className="flex gap-2">
      {RESULTS.map((r) => {
        const on = row.result === r.value;
        const colour = r.value === "OK" ? "green" : "red";
        return (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={readOnly}
            onClick={() => setRowField(index, "result", on ? "" : r.value)}
            className={`flex-1 h-9 touch:h-11 rounded-md border text-[13px] touch:text-[15px] font-semibold disabled:cursor-not-allowed ${
              on
                ? colour === "green"
                  ? "bg-green-600 border-green-600 text-white"
                  : "bg-red-600 border-red-600 text-white"
                : colour === "green"
                  ? "bg-white border-green-500 text-green-700"
                  : "bg-white border-red-400 text-red-700"
            }`}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
  const addRowButton = !readOnly && (
    <button
      type="button"
      onClick={addRow}
      className={`sticky left-0 m-1.5 flex items-center justify-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50 self-start ${tSmallButton}`}
    >
      <Plus size={14} />
      Add Row
    </button>
  );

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
        {canSwitch && <LayoutSwitch compact={compact} setCompact={setCompact} />}
      </ReportToolbar>

      {/* Body: unified scroll in compact/portrait so virtual keyboard never crushes cards; fixed header + inner scroll on desktop */}
      <div className={compact ? "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-2 pb-2" : "flex-1 min-h-0 flex flex-col gap-2"}>
        {/* Report details */}
        <div className="shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
          <CollapsibleHeaderCard
            title="Report Details"
            collapsible={compact}
            summary={header.reportDate}
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-2 sm:gap-x-3 [&>div]:min-w-0 [&>div]:mb-0">
            <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
            <SearchableDropdown
              name="Team No"
              placeholder="Select team no"
              addNewLabel="+ Add New Line"
              onAddNew={() => setLineDialog(true)}
              options={lineOptions}
              value={header.lineId}
              setValue={setHeaderField("lineId")}
              required
              readOnly={readOnly}
            />
          </div>
        </CollapsibleHeaderCard>
      </div>

      {/* Machine checks: a grid (desktop) or one card per row (iPad portrait / narrow windows). */}
      <div className={`flex flex-col bg-white border border-sky-300 rounded ${compact ? "shrink-0" : "flex-1 min-h-[220px]"}`}>
        {compact ? (
          <div className="flex flex-col gap-2 p-2 bg-sky-50/50">
            {rows.map((row, index) => {
              const notOk = row.result === "NOT_OK";
              return (
                <RowCard
                  key={row.key}
                  number={index + 1}
                  readOnly={readOnly}
                  onDelete={() => deleteRow(index)}
                  highlight={notOk ? "border-red-300 bg-red-50/30" : ""}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-2 gap-y-2.5 [&_.mb-3]:mb-0">
                    <CardField label="Machine No" className="col-span-2">{machineSelect(row, index, cardSelect)}</CardField>
                    <CardField label="Operator Name" className="col-span-2">{operatorSelect(row, index, cardSelect)}</CardField>
                    <CardField label="Time" className="col-span-2">{timeInputs(row, index, cardInput)}</CardField>
                    <CardField label="Style No">{styleSelect(row, index, cardSelect)}</CardField>
                    <CardField label="Colour">{colourSelect(row, index, cardSelect)}</CardField>
                    <div className="col-span-2 sm:col-span-4 grid grid-cols-1 md:grid-cols-3 gap-2">
                      {READING_GROUPS.map(([group, fields]) => (
                        <fieldset key={group} className="border border-sky-200 rounded-md px-2 pt-1 pb-2 min-w-0">
                          <legend className="px-1 text-[11px] touch:text-[12px] font-semibold text-sky-900">{group}</legend>
                          <div className="flex gap-1.5">
                            {fields.map(([field]) => {
                              const reading = READING_FIELDS.find((r) => r.field === field);
                              const off = differsFromReq(row, field);
                              return (
                                <div key={field} className="flex-1 min-w-0">
                                  <span className="block text-center text-[10px] touch:text-[11px] text-gray-600 mb-0.5">{reading.label}</span>
                                  {readingInput(row, index, reading, cardInput)}
                                  {off && <span className="block text-center text-[10px] font-semibold text-amber-700">not Req</span>}
                                </div>
                              );
                            })}
                          </div>
                        </fieldset>
                      ))}
                    </div>
                    <CardField label="Result" className="col-span-2">{resultButtons(row, index)}</CardField>
                    <CardField label="Remarks" className="col-span-2">{remarksInput(row, index, cardInput)}</CardField>
                    {(notOk || row.correctiveAction) && (
                      <CardField label="If Fail - Corrective Action" className="col-span-2 sm:col-span-4">
                        {correctiveInput(row, index, cardInput)}
                      </CardField>
                    )}
                  </div>
                </RowCard>
              );
            })}
            {addRowButton}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
            {/* scrolls both ways inside its box; the headings, S.No and Machine No stay in view */}
            <table
              className="table-fixed text-[12px]"
              style={{ borderCollapse: "separate", borderSpacing: 0, width: TABLE_WIDTH, minWidth: TABLE_WIDTH }}
            >
              <colgroup>
                {Object.values(W).map((width, i) => (
                  <col key={i} style={{ width }} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th rowSpan={2} className={tHeadCell} style={{ position: "sticky", left: 0, zIndex: 3 }}>S.No</th>
                  <th rowSpan={2} className={tHeadCell} style={{ position: "sticky", left: W.sno, zIndex: 3 }}>Machine No</th>
                  <th rowSpan={2} className={tHeadCell}>Operator Name</th>
                  <th rowSpan={2} className={tHeadCell}>Time</th>
                  <th rowSpan={2} className={tHeadCell}>Style No</th>
                  <th rowSpan={2} className={tHeadCell}>Colour</th>
                  {READING_GROUPS.map(([group, fields]) => (
                    <th key={group} colSpan={fields.length} className={tHeadCell}>{group}</th>
                  ))}
                  <th rowSpan={2} className={tHeadCell}>Remarks</th>
                  <th rowSpan={2} className={tHeadCell}>Result</th>
                  <th rowSpan={2} className={tHeadCell}>If Fail - Corrective Action</th>
                  <th rowSpan={2} className={tHeadCell} aria-label="Delete row" />
                </tr>
                <tr>
                  {READING_FIELDS.map(({ field, label }) => (
                    <th key={field} className={tHeadCell}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const notOk = row.result === "NOT_OK";
                  return (
                    <tr key={row.key} className="group">
                      <td className={`${gridLine} ${notOk ? "bg-red-50" : "bg-white"} px-1 text-center text-gray-600`} style={{ position: "sticky", left: 0, zIndex: 2 }}>
                        {index + 1}
                      </td>
                      <td className={`${gridLine} ${notOk ? "bg-red-50" : "bg-white"} px-0.5 [&>div>div]:mb-0`} style={{ position: "sticky", left: W.sno, zIndex: 2 }}>
                        <div>{machineSelect(row, index, tCellSelect)}</div>
                      </td>
                      <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                        <div>{operatorSelect(row, index, tCellSelect)}</div>
                      </td>
                      <td className={`${gridLine} px-0.5`}>{timeInputs(row, index, tCellInput)}</td>
                      <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                        <div>{styleSelect(row, index, tCellSelect)}</div>
                      </td>
                      <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                        <div>{colourSelect(row, index, tCellSelect)}</div>
                      </td>
                      {READING_FIELDS.map((reading) => readingCell(row, index, reading))}
                      <td className={`${gridLine} px-0.5`}>{remarksInput(row, index, tCellInput)}</td>
                      <td className={`${gridLine} px-0.5 ${notOk ? "bg-red-50" : ""}`}>
                        <select
                          aria-label={`Result row ${index + 1}`}
                          value={row.result}
                          disabled={readOnly}
                          onChange={(e) => setRowField(index, "result", e.target.value)}
                          className={`${tCellInput} ${notOk ? "!text-red-700 font-semibold" : row.result === "OK" ? "!text-green-700 font-semibold" : ""}`}
                        >
                          <option value="">Select</option>
                          {RESULTS.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className={`${gridLine} px-0.5 ${notOk ? "bg-red-50" : ""}`}>{correctiveInput(row, index, tCellInput)}</td>
                      <td className={`${gridLine} text-center`}>
                        {!readOnly && (
                          <button
                            type="button"
                            title="Delete row"
                            aria-label={`Delete row ${index + 1}`}
                            onClick={() => deleteRow(index)}
                            className={`${tIconButton} text-red-700 hover:text-red-900`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {addRowButton}
          </div>
        )}
        {!readOnly && (
          <p className="px-2 py-1 text-[11px] touch:text-[12px] text-gray-500 border-t border-sky-200 shrink-0">
            A new row copies Machine, Operator, Style, Colour and the Req values from the row above.
            <span className="ml-2 inline-block w-3 h-3 align-middle bg-amber-100 border border-amber-400 rounded-sm" /> = does not match Req.
          </p>
        )}
      </div>
      </div>

      {lineDialog && (
        <Modal isOpen onClose={() => setLineDialog(false)} widthClass="w-[92%] max-w-[560px] h-auto">
          <LineMaster
            fitContent
            onSuccess={(newLineId) => {
              if (newLineId) setHeader((prev) => ({ ...prev, lineId: newLineId }));
              setLineDialog(false);
            }}
            onClose={() => setLineDialog(false)}
          />
        </Modal>
      )}

      {machineDialogRow !== null && (
        <Modal isOpen onClose={() => setMachineDialogRow(null)} widthClass="w-[92%] max-w-[560px] h-auto">
          <div onKeyDown={(e) => e.stopPropagation()}>
            <MachineMaster
              fitContent
              defaultLineId={header.lineId}
              onSuccess={(newMachineId) => {
                if (newMachineId) setRowField(machineDialogRow, "machineId", newMachineId);
                setMachineDialogRow(null);
              }}
              onClose={() => setMachineDialogRow(null)}
            />
          </div>
        </Modal>
      )}

      {employeeDialogRow !== null && (
        // The real Employee Master "Add New Employee" form. Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <EmployeeMaster
            startNew
            defaultCategoryId={operatorCategoryId}
            onSaved={(newEmployeeId) => setRowField(employeeDialogRow, "operatorId", newEmployeeId)}
            onClose={() => setEmployeeDialogRow(null)}
          />
        </div>
      )}
    </div>
  );
}
