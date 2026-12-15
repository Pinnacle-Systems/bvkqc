import React, { useEffect, useState, useRef, useCallback } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetEmployeeCategoryQuery,
  useGetEmployeeCategoryByIdQuery,
  useLazyGetEmployeeCategoryByIdQuery,
  useAddEmployeeCategoryMutation,
  useUpdateEmployeeCategoryMutation,
  useDeleteEmployeeCategoryMutation,
} from "../../../redux/services/EmployeeCategoryMasterService";

import { toast } from "react-toastify";
import { TextInput, Modal, ToggleButton } from "../../../Inputs";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import { statusDropdown } from "../../../Utils/DropdownData";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "code", header: "Code", width: 140, type: "text", searchable: true },
  { key: "name", header: "Designation Name", width: 230, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

const PARTIAL_SAVE_KEY = "partialDesignationSaves";

export default function Form() {
  const [form, setForm] = useState(false);
  const [partialReportOpen, setPartialReportOpen] = useState(false);
  const [partialSaves, setPartialSaves] = useState([]);
  const [partialId, setPartialId] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState({});
  const childRecord = useRef(0);
  useEffect(() => {
    const savedPartial = secureLocalStorage.getItem(PARTIAL_SAVE_KEY);
    if (savedPartial) {
      setPartialSaves(JSON.parse(savedPartial));
    }
  }, []);

  useEffect(() => {
    secureLocalStorage.setItem(PARTIAL_SAVE_KEY, JSON.stringify(partialSaves));
  }, [partialSaves]);

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "currentBranchId"
    ),
  };
  // Existing queries and mutations
  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetEmployeeCategoryQuery({ params, searchParams: "" });

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetEmployeeCategoryByIdQuery(id, { skip: !id });

  const [addData] = useAddEmployeeCategoryMutation();
  const [updateData] = useUpdateEmployeeCategoryMutation();
  const [removeData] = useDeleteEmployeeCategoryMutation();
  const [fetchCategoryById] = useLazyGetEmployeeCategoryByIdQuery();

  // Partial-save button is not exposed in the compact form UI; kept for the saved-drafts report.
  // eslint-disable-next-line no-unused-vars
  const handlePartialSave = () => {
    const partialData = {
      name,
      code,
      active,
      timestamp: new Date().toISOString(),
    };

    if (partialId) {
      setPartialSaves((prev) =>
        prev.map((item) =>
          item.id === partialId ? { ...partialData, id: partialId } : item
        )
      );
    } else {
      const newId = Date.now().toString();
      setPartialSaves((prev) => [...prev, { ...partialData, id: newId }]);
      setPartialId(newId);
    }

    toast.success("Partially saved successfully!");
  };

  const loadPartialSave = (partial) => {
    setName(partial.name);
    setCode(partial.code);
    setActive(partial.active);
    setPartialId(partial.id);
    setForm(true);
    setPartialReportOpen(false);
  };

  const deletePartialSave = (idToDelete) => {
    setPartialSaves((prev) => prev.filter((item) => item.id !== idToDelete));
    if (idToDelete === partialId) {
      setPartialId(null);
    }
  };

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
    name,
    code,
    active,
    companyId: params.companyId,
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

      if (partialId) {
        deletePartialSave(partialId);
        setPartialId(null);
      }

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
          const res = await fetchCategoryById(rowId).unwrap();
          const count = res?.data?.childRecord || 0;
          if (count > 0) {
            const names = res.data.childEmployees || [];
            const more = count > names.length ? ` and ${count - names.length} more` : "";
            toast.error(
              names.length
                ? `Cannot delete this Designation Master because it is currently associated with Employee: ${names.join(", ")}${more}.`
                : "Cannot delete this Designation Master because it is currently associated with Employee records."
            );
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
    setPartialId(null);
    setReadOnly(false);
    setForm(true);
    setName("");
    setCode("");
    setActive(true);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    setErrors({});
    setPartialId(null);
  };

  function onDataClick(id) {
    setId(id);
    setForm(true);
  }

  const PartialReport = () => (
    <Modal
      isOpen={partialReportOpen}
      widthClass={"w-3/4"}
      onClose={() => setPartialReportOpen(false)}
    >
      <div className="p-4">
        <h2 className="text-lg font-semibold mb-3">Partially Saved</h2>
        {partialSaves.length === 0 ? (
          <p className="text-gray-600 text-sm">
            No partially saved
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Code
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date Saved
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {partialSaves.map((save) => (
                  <tr key={save.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm">{save.name}</td>
                    <td className="px-4 py-3 text-sm font-mono text-gray-600">
                      {save.code}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          save.active
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {save.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {new Date(save.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-sm space-x-2">
                      <button
                        onClick={() => loadPartialSave(save)}
                        className="text-indigo-600 hover:text-indigo-800 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deletePartialSave(save.id)}
                        className="text-red-600 hover:text-red-800 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );

  const modalTitle = !id
    ? "Add New Designation"
    : readOnly
    ? "View Designation"
    : "Edit Designation";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">
          Employee Designation Master
        </h1>
        <div className="flex items-center">
          {partialSaves.length > 0 && (
            <button
              onClick={() => setPartialReportOpen(true)}
              className="mr-3 hover:bg-yellow-500 hover:text-white text-xs px-3 py-1 border border-yellow-500 text-yellow-600 rounded shadow-md"
            >
              Partial Saves ({partialSaves.length})
            </button>
          )}
          <button
            onClick={onNew}
            className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
          >
            + Add New Designation
          </button>
        </div>
      </div>
      <div className="w-full flex items-start">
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
                  name="Designation Name"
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
      <PartialReport />
    </div>
  );
}
