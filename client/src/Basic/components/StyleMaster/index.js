import React, { useCallback, useEffect, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { TextInput, ToggleButton } from "../../../Inputs";
import {
  useAddStyleMasterMutation,
  useDeleteStyleMasterMutation,
  useGetStyleMasterByIdQuery,
  useGetStyleMasterQuery,
  useUpdateStyleMasterMutation,
} from "../../../redux/uniformService/StyleMasterService";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "styleNo", header: "Style No", width: 180, type: "text", searchable: true },
  { key: "description", header: "Description", width: 280, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

// startNew / onClose / onSaved: optional, so the QC reports can open this same Add New Style modal
// (same fields, validation and save). onSaved(style) gets the saved record. Without them this is the
// normal Style Master screen.
export default function StyleMaster({ startNew = false, onClose = null, onSaved = null }) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [styleNo, setStyleNo] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState({});
  const childRecord = useRef(0);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };

  const { data: allData, isLoading, isFetching } = useGetStyleMasterQuery(
    { params, searchParams: "" },
    { refetchOnMountOrArgChange: true, skip: startNew }
  );
  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetStyleMasterByIdQuery(id, { skip: !id });

  const [addData] = useAddStyleMasterMutation();
  const [updateData] = useUpdateStyleMasterMutation();
  const [removeData] = useDeleteStyleMasterMutation();

  const syncFormWithDb = useCallback(
    (data) => {
      setErrors({});
      if (!id) {
        setReadOnly(false);
        setStyleNo("");
        setDescription("");
        setActive(true);
        childRecord.current = 0;
      } else {
        setReadOnly(true);
        setStyleNo(data?.styleNo || "");
        setDescription(data?.description || "");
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
    id,
    styleNo: styleNo.trim(),
    description: description.trim(),
    active,
    companyId: params.companyId,
  };

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    setStyleNo("");
    setDescription("");
    setActive(true);
    setErrors({});
    childRecord.current = 0;
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    setErrors({});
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
      if (text === "Added" && onSaved) onSaved(result?.data);
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error("Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!data.styleNo) {
      setErrors({ styleNo: "Style No is required" });
      toast.error("Please fill all required fields...!");
      return;
    }
    setErrors({});
    if (!(await confirmSave(Boolean(id)))) return;

    const success = id ? await submit(updateData, "Updated") : await submit(addData, "Added");
    if (!success) return;

    // Embedded (from a report): always close after a save, the new style is now selected there.
    if (exitAfterSave || startNew) closeForm();
    else onNew();
  };

  // rowId is passed only when deleting from the list icon; the popup's Delete uses the open record.
  const deleteData = async (rowId) => {
    const deleteId = rowId ?? id;
    if (!deleteId) return;
    if (rowId === undefined && childRecord.current > 0) {
      toast.error("Cannot delete - child records exist");
      return;
    }
    if (!(await confirmDelete())) return;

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
    if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === "s") {
      event.preventDefault();
      if (form && !readOnly) saveData();
    }
  };

  const onDataClick = (rowId) => {
    setId(rowId);
    setForm(true);
  };

  const modalTitle = !id ? "Add New Style" : readOnly ? "View Style" : "Edit Style";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
        <>
          <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
            <h1 className="text-[17px] font-bold text-gray-800">Style Master</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={onNew}
                className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
              >
                + Add New Style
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
              onDelete={deleteData}
            />
          </div>
        </>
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
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.85fr] gap-x-5">
              <div>
                <TextInput
                  name="Style No"
                  type="text"
                  value={styleNo}
                  setValue={setStyleNo}
                  required={true}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                {errors.styleNo && (
                  <p className="-mt-2 mb-2 text-[11px] text-red-500">{errors.styleNo}</p>
                )}
              </div>
              <TextInput
                name="Description"
                type="text"
                value={description}
                setValue={setDescription}
                readOnly={readOnly}
                placeholder="e.g. MENS POLO T-SHIRT"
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
