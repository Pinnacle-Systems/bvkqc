import React, { useEffect, useMemo, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Plus, Trash2 } from "lucide-react";
import {
  useAddCriticalCheckPointReportMutation,
  useGetCriticalCheckPointReportByIdQuery,
  useUpdateCriticalCheckPointReportMutation,
} from "../../../redux/services/CriticalCheckPointReportService";
import { useGetMachineQuery } from "../../../redux/services/MachineMasterService";
import { useGetEmployeeQuery } from "../../../redux/services/EmployeeMasterService";
import { useGetEmployeeCategoryQuery } from "../../../redux/services/EmployeeCategoryMasterService";
import { useGetProcessMasterQuery } from "../../../redux/uniformService/ProcessMasterService";
import { useGetDefectQuery } from "../../../redux/services/DefectMasterService";
import { SearchableDropdown } from "../../../Inputs";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import Modal from "../../../UiComponents/Modal";
import MachineMaster from "../MachineMaster";
import EmployeeMaster from "../EmployeeMaster";
import ProcessMaster from "../ProcessMaster";
import DefectMaster from "../DefectMaster";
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

// Blank check rows the sheet starts with, like the printed form (about one per working hour); more can be added.
const DEFAULT_ROWS = 10;

const W = { sno: 44, hour: 210, chkQty: 84, operation: 180, defect: 180, okPcs: 84, totalDefect: 96, rectified: 140, supSign: 140, action: 40 };
const TABLE_WIDTH = Object.values(W).reduce((sum, width) => sum + width, 0);

const todayString = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
};

const emptyHeader = () => ({
  reportDate: todayString(),
  machineId: "",
  employeeId: "",
  operationId: "",
  styleNo: "",
  colour: "",
});

let rowKey = 0;
const blankRow = () => {
  rowKey += 1;
  return {
    key: rowKey,
    hourFrom: "",
    hourTo: "",
    chkQty: "",
    operationId: "",
    defectId: "",
    okPcs: "",
    totalDefect: "",
    rectified: "",
    supSign: "",
    supSignUserId: null,
  };
};
const blankRows = (count) => Array.from({ length: count }, blankRow);

const isBlankRow = (row) =>
  !row.hourFrom && !row.hourTo && row.chkQty === "" && !row.operationId && !row.defectId &&
  row.okPcs === "" && row.totalDefect === "" && !row.rectified.trim() && !row.supSign.trim();

// "08:30" -> "8:30" (the sheet writes the hours without a leading zero)
const shortTime = (value) => (value ? value.replace(/^0/, "") : "");

// "09:30" -> "10:30" (kept within the day)
const addHour = (time) => {
  const [h, m] = time.split(":").map(Number);
  const minutes = Math.min(h * 60 + m + 60, 23 * 60 + 59);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

// A blank row being started (by any field but the hours) takes the next hour after the nearest filled row
// above it: 9:30 - 10:30 is followed by 10:30 - 11:30. Saves the time pickers on the tablet.
export const startRow = (rows, index, field) => {
  const row = rows[index];
  if (!isBlankRow(row) || field === "hourFrom" || field === "hourTo") return row;
  const source = rows.slice(0, index).reverse().find((r) => !isBlankRow(r));
  if (!source?.hourTo) return row;
  return { ...row, hourFrom: source.hourTo, hourTo: addHour(source.hourTo) };
};

const blockNonDigitKey = (event) => {
  if (["e", "E", "+", "-", ".", ","].includes(event.key)) event.preventDefault();
};

/**
 * Add / Edit / View screen of one Critical Check Point Report: the report details (team, name, operation,
 * style, date, colour) above the table of hourly check points.
 * `id` empty = new report. onClose() leaves the screen; onSaved() after a successful save.
 */
export default function CriticalCheckPointReportForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");
  const sessionId = sessionStorage.getItem("sessionId") || "";
  const currentUserId = Number(secureLocalStorage.getItem(sessionId + "userId")) || null;
  const currentUsername = String(secureLocalStorage.getItem(sessionId + "username") || "").trim();

  const [header, setHeader] = useState(emptyHeader);
  const [rows, setRows] = useState(() => blankRows(DEFAULT_ROWS));
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const { compact, setCompact, canSwitch } = useCompactLayout();
  // The real Machine Master "Add New Machine" form, opened in a modal on top of this report.
  const [machineDialog, setMachineDialog] = useState(false);
  // Same for "+ Add New Employee" on the Name field.
  const [employeeDialog, setEmployeeDialog] = useState(false);
  // Same for "+ Add New Operation" on the Operation field (operations are Process Master records).
  const [processDialog, setProcessDialog] = useState(false);
  // Same for "+ Add New Process" on the table's Operation column: the row index whose popup is open (null = closed).
  const [processDialogRow, setProcessDialogRow] = useState(null);
  // Same for "+ Add New Defect" on the table's Defects column.
  const [defectDialogRow, setDefectDialogRow] = useState(null);

  const { data: singleData, isLoading: reportLoading } = useGetCriticalCheckPointReportByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddCriticalCheckPointReportMutation();
  const [updateReport] = useUpdateCriticalCheckPointReportMutation();

  // Existing master APIs, same calls as the master screens (so their cached results are shared).
  const { data: machineData } = useGetMachineQuery({ params: { companyId }, searchParams: "" });
  const { data: employeeData } = useGetEmployeeQuery({ params: { companyId, branchId }, searchParams: "" });
  // Employees added from the Name field start in the Operator category (as in the Inline Quality report).
  const { data: categoryData } = useGetEmployeeCategoryQuery({ params: companyId });
  const operatorCategoryId = (categoryData?.data || []).find((c) => norm(c.name) === OPERATOR_CATEGORY)?.id ?? "";
  const { data: processData } = useGetProcessMasterQuery({ params: { companyId }, searchParams: "" });
  const { data: defectData } = useGetDefectQuery({ params: { companyId }, searchParams: "" });

  // Fill the form from the saved report.
  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    setHeader({
      reportDate: report.reportDate || todayString(),
      machineId: report.machineId ?? "",
      employeeId: report.employeeId ?? "",
      operationId: report.operationId ?? "",
      styleNo: report.styleNo || "",
      colour: report.colour || "",
    });
    // Saved rows first, then blank rows up to the usual count (more saved rows are all kept).
    const saved = (report.rows || []).map((row) => ({
      ...blankRow(),
      hourFrom: row.hourFrom || "",
      hourTo: row.hourTo || "",
      chkQty: String(row.chkQty ?? ""),
      operationId: row.operationId ?? "",
      defectId: row.defectId ?? "",
      okPcs: String(row.okPcs ?? ""),
      totalDefect: String(row.totalDefect ?? ""),
      rectified: row.rectified || "",
      supSign: row.supSign || "",
      supSignUserId: row.supSignUserId ?? null,
    }));
    setRows([...saved, ...blankRows(Math.max(0, DEFAULT_ROWS - saved.length))]);
  }, [id, singleData]);

  // ---------- dropdown options ----------
  const chosen = useMemo(() => {
    const pick = (field) => new Set(rows.map((r) => String(r[field])).filter((v) => v && v !== "undefined"));
    return {
      machine: new Set([String(header.machineId)].filter(Boolean)),
      employee: new Set([String(header.employeeId)].filter(Boolean)),
      headerOperation: new Set([String(header.operationId)].filter(Boolean)),
      operation: pick("operationId"),
      defect: pick("defectId"),
    };
  }, [rows, header.machineId, header.employeeId, header.operationId]);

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
  const employeeOptions = useMemo(
    () =>
      buildOptions(employeeData?.data || [], {
        qualifies: () => true,
        chosen: chosen.employee,
        valueOf: (e) => e.id,
        labelOf: (e) => e.name,
        activeOf: (e) => e.active !== false,
      }),
    [employeeData, chosen.employee]
  );
  const processOptions = (chosenSet) =>
    buildOptions(processData?.data || [], {
      qualifies: () => true,
      chosen: chosenSet,
      valueOf: (p) => p.id,
      labelOf: (p) => p.name,
      activeOf: (p) => p.active,
    });
  const headerOperationOptions = useMemo(
    () => processOptions(chosen.headerOperation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processData, chosen.headerOperation]
  );
  const rowOperationOptions = useMemo(
    () => processOptions(chosen.operation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processData, chosen.operation]
  );
  const defectOptions = useMemo(
    () =>
      buildOptions(defectData?.data || [], {
        qualifies: () => true,
        chosen: chosen.defect,
        valueOf: (d) => d.id,
        labelOf: (d) => d.name,
        activeOf: (d) => d.active,
      }),
    [defectData, chosen.defect]
  );

  // ---------- row edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setRowField = (index, field, value) =>
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const wasBlank = isBlankRow(row);
        const base = value === "" ? row : startRow(prev, index, field);
        const next = { ...base, [field]: value };
        // Auto-fill Sup Sign with the logged-in user when a blank row is started (unless editing Sup Sign directly).
        if (wasBlank && value !== "" && field !== "supSign" && !next.supSign && currentUsername) {
          next.supSign = currentUsername;
          next.supSignUserId = currentUserId;
        } else if (field === "supSign") {
          next.supSignUserId =
            currentUserId && currentUsername && String(value).trim() === currentUsername ? currentUserId : null;
        }
        return next;
      })
    );
  const signRow = (index) => {
    if (!currentUsername) return;
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const base = startRow(prev, index, "supSign");
        return { ...base, supSign: currentUsername, supSignUserId: currentUserId };
      })
    );
  };
  // Quantity cells take whole numbers only; anything else typed or pasted is ignored.
  const setRowNumber = (index, field, value) => {
    if (!/^\d*$/.test(value)) return;
    setRowField(index, field, value);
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
      !header.reportDate || !header.machineId || !header.employeeId || !header.operationId ||
      !header.styleNo.trim() || !header.colour.trim()
    ) {
      showError("Please fill all required fields...!");
      return;
    }

    const filled = rows.map((row, index) => ({ row, index })).filter(({ row }) => !isBlankRow(row));
    if (filled.length === 0) {
      showError("Add at least one check point row");
      return;
    }

    const seenHours = new Set();
    for (const { row, index } of filled) {
      const at = `Row ${index + 1}`;
      if (!row.hourFrom || !row.hourTo) {
        showError(`${at}: Hour (from and to) is required`);
        return;
      }
      if (row.hourTo <= row.hourFrom) {
        showError(`${at}: Hour end time must be after the start time`);
        return;
      }
      const hourKey = `${row.hourFrom}-${row.hourTo}`;
      if (seenHours.has(hourKey)) {
        showError(`${at}: Hour ${shortTime(row.hourFrom)} - ${shortTime(row.hourTo)} is entered more than once`);
        return;
      }
      seenHours.add(hourKey);
      if (row.chkQty === "") {
        showError(`${at}: CHK Qty is required`);
        return;
      }
      if (!row.operationId) {
        showError(`${at}: Operation is required`);
        return;
      }
      if (!row.defectId) {
        showError(`${at}: Defects is required`);
        return;
      }
      if (row.okPcs === "") {
        showError(`${at}: OK PES is required`);
        return;
      }
      if (row.totalDefect === "") {
        showError(`${at}: Total Defect is required`);
        return;
      }
    }

    if (!await confirmSave(Boolean(id))) return;

    const payload = {
      id,
      companyId,
      reportDate: header.reportDate,
      machineId: header.machineId,
      employeeId: header.employeeId,
      operationId: header.operationId,
      styleNo: header.styleNo.trim(),
      colour: header.colour.trim(),
      rows: filled.map(({ row }) => ({
        hourFrom: row.hourFrom,
        hourTo: row.hourTo,
        chkQty: Number(row.chkQty),
        operationId: row.operationId,
        defectId: row.defectId,
        okPcs: Number(row.okPcs),
        totalDefect: Number(row.totalDefect),
        rectified: row.rectified.trim(),
        supSign: row.supSign.trim(),
        supSignUserId: row.supSignUserId ?? null,
      })),
    };

    console.log("check saved report log", payload);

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

  // ---------- row fields (the same inputs in the grid and in the cards) ----------
  const hourInputs = (row, index, inputClass) => (
    <div className="flex items-center gap-1">
      <input
        type="time"
        aria-label={`Hour from row ${index + 1}`}
        value={row.hourFrom}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(e) => setRowField(index, "hourFrom", e.target.value)}
        className={inputClass}
      />
      <span className="text-gray-500">-</span>
      <input
        type="time"
        aria-label={`Hour to row ${index + 1}`}
        value={row.hourTo}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(e) => setRowField(index, "hourTo", e.target.value)}
        className={inputClass}
      />
    </div>
  );
  const numberInput = (row, index, field, label, inputClass) => (
    <input
      type="number"
      min="0"
      step="1"
      inputMode="numeric"
      aria-label={`${label} row ${index + 1}`}
      value={row[field]}
      readOnly={readOnly}
      onKeyDown={blockNonDigitKey}
      onChange={(e) => setRowNumber(index, field, e.target.value)}
      className={inputClass}
    />
  );
  const textInput = (row, index, field, label, inputClass) => (
    <input
      aria-label={`${label} row ${index + 1}`}
      value={row[field]}
      readOnly={readOnly}
      onChange={(e) => setRowField(index, field, e.target.value)}
      className={inputClass}
    />
  );
  const supSignInput = (row, index, inputClass) => (
    <div className="flex items-center gap-1">
      <input
        aria-label={`Sup Sign row ${index + 1}`}
        value={row.supSign}
        readOnly={readOnly}
        onChange={(e) => setRowField(index, "supSign", e.target.value)}
        className={inputClass}
      />
      {!readOnly && currentUsername && row.supSign.trim() !== currentUsername && (
        <button
          type="button"
          title={`Sign as ${currentUsername}`}
          aria-label={`Sign row ${index + 1}`}
          onClick={() => signRow(index)}
          className="px-1.5 h-6 touch:h-10 text-[11px] font-semibold border border-sky-400 text-sky-800 bg-sky-50 hover:bg-sky-100 rounded shrink-0"
        >
          Sign
        </button>
      )}
    </div>
  );
  const operationSelect = (row, index, selectClass) => (
    <SearchableDropdown
      width=""
      placeholder="Select operation"
      addNewLabel="+ Add New Process"
      onAddNew={() => setProcessDialogRow(index)}
      options={rowOperationOptions}
      value={row.operationId}
      setValue={(v) => setRowField(index, "operationId", v)}
      readOnly={readOnly}
      className={selectClass}
    />
  );
  const defectSelect = (row, index, selectClass) => (
    <SearchableDropdown
      width=""
      placeholder="Select defect"
      addNewLabel="+ Add New Defect"
      onAddNew={() => setDefectDialogRow(index)}
      options={defectOptions}
      value={row.defectId}
      setValue={(v) => setRowField(index, "defectId", v)}
      readOnly={readOnly}
      className={selectClass}
    />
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
    <div onKeyDown={handleKeyDown} ref={formRef} className="px-1 h-full flex flex-col">
      <ReportToolbar
        title="Critical Check Point Report"
        subtitle={title}
        readOnly={readOnly}
        isEdit={Boolean(id)}
        saving={saving}
        onClose={onClose}
        onEdit={onEdit}
        onSave={saveData}
      >
        {canSwitch && <LayoutSwitch compact={compact} setCompact={setCompact} />}
      </ReportToolbar>

      {/* Body: unified scroll in compact/portrait so virtual keyboard never crushes rows; fixed header + inner scroll on desktop */}
      <div className={compact ? "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-2 pb-2" : "flex-1 min-h-0 flex flex-col gap-2"}>
        {/* Report details: all six fields in one row on desktop (lg+), 3 on iPad portrait, 1-2 on narrow portrait */}
        <div className="shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
          <CollapsibleHeaderCard
            title="Report Details"
            collapsible={compact}
            summary={[header.styleNo, header.colour, header.reportDate].filter(Boolean).join(" · ")}
          >
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-2 sm:gap-x-3 [&>div]:min-w-0 [&>div]:mb-1">
              <SearchableDropdown
                name="Team No"
                placeholder="Select team no"
                addNewLabel="+ Add New Machine No"
                onAddNew={() => setMachineDialog(true)}
                options={machineOptions}
                value={header.machineId}
                setValue={setHeaderField("machineId")}
                required
                readOnly={readOnly}
              />
              <SearchableDropdown
                name="Name"
                placeholder="Select name"
                addNewLabel="+ Add New Employee"
                onAddNew={() => setEmployeeDialog(true)}
                options={employeeOptions}
                value={header.employeeId}
                setValue={setHeaderField("employeeId")}
                required
                readOnly={readOnly}
              />
              <SearchableDropdown
                name="Operation"
                placeholder="Select operation"
                addNewLabel="+ Add New Operation"
                onAddNew={() => setProcessDialog(true)}
                options={headerOperationOptions}
                value={header.operationId}
                setValue={setHeaderField("operationId")}
                required
                readOnly={readOnly}
              />
              <StyleDropdown name="Style No" value={header.styleNo} setValue={setHeaderField("styleNo")} required readOnly={readOnly} />
              <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
              <ColourDropdown name="Color" value={header.colour} setValue={setHeaderField("colour")} required readOnly={readOnly} />
            </div>
          </CollapsibleHeaderCard>
        </div>

      {/* Check points: a grid (desktop) or one card per row (iPad portrait / narrow windows). */}
      <div className={`flex flex-col bg-white border border-sky-300 rounded ${compact ? "shrink-0" : "flex-1 min-h-[220px]"}`}>
        {compact ? (
          <div className="flex flex-col gap-2 p-2 bg-sky-50/50">
            {rows.map((row, index) => (
              <RowCard key={row.key} number={index + 1} readOnly={readOnly} onDelete={() => deleteRow(index)}>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-2 gap-y-2.5">
                  <CardField label="Hour" className="col-span-2">{hourInputs(row, index, cardInput)}</CardField>
                  <CardField label="CHK Qty">{numberInput(row, index, "chkQty", "CHK Qty", cardInput)}</CardField>
                  <CardField label="OK PES">{numberInput(row, index, "okPcs", "OK PES", cardInput)}</CardField>
                  <CardField label="Operation" className="col-span-2 [&>div>div]:mb-0">
                    <div>{operationSelect(row, index, cardSelect)}</div>
                  </CardField>
                  <CardField label="Defects" className="col-span-2 [&>div>div]:mb-0">
                    <div>{defectSelect(row, index, cardSelect)}</div>
                  </CardField>
                  <CardField label="Total Defect">{numberInput(row, index, "totalDefect", "Total Defect", cardInput)}</CardField>
                  <CardField label="Rectified">{textInput(row, index, "rectified", "Rectified", cardInput)}</CardField>
                  <CardField label="Sup Sign" className="col-span-2">{supSignInput(row, index, cardInput)}</CardField>
                </div>
              </RowCard>
            ))}
            {addRowButton}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
            {/* scrolls both ways inside its box; the header and the S.No column stay in view */}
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
                  <th className={tHeadCell} style={{ position: "sticky", left: 0, zIndex: 3 }}>S.No</th>
                  <th className={tHeadCell}>Hour</th>
                  <th className={tHeadCell}>CHK Qty</th>
                  <th className={tHeadCell}>Operation</th>
                  <th className={tHeadCell}>Defects</th>
                  <th className={tHeadCell}>OK PES</th>
                  <th className={tHeadCell}>Total Defect</th>
                  <th className={tHeadCell}>Rectified</th>
                  <th className={tHeadCell}>Sup Sign</th>
                  <th className={tHeadCell} aria-label="Delete row" />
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
                    <td className={`${gridLine} px-0.5`}>{hourInputs(row, index, tCellInput)}</td>
                    <td className={`${gridLine} px-0.5`}>{numberInput(row, index, "chkQty", "CHK Qty", tCellInput)}</td>
                    <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                      <div>{operationSelect(row, index, tCellSelect)}</div>
                    </td>
                    <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                      <div>{defectSelect(row, index, tCellSelect)}</div>
                    </td>
                    <td className={`${gridLine} px-0.5`}>{numberInput(row, index, "okPcs", "OK PES", tCellInput)}</td>
                    <td className={`${gridLine} px-0.5`}>{numberInput(row, index, "totalDefect", "Total Defect", tCellInput)}</td>
                    <td className={`${gridLine} px-0.5`}>{textInput(row, index, "rectified", "Rectified", tCellInput)}</td>
                    <td className={`${gridLine} px-0.5`}>{supSignInput(row, index, tCellInput)}</td>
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
                ))}
              </tbody>
            </table>
            {addRowButton}
          </div>
        )}
      </div>
      </div>

      {machineDialog && (
        <Modal isOpen onClose={() => setMachineDialog(false)} widthClass="w-[92%] max-w-[560px] h-auto">
          <MachineMaster
            fitContent
            onSuccess={(newMachineId) => {
              // The saved machine is already in the Team No list (Machine Master saves refresh it); pick it.
              if (newMachineId) setHeader((prev) => ({ ...prev, machineId: newMachineId }));
              setMachineDialog(false);
            }}
            onClose={() => setMachineDialog(false)}
          />
        </Modal>
      )}

      {employeeDialog && (
        // The real Employee Master "Add New Employee" form. Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <EmployeeMaster
            startNew
            defaultCategoryId={operatorCategoryId}
            onSaved={(newEmployeeId) => setHeader((prev) => ({ ...prev, employeeId: newEmployeeId }))}
            onClose={() => setEmployeeDialog(false)}
          />
        </div>
      )}

      {processDialog && (
        // The real Process Master "Add New Process" form. Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <ProcessMaster
            startNew
            onSaved={(newProcessId) => setHeader((prev) => ({ ...prev, operationId: newProcessId }))}
            onClose={() => setProcessDialog(false)}
          />
        </div>
      )}

      {processDialogRow !== null && (
        // The real Process Master "Add New Process" modal (same as the Inline Quality report). Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <ProcessMaster
            startNew
            onSaved={(newProcessId) => setRowField(processDialogRow, "operationId", newProcessId)}
            onClose={() => setProcessDialogRow(null)}
          />
        </div>
      )}

      {defectDialogRow !== null && (
        // The real Defect Master "Add New Defect" modal (same as the Inline Quality report). Ctrl+S inside it must not also save the report.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <DefectMaster
            startNew
            onSaved={(newDefectId) => setRowField(defectDialogRow, "defectId", newDefectId)}
            onClose={() => setDefectDialogRow(null)}
          />
        </div>
      )}
    </div>
  );
}
