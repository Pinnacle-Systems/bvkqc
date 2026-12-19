import React, { useCallback, useEffect, useRef, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { toast } from "react-toastify";
import { TextInput, ToggleButton } from "../../../Inputs";
import {
  useAddColorMasterMutation,
  useDeleteColorMasterMutation,
  useGetColorMasterByIdQuery,
  useGetColorMasterQuery,
  useUpdateColorMasterMutation,
} from "../../../redux/uniformService/ColorMasterService";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "hex", header: "Color", width: 80, type: "swatch" },
  { key: "name", header: "Color Name", width: 230, type: "text", searchable: true },
  { key: "pantone", header: "Pantone Code", width: 160, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

const HEX_PATTERN = /^#[0-9A-F]{6}$/;

// Typed hex -> "#RRGGBB" upper case ("ff0000" and " #ff0000 " both become "#FF0000").
export const formatHex = (value) => {
  const cleaned = String(value ?? "").replace(/[^0-9a-fA-F]/g, "").slice(0, 6).toUpperCase();
  return cleaned ? `#${cleaned}` : "";
};

export const isValidHex = (hex) => !hex || HEX_PATTERN.test(hex);

// Black or white text, whichever reads better on the given background.
const textOn = (hex) => {
  if (!HEX_PATTERN.test(hex || "")) return "#374151";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#111827" : "#FFFFFF";
};

const NO_COLOUR_BG =
  "repeating-linear-gradient(45deg, #e5e7eb 0, #e5e7eb 4px, #ffffff 4px, #ffffff 10px)";

// startNew / onClose / onSaved: optional, so the QC reports can open this same Add New Color modal
// (same fields, validation and save). onSaved(color) gets the saved record. Without them this is the
// normal Color Master screen.
export default function ColorMaster({ startNew = false, onClose = null, onSaved = null }) {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [pantone, setPantone] = useState("");
  const [hex, setHex] = useState("");
  const [isGrey, setIsGrey] = useState(false);
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState({});
  const childRecord = useRef(0);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };

  const { data: allData, isLoading, isFetching } = useGetColorMasterQuery(
    { params, searchParams: "" },
    { refetchOnMountOrArgChange: true, skip: startNew }
  );
  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetColorMasterByIdQuery(id, { skip: !id });

  const [addData] = useAddColorMasterMutation();
  const [updateData] = useUpdateColorMasterMutation();
  const [removeData] = useDeleteColorMasterMutation();

  const resetFields = () => {
    setName("");
    setPantone("");
    setHex("");
    setIsGrey(false);
    setActive(true);
    setErrors({});
    childRecord.current = 0;
  };

  const syncFormWithDb = useCallback(
    (data) => {
      setErrors({});
      if (!id) {
        setReadOnly(false);
        setName("");
        setPantone("");
        setHex("");
        setIsGrey(false);
        setActive(true);
        childRecord.current = 0;
      } else {
        setReadOnly(true);
        setName(data?.name || "");
        setPantone(data?.pantone || "");
        setHex(data?.hex || "");
        setIsGrey(Boolean(data?.isGrey));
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
    name: name.trim(),
    pantone: pantone.trim(),
    hex,
    isGrey,
    active,
    companyId: params.companyId,
  };

  const validate = () => {
    const next = {};
    if (!data.name) next.name = "Color name is required";
    if (!isValidHex(data.hex)) next.hex = "Use #RRGGBB, e.g. #1F3A93";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    resetFields();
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
    if (!validate()) {
      toast.error("Please fix the highlighted fields...!");
      return;
    }
    if (!(await confirmSave(Boolean(id)))) return;

    const success = id ? await submit(updateData, "Updated") : await submit(addData, "Added");
    if (!success) return;

    // Embedded (from a report): always close after a save, the new colour is now selected there.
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

  const modalTitle = !id ? "Add New Color" : readOnly ? "View Color" : "Edit Color";
  const locked = readOnly || childRecord.current > 0;
  const previewHex = isValidHex(hex) && hex ? hex : "";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
      <>
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Color Master</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={onNew}
            className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
          >
            + Add New Color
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
            <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
              <div>
                <TextInput
                  name="Color Name"
                  type="text"
                  value={name}
                  setValue={setName}
                  required={true}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                {errors.name && (
                  <p className="-mt-2 mb-2 text-[11px] text-red-500">{errors.name}</p>
                )}
              </div>
              <TextInput
                name="Pantone Code"
                type="text"
                value={pantone}
                setValue={setPantone}
                readOnly={readOnly}
                placeholder="e.g. 19-4052 TCX"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5 mb-3">
              <div>
                <label htmlFor="color-hex" className="block text-xs mb-1.5">
                  Hex Code
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick colour"
                    value={previewHex || "#FFFFFF"}
                    onChange={(e) => setHex(e.target.value.toUpperCase())}
                    disabled={readOnly}
                    className="h-[30px] w-10 shrink-0 cursor-pointer rounded border border-gray-300 bg-white p-0.5 disabled:cursor-not-allowed"
                  />
                  <input
                    id="color-hex"
                    type="text"
                    value={hex}
                    onChange={(e) => setHex(formatHex(e.target.value))}
                    placeholder="#RRGGBB"
                    readOnly={readOnly}
                    maxLength={7}
                    className={`w-full px-3 py-1.5 text-xs font-mono border rounded-lg shadow-sm focus:outline-none focus:ring-1 transition-all duration-150 ${
                      errors.hex
                        ? "border-red-400 focus:ring-red-400 focus:border-red-400"
                        : "border-gray-300 focus:ring-blue-500 focus:border-blue-500"
                    } ${readOnly ? "bg-gray-100 text-gray-500 cursor-not-allowed" : "bg-white hover:border-gray-400"}`}
                  />
                </div>
                {errors.hex && <p className="mt-1 text-[11px] text-red-500">{errors.hex}</p>}
              </div>

              <div>
                <span className="block text-xs mb-1.5 font-semibold text-gray-800">Preview</span>
                <div
                  data-testid="color-preview"
                  className="h-[30px] w-full rounded-lg border border-gray-300 shadow-sm flex items-center justify-center text-[11px] font-mono"
                  style={{ background: previewHex || NO_COLOUR_BG, color: textOn(previewHex) }}
                >
                  {previewHex || "No colour"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5 items-start">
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
                  readOnly={locked}
                />
              </div>
              <div>
                <span className="block text-xs mb-1.5 font-semibold text-gray-800">Type</span>
                <label className="inline-flex items-center gap-2 text-xs !font-normal cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isGrey}
                    onChange={() => setIsGrey((v) => !v)}
                    disabled={readOnly}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  Is Grey
                </label>
              </div>
            </div>
          </div>
        </CompactMasterFormModal>
      )}
    </div>
  );
}
