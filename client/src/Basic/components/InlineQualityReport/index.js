import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteInlineQualityReportMutation,
  useGetInlineQualityReportsQuery,
} from "../../../redux/services/InlineQualityReportService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import InlineQualityReportForm from "./InlineQualityReportForm";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "product", header: "Product", width: 220, type: "text", searchable: true },
  { key: "dateLabel", header: "Date", width: 120, type: "text", searchable: true },
  { key: "buyerName", header: "Buyer", width: 220, type: "text", searchable: true },
  { key: "style", header: "Style", width: 170, type: "text", searchable: true },
  { key: "colour", header: "Colour", width: 150, type: "text", searchable: true },
];

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");

/**
 * Inline Quality 7 Point Report: the list of saved reports, and the Add / Edit / View screen.
 * Same list table as the Master screens; the form is a full page like the other transaction screens.
 */
export default function InlineQualityReport() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );

  const { data, isLoading, isFetching } = useGetInlineQualityReportsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteInlineQualityReportMutation();

  const tableData = useMemo(
    () => data?.data?.map((report) => ({ ...report, dateLabel: formatDate(report.reportDate) })),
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
    if (!await confirmDelete()) return;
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
      <InlineQualityReportForm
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
        <h1 className="text-[17px] font-bold text-gray-800">Inline Quality 7 Point Report</h1>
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
