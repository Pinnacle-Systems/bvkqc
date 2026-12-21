import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { AlertTriangle, Check, Plus, Printer, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import {
  useAddFinalInspectionReportMutation,
  useGetFinalInspectionReportByIdQuery,
  useUpdateFinalInspectionReportMutation,
} from "../../../redux/services/FinalInspectionReportService";
import { useGetDefectQuery } from "../../../redux/services/DefectMasterService";
import { useGetStyleMasterQuery } from "../../../redux/uniformService/StyleMasterService";
import { TextInput } from "../../../Inputs";
import { StyleDropdown } from "../ReportMasterFields";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import { HeaderCard, cellInput, gridLine, headCell } from "../InlineQualityReport/InlineQualityReportForm";
import {
  AQL_LEVELS,
  AUDIT_ROUNDS,
  CATEGORIES,
  DEFAULT_AQL_MAJOR,
  DEFAULT_AQL_MINOR,
  PARTICULAR_COLUMNS,
  REPORT_TITLE,
  RESULTS,
  RESULT_STYLE,
  SHIPMENT_MODES,
  parseCartonNumbers,
  pickCartons,
  samplingOf,
  suggestedCartonsOf,
  suggestedResultOf,
  totalsOf,
} from "./options";
import printReport from "./printReport";

const TEXT_MAX = 191;
const COLOURS_MAX = 500;
const CARTON_TEXT_MAX = 1000;
const COMMENT_MAX = 5000;
const DEFECT_LIST_ID = "final-inspection-defects";
const CATEGORY_LIST_ID = "final-inspection-categories";
const START_ROWS = 3;
const MAX_DEFECT_ROWS = 50;
const KINDS = [
  ["critical", "Critical"],
  ["major", "Major"],
  ["minor", "Minor"],
];

const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const has = (value) => String(value ?? "").trim() !== "";
const digits = (max) => (value) => new RegExp(`^\\d{0,${max}}$`).test(value);
const isQty = digits(7);
const isCount = digits(5);

const blankHeader = (inspectorName = "", inspectorUserId = null) => ({
  auditDate: todayString(),
  bySea: true,
  byAir: false,
  supplierName: "",
  buyerName: "",
  styleNo: "",
  styleName: "",
  poNumber: "",
  category: "",
  inspectorName,
  inspectorUserId,
  auditRound: 1,
  orderQty: "",
  packedQty: "",
  colours: "",
});
const blankRow = () => ({ defectName: "", critical: "", major: "", minor: "" });
const blankRows = (n) => Array.from({ length: n }, blankRow);
const blankSampling = () => ({
  aqlMajor: DEFAULT_AQL_MAJOR,
  aqlMinor: DEFAULT_AQL_MINOR,
  manual: false,
  sampleSize: "",
  allowedCritical: "",
  allowedMajor: "",
  allowedMinor: "",
});
const blankCartons = () => ({ seaCartonCount: "", seaCartonNumbers: "", airCartonCount: "", airCartonNumbers: "" });

export const isBlankRow = (row) => !has(row.defectName) && !has(row.critical) && !has(row.major) && !has(row.minor);

// The sampling values in use: the inspector's own when changed by hand, else the AQL table's for the packed qty.
export const effectiveSampling = (sampling, packedQty) => {
  if (sampling.manual) return sampling;
  const plan = samplingOf(packedQty, sampling.aqlMajor, sampling.aqlMinor);
  return {
    ...sampling,
    sampleSize: plan ? String(plan.sampleSize) : "",
    allowedCritical: plan ? String(plan.allowedCritical) : "",
    allowedMajor: plan ? String(plan.allowedMajor) : "",
    allowedMinor: plan ? String(plan.allowedMinor) : "",
  };
};

const Label = ({ children, required }) => (
  <label className="block text-xs font-medium text-gray-600 mb-1.5">
    {children}
    {required && <span className="text-red-500">*</span>}
  </label>
);
const fieldClass = (readOnly) =>
  `w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-sm ${
    readOnly ? "bg-gray-100 text-gray-500" : "bg-white hover:border-gray-400"
  }`;

const NumberField = ({ name, value, onChange, required, readOnly }) => (
  <div className="mb-3 w-full">
    <Label required={required}>{name}</Label>
    <input
      type="text"
      inputMode="numeric"
      aria-label={name}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange(e.target.value.trim())}
      className={fieldClass(readOnly)}
    />
  </div>
);

const Toggle = ({ active, onClick, readOnly, children, label }) => (
  <button
    type="button"
    aria-pressed={active}
    aria-label={label}
    disabled={readOnly}
    onClick={onClick}
    className={`h-[30px] px-3 text-[12px] border rounded ${
      active ? "bg-sky-600 border-sky-600 text-white" : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
    } disabled:cursor-default ${readOnly && !active ? "opacity-60" : ""}`}
  >
    {children}
  </button>
);

/**
 * Add / Edit / View screen of one Final Inspection Report, laid out like the BVK paper sheet:
 * order details, the packing particulars checked, the defects found (critical / major / minor), the AQL
 * sampling (pieces checked and defects allowed, from the ISO 2859-1 table for the packed qty), the cartons
 * drawn for each shipment mode, general comments and the inspection result. `id` empty = new report.
 */
export default function FinalInspectionReportForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const sessionId = sessionStorage.getItem("sessionId");
  const companyId = secureLocalStorage.getItem(sessionId + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionId + "currentBranchId");
  const currentUserId = Number(secureLocalStorage.getItem(sessionId + "userId")) || null;
  const currentUsername = String(secureLocalStorage.getItem(sessionId + "username") || "").trim();

  const [header, setHeader] = useState(() => blankHeader(currentUsername.toUpperCase(), currentUserId));
  const [particulars, setParticulars] = useState([]);
  const [rows, setRows] = useState(() => blankRows(START_ROWS));
  const [sampling, setSampling] = useState(blankSampling);
  const [cartons, setCartons] = useState(blankCartons);
  const [generalComments, setGeneralComments] = useState("");
  // null = follow the result the counts point to
  const [chosenResult, setChosenResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);

  const { data: singleData, isLoading: reportLoading } = useGetFinalInspectionReportByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddFinalInspectionReportMutation();
  const [updateReport] = useUpdateFinalInspectionReportMutation();
  const { data: defectData } = useGetDefectQuery({ params: { companyId }, searchParams: "" });
  // Same call as the Style dropdown (shared cache): its description fills an empty Style Name.
  const { data: styleData } = useGetStyleMasterQuery({ params: { companyId, active: true }, searchParams: "" });

  // Fill the form from the saved report.
  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    const next = blankHeader();
    Object.keys(next).forEach((field) => {
      if (report[field] !== undefined && report[field] !== null) next[field] = typeof next[field] === "string" ? String(report[field]) : report[field];
    });
    setHeader(next);
    setParticulars(report.particulars || []);
    const saved = (report.defects || []).map((d) => ({
      defectName: d.defectName || "",
      critical: d.critical ? String(d.critical) : "",
      major: d.major ? String(d.major) : "",
      minor: d.minor ? String(d.minor) : "",
    }));
    setRows(saved.length ? saved : blankRows(START_ROWS));
    const stored = {
      aqlMajor: report.aqlMajor || DEFAULT_AQL_MAJOR,
      aqlMinor: report.aqlMinor || DEFAULT_AQL_MINOR,
      sampleSize: String(report.sampleSize ?? ""),
      allowedCritical: String(report.allowedCritical ?? ""),
      allowedMajor: String(report.allowedMajor ?? ""),
      allowedMinor: String(report.allowedMinor ?? ""),
    };
    // Values that differ from the AQL table were changed by hand: keep them.
    const table = effectiveSampling({ ...stored, manual: false }, report.packedQty);
    const manual = ["sampleSize", "allowedCritical", "allowedMajor", "allowedMinor"].some((f) => table[f] !== stored[f]);
    setSampling({ ...stored, manual });
    setCartons({
      seaCartonCount: report.seaCartonCount ? String(report.seaCartonCount) : "",
      seaCartonNumbers: report.seaCartonNumbers || "",
      airCartonCount: report.airCartonCount ? String(report.airCartonCount) : "",
      airCartonNumbers: report.airCartonNumbers || "",
    });
    setGeneralComments(report.generalComments || "");
    setChosenResult(report.result || null);
  }, [id, singleData]);

  const defectNames = useMemo(
    () => [...new Set((defectData?.data || []).filter((d) => d.active !== false).map((d) => d.name).filter(Boolean))],
    [defectData]
  );

  const plan = useMemo(() => samplingOf(header.packedQty, sampling.aqlMajor, sampling.aqlMinor), [header.packedQty, sampling.aqlMajor, sampling.aqlMinor]);
  const used = useMemo(() => effectiveSampling(sampling, header.packedQty), [sampling, header.packedQty]);
  const totals = useMemo(() => totalsOf(rows), [rows]);
  const allowed = { critical: used.allowedCritical, major: used.allowedMajor, minor: used.allowedMinor };
  const samplingReady = has(used.allowedCritical) && has(used.allowedMajor) && has(used.allowedMinor);
  const suggestedResult = samplingReady ? suggestedResultOf(totals, allowed) : null;
  const result = chosenResult || suggestedResult;
  const overAllowed = suggestedResult === "FAIL";
  const passOverAllowed = result === "PASS" && overAllowed;

  const modes = SHIPMENT_MODES.filter(([, , flag]) => header[flag]);
  const cartonInfo = Object.fromEntries(
    SHIPMENT_MODES.map(([mode]) => [mode, parseCartonNumbers(cartons[`${mode}CartonNumbers`], cartons[`${mode}CartonCount`])])
  );
  const totalCartons = modes.reduce((sum, [mode]) => sum + (Number(cartons[`${mode}CartonCount`]) || 0), 0);

  // ---------- edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setQty = (field) => (value) => {
    if (isQty(value)) setHeaderField(field)(value);
  };
  const setStyle = (styleNo) =>
    setHeader((prev) => {
      const style = (styleData?.data || []).find((s) => s.styleNo === styleNo);
      const styleName = !has(prev.styleName) && style?.description ? String(style.description).toUpperCase() : prev.styleName;
      return { ...prev, styleNo, styleName };
    });
  const setInspector = (value) => setHeader((prev) => ({ ...prev, inspectorName: value, inspectorUserId: null }));
  const toggleMode = (flag) => setHeader((prev) => ({ ...prev, [flag]: !prev[flag] }));
  const toggleParticular = (key) =>
    setParticulars((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const setRowField = (index, field, value) => {
    if (field !== "defectName" && !isCount(value)) return;
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };
  const addRow = () => setRows((prev) => (prev.length >= MAX_DEFECT_ROWS ? prev : [...prev, blankRow()]));
  const removeRow = (index) => setRows((prev) => (prev.length <= 1 ? [blankRow()] : prev.filter((_, i) => i !== index)));

  const setAql = (field) => (value) => setSampling((prev) => ({ ...prev, [field]: value }));
  // Changing a sampling value by hand starts from the values in use.
  const setSamplingValue = (field) => (value) => {
    if (!isQty(value)) return;
    setSampling((prev) => ({ ...effectiveSampling(prev, header.packedQty), manual: true, [field]: value }));
  };
  const resetSampling = () => setSampling((prev) => ({ ...prev, manual: false }));

  const setCartonField = (field) => (value) => {
    if (field.endsWith("Count") && !isCount(value)) return;
    if (field.endsWith("Numbers") && value.length > CARTON_TEXT_MAX) return;
    setCartons((prev) => ({ ...prev, [field]: value }));
  };
  const pickRandom = (mode) => {
    const count = Number(cartons[`${mode}CartonCount`]);
    if (!count) {
      toast.info("Enter the number of cartons first");
      return;
    }
    setCartonField(`${mode}CartonNumbers`)(pickCartons(count, suggestedCartonsOf(count)).join(", "));
  };

  // ---------- save ----------
  const validate = (filledRows) => {
    const required = [header.auditDate, header.supplierName, header.buyerName, header.styleNo, header.poNumber, header.inspectorName, header.colours, header.orderQty, header.packedQty];
    if (!required.every(has)) return "Please fill all required fields...!";
    if (!header.bySea && !header.byAir) return "Tick SEA or AIR";
    if (Number(header.packedQty) < 1) return "Packed Qty must be at least 1";
    for (const [index, row] of filledRows.entries()) {
      const at = `Defect ${index + 1}`;
      if (!has(row.defectName)) return `${at}: enter the defect type`;
      if (!KINDS.some(([kind]) => Number(row[kind]) > 0)) return `${at} (${row.defectName.trim()}): enter the critical, major or minor count`;
    }
    if (!has(used.sampleSize) || Number(used.sampleSize) < 1) return "Total Pieces Checked is required";
    if (Number(used.sampleSize) > Number(header.packedQty)) return "Total Pieces Checked cannot be more than the Packed Qty";
    if (!samplingReady) return "Enter the allowed defects";
    for (const [mode, label] of modes) {
      if (!(Number(cartons[`${mode}CartonCount`]) > 0)) return `${label}: number of cartons is required`;
      if (cartonInfo[mode].error) return `${label}: ${cartonInfo[mode].error}`;
    }
    if (!result) return "Choose the inspection result";
    if (passOverAllowed && !has(generalComments)) {
      return "Defects are over the allowed count: write in General Comments why the lot is passed";
    }
    return null;
  };

  const saveData = async () => {
    if (saving || readOnly) return;
    const filledRows = rows.filter((row) => !isBlankRow(row));
    const error = validate(filledRows);
    if (error) {
      toast.error(error);
      return;
    }
    if (!(await confirmSave(Boolean(id)))) return;

    const trim = (value) => String(value ?? "").trim();
    const payload = {
      id,
      companyId,
      branchId,
      ...header,
      supplierName: trim(header.supplierName),
      buyerName: trim(header.buyerName),
      styleNo: trim(header.styleNo),
      styleName: trim(header.styleName),
      poNumber: trim(header.poNumber),
      category: trim(header.category),
      inspectorName: trim(header.inspectorName),
      colours: trim(header.colours),
      particulars,
      defects: filledRows.map((row) => ({ defectName: trim(row.defectName), critical: row.critical, major: row.major, minor: row.minor })),
      aqlMajor: used.aqlMajor,
      aqlMinor: used.aqlMinor,
      sampleSize: used.sampleSize,
      allowedCritical: used.allowedCritical,
      allowedMajor: used.allowedMajor,
      allowedMinor: used.allowedMinor,
      ...Object.fromEntries(
        SHIPMENT_MODES.flatMap(([mode, , flag]) => [
          [`${mode}CartonCount`, header[flag] ? cartons[`${mode}CartonCount`] : ""],
          [`${mode}CartonNumbers`, header[flag] ? trim(cartons[`${mode}CartonNumbers`]) : ""],
        ])
      ),
      generalComments: trim(generalComments),
      result,
    };

    setSaving(true);
    try {
      const response = await (id ? updateReport(payload) : addReport(payload)).unwrap();
      if (response?.statusCode === 1) {
        toast.error(response?.message || "Something went wrong!");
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

  const numberCell = `${cellInput} text-center !h-7 !text-[12px]`;
  const totalCell = `${gridLine} bg-sky-50 text-center font-semibold text-sky-900 px-1 py-1`;

  return (
    <div onKeyDown={handleKeyDown} className="px-1 h-full flex flex-col">
      {/* Title and actions */}
      <div className="w-full flex flex-wrap justify-between gap-2 my-1 md:my-2 py-1 bg-white px-2 items-center shrink-0">
        <div className="flex items-baseline gap-2">
          <h1 className="text-[17px] font-bold text-gray-800">{REPORT_TITLE}</h1>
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
          {readOnly && (
            <button
              type="button"
              disabled={printing || !singleData?.data}
              onClick={print}
              className="px-3 py-1 hover:bg-gray-700 hover:text-white rounded text-gray-700 border border-gray-600 flex items-center gap-1 text-xs disabled:opacity-50"
            >
              <Printer size={14} />
              {printing ? "Preparing..." : "Print"}
            </button>
          )}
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

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-2">
        {/* Order details */}
        <div className="shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
          <HeaderCard title="Audit Details">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 [&>div]:min-w-0">
              <div className="mb-3 w-full">
                <Label required>Audit Date</Label>
                <input
                  type="date"
                  aria-label="Audit Date"
                  value={header.auditDate}
                  readOnly={readOnly}
                  disabled={readOnly}
                  onChange={(e) => setHeaderField("auditDate")(e.target.value)}
                  className={fieldClass(readOnly)}
                />
              </div>
              <TextInput name="Supplier Name" value={header.supplierName} setValue={setHeaderField("supplierName")} required readOnly={readOnly} />
              <TextInput name="Buyer Name" value={header.buyerName} setValue={setHeaderField("buyerName")} required readOnly={readOnly} />
              <TextInput name="PO Number" value={header.poNumber} setValue={setHeaderField("poNumber")} required readOnly={readOnly} />
              <StyleDropdown name="Style No" value={header.styleNo} setValue={setStyle} required readOnly={readOnly} />
              <TextInput name="Style Name" value={header.styleName} setValue={setHeaderField("styleName")} readOnly={readOnly} />
              <div className="mb-3 w-full">
                <Label>Category</Label>
                <input
                  aria-label="Category"
                  list={CATEGORY_LIST_ID}
                  maxLength={TEXT_MAX}
                  value={header.category}
                  readOnly={readOnly}
                  placeholder="Category"
                  onChange={(e) => setHeaderField("category")(e.target.value.toUpperCase())}
                  className={fieldClass(readOnly)}
                />
                <datalist id={CATEGORY_LIST_ID}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <TextInput name="Inspector" value={header.inspectorName} setValue={setInspector} required readOnly={readOnly} />
              <NumberField name="Order Qty" value={header.orderQty} onChange={setQty("orderQty")} required readOnly={readOnly} />
              <NumberField name="Packed Qty" value={header.packedQty} onChange={setQty("packedQty")} required readOnly={readOnly} />
              <div className="mb-3 w-full">
                <Label required>Audit Round</Label>
                <div className="flex gap-1">
                  {AUDIT_ROUNDS.map(([value, label]) => (
                    <Toggle
                      key={value}
                      active={Number(header.auditRound) === value}
                      onClick={() => setHeaderField("auditRound")(value)}
                      readOnly={readOnly}
                      label={`Audit Round ${label}`}
                    >
                      {label}
                    </Toggle>
                  ))}
                </div>
              </div>
              <div className="mb-3 w-full">
                <Label required>Shipment</Label>
                <div className="flex gap-1">
                  {SHIPMENT_MODES.map(([mode, label, flag]) => (
                    <Toggle key={mode} active={header[flag]} onClick={() => toggleMode(flag)} readOnly={readOnly} label={`Shipment ${label}`}>
                      {label}
                    </Toggle>
                  ))}
                </div>
              </div>
            </div>
            <div className="[&>div]:mb-0">
              <TextInput
                name="Colours"
                value={header.colours}
                setValue={(value) => setHeaderField("colours")(value.slice(0, COLOURS_MAX))}
                required
                readOnly={readOnly}
                placeholder="Colours of the lot, e.g. CLASSIC NAVY, IRON GREY"
              />
            </div>
          </HeaderCard>
        </div>

        {/* Particulars */}
        <div className="shrink-0">
          <HeaderCard title="Particulars">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-1">
              {PARTICULAR_COLUMNS.map((column, c) => (
                <div key={c} className="flex flex-col gap-1">
                  {column.map(([key, label]) => (
                    <label key={key} className={`flex items-center gap-2 text-[12px] text-gray-800 ${readOnly ? "" : "cursor-pointer"}`}>
                      <input
                        type="checkbox"
                        checked={particulars.includes(key)}
                        disabled={readOnly}
                        onChange={() => toggleParticular(key)}
                        className="h-4 w-4 accent-sky-600"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </HeaderCard>
        </div>

        {/* Defects */}
        <div className="bg-white border border-sky-300 rounded shrink-0">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full table-fixed text-[12px] min-w-[560px]" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
              <colgroup>
                <col style={{ width: 52 }} />
                <col />
                <col style={{ width: 96 }} />
                <col style={{ width: 96 }} />
                <col style={{ width: 96 }} />
                {!readOnly && <col style={{ width: 40 }} />}
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan={2} className={headCell}>S.No</th>
                  <th rowSpan={2} className={headCell}>Defects Type</th>
                  <th colSpan={3} className={headCell}>Number of Defects</th>
                  {!readOnly && <th rowSpan={2} className={headCell} />}
                </tr>
                <tr>
                  {KINDS.map(([kind, label]) => (
                    <th key={kind} className={headCell}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    <td className={`${gridLine} text-center text-gray-600`}>{index + 1}</td>
                    <td className={`${gridLine} px-0.5 py-0.5`}>
                      <input
                        aria-label={`Defect type ${index + 1}`}
                        list={DEFECT_LIST_ID}
                        maxLength={TEXT_MAX}
                        value={row.defectName}
                        readOnly={readOnly}
                        onChange={(e) => setRowField(index, "defectName", e.target.value.toUpperCase())}
                        className={`${cellInput} !h-7 !text-[12px]`}
                      />
                    </td>
                    {KINDS.map(([kind, label]) => (
                      <td key={kind} className={`${gridLine} px-0.5 py-0.5`}>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`${label} ${index + 1}`}
                          value={row[kind]}
                          readOnly={readOnly}
                          onChange={(e) => setRowField(index, kind, e.target.value.trim())}
                          className={numberCell}
                        />
                      </td>
                    ))}
                    {!readOnly && (
                      <td className={`${gridLine} text-center`}>
                        <button
                          type="button"
                          title="Remove row"
                          aria-label={`Remove defect ${index + 1}`}
                          onClick={() => removeRow(index)}
                          className="p-1 text-gray-400 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                <tr data-testid="observed-row">
                  <td colSpan={2} className={`${totalCell} !text-right pr-2`}>TOTAL DEFECTS OBSERVED</td>
                  {KINDS.map(([kind]) => {
                    const over = samplingReady && totals[kind] > Number(allowed[kind]);
                    return (
                      <td key={kind} className={`${totalCell} ${over ? "!bg-red-50 !text-red-700" : ""}`} data-testid={`observed-${kind}`}>
                        {totals[kind]}
                      </td>
                    );
                  })}
                  {!readOnly && <td className={totalCell} />}
                </tr>
                <tr data-testid="allowed-row">
                  <td colSpan={2} className={`${totalCell} !text-right pr-2`}>TOTAL DEFECTS ALLOWED</td>
                  {KINDS.map(([kind]) => (
                    <td key={kind} className={totalCell} data-testid={`allowed-${kind}`}>{allowed[kind]}</td>
                  ))}
                  {!readOnly && <td className={totalCell} />}
                </tr>
              </tbody>
            </table>
            <datalist id={DEFECT_LIST_ID}>
              {defectNames.map((name) => (
                <option key={name} value={name.toUpperCase()} />
              ))}
            </datalist>
          </div>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 px-2 py-1 border-t border-sky-200">
              <button
                type="button"
                onClick={addRow}
                disabled={rows.length >= MAX_DEFECT_ROWS}
                className="flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50 disabled:opacity-50"
              >
                <Plus size={14} />
                Add Defect
              </button>
              <p className="text-[11px] text-gray-500">Pick the defect type from Defect Master or type it; leave a count empty for none.</p>
            </div>
          )}
        </div>

        {/* AQL sampling */}
        <div className="shrink-0">
          <HeaderCard title="AQL Sampling">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-x-3 [&>div]:min-w-0">
              {[
                ["aqlMajor", "AQL (Major)"],
                ["aqlMinor", "AQL (Minor)"],
              ].map(([field, label]) => (
                <div key={field} className="mb-3 w-full">
                  <Label required>{label}</Label>
                  <select
                    aria-label={label}
                    value={sampling[field]}
                    disabled={readOnly}
                    onChange={(e) => setAql(field)(e.target.value)}
                    className={fieldClass(readOnly)}
                  >
                    {AQL_LEVELS.map((level) => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </div>
              ))}
              <NumberField name="Total Pieces Checked" value={used.sampleSize} onChange={setSamplingValue("sampleSize")} required readOnly={readOnly} />
              <NumberField name="Allowed Critical" value={used.allowedCritical} onChange={setSamplingValue("allowedCritical")} required readOnly={readOnly} />
              <NumberField name="Allowed Major" value={used.allowedMajor} onChange={setSamplingValue("allowedMajor")} required readOnly={readOnly} />
              <NumberField name="Allowed Minor" value={used.allowedMinor} onChange={setSamplingValue("allowedMinor")} required readOnly={readOnly} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500" data-testid="sampling-note">
              {sampling.manual ? (
                <>
                  <span className="text-amber-700">Changed by hand.</span>
                  {plan && (
                    <span>
                      AQL table: {plan.sampleSize} pcs, allowed {plan.allowedCritical} / {plan.allowedMajor} / {plan.allowedMinor}.
                    </span>
                  )}
                  {!readOnly && (
                    <button type="button" onClick={resetSampling} className="flex items-center gap-1 text-sky-700 hover:underline">
                      <RotateCcw size={12} />
                      Use AQL table
                    </button>
                  )}
                </>
              ) : plan ? (
                <span>
                  From the AQL table (ISO 2859-1, general level II): packed qty {header.packedQty} is code letter {plan.letter}, {plan.sampleSize} pieces to check.
                </span>
              ) : (
                <span>Enter the Packed Qty: the pieces to check and the defects allowed come from the AQL table.</span>
              )}
            </div>
          </HeaderCard>
        </div>

        {/* Cartons */}
        <div className="shrink-0">
          <HeaderCard title="Selected Carton Numbers">
            {modes.length === 0 ? (
              <p className="text-[12px] text-gray-500">Tick SEA or AIR in Audit Details.</p>
            ) : (
              <table className="w-full table-fixed text-[12px]" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
                <colgroup>
                  <col style={{ width: 64 }} />
                  <col style={{ width: 110 }} />
                  <col />
                  <col style={{ width: 90 }} />
                </colgroup>
                <thead>
                  <tr className="[&>th]:border-t [&>th:first-child]:border-l">
                    <th className={headCell}>Mode</th>
                    <th className={headCell}>No. of Cartons</th>
                    <th className={headCell}>Carton Numbers Drawn</th>
                    <th className={headCell}>Drawn</th>
                  </tr>
                </thead>
                <tbody>
                  {modes.map(([mode, label]) => {
                    const info = cartonInfo[mode];
                    const count = cartons[`${mode}CartonCount`];
                    return (
                      <tr key={mode} className="[&>td:first-child]:border-l">
                        <td className={`${gridLine} text-center font-semibold text-gray-700`}>{label}</td>
                        <td className={`${gridLine} px-0.5 py-0.5`}>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`${label} cartons`}
                            value={count}
                            readOnly={readOnly}
                            onChange={(e) => setCartonField(`${mode}CartonCount`)(e.target.value.trim())}
                            className={numberCell}
                          />
                        </td>
                        <td className={`${gridLine} px-0.5 py-0.5`}>
                          <div className="flex items-center gap-1">
                            <input
                              aria-label={`${label} carton numbers`}
                              placeholder={readOnly ? "" : "e.g. 1, 4, 6, 10, 11 / 2, 5, 9"}
                              value={cartons[`${mode}CartonNumbers`]}
                              readOnly={readOnly}
                              onChange={(e) => setCartonField(`${mode}CartonNumbers`)(e.target.value)}
                              className={`${cellInput} !h-7 !text-[12px] ${info.error ? "!border-red-400 !bg-red-50" : ""}`}
                            />
                            {!readOnly && (
                              <button
                                type="button"
                                title={`Draw ${suggestedCartonsOf(count) || "√n"} cartons at random`}
                                aria-label={`Draw ${label} cartons`}
                                onClick={() => pickRandom(mode)}
                                className="shrink-0 h-7 px-2 border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50"
                              >
                                <Shuffle size={13} />
                              </button>
                            )}
                          </div>
                          {info.error && <p className="text-[11px] text-red-600 mt-0.5">{info.error}</p>}
                        </td>
                        <td className={`${gridLine} text-center text-gray-800`} data-testid={`${mode}-drawn`}>
                          {info.error ? "" : info.count || ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-gray-500">
              <span data-testid="total-cartons">
                Total Number of Cartons: <span className="font-semibold text-gray-800">{totalCartons || ""}</span>
              </span>
              {!readOnly && <span>Usually √ of the cartons is drawn (5 of 25). Groups can be split with "/".</span>}
            </div>
          </HeaderCard>
        </div>

        {/* Comments and result */}
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-2 gap-2">
          <HeaderCard title="General Comments">
            <textarea
              aria-label="General Comments"
              rows={4}
              maxLength={COMMENT_MAX}
              value={generalComments}
              readOnly={readOnly}
              onChange={(e) => setGeneralComments(e.target.value)}
              className={`${fieldClass(readOnly)} resize-y ${passOverAllowed && !has(generalComments) ? "!border-amber-500" : ""}`}
            />
          </HeaderCard>
          <HeaderCard title="Inspection Result">
            <div className="flex flex-wrap items-center gap-2">
              {RESULTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={result === value}
                  disabled={readOnly}
                  onClick={() => setChosenResult(value)}
                  className={`h-9 w-24 border-2 rounded font-bold text-[13px] tracking-wide ${
                    result === value ? RESULT_STYLE[value] : "bg-white border-gray-300 text-gray-500 hover:bg-gray-50"
                  } disabled:cursor-default`}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="mt-2 text-[11px] text-gray-500" data-testid="result-note">
              {suggestedResult ? (
                <span>
                  The counts point to <span className="font-semibold">{suggestedResult}</span>
                  {overAllowed ? " (defects over the allowed count)." : " (defects within the allowed count)."}
                  {!readOnly && chosenResult && chosenResult !== suggestedResult && (
                    <button type="button" onClick={() => setChosenResult(null)} className="ml-2 text-sky-700 hover:underline">
                      Use {suggestedResult}
                    </button>
                  )}
                </span>
              ) : (
                <span>The result follows the defect counts once the sampling is filled.</span>
              )}
            </div>
            {passOverAllowed && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-700">
                <AlertTriangle size={13} />
                Passed with defects over the allowed count: write the reason in General Comments.
              </p>
            )}
          </HeaderCard>
        </div>
      </div>
    </div>
  );
}
