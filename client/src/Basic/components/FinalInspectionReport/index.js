import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteFinalInspectionReportMutation,
  useGetFinalInspectionReportsQuery,
} from "../../../redux/services/FinalInspectionReportService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import FinalInspectionReportForm from "./FinalInspectionReportForm";
import { REPORT_TITLE, RESULTS, RESULT_STYLE, formatDate, roundLabel } from "./options";

export const ResultBadge = ({ result }) =>
  result ? (
    <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${RESULT_STYLE[result] || ""}`}>{result}</span>
  ) : null;

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 60, type: "sno" },
  { key: "dateLabel", header: "Audit Date", width: 100, type: "text", searchable: true },
  { key: "poNumber", header: "PO No", width: 110, type: "text", searchable: true },
  { key: "styleNo", header: "Style", width: 130, type: "text", searchable: true },
  { key: "buyerName", header: "Buyer", width: 140, type: "text", searchable: true },
  { key: "roundLabel", header: "Round", width: 80, type: "text" },
  { key: "packedQty", header: "Packed Qty", width: 90, type: "text" },
  { key: "sampleSize", header: "Checked", width: 80, type: "text" },
  { key: "defectsLabel", header: "Defects C / Ma / Mi", width: 120, type: "text" },
  { key: "totalCartons", header: "Cartons", width: 80, type: "text" },
  {
    key: "result",
    header: "Result",
    width: 100,
    type: "text",
    filterOptions: RESULTS.map((r) => ({ value: r, label: r })),
    render: (row) => <ResultBadge result={row.result} />,
  },
];

/**
 * Final Inspection Report: the list of saved sheets, and the Add / Edit / View screen.
 * Same list table and full-page form as the other QC reports.
 */
export default function FinalInspectionReport() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");

  const { data, isLoading, isFetching } = useGetFinalInspectionReportsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteFinalInspectionReportMutation();

  const tableData = useMemo(
    () =>
      data?.data?.map((report) => ({
        ...report,
        dateLabel: formatDate(report.auditDate),
        roundLabel: roundLabel(report.auditRound),
        defectsLabel: `${report.totalCritical ?? 0} / ${report.totalMajor ?? 0} / ${report.totalMinor ?? 0}`,
        totalCartons: report.totalCartons || "",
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
      <FinalInspectionReportForm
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
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">{REPORT_TITLE}</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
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
