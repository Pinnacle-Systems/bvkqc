import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import secureLocalStorage from "react-secure-storage";
import {   useGetdefectCorrectionQuery,
  useGetdefectCorrectionByIdQuery,
  useLazyGetdefectCorrectionByIdQuery,
  useAdddefectCorrectionMutation,
  useUpdatedefectCorrectionMutation,
  useDeletedefectCorrectionMutation,} from "../../../redux/services/DefectCorrectionMasterService";
  import { useGetDefectQuery } from "../../../redux/services/DefectMasterService";
import { toast } from "react-toastify";
import { TextInput, SearchableDropdown, ToggleButton, Modal } from "../../../Inputs";
import { dropDownListObject } from '../../../Utils/contructObject';
import { useDispatch } from "react-redux";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import DefectMaster from "../DefectMaster";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "Name", width: 300, type: "text", searchable: true },
  { key: "defectName", header: "Defect", width: 170, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];
const PARTIAL_SAVE_KEY = "partialStateSaves";

export default function Form() {
  const [form, setForm] = useState(false);
  const [partialReportOpen, setPartialReportOpen] = useState(false);
  const [partialSaves, setPartialSaves] = useState([]);
  const [partialId, setPartialId] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const [defect, setDefect] = useState("");
  const [defectDialog, setDefectDialog] = useState(false);

  const childRecord = useRef(0);
  const dispatch = useDispatch();

  // Load and save partial saves from secureLocalStorage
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
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };

  // API Queries
  const { data: defectList } = useGetDefectQuery({ params });
  const { data: allData, isLoading, isFetching } = useGetdefectCorrectionQuery({ params, searchParams: "" });
  const { data: singleData, isFetching: isSingleFetching } = useGetdefectCorrectionByIdQuery(id, { skip: !id });

  // API Mutations
  const [addData] = useAdddefectCorrectionMutation();
  const [updateData] = useUpdatedefectCorrectionMutation();
  const [removeData] = useDeletedefectCorrectionMutation();
  const [fetchCorrectionById] = useLazyGetdefectCorrectionByIdQuery();

  // Flatten the nested defect name so the compact table can show and filter it.
  const tableRows = useMemo(
    () =>
      allData?.data?.map((row) => ({
        ...row,
        defectName: row.Defect?.name || "",
      })),
    [allData]
  );

  // Partial Save Functions (the partial-save button is not exposed in the compact form UI)
  // eslint-disable-next-line no-unused-vars
  const handlePartialSave = () => {
    const partialData = {
      name,
      active,
      defect,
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

    toast.success("defectCorrection partially saved successfully!");
  };

  const loadPartialSave = (partial) => {
    setName(partial.name);
    setActive(partial.active);
    setDefect(partial.defect);
    setPartialId(partial.id);
    setId(""); // Clear any existing ID when loading partial save
    setReadOnly(false); // Allow editing of partial saves
    setForm(true);
    setPartialReportOpen(false);
  };

  const deletePartialSave = (idToDelete) => {
    setPartialSaves((prev) => prev.filter((item) => item.id !== idToDelete));
    if (idToDelete === partialId) {
      setPartialId(null);
    }
  };

  // Form Sync and Data Handling
  const syncFormWithDb = useCallback((data) => {
    if (!id) {
      // When no ID, it's a new form
      setReadOnly(false);
      setName("");
      setActive(true);
      setDefect("");
    } else {
      // When ID exists, it's an existing record
      setReadOnly(true); // Start in read-only mode for existing records
      setName(data?.name || "");
      setActive(data?.active ?? false);
      setDefect(data?.defectId || "");
      childRecord.current = data?.childRecord ? data?.childRecord : 0;
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      syncFormWithDb(singleData?.data);
    }
  }, [isSingleFetching, id, syncFormWithDb, singleData]);

  const data = {
    name,
    active,
    defectId: defect,
    id,
    companyId: params.companyId,
  };

  const validateData = (data) => {
    if (data.name && data.defectId) {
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

      toast.success(`${text} Successfully`);
      dispatch({
        type: `defectMaster/invalidateTags`,
        payload: ['Defects'],
      });
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error(error.data?.message || "An error occurred");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields (Name,  and defect)!");
      return;
    }
    if (!window.confirm("Are you sure you want to save the details?")) return;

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
      // From the list the record isn't loaded, so check where it is used before confirming.
      if (rowId !== id) {
        try {
          const res = await fetchCorrectionById(rowId).unwrap();
          if (res?.data?.deleteBlockMessage) {
            toast.error(res.data.deleteBlockMessage);
            return;
          }
        } catch (error) {
          console.error("Child record check failed:", error);
        }
      }
      if (!window.confirm("Are you sure you want to delete this Defect Correction Master?")) return;

      try {
        const result = await removeData(rowId).unwrap();
        if (result.statusCode === 1) {
          toast.error(result.message);
          return;
        }
        setId("");
        toast.success("Deleted Successfully");
        setForm(false);
        dispatch({
          type: `DefectMaster/invalidateTags`,
          payload: ['Defects'],
        });
      } catch (error) {
        toast.error(error.data?.message || "Something went wrong");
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
    setName("");
    setActive(true);
    setDefect("");
    setForm(true);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    setPartialId(null);
  };

  const onDataClick = (id) => {
    setId(id);
    setForm(true);
    setReadOnly(true); // Start in read-only mode when clicking on existing record
  };

  // Partial Report Component
  const PartialReport = () => (
    <Modal
      isOpen={partialReportOpen}
      widthClass={"w-3/4"}
      onClose={() => setPartialReportOpen(false)}
    >
      <div className="p-4">
        <h2 className="text-lg font-semibold mb-3">Partially Saved defectCorrection</h2>
        {partialSaves.length === 0 ? (
          <p className="text-gray-600 text-sm">No partially saved defectCorrection</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Defect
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
                {partialSaves.map((save) => {
                  const defectName = defectList?.data?.find(c => c.id === save.defect)?.name || '';
                  return (
                    <tr key={save.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm">{save.name}</td>
                     
                      <td className="px-4 py-3 text-sm">{defectName}</td>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );

  const modalTitle = !id
    ? "Add New Defect Correction"
    : readOnly
    ? "View Defect Correction"
    : "Edit Defect Correction";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Defect Correction Master</h1>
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
            + Add New Defect Correction
          </button>
        </div>
      </div>

      <div className="w-full flex items-start">
        <div className="w-full">
          <CompactMasterTable
            columns={TABLE_COLUMNS}
            onDataClick={onDataClick}
            data={tableRows}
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
                  name="Defect Correction Name"
                  type="text"
                  value={name}
                  setValue={setName}
                  required={true}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                <SearchableDropdown
                  name="Defect"
                  placeholder="Select Defect"
                  addNewLabel="+ Add New Defect"
                  onAddNew={() => setDefectDialog(true)}
                  options={dropDownListObject(
                    (id ? defectList?.data : defectList?.data?.filter(item => item.active)) || [],
                    "name",
                    "id"
                  )}
                  value={defect}
                  setValue={setDefect}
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
                  value={active}
                  setActive={setActive}
                  required={true}
                  readOnly={readOnly || childRecord.current > 0}
                />
              </div>
            </div>
          </CompactMasterFormModal>
        )}
        {/* the real Defect master "Add New Defect" modal, opened on top of this one */}
        {defectDialog && (
          <DefectMaster
            startNew
            onClose={() => setDefectDialog(false)}
            onSaved={(newDefectId) => {
              if (newDefectId) setDefect(newDefectId);
            }}
          />
        )}
      </div>

      <PartialReport />
    </div>
  );
}
