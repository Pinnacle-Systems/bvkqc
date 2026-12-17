import React, { useEffect, useMemo, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Check, Plus, Trash2 } from "lucide-react";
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
import { SearchableDropdown, TextInput } from "../../../Inputs";
import Modal from "../../../UiComponents/Modal";
import MachineMaster from "../MachineMaster";
import EmployeeMaster from "../EmployeeMaster";
import ProcessMaster from "../ProcessMaster";
import DefectMaster from "../DefectMaster";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import {
  DateField,
  HeaderCard,
  OPERATOR_CATEGORY,
  buildOptions,
  cellInput,
  cellSelect,
  gridLine,
  headCell,
  norm,
} from "../InlineQualityReport/InlineQualityReportForm";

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
  };
};
const blankRows = (count) => Array.from({ length: count }, blankRow);

const isBlankRow = (row) =>
  !row.hourFrom && !row.hourTo && row.chkQty === "" && !row.operationId && !row.defectId &&
  row.okPcs === "" && row.totalDefect === "" && !row.rectified.trim() && !row.supSign.trim();

// "08:30" -> "8:30" (the sheet writes the hours without a leading zero)
const shortTime = (value) => (value ? value.replace(/^0/, "") : "");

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

  const [header, setHeader] = useState(emptyHeader);
  const [rows, setRows] = useState(() => blankRows(DEFAULT_ROWS));
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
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
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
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

  return (
    <div onKeyDown={handleKeyDown} ref={formRef} className="px-1 h-full flex flex-col">
      {/* Title and actions */}
      <div className="w-full flex flex-wrap justify-between gap-2 my-1 md:my-2 py-1 bg-white px-2 items-center shrink-0">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[17px] font-bold text-gray-800">Critical Check Point Report</h1>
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

      {/* Report details: all six fields in one row on desktop (lg+), 3 per row on tablet and mobile */}
      <div className="mb-2 shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
        <HeaderCard title="Report Details">
          <div className="overflow-x-auto">
            <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] lg:grid-cols-[repeat(6,minmax(0,1fr))] gap-x-2 sm:gap-x-3 min-w-[320px] [&>div]:min-w-0 [&>div]:mb-2">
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
              <TextInput name="Style No" value={header.styleNo} setValue={setHeaderField("styleNo")} required readOnly={readOnly} />
              <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
              <TextInput name="Color" value={header.colour} setValue={setHeaderField("colour")} required readOnly={readOnly} />
            </div>
          </div>
        </HeaderCard>
      </div>

      {/* Check point table: scrolls both ways inside its box; the header and the S.No column stay in view. */}
      <div className="flex flex-col bg-white border border-sky-300 rounded flex-1 min-h-[220px]">      
        <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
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
                <th className={headCell} style={{ position: "sticky", left: 0, zIndex: 3 }}>S.No</th>
                <th className={headCell}>Hour</th>
                <th className={headCell}>CHK Qty</th>
                <th className={headCell}>Operation</th>
                <th className={headCell}>Defects</th>
                <th className={headCell}>OK PES</th>
                <th className={headCell}>Total Defect</th>
                <th className={headCell}>Rectified</th>
                <th className={headCell}>Sup Sign</th>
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
                  <td className={`${gridLine} px-0.5`}>
                    <div className="flex items-center gap-1">
                      <input
                        type="time"
                        aria-label={`Hour from row ${index + 1}`}
                        value={row.hourFrom}
                        readOnly={readOnly}
                        disabled={readOnly}
                        onChange={(e) => setRowField(index, "hourFrom", e.target.value)}
                        className={cellInput}
                      />
                      <span className="text-gray-500">-</span>
                      <input
                        type="time"
                        aria-label={`Hour to row ${index + 1}`}
                        value={row.hourTo}
                        readOnly={readOnly}
                        disabled={readOnly}
                        onChange={(e) => setRowField(index, "hourTo", e.target.value)}
                        className={cellInput}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      aria-label={`CHK Qty row ${index + 1}`}
                      value={row.chkQty}
                      readOnly={readOnly}
                      onKeyDown={blockNonDigitKey}
                      onChange={(e) => setRowNumber(index, "chkQty", e.target.value)}
                      className={cellInput}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select operation"
                        addNewLabel="+ Add New Process"
                        onAddNew={() => setProcessDialogRow(index)}
                        options={rowOperationOptions}
                        value={row.operationId}
                        setValue={(v) => setRowField(index, "operationId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5 [&>div>div]:mb-0`}>
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select defect"
                        addNewLabel="+ Add New Defect"
                        onAddNew={() => setDefectDialogRow(index)}
                        options={defectOptions}
                        value={row.defectId}
                        setValue={(v) => setRowField(index, "defectId", v)}
                        readOnly={readOnly}
                        className={cellSelect}
                      />
                    </div>
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      aria-label={`OK PES row ${index + 1}`}
                      value={row.okPcs}
                      readOnly={readOnly}
                      onKeyDown={blockNonDigitKey}
                      onChange={(e) => setRowNumber(index, "okPcs", e.target.value)}
                      className={cellInput}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      aria-label={`Total Defect row ${index + 1}`}
                      value={row.totalDefect}
                      readOnly={readOnly}
                      onKeyDown={blockNonDigitKey}
                      onChange={(e) => setRowNumber(index, "totalDefect", e.target.value)}
                      className={cellInput}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      aria-label={`Rectified row ${index + 1}`}
                      value={row.rectified}
                      readOnly={readOnly}
                      onChange={(e) => setRowField(index, "rectified", e.target.value)}
                      className={cellInput}
                    />
                  </td>
                  <td className={`${gridLine} px-0.5`}>
                    <input
                      aria-label={`Sup Sign row ${index + 1}`}
                      value={row.supSign}
                      readOnly={readOnly}
                      onChange={(e) => setRowField(index, "supSign", e.target.value)}
                      className={cellInput}
                    />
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
