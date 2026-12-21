import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteFirstOutputInspectionMutation,
  useGetFirstOutputInspectionsQuery,
} from "../../../redux/services/FirstOutputInspectionService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import FirstOutputInspectionForm from "./FirstOutputInspectionForm";
import { INSPECTION_TYPES, RESULTS, formatDate, labelOf } from "./options";

// The table filters on the label shown, so the filter choices are the labels.
const asFilter = (list) => list.map((item) => ({ value: item.label, label: item.label }));

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "dateLabel", header: "Date", width: 110, type: "text", searchable: true },
  { key: "typeLabel", header: "Type", width: 140, type: "text", filterOptions: asFilter(INSPECTION_TYPES) },
  { key: "styleNo", header: "Style", width: 150, type: "text", searchable: true },
  { key: "colour", header: "Colour", width: 140, type: "text", searchable: true },
  { key: "poNo", header: "PO", width: 140, type: "text", searchable: true },
  { key: "pcsChecked", header: "Pcs Checked", width: 100, type: "number" },
  { key: "percentLabel", header: "Defect %", width: 90, type: "number" },
  { key: "resultLabel", header: "Result", width: 110, type: "text", filterOptions: asFilter(RESULTS) },
];

/**
 * First Output / Mid Inspection Report: the list of saved reports, and the Add / Edit / View screen.
 * Same list table and full-page form as the other QC reports.
 */
export default function FirstOutputInspection() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );

  const { data, isLoading, isFetching } = useGetFirstOutputInspectionsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteFirstOutputInspectionMutation();

  const tableData = useMemo(
    () =>
      data?.data?.map((report) => ({
        ...report,
        dateLabel: formatDate(report.reportDate),
        typeLabel: labelOf(INSPECTION_TYPES, report.inspectionType),
        resultLabel: labelOf(RESULTS, report.result),
        percentLabel: `${Number(report.defectPercent ?? 0)} %`,
      })),
    [data]
  );

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
  };

  // The table's View / Edit icons call onDataClick(id) and then setReadOnly(true | false).
  const onDataClick = (rowId) => {
    setId(rowId);
    setForm(true);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    setReadOnly(false);
  };

  const deleteData = async (rowId) => {
    if (!rowId) return;
    if (!(await confirmDelete())) return;
    try {
      const result = await removeReport(rowId).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Something went wrong!");
        return;
      }
      toast.success("Deleted Successfully");
    } catch (error) {
      toast.error(error?.data?.message || "Something went wrong!");
    }
  };

  if (form) {
    return (
      <FirstOutputInspectionForm
        key={id || "new"}
        id={id}
        readOnly={readOnly}
        onClose={closeForm}
        onSaved={closeForm}
        onEdit={() => setReadOnly(false)}
      />
    );
  }

  return (
    <div className="px-0">
      <div className="w-full flex flex-wrap justify-between gap-2 mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">First Output / Mid Inspection Report</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded touch:h-11 touch:px-4 touch:text-[15px] touch:rounded-lg"
        >
          + Add New Report
        </button>
      </div>

      <div className="w-full">
        <CompactMasterTable
          columns={TABLE_COLUMNS}
          onDataClick={onDataClick}
          data={tableData}
          loading={isLoading || isFetching}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          onDelete={deleteData}
        />
      </div>
    </div>
  );
}
