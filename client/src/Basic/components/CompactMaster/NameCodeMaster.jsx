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
 *   nameLabel    optional label of the name field in the modal (default "Name"),
 *                e.g. "Currency Name"
 *   showCode     set false for masters that have no code (default true): hides the Code
 *                column and field and does not require a code
 *   codeRequired   set false when the code is optional (default true)
 *   showCodeColumn set false to keep the code field in the modal but not in the list (default true)
 *   nameHeader     list column title of the name (default "Name")
 *   companyKey     secure-storage key (after the session id) read into companyId, default
 *                  "userCompanyId"; e.g. "currentBranchId" for branch-based masters
 *   modalWidthClass  optional width class of the modal (default: the shared compact width), for
 *                    masters whose long title would wrap the header buttons
 *   rowDelete      set true so the list's Delete icon confirms and deletes directly, without
 *                  opening the View popup (default false: the old behaviour)
 *   deleteMessage  text of the delete confirmation (default "Are you sure to delete...?")
 *   startNew / onClose / onSaved
 *                let another form reuse the Add New modal: startNew opens it straight away
 *                and hides the list page, onClose runs when the modal closes, onSaved(id)
 *                runs after a record is added
 */
export default function NameCodeMaster({
  title,
  entity,
  api,
  headerExtra = null,
  nameLabel = "Name",
  showCode = true,
  codeRequired = true,
  showCodeColumn = true,
  nameHeader = "Name",
  companyKey = "userCompanyId",
  modalWidthClass,
  rowDelete = false,
  deleteMessage = "Are you sure to delete...?",
  startNew = false,
  onClose = null,
  onSaved = null,
}) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const childRecord = useRef(0);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + companyKey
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
  // Optional (only for masters that check child records before a list-row delete).
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [fetchById] = api.useLazyGetByIdQuery ? api.useLazyGetByIdQuery() : [null];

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
    if (onClose) onClose();
  };

  // Embedded use: open the Add New modal as soon as the component mounts.
  useEffect(() => {
    if (startNew) onNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);

  // Returns true only when the server accepted the record.
  const submit = async (callback, text) => {
    try {
      const result = await callback(data).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return false;
      }
      toast.success(`${text} Successfully`);
      if (text === "Added" && onSaved) onSaved(result?.data?.id);
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error("Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!data.name || (showCode && codeRequired && !data.code)) {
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

  // rowId is passed only when deleting from the list icon (no popup); the popup's Delete button
  // calls it without arguments and uses the open record.
  const deleteData = async (rowId) => {
    const deleteId = rowId ?? id;
    if (!deleteId) return;
    if (rowId === undefined && childRecord.current > 0) {
      toast.error("Cannot delete - child records exist");
      return;
    }
    // From the list the record isn't loaded, so check for child records before confirming.
    if (rowId !== undefined && fetchById) {
      try {
        const res = await fetchById(rowId).unwrap();
        // childRecord/childMessage (also lock the popup's fields) or deleteBlockMessage (delete check only)
        if (res?.data?.deleteBlockMessage || res?.data?.childRecord > 0) {
          toast.error(
            res.data.deleteBlockMessage || res.data.childMessage || "Cannot delete - child records exist"
          );
          return;
        }
      } catch (error) {
        console.error("Child record check failed:", error);
      }
    }
    if (!window.confirm(deleteMessage)) return;

    try {
      const deldata = await removeData(deleteId).unwrap();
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

  const tableColumns = TABLE_COLUMNS.filter(
    (col) => col.key !== "code" || (showCode && showCodeColumn)
  ).map((col) => (col.key === "name" ? { ...col, header: nameHeader } : col));

  const modalTitle = !id
    ? `Add New ${entity}`
    : readOnly
    ? `View ${entity}`
    : `Edit ${entity}`;

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
        <>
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
              columns={tableColumns}
              onDataClick={onDataClick}
              data={allData?.data}
              loading={isLoading || isFetching}
              setReadOnly={setReadOnly}
              deleteData={deleteData}
              onDelete={rowDelete ? deleteData : undefined}
            />
          </div>
        </>
      )}

      {form && (
        <CompactMasterFormModal
          title={modalTitle}
          widthClass={modalWidthClass}
          onClose={closeForm}
          onSaveAndClose={() => saveData(true)}
          onSaveAndNew={() => saveData(false)}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          readOnly={readOnly}
          childRecord={childRecord.current}
        >
          <div className="[&_label]:font-semibold [&_label]:text-gray-800">
            <div className={`grid grid-cols-1 gap-x-5 ${showCode ? "sm:grid-cols-[1.85fr_1fr]" : ""}`}>
              <TextInput
                name={nameLabel}
                type="text"
                value={name}
                setValue={setName}
                required={true}
                readOnly={readOnly}
                disabled={childRecord.current > 0}
              />
              {showCode && (
                <TextInput
                  name="Code"
                  type="text"
                  value={code}
                  setValue={setCode}
                  required={codeRequired}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
              )}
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
