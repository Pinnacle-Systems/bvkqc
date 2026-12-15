import React, { useEffect, useState, useRef, useCallback } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetDepartmentQuery,
  useGetDepartmentByIdQuery,
  useLazyGetDepartmentByIdQuery,
  useAddDepartmentMutation,
  useUpdateDepartmentMutation,
  useDeleteDepartmentMutation,
} from "../../../redux/services/DepartmentMasterService";
import { toast } from "react-toastify";
import { TextInput, ToggleButton } from "../../../Inputs";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { statusDropdown } from "../../../Utils/DropdownData";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "code", header: "Code", width: 140, type: "text", searchable: true },
  { key: "name", header: "Department Name", width: 230, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

// startNew / onClose / onSaved: optional, so other forms (Employee Master) can open this same
// Add New Department modal. Without them this is the normal Department Master screen.
export default function Form({ startNew = false, onClose = null, onSaved = null }) {
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const [form, setForm] = useState(false);
  const childRecord = useRef(0);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };
  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetDepartmentQuery({ params, searchParams: "" });
  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetDepartmentByIdQuery(id, { skip: !id });

  const [addData] = useAddDepartmentMutation();
  const [updateData] = useUpdateDepartmentMutation();
  const [removeData] = useDeleteDepartmentMutation();
  const [fetchDepartmentById] = useLazyGetDepartmentByIdQuery();

  const syncFormWithDb = useCallback(
    (data) => {
      if (!id) {
        setReadOnly(false);
        setName("");
        setCode("");
        setActive(true);
      } else {
        setReadOnly(true);
        setName(data?.name || "");
        setCode(data?.code || "");
        setActive(data?.active ?? true);
      }
    },
    [id]
  );

  useEffect(() => {
    syncFormWithDb(singleData?.data);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const data = {
    name: name?.trim(),
    code: code?.trim(),
    active,
    companyId: 1,
    id,
  };

  const validateData = (data) => {
    if (data.name && data.code) {
      return true;
    }
    return false;
  };

  // Returns true only when the server accepted the record.
  const handleSubmitCustom = async (callback, data, text) => {
    try {
      const result = await callback(data).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return false;
      }
      if (text === "Added" && onSaved && result?.data?.id) onSaved(result.data.id);
      toast.success(text + " Successfully");
      return true;
    } catch (error) {
      console.error("Save failed:", error);
      toast.error("Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields...!");
      return;
    }
    if (!await confirmSave(Boolean(id))) return;

    const success = id
      ? await handleSubmitCustom(updateData, data, "Updated")
      : await handleSubmitCustom(addData, data, "Added");
    if (!success) return;

    if (exitAfterSave) {
      closeForm();
    } else {
      onNew();
    }
  };

  // rowId is passed when deleting from the list icon (no popup); the popup's Delete button uses the open record's id.
  const deleteData = async (rowId = id) => {
    if (rowId) {
      // From the list the record isn't loaded, so check for employees using it before confirming.
      if (rowId !== id) {
        try {
          const res = await fetchDepartmentById(rowId).unwrap();
          if (res?.data?.childRecord > 0) {
            toast.error(res.data.childMessage || "Cannot delete - child records exist");
            return;
          }
        } catch (error) {
          console.error("Child record check failed:", error);
        }
      }
      if (!await confirmDelete()) {
        return;
      }
      try {
        const deldata = await removeData(rowId).unwrap();
        if (deldata?.statusCode == 1) {
          toast.error(deldata?.message);
          setForm(false);
          return;
        }
        setId("");
        toast.success("Deleted Successfully");
        setForm(false);
      } catch (error) {
        toast.error("something went wrong");
      }
    }
  };

  const handleKeyDown = (event) => {
    let charCode = String.fromCharCode(event.which).toLowerCase();
    if ((event.ctrlKey || event.metaKey) && charCode === "s") {
      event.preventDefault();
      saveData();
    }
  };

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    setName("");
    setCode("");
    setActive(true);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    if (onClose) onClose();
  };

  // Embedded use: open the Add New Department modal as soon as the component mounts.
  useEffect(() => {
    if (startNew) onNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);

  function onDataClick(id) {
    setId(id);
    setForm(true);
  }

  const modalTitle = !id
    ? "Add New Department"
    : readOnly
    ? "View Department"
    : "Edit Department";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
        <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
          <h1 className="text-[17px] font-bold text-gray-800">Department Master</h1>
          <button
            onClick={onNew}
            className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
          >
            + Add New Department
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
          onSaveAndClose={() => saveData(true)}
          onSaveAndNew={() => saveData(false)}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          readOnly={readOnly}
          childRecord={childRecord.current}
        >
          <div className="[&_label]:font-semibold [&_label]:text-gray-800">
            <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
              <TextInput
                name="Department Name"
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
        </CompactMasterFormModal>
      )}
    </div>
  );
}
