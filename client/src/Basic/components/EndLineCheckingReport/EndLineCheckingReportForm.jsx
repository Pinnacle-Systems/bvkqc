import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Check, ListOrdered, Minus, Plus, Printer } from "lucide-react";
import {
  useAddEndLineCheckingReportMutation,
  useGetEndLineCheckingReportByIdQuery,
  useUpdateEndLineCheckingReportMutation,
} from "../../../redux/services/EndLineCheckingReportService";
import { useGetLineMasterQuery } from "../../../redux/services/LineMasterService";
import { useGetDefectQuery } from "../../../redux/services/DefectMasterService";
import { SearchableDropdown } from "../../../Inputs";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import Modal from "../../../UiComponents/Modal";
import LineMaster from "../LineMaster";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import { CAP_GROUP, DateField, HeaderCard, buildOptions, cellInput, gridLine, headCell } from "../InlineQualityReport/InlineQualityReportForm";
import {
  CODE_MAX,
  DEFAULT_HOURS,
  DEFECTS,
  DEFECT_GROUPS,
  MAX_HOURS,
  REPORT_TITLE,
  defectCodesOf,
  defectMapOf,
  defectPcsOf,
  defectPercentOf,
  hasSubs,
  hourLabel,
  showPercent,
  topDefectsOf,
  totalsOf,
} from "./options";
import printReport from "./printReport";

const TEXT_MAX = 191;
const CODE_LIST_ID = "end-line-defect-codes";
const W = { hour: 64, defect: 52, prodOutput: 78, goodPcs: 72, defectPcs: 72, defectPercent: 76 };
const TABLE_WIDTH = W.hour + DEFECTS.length * W.defect + W.prodOutput + W.goodPcs + W.defectPcs + W.defectPercent;
const TOP_ROWS = [1, 2, 3];

const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const blankHeader = () => ({
  reportDate: todayString(),
  lineId: "",
  styleNo: "",
  colour: "",
  ...Object.fromEntries(TOP_ROWS.flatMap((n) => [[`topDefect${n}`, ""], [`rootCause${n}`, ""], [`correctiveAction${n}`, ""]])),
});
const blankHour = (hourNo) => ({ hourNo, prodOutput: "", goodPcs: "", defects: {} });
const blankHours = (count) => Array.from({ length: count }, (_, i) => blankHour(i + 1));

const has = (value) => String(value ?? "").trim() !== "";
export const isBlankHour = (hour) =>
  !has(hour.prodOutput) && !has(hour.goodPcs) && Object.values(hour.defects).every((d) => !has(d.qty) && !has(d.code));

/**
 * Add / Edit / View screen of one 100% End Line Checking Report, laid out like the paper sheet:
 * date, line, style and colour; a row per working hour with the count of each defect column, the
 * production output and good pieces (defect pcs and % follow); the TOTAL row; and the Top 3 Defects
 * with their root cause and corrective action. `id` empty = new report.
 */
export default function EndLineCheckingReportForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");

  const [header, setHeader] = useState(blankHeader);
  const [hours, setHours] = useState(() => blankHours(DEFAULT_HOURS));
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [lineDialog, setLineDialog] = useState(false);

  const { data: singleData, isLoading: reportLoading } = useGetEndLineCheckingReportByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddEndLineCheckingReportMutation();
  const [updateReport] = useUpdateEndLineCheckingReportMutation();
  // Same Line Master call as the other reports (so its cached result is shared).
  const { data: lineData } = useGetLineMasterQuery({ params: { companyId: branchId }, searchParams: "" });
  // Defect codes (ST, BS ...) come from Defect Master; the CAP group holds corrective actions, not defects.
  // Same call as the other reports (so its cached result is shared).
  const { data: defectData } = useGetDefectQuery({ params: { companyId }, searchParams: "" });
  const defectCodes = useMemo(() => defectCodesOf(defectData?.data || [], [CAP_GROUP]), [defectData]);

  // Fill the form from the saved report; every hour up to the last saved one (at least 8) is shown.
  useEffect(() => {
    const report = singleData?.data;
    if (!id || !report || String(report.id) !== String(id)) return;
    const next = blankHeader();
    Object.keys(next).forEach((field) => {
      if (report[field] !== undefined && report[field] !== null) next[field] = report[field];
    });
    setHeader(next);
    const saved = report.hours || [];
    const count = Math.min(MAX_HOURS, Math.max(DEFAULT_HOURS, ...saved.map((h) => h.hourNo)));
    const list = blankHours(count);
    saved.forEach((h) => {
      if (h.hourNo < 1 || h.hourNo > count) return;
      list[h.hourNo - 1] = {
        hourNo: h.hourNo,
        prodOutput: String(h.prodOutput ?? ""),
        goodPcs: String(h.goodPcs ?? ""),
        defects: defectMapOf(h.defects),
      };
    });
    setHours(list);
  }, [id, singleData]);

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

  const totals = useMemo(() => totalsOf(hours), [hours]);

  // ---------- edits ----------
  const setHeaderField = (field) => (value) => setHeader((prev) => ({ ...prev, [field]: value }));
  const setHourField = (index, field, value) => {
    if (!/^\d{0,5}$/.test(value)) return; // whole pieces only
    setHours((prev) => prev.map((h, i) => (i === index ? { ...h, [field]: value } : h)));
  };
  const setDefect = (index, key, part, value) => {
    if (part === "qty" && !/^\d{0,5}$/.test(value)) return;
    const next = part === "code" ? value.toUpperCase().slice(0, CODE_MAX) : value;
    setHours((prev) =>
      prev.map((h, i) => {
        if (i !== index) return h;
        const cell = { qty: "", code: "", ...h.defects[key], [part]: next };
        return { ...h, defects: { ...h.defects, [key]: cell } };
      })
    );
  };
  const addHour = () => setHours((prev) => (prev.length >= MAX_HOURS ? prev : [...prev, blankHour(prev.length + 1)]));
  const lastHourBlank = isBlankHour(hours[hours.length - 1]);
  const removeLastHour = () => setHours((prev) => (prev.length <= 1 || !isBlankHour(prev[prev.length - 1]) ? prev : prev.slice(0, -1)));

  // Empty Top Defect boxes take the defect columns with the highest totals.
  const fillTopDefects = () => {
    const names = topDefectsOf(totals);
    if (names.length === 0) {
      toast.info("No defects counted yet");
      return;
    }
    setHeader((prev) => {
      const next = { ...prev };
      const free = TOP_ROWS.filter((n) => !has(prev[`topDefect${n}`]));
      const already = new Set(TOP_ROWS.map((n) => prev[`topDefect${n}`]).filter(has));
      names.filter((name) => !already.has(name)).forEach((name, i) => {
        if (free[i]) next[`topDefect${free[i]}`] = name;
      });
      return next;
    });
  };

  // ---------- save ----------
  const validate = (filled) => {
    if (!header.reportDate || !header.lineId || !has(header.styleNo) || !has(header.colour)) {
      return "Please fill all required fields...!";
    }
    if (filled.length === 0) return "Fill at least one hour";
    for (const hour of filled) {
      const at = hourLabel(hour.hourNo);
      if (!has(hour.prodOutput)) return `${at}: Prod Output is required`;
      if (!has(hour.goodPcs)) return `${at}: Good Pcs is required`;
      if (Number(hour.goodPcs) > Number(hour.prodOutput)) return `${at}: Good Pcs cannot be more than Prod Output`;
      for (const d of DEFECTS) {
        const cell = hour.defects[d.key];
        if (cell && has(cell.code) && !has(cell.qty)) return `${at}: enter the count for ${d.name} (code ${cell.code.trim()})`;
      }
    }
    for (const n of TOP_ROWS) {
      if (!has(header[`topDefect${n}`]) && (has(header[`rootCause${n}`]) || has(header[`correctiveAction${n}`]))) {
        return `Top Defect ${n}: enter the defect for its root cause / corrective action`;
      }
    }
    return null;
  };

  const saveData = async () => {
    if (saving || readOnly) return;
    const filled = hours.filter((hour) => !isBlankHour(hour));
    const error = validate(filled);
    if (error) {
      toast.error(error);
      return;
    }
    if (!(await confirmSave(Boolean(id)))) return;

    const payload = {
      id,
      companyId,
      branchId,
      reportDate: header.reportDate,
      lineId: header.lineId,
      styleNo: header.styleNo.trim(),
      colour: header.colour.trim(),
      ...Object.fromEntries(
        TOP_ROWS.flatMap((n) => [`topDefect${n}`, `rootCause${n}`, `correctiveAction${n}`]).map((f) => [f, header[f].trim()])
      ),
      hours: filled.map((hour) => ({
        hourNo: hour.hourNo,
        prodOutput: hour.prodOutput,
        goodPcs: hour.goodPcs,
        defects: DEFECTS.filter(({ key }) => has(hour.defects[key]?.qty)).map(({ key }) => ({
          defect: key,
          qty: hour.defects[key].qty,
          code: (hour.defects[key].code || "").trim(),
        })),
      })),
    };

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
      await printReport({ ...saved, defectCodes });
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

  const stickyHour = { position: "sticky", left: 0 };
  const numberInput = `${cellInput} text-center`;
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
        {/* Report details */}
        <div className="shrink-0 [&_label]:font-semibold [&_label]:text-gray-800">
          <HeaderCard title="Report Details">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 [&>div]:min-w-0 [&>div]:mb-0">
              <DateField value={header.reportDate} setValue={setHeaderField("reportDate")} readOnly={readOnly} />
              <SearchableDropdown
                name="Line"
                placeholder="Select line"
                addNewLabel="+ Add New Line"
                onAddNew={() => setLineDialog(true)}
                options={lineOptions}
                value={header.lineId}
                setValue={setHeaderField("lineId")}
                required
                readOnly={readOnly}
              />
              <StyleDropdown value={header.styleNo} setValue={setHeaderField("styleNo")} required readOnly={readOnly} />
              <ColourDropdown value={header.colour} setValue={setHeaderField("colour")} required readOnly={readOnly} />
            </div>
          </HeaderCard>
        </div>

        {/* Hourly defect grid: scrolls sideways inside its box; the headings and Hour column stay in view. */}
        <div className="flex flex-col bg-white border border-sky-300 rounded shrink-0">
          <div className="overflow-auto custom-scrollbar max-h-[62vh]">
            <table
              className="table-fixed text-[12px]"
              style={{ borderCollapse: "separate", borderSpacing: 0, width: TABLE_WIDTH, minWidth: TABLE_WIDTH }}
            >
              <colgroup>
                <col style={{ width: W.hour }} />
                {DEFECTS.map(({ key }) => (
                  <col key={key} style={{ width: W.defect }} />
                ))}
                <col style={{ width: W.prodOutput }} />
                <col style={{ width: W.goodPcs }} />
                <col style={{ width: W.defectPcs }} />
                <col style={{ width: W.defectPercent }} />
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th rowSpan={3} className={headCell} style={{ ...stickyHour, zIndex: 3 }}>Hour</th>
                  {DEFECT_GROUPS.map((group) => (
                    <th
                      key={group.group}
                      colSpan={group.subs.reduce((n, s) => n + s.items.length, 0)}
                      rowSpan={hasSubs(group) ? 1 : 2}
                      className={headCell}
                    >
                      {group.group}
                    </th>
                  ))}
                  <th rowSpan={3} className={headCell}>Prod Output</th>
                  <th rowSpan={3} className={headCell}>Good Pcs</th>
                  <th rowSpan={3} className={headCell}>Defect Pcs</th>
                  <th rowSpan={3} className={headCell}>Defect %</th>
                </tr>
                <tr>
                  {DEFECT_GROUPS.filter(hasSubs).flatMap((group) =>
                    group.subs.map((sub) => (
                      <th key={`${group.group}-${sub.name}`} colSpan={sub.items.length} className={headCell}>
                        {sub.name}
                      </th>
                    ))
                  )}
                </tr>
                <tr>
                  {DEFECTS.map((d) => (
                    <th key={d.key} className={`${headCell} !px-0 align-bottom`} title={d.name}>
                      <div
                        className="mx-auto h-[96px] leading-tight text-[10px] flex items-center"
                        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                      >
                        {d.label}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hours.map((hour, index) => {
                  const label = hourLabel(hour.hourNo);
                  const defectPcs = defectPcsOf(hour.prodOutput, hour.goodPcs);
                  const percent = defectPercentOf(defectPcs, hour.prodOutput);
                  const overGood = has(hour.goodPcs) && has(hour.prodOutput) && Number(hour.goodPcs) > Number(hour.prodOutput);
                  return (
                    <tr key={hour.hourNo}>
                      <td
                        className={`${gridLine} bg-white px-1 text-center font-semibold text-gray-700`}
                        style={{ ...stickyHour, zIndex: 2 }}
                      >
                        {label}
                      </td>
                      {DEFECTS.map((d) => {
                        const cell = hour.defects[d.key] || { qty: "", code: "" };
                        const counted = Number(cell.qty) > 0;
                        const codeMissingQty = has(cell.code) && !has(cell.qty);
                        return (
                          <td key={d.key} className={`${gridLine} px-0.5 py-0.5 ${counted ? "bg-rose-50" : ""}`} title={d.name}>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`${d.name} count ${label}`}
                              value={cell.qty}
                              readOnly={readOnly}
                              onChange={(e) => setDefect(index, d.key, "qty", e.target.value.trim())}
                              className={`${numberInput} ${counted ? "!text-rose-700 font-semibold" : ""} ${codeMissingQty ? "!border-red-400" : ""}`}
                            />
                            {(!readOnly || has(cell.code)) && (
                              <input
                                type="text"
                                list={CODE_LIST_ID}
                                aria-label={`${d.name} code ${label}`}
                                placeholder={readOnly ? "" : "code"}
                                maxLength={CODE_MAX}
                                value={cell.code}
                                readOnly={readOnly}
                                onChange={(e) => setDefect(index, d.key, "code", e.target.value)}
                                className={`${cellInput} mt-0.5 !h-5 !text-[10px] text-center uppercase placeholder:normal-case placeholder:text-gray-300`}
                              />
                            )}
                          </td>
                        );
                      })}
                      <td className={`${gridLine} px-0.5`}>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Prod Output ${label}`}
                          value={hour.prodOutput}
                          readOnly={readOnly}
                          onChange={(e) => setHourField(index, "prodOutput", e.target.value.trim())}
                          className={numberInput}
                        />
                      </td>
                      <td className={`${gridLine} px-0.5`}>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Good Pcs ${label}`}
                          title={overGood ? "More than the Prod Output" : undefined}
                          value={hour.goodPcs}
                          readOnly={readOnly}
                          onChange={(e) => setHourField(index, "goodPcs", e.target.value.trim())}
                          className={`${numberInput} ${overGood ? "!border-red-400 !bg-red-50" : ""}`}
                        />
                      </td>
                      <td className={`${gridLine} text-center text-gray-800`} data-testid={`defect-pcs-${hour.hourNo}`}>
                        {defectPcs ?? ""}
                      </td>
                      <td className={`${gridLine} text-center text-gray-800`} data-testid={`defect-percent-${hour.hourNo}`}>
                        {showPercent(percent)}
                      </td>
                    </tr>
                  );
                })}
                <tr data-testid="total-row">
                  <td className={totalCell} style={{ ...stickyHour, zIndex: 2 }}>TOTAL</td>
                  {DEFECTS.map((d) => (
                    <td key={d.key} className={`${totalCell} ${totals.defects[d.key] ? "!text-rose-700" : ""}`} title={d.name}>
                      {totals.defects[d.key] || ""}
                    </td>
                  ))}
                  <td className={totalCell}>{totals.prodOutput ?? ""}</td>
                  <td className={totalCell}>{totals.goodPcs ?? ""}</td>
                  <td className={totalCell}>{totals.defectPcs ?? ""}</td>
                  <td className={totalCell}>{showPercent(totals.defectPercent)}</td>
                </tr>
              </tbody>
            </table>
            <datalist id={CODE_LIST_ID}>
              {defectCodes.map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </datalist>
          </div>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2 px-2 py-1 border-t border-sky-200 shrink-0">
              <button
                type="button"
                onClick={addHour}
                disabled={hours.length >= MAX_HOURS}
                className="flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50 disabled:opacity-50"
              >
                <Plus size={14} />
                Add Hour
              </button>
              <button
                type="button"
                onClick={removeLastHour}
                disabled={hours.length <= 1 || !lastHourBlank}
                title={lastHourBlank ? undefined : "Clear the last hour before removing it"}
                className="flex items-center gap-1 h-7 px-3 text-[12px] border border-gray-300 text-gray-700 rounded bg-white hover:bg-gray-50 disabled:opacity-50"
              >
                <Minus size={14} />
                Remove Last Hour
              </button>
              <p className="text-[11px] text-gray-500">
                Each defect box: the count, and below it the defect code if any (ST, BS, LBC ...). Defect Pcs = Prod Output - Good Pcs.
              </p>
            </div>
          )}
        </div>

        {/* Top 3 defects, root cause, corrective action */}
        <div className="bg-white border border-gray-200 rounded-md p-3 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[12px] font-semibold text-gray-700 uppercase tracking-wide">Top 3 Defects</h3>
            {!readOnly && (
              <button
                type="button"
                onClick={fillTopDefects}
                className="flex items-center gap-1 h-7 px-3 text-[12px] border border-sky-400 text-sky-800 rounded bg-white hover:bg-sky-50"
              >
                <ListOrdered size={14} />
                Fill from totals
              </button>
            )}
          </div>
          <table className="w-full table-fixed text-[12px]" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
            <colgroup>
              <col style={{ width: 36 }} />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="[&>th]:border-t [&>th:first-child]:border-l">
                <th className={headCell}>#</th>
                <th className={headCell}>Top 3 Defects</th>
                <th className={headCell}>Root Cause</th>
                <th className={headCell}>Corrective Action Taken</th>
              </tr>
            </thead>
            <tbody>
              {TOP_ROWS.map((n) => (
                <tr key={n} className="[&>td:first-child]:border-l">
                  <td className={`${gridLine} text-center text-gray-600`}>{n}</td>
                  {[
                    [`topDefect${n}`, `Top Defect ${n}`],
                    [`rootCause${n}`, `Root Cause ${n}`],
                    [`correctiveAction${n}`, `Corrective Action ${n}`],
                  ].map(([field, label]) => (
                    <td key={field} className={`${gridLine} px-0.5 py-0.5`}>
                      <input
                        aria-label={label}
                        maxLength={TEXT_MAX}
                        value={header[field]}
                        readOnly={readOnly}
                        onChange={(e) => setHeaderField(field)(e.target.value)}
                        className={`${cellInput} !h-7 !text-[12px]`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {/* The defect code legend (printed down the side of the sheet), from Defect Master */}
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-gray-500" data-testid="defect-code-legend">
            {defectCodes.length === 0 ? (
              <span>No defect codes yet: add them in Defect Master (each defect's Code).</span>
            ) : (
              defectCodes.map(([code, name]) => (
                <span key={code}>
                  <span className="font-semibold text-gray-700">{code}</span>-{name}
                </span>
              ))
            )}
          </div>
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
    </div>
  );
}
