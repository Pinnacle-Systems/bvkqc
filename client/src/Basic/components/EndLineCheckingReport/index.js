import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteEndLineCheckingReportMutation,
  useGetEndLineCheckingReportsQuery,
} from "../../../redux/services/EndLineCheckingReportService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import EndLineCheckingReportForm from "./EndLineCheckingReportForm";
import { REPORT_TITLE, formatDate, showPercent } from "./options";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "dateLabel", header: "Date", width: 110, type: "text", searchable: true },
  { key: "lineNo", header: "Line", width: 100, type: "text", searchable: true },
  { key: "styleNo", header: "Style", width: 150, type: "text", searchable: true },
  { key: "colour", header: "Colour", width: 130, type: "text", searchable: true },
  { key: "prodOutput", header: "Prod Output", width: 100, type: "count" },
  { key: "goodPcs", header: "Good Pcs", width: 90, type: "count" },
  { key: "defectPcs", header: "Defect Pcs", width: 90, type: "count" },
  { key: "defectPercentLabel", header: "Defect %", width: 90, type: "count" },
];

/**
 * 100% End Line Checking Report: the list of saved sheets, and the Add / Edit / View screen.
 * Same list table and full-page form as the other QC reports.
 */
export default function EndLineCheckingReport() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");

  const { data, isLoading, isFetching } = useGetEndLineCheckingReportsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteEndLineCheckingReportMutation();

  const tableData = useMemo(
    () =>
      data?.data?.map((report) => ({
        ...report,
        dateLabel: formatDate(report.reportDate),
        defectPercentLabel: report.prodOutput ? showPercent(report.defectPercent) : "",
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
      <EndLineCheckingReportForm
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
