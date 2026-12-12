import React, { useEffect, useState, useRef, useCallback } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { TextInput, ToggleButton } from "../../../Inputs";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "./CompactMasterTable";
import CompactMasterFormModal from "./CompactMasterFormModal";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "Name", width: 230, type: "text", searchable: true },
  { key: "code", header: "Code", width: 140, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

/**
 * Generic master with Name, Code and Status (Active/Inactive), using the compact
 * list + modal look shared by the other masters.
 *
 * Props:
 *   title    page heading, e.g. "Operation Master"
 *   entity   singular label used in buttons / modal titles, e.g. "Operation"
 *   api      RTK Query hooks: { useGetQuery, useGetByIdQuery, useAddMutation,
 *            useUpdateMutation, useDeleteMutation }
 *   headerExtra  optional node rendered left of the "+ Add New ..." button
 */
export default function NameCodeMaster({ title, entity, api, headerExtra = null }) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const childRecord = useRef(0);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };

  const { data: allData, isLoading, isFetching } = api.useGetQuery({
    params,
    searchParams: "",
  });
  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = api.useGetByIdQuery(id, { skip: !id });

  const [addData] = api.useAddMutation();
  const [updateData] = api.useUpdateMutation();
  const [removeData] = api.useDeleteMutation();

  const syncFormWithDb = useCallback(
    (data) => {
      if (!id) {
        setReadOnly(false);
        setName("");
        setCode("");
        setActive(true);
        childRecord.current = 0;
      } else {
        setReadOnly(true);
        setName(data?.name || "");
        setCode(data?.code || "");
        setActive(data?.active ?? true);
        childRecord.current = data?.childRecord ? data?.childRecord : 0;
      }
    },
    [id]
  );

  useEffect(() => {
    syncFormWithDb(singleData?.data);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const data = {
    name: name.trim(),
    code: code.trim(),
    active,
    companyId: params.companyId,
    id,
  };

  // Clears the form for a fresh entry and keeps the modal open.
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
  };

  // Returns true only when the server accepted the record.
  const submit = async (callback, text) => {
    try {
      const result = await callback(data).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return false;
      }
      toast.success(`${text} Successfully`);
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error("Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!data.name || !data.code) {
      toast.error("Please fill all required fields...!");
      return;
    }
    if (!window.confirm("Are you sure save the details ...?")) return;

    const success = id
      ? await submit(updateData, "Updated")
      : await submit(addData, "Added");
    if (!success) return;

    if (exitAfterSave) closeForm();
    else onNew();
  };

  const deleteData = async () => {
    if (!id) return;
    if (childRecord.current > 0) {
      toast.error("Cannot delete - child records exist");
      return;
    }
    if (!window.confirm("Are you sure to delete...?")) return;

    try {
      const deldata = await removeData(id).unwrap();
      if (deldata?.statusCode === 1) {
        toast.error(deldata?.message);
        return;
      }
      toast.success("Deleted Successfully");
      closeForm();
    } catch (error) {
      toast.error("Something went wrong");
      console.error("Delete error:", error);
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (form && !readOnly) saveData();
    }
  };

  const onDataClick = (rowId) => {
    setId(rowId);
    setForm(true);
  };

  const modalTitle = !id
    ? `Add New ${entity}`
    : readOnly
    ? `View ${entity}`
    : `Edit ${entity}`;

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">{title}</h1>
        <div className="flex items-center gap-2">
          {headerExtra}
          <button
            onClick={onNew}
            className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
          >
            + Add New {entity}
          </button>
        </div>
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
        </CompactMasterFormModal>
      )}
    </div>
  );
}
