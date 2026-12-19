import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteCriticalCheckPointReportMutation,
  useGetCriticalCheckPointReportsQuery,
} from "../../../redux/services/CriticalCheckPointReportService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import CriticalCheckPointReportForm from "./CriticalCheckPointReportForm";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "teamNo", header: "Team No", width: 170, type: "text", searchable: true },
  { key: "employeeName", header: "Name", width: 200, type: "text", searchable: true },
  { key: "operationName", header: "Operation", width: 200, type: "text", searchable: true },
  { key: "styleNo", header: "Style No", width: 160, type: "text", searchable: true },
  { key: "dateLabel", header: "Date", width: 120, type: "text", searchable: true },
  { key: "colour", header: "Color", width: 140, type: "text", searchable: true },
];

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");

/**
 * Critical Check Point Report: the list of saved reports, and the Add / Edit / View screen.
 * Same list table and full-page form as the Inline Quality 7 Point Report.
 */
export default function CriticalCheckPointReport() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );

  const { data, isLoading, isFetching } = useGetCriticalCheckPointReportsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteCriticalCheckPointReportMutation();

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
      <CriticalCheckPointReportForm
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
        <h1 className="text-[17px] font-bold text-gray-800">Critical Check Point Report</h1>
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
