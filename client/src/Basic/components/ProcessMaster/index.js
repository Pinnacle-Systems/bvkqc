import React, { useCallback, useEffect, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import {
  useAddProcessMasterMutation,
  useDeleteProcessMasterMutation,
  useGetProcessMasterQuery,
  useGetProcessMasterByIdQuery,
  useUpdateProcessMasterMutation,
} from "../../../redux/uniformService/ProcessMasterService";
import { TextInput, ToggleButton } from "../../../Inputs";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "Name", width: 230, type: "text", searchable: true },
  { key: "code", header: "Code", width: 140, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

/**
 * Process Master: process list with Add / View / Edit / Delete.
 * Built on the same pieces as Machine Master (CompactMasterTable + CompactMasterFormModal).
 *
 * Optional props let other screens (Inline Quality 7 Point Report) reuse its "Add New Process" modal:
 *   startNew  open straight into the Add New Process modal and hide the list page
 *   onClose   called when that modal closes (any way)
 *   onSaved   called with the new process's id after a process is added
 */
export default function Form({ startNew = false, onClose = null, onSaved = null } = {}) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const childRecord = useRef(0);
  const formRef = useRef(null);

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );
  const params = { companyId };

  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetProcessMasterQuery({ params, searchParams: "" }, { refetchOnMountOrArgChange: true });

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetProcessMasterByIdQuery(id, { skip: !id });

  const [addData] = useAddProcessMasterMutation();
  const [updateData] = useUpdateProcessMasterMutation();
  const [removeData] = useDeleteProcessMasterMutation();

  const syncFormWithDb = useCallback((data) => {
    setName(data?.name || "");
    setCode(data?.code || "");
    setActive(data?.active ?? true);
    childRecord.current = data?.childRecord ? data.childRecord : 0;
  }, []);

  useEffect(() => {
    syncFormWithDb(id ? singleData?.data : undefined);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const focusFirstInput = () => {
    formRef.current?.querySelector("input:not([disabled]):not([readonly])")?.focus();
  };

  useEffect(() => {
    if (form) focusFirstInput();
  }, [form, id]);

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    syncFormWithDb(undefined);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    syncFormWithDb(undefined);
    if (onClose) onClose();
  };

  // Embedded use: open the Add New Process modal as soon as the component mounts.
  useEffect(() => {
    if (startNew) onNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);

  const validateData = (data) => Boolean(data.name && data.code);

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
      if (text === "Added" && onSaved && returnData?.data?.id) onSaved(returnData.data.id);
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

  const saveData = async (nextProcess) => {
    const upperName = name.trim().toUpperCase();
    const upperCode = code.trim().toUpperCase();

    const finalData = {
      name: upperName,
      code: upperCode,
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
      showError("The Process Name already exists.");
      return;
    }
    if (duplicateOf("code", upperCode)) {
      showError("The Process Code already exists.");
      return;
    }

    if (!await confirmSave(Boolean(id))) return;
    if (id) {
      handleSubmitCustom(updateData, finalData, "Updated", nextProcess);
    } else {
      handleSubmitCustom(addData, finalData, "Added", nextProcess);
    }
  };

  // The table's row delete icon passes the row id; the form modal's Delete passes nothing
  // and means the record being edited.
  const deleteData = async (rowId = id) => {
    const targetId = rowId;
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
      if (form && !readOnly) saveData("close");
    }
  };

  const onDataClick = (rowId) => {
    setId(rowId);
    setForm(true);
  };

  const formBody = (
    <div ref={formRef} className="[&_label]:font-semibold [&_label]:text-gray-800">
      <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
        <TextInput
          name="Name"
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

  const modalTitle = !id
    ? "Add New Process"
    : readOnly
      ? "View Process"
      : "Edit Process";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Process Master</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add New Process
        </button>
      </div>
      )}

      {!startNew && (
      <div className="w-full">
        <CompactMasterTable
          columns={TABLE_COLUMNS}
          onDataClick={onDataClick}
          data={allData?.data}
          loading={isLoading || isFetching}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          onDelete={deleteData}
        />
      </div>
      )}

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
