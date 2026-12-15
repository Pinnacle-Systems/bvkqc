import React, { useEffect, useState, useRef, useCallback } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetLineMasterQuery,
  useGetLineMasterByIdQuery,
  useLazyGetLineMasterByIdQuery,
  useAddLineMasterMutation,
  useUpdateLineMasterMutation,
  useDeleteLineMasterMutation
} from "../../redux/services/LineMasterService";
import { useGetBranchQuery } from "../../redux/services/BranchMasterService";
import { useGetEmployeeQuery } from "../../redux/services/EmployeeMasterService";
import { toast } from "react-toastify";
import CompactMasterTable from "./CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "./CompactMaster/CompactMasterFormModal";
import { TextInput, ToggleButton, DropdownInput } from "../../Inputs";
import { statusDropdown } from "../../Utils/DropdownData";
import { confirmDelete, confirmSave } from "../../ReusableComponents/ConfirmDialog";

const TABLE_COLUMNS = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "lineNo", header: "Line No", width: 130, type: "text", searchable: true },
  { key: "code", header: "Code", width: 120, type: "text", searchable: true },
  { key: "lineName", header: "Line Name", width: 230, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

export default function LineMaster() {
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [branchId,setBranchId ] = useState("")
  const [lineNo, setLineNo] = useState("");
  const [lineName, setLineName] = useState("");
  const [code, setCode] = useState("");
  const [active, setActive] = useState(true);
  const [empId, setEmpId] = useState("");
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState(false);
  const childRecord = useRef(0);

  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "currentBranchId"
  );

  const params = {
    companyId: companyId,
  };

  const {
    data: allData,
    isLoading,
    isFetching,
    error: lineError
  } = useGetLineMasterQuery({ params, searchParams: "" });

  const {
    data: EmpData,
    error: empError,
    isLoading: empLoading
  } = useGetEmployeeQuery({ params });
   const {
      data: branches = [],
      isLoading: branchesLoading,
      error: branchesError,
    } = useGetBranchQuery({ params: { companyId } });
    console.log(branches,"branches")

  useEffect(() => {
    if (lineError) toast.error("Failed to load line data");
    if (empError) toast.error("Failed to load employee data");
  }, [lineError, empError]);

  const employeeOptions = EmpData?.data?.map(emp => ({
    value: emp.id,
    show: `${emp.name}`,
  })) || [];
  const branchOptions = branches?.data?.map(branch=>({
    value:branch.id,
    show: `${branch.branchName}`
  }))


  const {
    data: singleData,
    error: singleError
  } = useGetLineMasterByIdQuery(id, { skip: !id });

  useEffect(() => {
    if (singleError) toast.error("Failed to load line details");
    if (singleData?.data) syncFormWithDb(singleData.data);
  }, [singleError, singleData]);

  const [addData] = useAddLineMasterMutation();
  const [updateData] = useUpdateLineMasterMutation();
  const [removeData] = useDeleteLineMasterMutation();
  const [fetchLineById] = useLazyGetLineMasterByIdQuery();

  const data = {
    lineNo,
    branchId,
    lineName,
    code: code.trim(),
    id,
    active,
    companyId: params.companyId,
    empId,
  };

  const syncFormWithDb = useCallback((data) => {
    if (!id) {
      resetForm();
    } else {
      setReadOnly(true);
      setLineNo(data?.lineNo || "");
      setLineName(data?.lineName || "");
      setCode(data?.code || "");
      setActive(data?.active ?? false);
      setEmpId(data?.empId || "");
      setBranchId(data?.branchId || "")
    }
  }, [id]);

  const resetForm = () => {
    setReadOnly(false);
    setLineNo("");
    setLineName("");
    setCode("");
    setBranchId("")
    setActive(true);
    setEmpId("");
  };

  const validateData = () => {
    const newErrors = {};
    if (!lineNo) newErrors.lineNo = "Line No is required";
    if (!lineName) newErrors.lineName = "Line Name is required";
    if (!code.trim()) newErrors.code = "Code is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleApiCall = async (callback, data, successMessage) => {
    try {
      const result = await callback(data).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "Operation failed");
        return false;
      }
      setId(result.data.id);
      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(error.data?.message || "Operation failed");
      return false;
    }
  };

  const saveData = async (exitAfterSave = false) => {
    if (!validateData()) {
      toast.error("Please fill all required fields...!");
      return;
    }
    if (!await confirmSave(Boolean(id))) return;

    const success = id
      ? await handleApiCall(updateData, data, "Updated successfully")
      : await handleApiCall(addData, data, "Added successfully");

    if (success) {
      if (exitAfterSave) {
        setForm(false);
        setId("");
      } else {
        setId("");
        resetForm();
      }
    }
  };

  const deleteData = async (idToDelete = id) => {
    if (!idToDelete) return;

    // From the list icon the record isn't loaded, so check where the line is used before confirming.
    if (idToDelete !== id) {
      try {
        const res = await fetchLineById(idToDelete).unwrap();
        if (res?.data?.deleteBlockMessage) {
          toast.error(res.data.deleteBlockMessage);
          return;
        }
      } catch (error) {
        console.error("Child record check failed:", error);
      }
    }

    if (!await confirmDelete()) return;

    try {
      const result = await removeData(idToDelete).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message);
      } else {
        toast.success("Deleted successfully");
      }
      setId("");
      setForm(false);
    } catch (error) {
      toast.error("Deletion failed");
    }
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
      event.preventDefault();
      saveData();
    }
  };

  const closeForm = () => {
    setForm(false);
    setErrors({});
    setId("");
  };

  const modalTitle = !id ? "Add New Line" : readOnly ? "View Line" : "Edit Line";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Line Master</h1>
        <button
          onClick={() => {
            setId("");
            resetForm();
            setForm(true);
          }}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add New Line
        </button>
      </div>

      <div className="w-full">
        <CompactMasterTable
          columns={TABLE_COLUMNS}
          onDataClick={(id) => {
            setId(id);
            setForm(true);
          }}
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
          deleteData={() => deleteData(id)}
          readOnly={readOnly}
          childRecord={0}
        >
          <div className="[&_label]:font-semibold [&_label]:text-gray-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
              <TextInput
                name="Line No"
                value={lineNo}
                setValue={setLineNo}
                required
                readOnly={readOnly}
                disabled={childRecord.current > 0}
                error={errors.lineNo}
              />
              <TextInput
                name="Code"
                value={code}
                setValue={setCode}
                placeholder="Enter Code"
                required
                readOnly={readOnly}
                error={errors.code}
              />
              <TextInput
                name="Line Name"
                value={lineName}
                setValue={setLineName}
                required
                readOnly={readOnly}
                error={errors.lineName}
              />
              <DropdownInput
                name="Line Incharge"
                options={employeeOptions}
                value={empId}
                setValue={setEmpId}
                required
                readOnly={readOnly}
                disabled={childRecord.current > 0}
                loading={empLoading}
              />
              <DropdownInput
                name="Branch"
                options={branchOptions}
                value={branchId}
                setValue={setBranchId}
                required
                readOnly={readOnly}
                disabled={childRecord.current > 0}
                loading={empLoading}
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
                  required
                  readOnly={readOnly}
                />
              </div>
            </div>
          </div>
        </CompactMasterFormModal>
      )}
    </div>
  );
}
