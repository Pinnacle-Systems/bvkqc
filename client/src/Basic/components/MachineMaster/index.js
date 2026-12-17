import React, { useCallback, useEffect, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { Check } from "lucide-react";
import {
  useAddMachineMutation,
  useDeleteMachineMutation,
  useGetMachineQuery,
  useGetMachineByIdQuery,
  useUpdateMachineMutation,
} from "../../../redux/services/MachineMasterService";
import { useGetLineMasterQuery } from "../../../redux/services/LineMasterService";
import { DropdownInputWithSearchNew, TextInput, ToggleButton } from "../../../Inputs";
import LineMaster from "../LineMaster";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "Machine Name", width: 230, type: "text", searchable: true },
  { key: "code", header: "Code", width: 140, type: "text", searchable: true },
  { key: "lineName", header: "Line", width: 180, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

/**
 * Machine Master.
 *
 * Renders in one of three modes:
 * - Page (no props): machine list with Add / View / Edit / Delete.
 * - Embedded form (onSuccess given): add a machine, or edit `editId`, from inside another
 *   screen's modal (e.g. "+ Add New Machine" on the Oil Maintenance Report).
 *   onSuccess(machineId) is called after a successful save. defaultLineId pre-fills the line.
 * - Embedded delete (deleteId given): confirm and delete one machine.
 */
export default function Form({
  onSuccess,
  onClose,
  editId,
  deleteId,
  deleteLabel,
  defaultLineId = "",
  // Size the embedded form to its fields instead of filling the modal it sits in.
  fitContent = false,
} = {}) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState(editId || deleteId || "");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [lineId, setLineId] = useState(defaultLineId);
  const [active, setActive] = useState(true);
  const childRecord = useRef(0);
  const formRef = useRef(null);
  // The table's row-delete calls onDataClick(id) then deleteData() in the same tick,
  // before `id` state updates, so keep the selected id in a ref as well.
  const selectedIdRef = useRef(editId || deleteId || "");

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );
  const params = { companyId };

  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetMachineQuery({ params, searchParams: "" }, { refetchOnMountOrArgChange: true });

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetMachineByIdQuery(id, { skip: !id });

  const [addData] = useAddMachineMutation();
  const [updateData] = useUpdateMachineMutation();
  const [removeData] = useDeleteMachineMutation();

  // Lines are stored against the branch id (see Line Master).
  const lineCompanyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "currentBranchId"
  );
  const { data: lineData, isLoading: linesLoading } = useGetLineMasterQuery({
    params: { companyId: lineCompanyId },
    searchParams: "",
  });
  // Active lines, plus the machine's own line even if that line was since made inactive.
  const lineOptions = (lineData?.data || [])
    .filter((line) => line.active || String(line.id) === String(lineId))
    .map((line) => ({
      value: line.id,
      show: `${line.lineName || line.lineNo}${line.active ? "" : " - Inactive"}`,
    }));

  const tableData = allData?.data?.map((machine) => ({
    ...machine,
    lineName: machine.Line?.lineName || machine.Line?.lineNo || "",
  }));

  const syncFormWithDb = useCallback((data) => {
    setName(data?.name || "");
    setCode(data?.code || "");
    setLineId(data ? data.lineId || "" : defaultLineId);
    setActive(data?.active ?? true);
    childRecord.current = data?.childRecord ? data.childRecord : 0;
  }, [defaultLineId]);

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

  const validateData = (data) => Boolean(data.name && data.code && data.lineId);

  const showError = (message) => {
    toast.error(message);
    focusFirstInput();
  };

  // Returns true when the server accepted the record.
  const handleSubmitCustom = async (callback, payload, text, nextProcess) => {
    try {
      const returnData = await callback(payload).unwrap();
      if (returnData?.statusCode === 1) {
        showError(returnData?.message || "Something went wrong!");
        return false;
      }
      const savedId = returnData?.data?.id;
      toast.success(`${text} Successfully`);

      if (onSuccess) {
        onSuccess(savedId);
        return true;
      }
      if (nextProcess === "new") {
        onNew();
        focusFirstInput();
      } else {
        closeForm();
      }
      return true;
    } catch (error) {
      showError(error?.data?.message || "Something went wrong!");
      return false;
    }
  };

  const saveData = (nextProcess) => {
    const upperName = name.trim().toUpperCase();
    const upperCode = code.trim().toUpperCase();

    const finalData = {
      name: upperName,
      code: upperCode,
      lineId,
      active,
      companyId,
      id,
    };

    if (!validateData(finalData)) {
      showError("Please fill all required fields...!");
      return;
    }

    const others = (allData?.data || []).filter((item) => String(item.id) !== String(id));
    const duplicateOf = (field, value) =>
      others.some((item) => String(item?.[field] ?? "").trim().toUpperCase() === value);

    if (duplicateOf("name", upperName)) {
      showError("The Machine Name already exists.");
      return;
    }
    if (duplicateOf("code", upperCode)) {
      showError("The Machine Code already exists.");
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

    if (String(targetId) === String(id) && childRecord.current > 0) {
      toast.error("Cannot delete - child records exist");
      return;
    }
    if (!await confirmDelete()) return;

    try {
      const deldata = await removeData(targetId).unwrap();
      if (deldata?.statusCode === 1) {
        toast.error(deldata?.message || deldata?.data?.message || "Something went wrong!");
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
      // When embedded, save this machine only, not the screen behind the modal.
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
      <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
        <TextInput
          name="Machine Name"
          type="text"
          value={name}
          setValue={setName}
          required={true}
          readOnly={readOnly}
          disabled={childRecord.current > 0}
        />
        <TextInput
          name="Code"
          type="text"
          value={code}
          setValue={setCode}
          required={true}
          readOnly={readOnly}
          disabled={childRecord.current > 0}
        />
      </div>
      <DropdownInputWithSearchNew
        name="Line"
        options={lineOptions}
        value={lineId}
        setValue={setLineId}
        required={true}
        readOnly={readOnly}
        disabled={linesLoading}
        placeholder="Search or select line"
        childComponent={LineMaster}
        addNewLabel="+ Add New Line"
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
          required={true}
          readOnly={readOnly || childRecord.current > 0}
        />
      </div>
    </div>
  );

  // ---------- Embedded delete ----------
  if (deleteId) {
    const childCount = singleData?.data?.childRecord ?? 0;
    const isLoadingRecord = isSingleFetching || isSingleLoading;
    const label = deleteLabel || singleData?.data?.name || "this machine";

    const handleConfirmDelete = async () => {
      try {
        const res = await removeData(deleteId).unwrap();
        if (res?.statusCode === 1) {
          toast.error(res?.message || res?.data?.message || "Cannot delete: child records exist");
          return;
        }
        toast.success("Machine deleted successfully");
        onSuccess?.();
      } catch (err) {
        toast.error(err?.data?.message || "Failed to delete machine");
      }
    };

    return (
      <div className="flex flex-col bg-gray-200 min-h-[250px]">
        <div className="border-b py-2 px-4 mx-3 flex mt-4 justify-between items-center sticky top-0 z-10 bg-white">
          <h2 className="text-lg px-2 py-0.5 font-semibold text-gray-800">Delete Machine</h2>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 bg-white mx-3 mt-3 mb-3 rounded">
          {isLoadingRecord ? (
            <p className="text-xs text-gray-400">Checking records...</p>
          ) : childCount > 0 ? (
            <>
              <div className="flex flex-col items-center gap-2">
                <svg className="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <p className="text-sm font-semibold text-red-600">Cannot Delete</p>
                <p className="text-xs text-gray-600 text-center">
                  <span className="font-semibold">"{label}"</span> has{" "}
                  <span className="font-semibold text-red-600">
                    {childCount} linked record{childCount > 1 ? "s" : ""}
                  </span>
                  . Remove them first before deleting this machine.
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
            {editId ? "Edit Machine" : "Add New Machine"}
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
  const modalTitle = !id
    ? "Add New Machine"
    : readOnly
      ? "View Machine"
      : "Edit Machine";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Machine Master</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add New Machine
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

      {form && (
        <CompactMasterFormModal
          title={modalTitle}
          onClose={closeForm}
          onSaveAndClose={() => saveData("close")}
          onSaveAndNew={() => saveData("new")}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          readOnly={readOnly}
          childRecord={childRecord.current}
        >
          {formBody}
        </CompactMasterFormModal>
      )}
    </div>
  );
}
