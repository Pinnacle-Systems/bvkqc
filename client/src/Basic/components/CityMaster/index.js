import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetCityQuery,
  useGetCityByIdQuery,
  useAddCityMutation,
  useUpdateCityMutation,
  useDeleteCityMutation,
} from "../../../redux/services/CityMasterService";
import { useGetStateQuery } from "../../../redux/services/StateMasterService";

import { toast } from "react-toastify";
import { TextInput, DropdownInput, ToggleButton } from "../../../Inputs";
import { dropDownListObject } from "../../../Utils/contructObject";
import { useDispatch } from "react-redux";
import { statusDropdown } from "../../../Utils/DropdownData";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "City Name", width: 200, type: "text", searchable: true },
  { key: "stateName", header: "State", width: 170, type: "text", searchable: true },
  { key: "countryName", header: "Country", width: 150, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

export default function Form() {
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const [state, setState] = useState("");

  const childRecord = useRef(0);
  const dispatch = useDispatch();

  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
  };
  const { data: stateList, isLoading: isStateLoading } = useGetStateQuery({ params });
  const { data: allData, isLoading, isFetching } = useGetCityQuery({ params, searchParams: "" });

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetCityByIdQuery(id, { skip: !id });

  const [addData] = useAddCityMutation();
  const [updateData] = useUpdateCityMutation();
  const [removeData] = useDeleteCityMutation();

  const syncFormWithDb = useCallback(
    (data) => {
      if (!id) {
        setReadOnly(false);
        setName("");
        setActive(true);
        setState("");
        childRecord.current = 0;
      } else {
        setReadOnly(true);
        setName(data?.name || "");
        setActive(data?.active ?? false);
        setState(data?.stateId || "");
        childRecord.current = data?.childRecord ? data?.childRecord : 0;
      }
    },
    [id]
  );

  useEffect(() => {
    syncFormWithDb(singleData?.data);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const data = {
    name,
    active,
    state,
    id,
  };

  const validateData = (data) => Boolean(data.name && data.state);

  // Flatten nested state/country names so the compact table can show and filter them.
  const tableRows = useMemo(
    () =>
      allData?.data?.map((row) => ({
        ...row,
        stateName: row.state?.name || "",
        countryName: row.state?.country?.name || "",
      })),
    [allData]
  );

  // Returns true only when the server accepted the record.
  const handleSubmitCustom = async (callback, data, text) => {
    try {
      const result = await callback(data).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return false;
      }
      toast.success(text + " Successfully");
      dispatch({
        type: `StateMaster/invalidateTags`,
        payload: ["State"],
      });
      return true;
    } catch (error) {
      console.error("Error:", error);
      toast.error(error?.data?.message || "Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields...!", {
        position: "top-center",
      });
      return;
    }
    if (!window.confirm("Are you sure save the details ...?")) return;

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

  const deleteData = async () => {
    if (!id) return;
    if (!window.confirm("Are you sure to delete...?")) return;
    try {
      const deldata = await removeData(id).unwrap();
      if (deldata?.statusCode === 1) {
        toast.error(deldata?.message);
        closeForm();
        return;
      }
      dispatch({
        type: `StateMaster/invalidateTags`,
        payload: ["State"],
      });
      toast.success("Deleted Successfully");
      closeForm();
    } catch (error) {
      toast.error("something went wrong");
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (form && !readOnly) saveData();
    }
  };

  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    setName("");
    setActive(true);
    setState("");
  };

  const closeForm = () => {
    setForm(false);
    setId("");
  };

  const onDataClick = (rowId) => {
    setId(rowId);
    setForm(true);
  };

  function countryFromState() {
    if (!state) return "";
    const found = stateList?.data?.find((item) => item.id === parseInt(state));
    return found?.country?.name || "";
  }

  const modalTitle = !id ? "Add New City" : readOnly ? "View City" : "Edit City";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">City Master</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add New City
        </button>
      </div>

      <div className="w-full">
        <CompactMasterTable
          columns={TABLE_COLUMNS}
          onDataClick={onDataClick}
          data={tableRows}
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
                name="City Name"
                type="text"
                value={name}
                setValue={setName}
                required={true}
                readOnly={readOnly}
                disabled={childRecord.current > 0}
              />
              <DropdownInput
                name="State"
                options={dropDownListObject(
                  id ? stateList?.data : stateList?.data?.filter((item) => item.active),
                  "name",
                  "id"
                )}
                value={state}
                setValue={setState}
                required={true}
                readOnly={readOnly}
                disabled={childRecord.current > 0}
                loading={isStateLoading}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-x-5">
              <TextInput
                name="Country"
                type="text"
                value={countryFromState()}
                setValue={() => {}}
                readOnly={true}
                disabled={childRecord.current > 0}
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
          </div>
        </CompactMasterFormModal>
      )}
    </div>
  );
}
