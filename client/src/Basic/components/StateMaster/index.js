import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetStateQuery,
  useGetStateByIdQuery,
  useLazyGetStateByIdQuery,
  useAddStateMutation,
  useUpdateStateMutation,
  useDeleteStateMutation,
} from "../../../redux/services/StateMasterService";
import { useGetCountriesQuery } from "../../../redux/services/CountryMasterService";
import { toast } from "react-toastify";
import { TextInput, SearchableDropdown, ToggleButton, Modal } from "../../../Inputs";
import { dropDownListObject } from '../../../Utils/contructObject';
import { useDispatch } from "react-redux";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import CountryMaster from "../CountryMaster";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "code", header: "Code", width: 110, type: "text", searchable: true },
  { key: "name", header: "State Name", width: 200, type: "text", searchable: true },
  { key: "gstNo", header: "GST No", width: 150, type: "text", searchable: true },
  { key: "countryName", header: "Country", width: 160, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];
const PARTIAL_SAVE_KEY = "partialStateSaves";

/**
 * State Master page. Optional props let other forms (City Master) reuse its "Add New State" modal:
 *   startNew  open straight into the Add New State modal and hide the list page
 *   onClose   called when that modal closes (any way)
 *   onSaved   called with the new state's id after a state is added
 */
export default function Form({ startNew = false, onClose = null, onSaved = null }) {
  const [form, setForm] = useState(false);
  const [partialReportOpen, setPartialReportOpen] = useState(false);
  const [partialSaves, setPartialSaves] = useState([]);
  const [partialId, setPartialId] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const [country, setCountry] = useState("");
  const [countryDialog, setCountryDialog] = useState(false);
  const [gstNo, setGstNo] = useState("");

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
  const { data: countriesList } = useGetCountriesQuery({ params });
  const { data: allData, isLoading, isFetching } = useGetStateQuery({ params, searchParams: "" });
  const { data: singleData, isFetching: isSingleFetching } = useGetStateByIdQuery(id, { skip: !id });

  // API Mutations
  const [addData] = useAddStateMutation();
  const [updateData] = useUpdateStateMutation();
  const [removeData] = useDeleteStateMutation();
  const [fetchStateById] = useLazyGetStateByIdQuery();

  // Rows for the compact table: flatten the nested country name so it can be shown/filtered.
  const tableRows = useMemo(
    () =>
      allData?.data?.map((row) => ({
        ...row,
        countryName: row.country?.name || "",
      })),
    [allData]
  );

  // Partial Save Functions (the partial-save button is not exposed in the compact form UI)
  // eslint-disable-next-line no-unused-vars
  const handlePartialSave = () => {
    const partialData = {
      name,
      code,
      active,
      country,
      gstNo,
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

    toast.success("State partially saved successfully!");
  };

  const loadPartialSave = (partial) => {
    setName(partial.name);
    setCode(partial.code);
    setActive(partial.active);
    setCountry(partial.country);
    setGstNo(partial.gstNo);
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
      setCode("");
      setActive(true);
      setCountry("");
      setGstNo("");
    } else {
      // When ID exists, it's an existing record
      setReadOnly(true); // Start in read-only mode for existing records
      setName(data?.name || "");
      setCode(data?.code || "");
      setActive(data?.active ?? false);
      setCountry(data?.countryId || "");
      setGstNo(data?.gstNo || "");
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
    code,
    active,
    countryId: country,
    gstNo,
    id,
    companyId: params.companyId,
  };

  const validateData = (data) => {
    if (data.name && data.code && data.countryId) {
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
        type: `countryMaster/invalidateTags`,
        payload: ['Countries'],
      });
      if (text === "Added" && onSaved && result?.data?.id) onSaved(result.data.id);
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error(error.data?.message || "An error occurred");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields (Name, Code, and Country)!");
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
      if (!window.confirm("Are you sure you want to delete this state?")) return;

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
          type: `countryMaster/invalidateTags`,
          payload: ['Countries'],
        });
      } catch (error) {
        toast.error(error.data?.message || "Something went wrong");
      }
    }
  };

  // Delete icon in the list: confirm right away, without opening the View State popup.
  const deleteRow = async (rowId) => {
    if (!rowId) return;

    try {
      const res = await fetchStateById(rowId).unwrap();
      if (res?.data?.childRecord > 0) {
        toast.error("Cannot delete - child records exist");
        return;
      }
    } catch (error) {
      console.error("Child record check failed:", error);
    }

    if (!window.confirm("Are you sure you want to delete this state?")) return;

    try {
      const result = await removeData(rowId).unwrap();
      if (result.statusCode === 1) {
        toast.error(result.message);
        return;
      }
      toast.success("Deleted Successfully");
      dispatch({
        type: `countryMaster/invalidateTags`,
        payload: ['Countries'],
      });
    } catch (error) {
      toast.error(error.data?.message || "Something went wrong");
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
    setCode("");
    setActive(true);
    setCountry("");
    setGstNo("");
    setForm(true);
  };

  const closeForm = () => {
    setForm(false);
    setId("");
    setPartialId(null);
    if (onClose) onClose();
  };

  // Embedded use: open the Add New State modal as soon as the component mounts.
  useEffect(() => {
    if (startNew) onNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);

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
        <h2 className="text-lg font-semibold mb-3">Partially Saved States</h2>
        {partialSaves.length === 0 ? (
          <p className="text-gray-600 text-sm">No partially saved states</p>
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
                    Country
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    GST No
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
                  const countryName = countriesList?.data?.find(c => c.id === save.country)?.name || '';
                  return (
                    <tr key={save.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm">{save.name}</td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-600">
                        {save.code}
                      </td>
                      <td className="px-4 py-3 text-sm">{countryName}</td>
                      <td className="px-4 py-3 text-sm">{save.gstNo || '-'}</td>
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
    ? "Add New State"
    : readOnly
    ? "View State"
    : "Edit State";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {!startNew && (
      <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">State Master</h1>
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
            + Add New State
          </button>
        </div>
      </div>
      )}

      <div className="w-full flex items-start">
        {!startNew && (
        <div className="w-full">
          <CompactMasterTable
            columns={TABLE_COLUMNS}
            onDataClick={onDataClick}
            data={tableRows}
            loading={isLoading || isFetching}
            setReadOnly={setReadOnly}
            deleteData={deleteData}
            onDelete={deleteRow}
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
                  name="State Name"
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
              <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
                <TextInput
                  name="GST No"
                  type="text"
                  value={gstNo}
                  setValue={setGstNo}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                <SearchableDropdown
                  name="Country"
                  placeholder="Select Country"
                  addNewLabel="+ Add New Country"
                  onAddNew={() => setCountryDialog(true)}
                  options={dropDownListObject(
                    (id ? countriesList?.data : countriesList?.data?.filter(item => item.active)) || [],
                    "name",
                    "id"
                  )}
                  value={country}
                  setValue={setCountry}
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
            {/* the real Country master "Add New Country" modal, opened on top of this form */}
            {countryDialog && (
              <CountryMaster
                startNew
                onClose={() => setCountryDialog(false)}
                onSaved={(newCountryId) => setCountry(newCountryId)}
              />
            )}
          </CompactMasterFormModal>
        )}
      </div>

      <PartialReport />
    </div>
  );
}
