import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useDeleteMeasurementCheckReportMutation,
  useGetMeasurementCheckReportsQuery,
} from "../../../redux/services/MeasurementCheckReportService";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";
import MeasurementCheckReportForm from "./MeasurementCheckReportForm";
import { REPORT_TITLE, formatDate } from "./options";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "dateLabel", header: "Date", width: 110, type: "text", searchable: true },
  { key: "stage", header: "Stage", width: 140, type: "text", searchable: true },
  { key: "styleNo", header: "Style", width: 150, type: "text", searchable: true },
  { key: "colour", header: "Colour", width: 120, type: "text", searchable: true },
  { key: "orderNo", header: "Order No", width: 120, type: "text", searchable: true },
  { key: "sizes", header: "Sizes", width: 170, type: "text", searchable: true },
  { key: "pointCount", header: "Points", width: 80, type: "count" },
  { key: "outLabel", header: "Out of Tol", width: 100, type: "count" },
];

/**
 * Measurement Check Report: the list of saved sheets, and the Add / Edit / View screen.
 * Same list table and full-page form as the other QC reports.
 */
export default function MeasurementCheckReport() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");

  const companyId = secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId");

  const { data, isLoading, isFetching } = useGetMeasurementCheckReportsQuery(
    { params: { companyId } },
    { refetchOnMountOrArgChange: true }
  );
  const [removeReport] = useDeleteMeasurementCheckReportMutation();

  const tableData = useMemo(
    () =>
      data?.data?.map((report) => ({
        ...report,
        dateLabel: formatDate(report.reportDate),
        // Readings beyond tolerance stand out in red; a sheet with none shows a quiet 0.
        outLabel: report.outOfTolerance ? (
          <span className="inline-block min-w-[22px] px-1.5 rounded-full bg-red-100 text-red-700 font-semibold">
            {report.outOfTolerance}
          </span>
        ) : (
          <span className="text-gray-400">0</span>
        ),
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
      <MeasurementCheckReportForm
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
        <h1 className="text-[17px] font-bold text-gray-800">{REPORT_TITLE}</h1>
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
