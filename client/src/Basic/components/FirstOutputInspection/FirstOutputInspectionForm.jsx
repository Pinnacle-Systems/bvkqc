import React, { useEffect, useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useAddFirstOutputInspectionMutation,
  useGetFirstOutputInspectionByIdQuery,
  useUpdateFirstOutputInspectionMutation,
} from "../../../redux/services/FirstOutputInspectionService";
import { useGetEmployeeQuery } from "../../../redux/services/EmployeeMasterService";
import { SearchableDropdown, TextArea, TextInput } from "../../../Inputs";
import { ColourDropdown, StyleDropdown } from "../ReportMasterFields";
import { confirmSave } from "../../../ReusableComponents/ConfirmDialog";
import Loader from "../Loader";
import { DateField, HeaderCard, buildOptions } from "../InlineQualityReport/InlineQualityReportForm";
import { ReportToolbar } from "../ReportUi";
import {
  DEVIATION_NOTE,
  FIRST_OF_BULK,
  INSPECTION_TYPES,
  PRODUCTION_STATUSES,
  RESULTS,
  defectPercentOf,
} from "./options";
import printReport from "./printReport";

const todayString = () => {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
};

const emptyReport = () => ({
  inspectionType: "",
  reportDate: todayString(),
  styleNo: "",
  colour: "",
  poNo: "",
  orderQty: "",
  nqaId: "",
  qaId: "",
  productionStatus: "",
  pcsChecked: "",
  defectivePcs: "",
  firstOfBulk: [],
  observations: "",
  measurement: "",
  correctiveAction: "",
  qaComments: "",
  result: "",
  resubmission: null,
  headOfProductionId: "",
  qcId: "",
});

const blockNonDigitKey = (event) => {
  if (["e", "E", "+", "-", ".", ","].includes(event.key)) event.preventDefault();
};

const inputClass = (readOnly) =>
  `w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 shadow-sm touch:py-2.5 touch:text-[14px] ${
    readOnly ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "bg-white hover:border-gray-400"
  }`;

const FieldLabel = ({ children, required }) => (
  <span className="block text-xs font-medium text-gray-600 mb-1.5 touch:text-[13px]">
    {children}
    {required && <span className="text-red-500">*</span>}
  </span>
);

// Whole-number box (Order Qty, Pcs Checked, Defective Pcs).
const NumberField = ({ name, value, setValue, readOnly, required }) => (
  <label className="block mb-3 w-full">
    <FieldLabel required={required}>{name}</FieldLabel>
    <input
      type="number"
      min="0"
      step="1"
      inputMode="numeric"
      aria-label={name}
      value={value}
      readOnly={readOnly}
      onKeyDown={blockNonDigitKey}
      onChange={(e) => /^\d*$/.test(e.target.value) && setValue(e.target.value)}
      className={inputClass(readOnly)}
    />
  </label>
);

// The tick boxes of the paper sheet: one choice (radio) or several (checkbox), shown as pills.
const Choices = ({ name, options, isChecked, onPick, multiple = false, readOnly, required }) => (
  <fieldset className="mb-3 min-w-0">
    <legend className="contents">
      <FieldLabel required={required}>{name}</FieldLabel>
    </legend>
    <div className="flex flex-wrap gap-1.5 touch:gap-2">
      {options.map((option) => {
        const checked = isChecked(option.value);
        return (
          <label
            key={String(option.value)}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-md select-none touch:px-4 touch:py-2.5 touch:text-[14px] touch:rounded-lg touch:gap-2 ${
              checked ? "border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold" : "border-gray-300 bg-white text-gray-700"
            } ${readOnly ? "cursor-not-allowed opacity-80" : "cursor-pointer hover:border-indigo-400"}`}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              checked={checked}
              disabled={readOnly}
              onChange={() => onPick(option.value)}
              className="accent-indigo-600 touch:w-5 touch:h-5"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  </fieldset>
);

/**
 * Add / Edit / View screen of one First Output / Mid Inspection Report, laid out like the paper sheet:
 * inspection details, production check, the four written sections, then result and sign-off.
 * `id` empty = new report. onClose() leaves the screen; onSaved() after a successful save.
 */
export default function FirstOutputInspectionForm({ id = "", readOnly = false, onClose, onSaved, onEdit }) {
  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");
  const branchId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "currentBranchId");

  const [report, setReport] = useState(emptyReport);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);

  const { data: singleData, isLoading: reportLoading } = useGetFirstOutputInspectionByIdQuery(id, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const [addReport] = useAddFirstOutputInspectionMutation();
  const [updateReport] = useUpdateFirstOutputInspectionMutation();
  // Same call as the Employee Master screen, so the cached list is shared.
  const { data: employeeData } = useGetEmployeeQuery({ params: { companyId, branchId }, searchParams: "" });

  // Fill the form from the saved report.
  useEffect(() => {
    const saved = singleData?.data;
    if (!id || !saved || String(saved.id) !== String(id)) return;
    setReport({
      inspectionType: saved.inspectionType || "",
      reportDate: saved.reportDate || todayString(),
      styleNo: saved.styleNo || "",
      colour: saved.colour || "",
      poNo: saved.poNo || "",
      orderQty: saved.orderQty === null || saved.orderQty === undefined ? "" : String(saved.orderQty),
      nqaId: saved.nqaId ?? "",
      qaId: saved.qaId ?? "",
      productionStatus: saved.productionStatus || "",
      pcsChecked: String(saved.pcsChecked ?? ""),
      defectivePcs: String(saved.defectivePcs ?? ""),
      firstOfBulk: saved.firstOfBulk || [],
      observations: saved.observations || "",
      measurement: saved.measurement || "",
      correctiveAction: saved.correctiveAction || "",
      qaComments: saved.qaComments || "",
      result: saved.result || "",
      resubmission: typeof saved.resubmission === "boolean" ? saved.resubmission : null,
      headOfProductionId: saved.headOfProductionId ?? "",
      qcId: saved.qcId ?? "",
    });
  }, [id, singleData]);

  const setField = (field) => (value) => setReport((prev) => ({ ...prev, [field]: value }));
  const toggleBulk = (stage) =>
    setReport((prev) => ({
      ...prev,
      firstOfBulk: prev.firstOfBulk.includes(stage)
        ? prev.firstOfBulk.filter((s) => s !== stage)
        : [...prev.firstOfBulk, stage],
    }));

  const defectPercent = defectPercentOf(report.pcsChecked, report.defectivePcs);

  // Every employee can be picked; an inactive one stays listed only where it is already chosen.
  const employeeOptions = useMemo(() => {
    const chosen = new Set(
      [report.nqaId, report.qaId, report.headOfProductionId, report.qcId].map(String).filter((v) => v && v !== "undefined")
    );
    return buildOptions(employeeData?.data || [], {
      qualifies: () => true,
      chosen,
      valueOf: (e) => e.id,
      labelOf: (e) => e.name,
      activeOf: (e) => e.active !== false,
    });
  }, [employeeData, report.nqaId, report.qaId, report.headOfProductionId, report.qcId]);

  const employeeField = (name, field) => (
    <SearchableDropdown
      name={name}
      placeholder={`Select ${name}`}
      options={employeeOptions}
      value={report[field]}
      setValue={setField(field)}
      readOnly={readOnly}
    />
  );

  // ---------- save ----------
  const saveData = async () => {
    if (saving || readOnly) return;

    const missing = [
      [!report.inspectionType, "Select First Output or Mid Inspection"],
      [!report.reportDate || !report.styleNo.trim() || !report.colour.trim(), "Please fill all required fields...!"],
      [!report.productionStatus, "Production Status is required"],
      [report.pcsChecked === "" || Number(report.pcsChecked) === 0, "Pcs Checked must be above 0"],
      [report.defectivePcs === "", "Defective Pcs is required"],
      [report.defectivePcs !== "" && Number(report.defectivePcs) > Number(report.pcsChecked), "Defective Pcs cannot be more than Pcs Checked"],
      [!report.result, "Result is required"],
      [report.resubmission === null, "Resubmission Required is required"],
    ].find(([isMissing]) => isMissing);
    if (missing) {
      toast.error(missing[1]);
      return;
    }

    if (!(await confirmSave(Boolean(id)))) return;

    const payload = {
      id,
      companyId,
      branchId,
      ...report,
      styleNo: report.styleNo.trim(),
      colour: report.colour.trim(),
      poNo: report.poNo.trim(),
      orderQty: report.orderQty === "" ? "" : Number(report.orderQty),
      pcsChecked: Number(report.pcsChecked),
      defectivePcs: Number(report.defectivePcs),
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
    } catch (error) {
      toast.error(error?.data?.message || "Something went wrong!");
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
    } catch (error) {
      toast.error("Could not create the PDF");
    } finally {
      setPrinting(false);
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
    <div onKeyDown={handleKeyDown} className="px-1 h-full flex flex-col">
      <ReportToolbar
        title="First Output / Mid Inspection Report"
        subtitle={title}
        readOnly={readOnly}
        isEdit={Boolean(id)}
        saving={saving}
        onClose={onClose}
        onEdit={onEdit}
        onSave={saveData}
        onPrint={readOnly && id ? print : undefined}
        printing={printing}
        printDisabled={!singleData?.data}
      />

      <div className="flex-1 min-h-0 overflow-auto custom-scrollbar flex flex-col gap-2 pb-2 [&_label]:text-gray-800">
        <HeaderCard title="Inspection Details">
          <Choices
            name="Inspection"
            required
            options={INSPECTION_TYPES}
            isChecked={(value) => report.inspectionType === value}
            onPick={setField("inspectionType")}
            readOnly={readOnly}
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-2 sm:gap-x-3 [&>*]:min-w-0">
            <DateField value={report.reportDate} setValue={setField("reportDate")} readOnly={readOnly} />
            <StyleDropdown name="Style" value={report.styleNo} setValue={setField("styleNo")} required readOnly={readOnly} />
            <ColourDropdown name="Colour" value={report.colour} setValue={setField("colour")} required readOnly={readOnly} />
            <TextInput name="PO" value={report.poNo} setValue={setField("poNo")} readOnly={readOnly} />
            <NumberField name="Order Qty" value={report.orderQty} setValue={setField("orderQty")} readOnly={readOnly} />
            {employeeField("NQA", "nqaId")}
            {employeeField("QA", "qaId")}
          </div>
        </HeaderCard>

        <HeaderCard title="Production">
          <Choices
            name="Production Status"
            required
            options={PRODUCTION_STATUSES}
            isChecked={(value) => report.productionStatus === value}
            onPick={setField("productionStatus")}
            readOnly={readOnly}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3 md:max-w-[640px]">
            <NumberField name="Pcs Checked" required value={report.pcsChecked} setValue={setField("pcsChecked")} readOnly={readOnly} />
            <NumberField name="Defective Pcs" required value={report.defectivePcs} setValue={setField("defectivePcs")} readOnly={readOnly} />
            <label className="block mb-3 w-full">
              <FieldLabel>Defect %</FieldLabel>
              <input
                aria-label="Defect %"
                value={defectPercent === "" ? "" : `${defectPercent} %`}
                readOnly
                tabIndex={-1}
                className={inputClass(true)}
              />
            </label>
          </div>
          <Choices
            name="1st of Bulk"
            multiple
            options={FIRST_OF_BULK}
            isChecked={(value) => report.firstOfBulk.includes(value)}
            onPick={toggleBulk}
            readOnly={readOnly}
          />
        </HeaderCard>

        <HeaderCard title="Findings">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3">
            <TextArea name="Observations" rows={4} value={report.observations} setValue={setField("observations")} readOnly={readOnly} />
            <TextArea name="Measurement" rows={4} value={report.measurement} setValue={setField("measurement")} readOnly={readOnly} />
            <TextArea name="Corrective Action" rows={4} value={report.correctiveAction} setValue={setField("correctiveAction")} readOnly={readOnly} />
            <TextArea name="QA Comments" rows={4} value={report.qaComments} setValue={setField("qaComments")} readOnly={readOnly} />
          </div>
        </HeaderCard>

        <HeaderCard title="Result & Sign-off">
          <div className="flex flex-wrap gap-x-10 gap-y-2">
            <Choices
              name="Result"
              required
              options={RESULTS}
              isChecked={(value) => report.result === value}
              onPick={setField("result")}
              readOnly={readOnly}
            />
            <Choices
              name="Resubmission Required"
              required
              options={[{ value: true, label: "Yes" }, { value: false, label: "No" }]}
              isChecked={(value) => report.resubmission === value}
              onPick={setField("resubmission")}
              readOnly={readOnly}
            />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-2 sm:gap-x-3 [&>*]:min-w-0">
            {employeeField("Head of Production", "headOfProductionId")}
            {employeeField("QC", "qcId")}
          </div>
          <p className="text-[11px] touch:text-[12px] text-gray-500 -mt-1">
            NQA and QA sign as chosen in Inspection Details.
          </p>
          <p className="mt-2 text-[11px] touch:text-[13px] font-semibold text-amber-700">{DEVIATION_NOTE}</p>
        </HeaderCard>
      </div>
    </div>
  );
}
