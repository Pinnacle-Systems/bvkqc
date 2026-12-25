import React, { useCallback, useEffect, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Check } from "lucide-react";
import {
  useAddLineMasterMutation,
  useDeleteLineMasterMutation,
  useGetLineMasterByIdQuery,
  useGetLineMasterQuery,
  useUpdateLineMasterMutation,
} from "../../../redux/services/LineMasterService";
import { useGetBranchQuery } from "../../../redux/services/BranchMasterService";
import { useGetEmployeeQuery } from "../../../redux/services/EmployeeMasterService";
import { DropdownInputWithSearchNew, TextInput, ToggleButton } from "../../../Inputs";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "lineNo", header: "Line No", width: 130, type: "text", searchable: true },
  { key: "code", header: "Code", width: 120, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

/**
 * Line Master.
 *
 * Renders in one of three modes, like Machine Master:
 * - Page (no props): line list with Add / View / Edit / Delete.
 * - Embedded form (onSuccess given): add a line, or edit `editId`, from inside another
 *   screen's modal (e.g. "+ Add New Line" in Machine Master). onSuccess(lineId) is called
 *   after a successful save.
 *   fitContent: size the embedded form to its fields instead of filling the modal it sits in.
 * - Embedded delete (deleteId given): confirm and delete one line.
 */
export default function LineMaster({ onSuccess, onClose, editId, deleteId, deleteLabel, fitContent = false } = {}) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState(editId || deleteId || "");
  const [lineNo, setLineNo] = useState("");
  const [code, setCode] = useState("");
  const [empId, setEmpId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [active, setActive] = useState(true);
  const formRef = useRef(null);
  // The table's row-delete calls onDataClick(id) then deleteData() in the same tick,
  // before `id` state updates, so keep the selected id in a ref as well.
  const selectedIdRef = useRef(editId || deleteId || "");

  // Lines are stored against this id (unchanged from the earlier Line Master).
  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "currentBranchId"
  );
  const params = { companyId };

  const {
    data: allData,
    isLoading,
    isFetching,
    isError,
    error,
  } = useGetLineMasterQuery({ params, searchParams: "" });

  useEffect(() => {
    if (isError) {
      console.error("Line Master list failed to load", error);
      toast.error(error?.data?.message || "Unable to load Line Master list");
    }
  }, [isError, error]);

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetLineMasterByIdQuery(id, { skip: !id });

  const { data: employees, isLoading: employeesLoading } = useGetEmployeeQuery({ params });
  const { data: branches, isLoading: branchesLoading } = useGetBranchQuery({ params: { companyId } });

  const [addData] = useAddLineMasterMutation();
  const [updateData] = useUpdateLineMasterMutation();
  const [removeData] = useDeleteLineMasterMutation();

  const employeeOptions = (employees?.data || []).map((emp) => ({ value: emp.id, show: emp.name }));
  const branchOptions = (branches?.data || []).map((branch) => ({
    value: branch.id,
    show: branch.branchName,
  }));

  const syncFormWithDb = useCallback((data) => {
    setLineNo(data?.lineNo || "");
    setCode(data?.code || "");
    setEmpId(data?.empId || "");
    setBranchId(data?.branchId || "");
    setActive(data ? Boolean(data.active) : true);
  }, []);

  useEffect(() => {
    syncFormWithDb(id ? singleData?.data : undefined);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const focusFirstInput = () => {
    formRef.current?.querySelector("input:not([disabled]):not([readonly])")?.focus();
  };

  useEffect(() => {
    if (form || onSuccess) focusFirstInput();
  }, [form, onSuccess, id]);

  const selectId = (nextId) => {
    selectedIdRef.current = nextId;
    setId(nextId);
  };

  const onNew = () => {
    selectId("");
    setReadOnly(false);
    setForm(true);
    syncFormWithDb(undefined);
  };

  const closeForm = () => {
    setForm(false);
    selectId("");
    syncFormWithDb(undefined);
  };

  const showError = (message) => {
    toast.error(message);
    focusFirstInput();
  };

  const handleSubmitCustom = async (callback, payload, text, nextProcess) => {
    try {
      const returnData = await callback(payload).unwrap();
      if (returnData?.statusCode === 1) {
        showError(returnData?.message || "Something went wrong!");
        return;
      }
      toast.success(`${text} Successfully`);

      if (onSuccess) {
        onSuccess(returnData?.data?.id);
        return;
      }
      if (nextProcess === "new") {
        onNew();
        focusFirstInput();
      } else {
        closeForm();
      }
    } catch (error) {
      showError(error?.data?.message || "Something went wrong!");
    }
  };

  const saveData = (nextProcess) => {
    const newLineNo = lineNo.trim().toUpperCase();
    // Line Name is no longer entered, but Allocation, AQL and other screens still show lines by
    // it, so it is kept the same as the Line No. A line given its own name earlier keeps it.
    const saved = id ? singleData?.data : undefined;
    const hasOwnName = Boolean(saved?.lineName) && saved.lineName !== saved.lineNo;

    const finalData = {
      lineNo: newLineNo,
      code: code.trim().toUpperCase(),
      lineName: hasOwnName ? saved.lineName : newLineNo,
      empId,
      branchId,
      active,
      companyId,
      id,
    };

    if (!finalData.lineNo || !finalData.code) {
      showError("Please fill all required fields...!");
      return;
    }

    // Duplicates are checked among this company's other lines.
    const others = (allData?.data || []).filter(
      (item) =>
        String(item.id) !== String(id) &&
        (item.companyId == null || String(item.companyId) === String(companyId))
    );
    const duplicateOf = (field, value) =>
      others.some((item) => String(item?.[field] ?? "").trim().toUpperCase() === value);

    if (duplicateOf("lineNo", finalData.lineNo)) {
      showError("The Line No already exists.");
      return;
    }
    if (duplicateOf("code", finalData.code)) {
      showError("The Line Code already exists.");
      return;
    }

    if (id) {
      if (!window.confirm("Are you sure update the details ...?")) return;
      handleSubmitCustom(updateData, finalData, "Updated", nextProcess);
    } else {
      handleSubmitCustom(addData, finalData, "Added", nextProcess);
    }
  };

  const deleteData = async () => {
    const targetId = selectedIdRef.current || id;
    if (!targetId) return;
    if (!window.confirm("Are you sure to delete...?")) return;

    try {
      const deldata = await removeData(targetId).unwrap();
      if (deldata?.statusCode === 1) {
        toast.error(deldata?.message || "Something went wrong!");
        return;
      }
      toast.success("Deleted Successfully");
      closeForm();
    } catch (error) {
      toast.error(error?.data?.message || "Something went wrong!");
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      // When embedded, save this line only, not the screen behind the modal.
      event.stopPropagation();
      if ((form || onSuccess) && !readOnly) saveData("close");
    }
  };

  const onDataClick = (rowId) => {
    selectId(rowId);
    setForm(true);
  };

  const formBody = (
    <div ref={formRef} className="[&_label]:font-semibold [&_label]:text-gray-800">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        <TextInput name="Line No" value={lineNo} setValue={setLineNo} required readOnly={readOnly} />
        <TextInput name="Code" value={code} setValue={setCode} required readOnly={readOnly} />
        <DropdownInputWithSearchNew
          name="Line Incharge"
          options={employeeOptions}
          value={empId}
          setValue={setEmpId}
          readOnly={readOnly}
          disabled={employeesLoading}
          placeholder="Search or select incharge"
          clearable
        />
        <DropdownInputWithSearchNew
          name="Branch"
          options={branchOptions}
          value={branchId}
          setValue={setBranchId}
          readOnly={readOnly}
          disabled={branchesLoading}
          placeholder="Search or select branch"
          clearable
        />
        <div>
          <label className="block text-xs mb-1.5">
            Status<span className="text-red-500">*</span>
          </label>
          <ToggleButton
            name="Status"
            options={statusDropdown}
            value={active}
            setActive={setActive}
            required
            readOnly={readOnly}
          />
        </div>
      </div>
    </div>
  );

  // ---------- Embedded delete ----------
  if (deleteId) {
    const machineCount = singleData?.data?.machineCount ?? 0;
    const isLoadingRecord = isSingleFetching || isSingleLoading;
    const label = deleteLabel || singleData?.data?.lineNo || "this line";

    const handleConfirmDelete = async () => {
      try {
        const res = await removeData(deleteId).unwrap();
        if (res?.statusCode === 1) {
          toast.error(res?.message || "Cannot delete this line");
          return;
        }
        toast.success("Line deleted successfully");
        onSuccess?.();
      } catch (err) {
        toast.error(err?.data?.message || "Failed to delete line");
      }
    };

    return (
      <div className="flex flex-col bg-gray-200 min-h-[250px]">
        <div className="border-b py-2 px-4 mx-3 flex mt-4 justify-between items-center sticky top-0 z-10 bg-white">
          <h2 className="text-lg px-2 py-0.5 font-semibold text-gray-800">Delete Line</h2>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 bg-white mx-3 mt-3 mb-3 rounded">
          {isLoadingRecord ? (
            <p className="text-xs text-gray-400">Checking records...</p>
          ) : machineCount > 0 ? (
            <>
              <div className="flex flex-col items-center gap-2">
                <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <p className="text-sm font-semibold text-red-600">Cannot Delete</p>
                <p className="text-xs text-gray-600 text-center">
                  <span className="font-semibold">"{label}"</span> has{" "}
                  <span className="font-semibold text-red-600">
                    {machineCount} machine{machineCount > 1 ? "s" : ""}
                  </span>
                  . Move them to another line first.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs border border-gray-400 text-gray-600 hover:bg-gray-100 rounded"
              >
                Close
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-gray-700 text-center">
                Are you sure you want to delete <span className="font-semibold">"{label}"</span>?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 text-xs border border-gray-400 text-gray-600 hover:bg-gray-100 rounded"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-4 py-1.5 text-xs bg-red-600 text-white hover:bg-red-700 rounded"
                >
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------- Embedded add / edit ----------
  if (onSuccess) {
    return (
      <div onKeyDown={handleKeyDown} className={`${fitContent ? "" : "h-full "}flex flex-col bg-gray-200`}>
        <div className="border-b py-2 px-4 mx-3 flex mt-4 justify-between items-center sticky top-0 z-10 bg-white">
          <h2 className="text-lg px-2 py-0.5 font-semibold text-gray-800">
            {editId ? "Edit Line" : "Add New Line"}
          </h2>
          <div className="flex gap-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 text-red-600 hover:bg-red-600 hover:text-white border border-red-600 text-xs rounded"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => saveData("close")}
              className="px-3 py-1 hover:bg-blue-600 hover:text-white rounded text-blue-600 border border-blue-600 flex items-center gap-1 text-xs"
            >
              <Check size={14} />
              {editId ? "Update" : "Save"}
            </button>
          </div>
        </div>
        <div className="flex-1 p-3">
          <div className={`bg-white p-3 rounded-md border border-gray-200${fitContent ? "" : " h-full"}`}>{formBody}</div>
        </div>
      </div>
    );
  }

  // ---------- Page ----------
  const modalTitle = !id ? "Add New Line" : readOnly ? "View Line" : "Edit Line";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Line Master</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add New Line
        </button>
      </div>

      <div className="w-full">
        <CompactMasterTable
          columns={TABLE_COLUMNS}
          onDataClick={onDataClick}
          data={allData?.data}
          loading={isLoading || isFetching}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
        />
      </div>

      {form && (
        <CompactMasterFormModal
          title={modalTitle}
          onClose={closeForm}
          onSaveAndClose={() => saveData("close")}
          onSaveAndNew={() => saveData("new")}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          readOnly={readOnly}
        >
          {formBody}
        </CompactMasterFormModal>
      )}
    </div>
  );
}
