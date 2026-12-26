import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import secureLocalStorage from "react-secure-storage";
import {
  useGetEmployeeQuery,
  useGetEmployeeByIdQuery,
  useAddEmployeeMutation,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
} from "../../../redux/services/EmployeeMasterService";
import { useGetCityQuery } from "../../../redux/services/CityMasterService";
import LiveWebCam from "../LiveWebCam";
import { toast } from "react-toastify";
import {
  TextInput,
  DropdownInput,
  SearchableDropdown,
  TextArea,
  DateInput,
  DisabledInput,
  ToggleButton,
} from "../../../Inputs";

import {
  dropDownListObject,
  dropDownListMergedObject,
} from "../../../Utils/contructObject";
import Modal from "../../../UiComponents/Modal";
import {
  statusDropdown,
  employeeType,
  genderList,
  maritalStatusList,
  bloodList,
} from "../../../Utils/DropdownData";
import moment from "moment";
import { useGetEmployeeCategoryQuery } from "../../../redux/services/EmployeeCategoryMasterService";
import { getCommonParams, viewBase64String } from "../../../Utils/helper";
import SingleImageFileUploadComponent from "../SingleImageUploadComponent";
import EmployeeLeavingForm from "./EmployeeLeavingForm";
import EmployeeCategory from "../EmployeeCategory";
import DepartmentMaster from "../DepartmentMaster";
import { useGetDepartmentQuery } from "../../../redux/services/DepartmentMasterService";
import { useDispatch } from "react-redux";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Mail,
  Search,
  Table,
  X,
} from "lucide-react";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import imageDefault from "../../../assets/default-dp.png";
import { useGetBranchQuery } from "../../../redux/services/BranchMasterService";
import { confirmDelete, confirmSave } from "../../../ReusableComponents/ConfirmDialog";
const MODEL = "Employee Master";
/**
 * Employee Master page. Optional props let other screens (Inline Quality 7 Point Report) reuse its
 * "Add New Employee" form, like State Master does for City Master:
 *   startNew           open straight into the Add New Employee form and hide the list page
 *   onClose            called when that form closes (any way)
 *   onSaved            called with the new employee's id after an employee is added
 *   defaultCategoryId  Employee Category pre-selected in the new form
 */
export default function Form({ startNew = false, onClose = null, onSaved = null, defaultCategoryId = "" } = {}) {
  const [view, setView] = useState("table");
  const [form, setForm] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [openTable, setOpenTable] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [panNo, setPanNo] = useState("");
  const [name, setName] = useState("");
  const [biometricNo, setBiometricNo] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [dob, setDob] = useState("");
  const [chamberNo, setChamberNo] = useState("");
  const [localAddress, setlocalAddress] = useState("");
  const [localCity, setLocalCity] = useState("");
  const [localPincode, setLocalPincode] = useState("");
  const [mobile, setMobile] = useState("");
  const [degree, setDegree] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [salaryPerMonth, setSalaryPerMonth] = useState("");
  const [commissionCharges, setCommissionCharges] = useState("");
  const [gender, setGender] = useState("");
  const [regNo, setRegNo] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [permAddress, setPermAddress] = useState("");
  const [permCity, setPermCity] = useState("");
  const [permPincode, setPermPincode] = useState("");
  const [email, setEmail] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("");
  const [consultFee, setConsultFee] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [ifscNo, setIfscNo] = useState("");
  const [branchName, setbranchName] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [department, setDepartment] = useState("");
  const [employeeCategory, setEmployeeCategory] = useState("");
  const [categoryDialog, setCategoryDialog] = useState(false);
  const [departmentDialog, setDepartmentDialog] = useState(false);
  const [branchId, setBranchId] = useState("");
  const [permanent, setPermanent] = useState("");
  const [active, setActive] = useState(true);
  const [branchPrefixCategory, setBranchPrefixCategory] = useState("");
  const [leavingForm, setLeavingForm] = useState(false);
  const [leavingDate, setLeavingDate] = useState("");
  const [leavingReason, setLeavingReason] = useState("");
  const [canRejoin, setCanRejoin] = useState("");
  const [rejoinReason, setRejoinReason] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const [image, setImage] = useState(null);
  const [newForm, setNewForm] = useState(false);
  const [formHeading, setFormHeading] = "";
  const childRecord = useRef(0);
  const dispatch = useDispatch();
  const params = {
    companyId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userCompanyId"
    ),
    finYearId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "currentFinYear"
    ),
    userId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "userId"
    ),
    branchId: secureLocalStorage.getItem(
      sessionStorage.getItem("sessionId") + "currentBranchId"
    ),
  };
  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );
  const {
    data: cityList,
    isLoading: cityLoading,
    isFetching: cityFetching,
  } = useGetCityQuery({ params });

  const { data: employeeCategoryList } = useGetEmployeeCategoryQuery({
    params: companyId,
  });
  const { data: branchList } = useGetBranchQuery({
    params: companyId,
  });
  const { data: departmentList } = useGetDepartmentQuery({ params });
  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetEmployeeQuery({ params, searchParams: searchValue }, { refetchOnMountOrArgChange: true });

  const isCurrentEmployeeDoctor = (employeeCategory) =>
    employeeCategoryList.data
      .find((cat) => parseInt(cat.id) === parseInt(employeeCategory))
      ?.name?.toUpperCase() === "DOCTOR";
  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetEmployeeByIdQuery(id, { skip: !id });

  const [addData] = useAddEmployeeMutation();
  const [updateData] = useUpdateEmployeeMutation();
  const [removeData] = useDeleteEmployeeMutation();

  const getRegNo = useCallback(() => {
    if (id || isLoading || isFetching) return;

    if (allData?.Regno) {
      setRegNo(allData?.Regno);
    }
  }, [allData, isLoading, isFetching, id]);

  useEffect(getRegNo, id[(getRegNo, id)]);

  const syncFormWithDb = useCallback(
    (data) => {
      if (!id) {
        setReadOnly(false);
        setPanNo("");
        setName("");
        setBiometricNo("");
        setFatherName("");
        setDob("");
        setChamberNo("");
        setlocalAddress("");
        setLocalCity("");
        setLocalPincode("");
        setMobile("");
        setDegree("");
        setSpecialization("");
        setSalaryPerMonth("");
        setCommissionCharges("");
        setGender("");
        setRegNo("");
        setJoiningDate("");
        setPermAddress("");
        setPermCity("");
        setPermPincode("");
        setEmail("");
        setMaritalStatus("");
        setConsultFee("");
        setAccountNo("");
        setIfscNo("");
        setbranchName("");
        setBloodGroup("");
        setDepartment("");
        setImage(null);
        setEmployeeCategory("");
        setPermanent("");
        setActive(true);
        setLeavingDate("");
        setLeavingReason("");
        setCanRejoin(false);
        setRejoinReason("");
        return;
      }
      setPanNo(data?.panNo || "");
      setName(data?.name || "");
      setBiometricNo(data?.biometricNo || "");
      setFatherName(data?.fatherName || "");
      setDob(data?.dob ? moment.utc(data?.dob).format("YYYY-MM-DD") : "");
      setChamberNo(data?.chamberNo || "");
      setlocalAddress(data?.localAddress || "");
      setLocalCity(data?.localCity?.id || "");
      setLocalPincode(data?.localPincode || "");
      setMobile(data?.mobile || "");
      setDegree(data?.degree || "");
      setSpecialization(data?.specialization || "");
      setSalaryPerMonth(data?.salaryPerMonth || "");
      setCommissionCharges(data?.commissionCharges || "");
      setGender(data?.gender || "");
      setRegNo(data?.regNo || "");
      setJoiningDate(
        data?.joiningDate
          ? moment.utc(data?.joiningDate).format("YYYY-MM-DD")
          : ""
      );
      setPermAddress(data?.permAddress || "");
      setPermCity(data?.permCity?.id || "");
      setPermPincode(data?.permPincode || "");
      setEmail(data?.email || "");
      setMaritalStatus(data?.maritalStatus || "");
      setConsultFee(data?.consultFee || "");
      setAccountNo(data?.accountNo || "");
      setIfscNo(data?.ifscNo || "");
      setbranchName(data?.branchName || "");
      setBloodGroup(data?.bloodGroup || "");
      setDepartment(data?.department?.id || "");
      setImage(data?.imageBase64 ? viewBase64String(data?.imageBase64) : null);
      setEmployeeCategory(data?.employeeCategoryId || "");
      setPermanent(data?.permanent || "");
      setActive(data?.active? data?.active: true);

      // Employee Leaving Form states
      setLeavingDate(data?.leavingDate || "");
      setLeavingReason(data?.leavingReason || "");
      setCanRejoin(data?.canRejoin || false);
      setRejoinReason(data?.rejoinReason || "");
      setBranchId(data?.branchId ||"");

      secureLocalStorage.setItem(
        sessionStorage.getItem("sessionId") + "currentEmployeeSelected",
        data?.id
      );
    },
    [id]
  );

  useEffect(() => {
    syncFormWithDb(singleData?.data);
  }, [isSingleFetching, isSingleLoading, id, syncFormWithDb, singleData]);

  const data = {
    // branchId: secureLocalStorage.getItem(
    //   sessionStorage.getItem("sessionId") + "currentBranchId"
    // ),
    branchId,
    panNo,
    name,
    biometricNo: biometricNo.trim(),
    fatherName,
    dob,
    chamberNo,
    localAddress,
    localCity,
    localPincode,
    mobile,
    degree,
    specialization,
    salaryPerMonth,
    commissionCharges,
    gender,
    joiningDate,
    permAddress,
    permCity,
    permPincode,
    email,
    maritalStatus,
    consultFee,
    accountNo,
    ifscNo,
    branchName,
    bloodGroup,
    ...(department && { department }),
    employeeCategoryId: employeeCategory,
    permanent,
    active,
    id,
    leavingReason,
    leavingDate,
    canRejoin,
    rejoinReason,
    regNo,
  };



  // Returns true once saved. On a refusal (e.g. a repeated Bio Metric Number) it shows why and returns
  // false, so the form stays open with what was typed.
  const handleSubmitCustom = async (callback, data, text) => {
    try {
      let returnData;
      const formData = new FormData();
      for (let key in data) {
        formData.append(key, data[key]);
      }
      if (image instanceof File) {
        formData.append("image", image);
      } else if (!image) {
        formData.append("isDeleteImage", true);
      }
      if (text === "Updated") {
        returnData = await callback({ id, body: formData }).unwrap();
      } else {
        returnData = await callback(formData).unwrap();
      }
      if (returnData?.statusCode === 1) {
        toast.error(returnData?.message || "Something went wrong!");
        return false;
      }
      setReadOnly(true); // the saved record stays open: lock it, so the next one is not typed over it
      setId(returnData.data.id);
      if (text === "Added" && onSaved && returnData.data.id) onSaved(returnData.data.id);
      toast.success(text + "Successfully");
      setSearchValue("");
      setStep(1);
      dispatch({
        type: `EmployeeCategoryMaster/invalidateTags`,
        payload: ["Employee Category"],
      });
      dispatch({
        type: `DepartmentMaster/invalidateTags`,
        payload: ["Department"],
      });
      dispatch({
        type: `CityMaster/invalidateTags`,
        payload: ["City/State Name"],
      });
      return true;
    } catch (error) {
      toast.error(error?.data?.message || "Something went wrong!");
      return false;
    }
  };
  console.log(employeeCategoryList?.data,"employeeCategoryList?.data")

  const saveData = () => {
    if (!validateRequired()) {
      toast.error("Please fill all mandatory fields");
      return;
    }
    if (!JSON.parse(active)) {
      setLeavingForm(true);
    } else {
      if (id) {
        handleSubmitCustom(updateData, data, "Updated");
      } else {
        handleSubmitCustom(addData, data, "Added");
      }
    }
  };
  const saveDataandExit = async (exitAfterSave = false) => {
      if (!validateRequired()) {
        toast.error("Please fill all mandatory fields");
        return;
      }
      if (!await confirmSave(Boolean(id))) return;
  
      try {
        const saved = id
          ? await handleSubmitCustom(updateData, data, "Updated")
          : await handleSubmitCustom(addData, data, "Added");
        if (!saved) return;
        if (!exitAfterSave) {
          onNew();  
        } else {
          setForm(false); 
          setId("");
          
        }
      } catch (error) {
        console.error("Save failed:", error);
      }
    };

  // rowId is passed when deleting from the list icon (no popup); the popup's Delete button uses the open record's id.
  const deleteData = async (rowId = id) => {
    if (rowId) {
      if (!await confirmDelete()) {
        return;
      }
      try {
        await removeData(rowId);
        setId("");
        dispatch({
          type: `EmployeeCategoryMaster/invalidateTags`,
          payload: ["Employee Category"],
        });
        dispatch({
          type: `DepartmentMaster/invalidateTags`,
          payload: ["Department"],
        });
        dispatch({
          type: `cityMaster/invalidateTags`,
          payload: ["City/State Name"],
        });
        toast.success("Deleted Successfully");
        setForm(false);
        setSearchValue("");
        setStep(1);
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
  const input1Ref = useRef(null);
  const input2Ref = useRef(null);
  const input3Ref = useRef(null);
  const handleKeyNext = (e, nextRef) => {
    if (e.key === "Enter") {
      e.preventDefault();
      nextRef?.current?.focus();
    }
  };
  const onNew = () => {
    setId("");
    setReadOnly(false);
    setForm(true);
    setSearchValue("");
     setPanNo("");
        setName("");
        setBiometricNo("");
        setFatherName("");
        setDob("");
        setChamberNo("");
        setlocalAddress("");
        setLocalCity("");
        setLocalPincode("");
        setMobile("");
        setDegree("");
        setSpecialization("");
        setSalaryPerMonth("");
        setCommissionCharges("");
        setGender("");
        setRegNo("");
        setJoiningDate("");
        setPermAddress("");
        setPermCity("");
        setPermPincode("");
        setEmail("");
        setMaritalStatus("");
        setConsultFee("");
        setAccountNo("");
        setIfscNo("");
        setbranchName("");
        setBloodGroup("");
        setDepartment("");
        setImage(null);
        setEmployeeCategory("");
        setPermanent("");
        setActive(true);
        setLeavingDate("");
        setLeavingReason("");
        setCanRejoin(false);
        setRejoinReason("");
  };

  // Embedded use: open the Add New Employee form as soon as the component mounts, and tell the
  // caller when that form has been closed again.
  const embeddedFormWasOpen = useRef(false);
  useEffect(() => {
    if (startNew) {
      onNew();
      if (defaultCategoryId) setEmployeeCategory(defaultCategoryId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNew]);
  useEffect(() => {
    if (!startNew) return;
    if (form) embeddedFormWasOpen.current = true;
    else if (embeddedFormWasOpen.current) {
      embeddedFormWasOpen.current = false;
      if (onClose) onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, startNew]);

  function onDataClick(id) {
    setId(id);
    setForm(true);
  }
  // Same compact list table as Machine Master. Every column filters in the header row.
  const TABLE_COLUMNS = [
    { key: "sno", header: "S.No", width: 60, type: "sno" },
    { key: "regNo", header: "Employee Id", width: 130, type: "text", searchable: true },
    { key: "name", header: "Employee name", width: 220, type: "text", searchable: true },
    { key: "biometricNo", header: "Bio Metric Number", width: 150, type: "text", searchable: true },
    { key: "categoryName", header: "Employee Category", width: 190, type: "text", searchable: true },
    { key: "gender", header: "Gender", width: 90, type: "text", searchable: true },
    { key: "mobile", header: "Contact", width: 130, type: "text", searchable: true },
    { key: "email", header: "Email", width: 280, type: "text", searchable: true },
    { key: "active", header: "Employee status", width: 110, type: "status" },
  ];
  const tableData = useMemo(
    () =>
      allData?.data?.map((employee) => ({
        ...employee,
        categoryName: employee?.EmployeeCategory?.name || "",
      })),
    [allData]
  );
  const submitLeavingForm = () => {
    console.log("sdfsdfsdfsdf");
    if (id) {
      console.log("called id");
      handleSubmitCustom(updateData, data, "Updated");
    } else {
      console.log("called no id");
      handleSubmitCustom(addData, data, "Added");
    }
    setLeavingForm(false);
  };

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const validateRequired = () => {
    const newErrors = {};
    if (!String(name || "").trim()) newErrors.name = "Name is required";
    if (!biometricNo.trim()) newErrors.biometricNo = "Bio Metric Number is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
 
  console.log(data,"data")
  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      {/* Header Section */}
      {!startNew && (
      <div className="w-full flex justify-between mb-2 my-2 py-1 bg-white mx-1 px-1 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Employee Master</h1>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setView("table")}
              className={`px-2 py-1 rounded text-[13px] flex items-center gap-1 ${
                view === "table"
                  ? "bg-indigo-100 text-indigo-600"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <Table size={14} />
              Table
            </button>
            <button
              onClick={() => setView("card")}
              className={`px-2 py-1 rounded text-[13px] flex items-center gap-1 ${
                view === "card"
                  ? "bg-indigo-100 text-indigo-600"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <LayoutGrid size={14} />
              Cards
            </button>
          </div>
          <button
            onClick={() => {
              setForm(true);
              onNew();
              setNewForm(true);
            }}
            className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
          >
            + Add New Employee
          </button>
        </div>
      </div>
      )}

      {!startNew && (
      <div className="w-full">
          {view === "table" ? (
            <CompactMasterTable
              columns={TABLE_COLUMNS}
              onDataClick={onDataClick}
              data={tableData}
              loading={isLoading || isFetching}
              setReadOnly={setReadOnly}
              deleteData={deleteData}
              onDelete={deleteData}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-1">
              {allData?.data?.map((employee, index) => (
                <div
                  key={index}
                  onClick={() => {
                    onDataClick(employee.id);
                    setReadOnly(true);
                  }}
                  className={`border rounded-lg text-bold overflow-hidden transition-all duration-200 hover:shadow-md cursor-pointer ${
                    employee?.active ? "border-green-200" : "border-red-200"
                  }`}
                >
                  <div
                    className={`p-4 ${
                      employee?.active ? "bg-green-50" : "bg-red-50"
                    }`}
                  >
                    <div className="flex items-center">
                      <img
                        src={employee?.imageBase64 || imageDefault}
                        alt="Profile"
                        className={`w-12 h-12 object-cover rounded-full border-2 ${
                          employee?.active
                            ? "border-green-500"
                            : "border-red-500"
                        }`}
                      />
                      <div className="ml-3">
                        <h3 className="font-medium text-gray-900">
                          {employee?.name}
                        </h3>
                        <p className="text-xs text-gray-500">
                          {employee?.regNo}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-white">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <p className="text-gray-500">Department</p>
                        <p className="font-medium">
                          {employee?.department?.name || "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-500">Status</p>
                        <p
                          className={`font-medium ${
                            employee?.active ? "text-green-600" : "text-red-600"
                          }`}
                        >
                          {employee?.active ? "Active" : "Inactive"}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-500">Mobile</p>
                        <p className="font-medium">{employee?.mobile || "-"}</p>
                      </div>
                      <div>
                        <p className="text-gray-500">Email</p>
                        <p className="font-medium truncate">
                          {employee?.email || "-"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>
      )}
   {form && (
  <Modal
    isOpen={form}
    form={form}
    widthClass={"w-[95vw] max-w-[95vw] h-[87vh] max-h-[87vh]"}
    onClose={() => {
      setForm(false);
      setErrors({});
    }}
  >
    <div className="h-full flex flex-col bg-[f1f1f0]">
      <div className="border-b py-2 px-3 sm:px-4 mx-1 sm:mx-3 flex flex-wrap justify-between items-center gap-2 shrink-0 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-gray-800 whitespace-nowrap">
            {id ? (!readOnly?"Edit Employee": "Employee Master") : "Add New Employee"}
          </h2>
          
          {regNo && (
            <span className={`px-2 py-0.5 text-xs font-semibold rounded-full whitespace-nowrap ${active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
              {regNo}
            </span>
          )}
            
        </div>
        <div className="w-full sm:w-52 md:w-60 min-w-0 [&>div]:mb-0">
          <DropdownInput
                    ref={input3Ref}
                    name="Branches"
                    options={dropDownListObject(
                      (id
                        ? branchList?.data
                        : branchList?.data?.filter(
                            (item) => item.active
                          )) || [],
                      "branchName",
                      "id"
                    )}
                    value={branchId}
                    setValue={ setBranchId}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                    onKeyDown={(e) => handleKeyNext(e, null)}
                  />
        </div>
         {!readOnly && (
          <div className="flex flex-wrap items-center justify-end gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => {
                setForm(false);
                setSearchValue("");
                setId(false);
              }}
              className="px-3 py-1 text-red-600 hover:bg-red-600 hover:text-white border border-red-600 text-xs rounded whitespace-nowrap touch:h-10 touch:px-3 touch:text-[13px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveData}
              className="px-3 py-1 hover:bg-green-600 hover:text-white rounded text-green-600 border border-green-600 flex items-center gap-1 text-xs whitespace-nowrap touch:h-10 touch:px-3 touch:text-[13px]"
            >
              <Check size={14} />
              {id ? "Update And Add" : "Save And Add"}
            </button>
            <button
              type="button"
              onClick={saveDataandExit}
              className="px-3 py-1 hover:bg-green-600 hover:text-white rounded text-green-600 border border-green-600 flex items-center gap-1 text-xs whitespace-nowrap touch:h-10 touch:px-3 touch:text-[13px]"
            >
              <Check size={14} />
              {id ? "Update & Exit" : "Save & Exit"}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-3 space-y-3">
            <div className="bg-white p-3 rounded-md border border-gray-200">
              <SingleImageFileUploadComponent
                setWebCam={setCameraOpen}
                disabled={readOnly}
                image={image}
                setImage={setImage}
                className="mb-3"
              />

              <div className="space-y-2">
                <TextInput
                  ref={input1Ref}
                  name="Full Name"
                  value={name}
                  setValue={setName}
                  required={true}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                  onKeyDown={(e) => handleKeyNext(e, input2Ref)}
                />
                {errors.name && <span className="text-red-500 text-xs ml-1">{errors.name}</span>}

                {/* never locked by child records: employees added before this field still need their number */}
                <TextInput
                  name="Bio Metric Number"
                  value={biometricNo}
                  setValue={setBiometricNo}
                  required={true}
                  readOnly={readOnly}
                />
                {errors.biometricNo && <span className="text-red-500 text-xs ml-1">{errors.biometricNo}</span>}
                
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <DropdownInput
                      ref={input2Ref}
                      name="Gender"
                      options={genderList}
                      value={gender}
                      setValue={setGender}
                      readOnly={readOnly}
                      disabled={childRecord.current > 0}
                    />
                    {errors.gender && <span className="text-red-500 text-xs ml-1">{errors.gender}</span>}
                  </div>

                  <div>
                    <DropdownInput
                      name="Blood Group"
                      options={bloodList}
                      value={bloodGroup}
                      setValue={setBloodGroup}
                      readOnly={readOnly}
                      disabled={childRecord.current > 0}
                    />
                    {errors.bloodGroup && <span className="text-red-500 text-xs ml-1">{errors.bloodGroup}</span>}
                  </div>
                </div>

                <DateInput
                  name="Date of Birth"
                  value={dob}
                  setValue={setDob}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                {errors.dob && <span className="text-red-500 text-xs ml-1">{errors.dob}</span>}
              </div>
            </div>
            
            <div className="bg-white p-3 rounded-md border border-gray-200">
              <h3 className="font-medium text-gray-800 mb-2 text-sm">Employment Status</h3>
              <div className="space-y-2">
                <ToggleButton
                  name="Status"
                  options={statusDropdown}
                  value={active}
                  setActive={setActive}
                  readOnly={readOnly}
                />
                {errors.active && <span className="text-red-500 text-xs ml-1">{errors.active}</span>}
                
                {!active && (
                  <button
                    type="button"
                    onClick={() => setLeavingForm(true)}
                    className="text-xs text-red-600 hover:text-red-800 underline"
                  >
                    Add Leaving Details
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="bg-white p-3 rounded-md border border-gray-200">
              <h3 className="font-medium text-gray-800 mb-2 text-sm">Official Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <SearchableDropdown
                    name="Employee Category"
                    placeholder="Select Employee Category"
                    addNewLabel="+ Add New Employee Category"
                    onAddNew={() => setCategoryDialog(true)}
                    options={dropDownListObject(
                      (id
                        ? employeeCategoryList?.data
                        : employeeCategoryList?.data?.filter(
                            (item) => item.active
                          )) || [],
                      "name",
                      "id"
                    )}
                    value={employeeCategory}
                    setValue={(value) => setEmployeeCategory(value)}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.employeeCategory && <span className="text-red-500 text-xs ml-1">{errors.employeeCategory}</span>}
                </div>

                <div>
                  <SearchableDropdown
                    name="Department"
                    placeholder="Select Department"
                    addNewLabel="+ Add New Department"
                    onAddNew={() => setDepartmentDialog(true)}
                    options={dropDownListObject(
                      (id
                        ? departmentList?.data
                        : departmentList?.data?.filter((item) => item.active)) || [],
                      "name",
                      "id"
                    )}
                    value={department}
                    setValue={setDepartment}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.department && <span className="text-red-500 text-xs ml-1">{errors.department}</span>}
                </div>


                <div className="">
                  <DateInput
                    name="Joining Date"
                    value={joiningDate}
                    setValue={setJoiningDate}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.joiningDate && <span className="text-red-500 text-xs ml-1">{errors.joiningDate}</span>}
                </div>
              </div>
            </div>

            <div className="bg-white p-3 rounded-md border border-gray-200">
              <h3 className="font-medium text-gray-800 mb-2 text-sm">Additional Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <TextInput
                    name="Father Name"
                    value={fatherName}
                    setValue={setFatherName}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.fatherName && <span className="text-red-500 text-xs ml-1">{errors.fatherName}</span>}
                </div>

                <div>
                  <DropdownInput
                    name="Marital Status"
                    options={maritalStatusList}
                    value={maritalStatus}
                    setValue={setMaritalStatus}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.maritalStatus && <span className="text-red-500 text-xs ml-1">{errors.maritalStatus}</span>}
                </div>

                <div>
                  <TextInput
                    name="Pan No"
                    value={panNo}
                    setValue={setPanNo}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  {errors.panNo && <span className="text-red-500 text-xs ml-1">{errors.panNo}</span>}
                </div>

                <div>
                  <TextInput
                    name="Degree"
                    value={degree}
                    setValue={setDegree}
                    readOnly={readOnly}
                  />
                  {errors.degree && <span className="text-red-500 text-xs ml-1">{errors.degree}</span>}
                </div>

                <div className="md:col-span-2">
                  <TextInput
                    name="Specialization"
                    value={specialization}
                    setValue={setSpecialization}
                    readOnly={readOnly}
                  />
                  {errors.specialization && <span className="text-red-500 text-xs ml-1">{errors.specialization}</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white p-3 rounded-md border border-gray-200">
              <h3 className="font-medium text-gray-800 mb-2 text-sm">Bank Details</h3>
              <div className="space-y-2">
                <TextInput
                  name="Account No"
                  type="number"
                  value={accountNo}
                  setValue={setAccountNo}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />

                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    name="IFSC No"
                    value={ifscNo}
                    setValue={setIfscNo}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />

                  <TextInput
                    name="Branch Name"
                    value={branchName}
                    setValue={setbranchName}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-3 rounded-md border border-gray-200 sticky top-[200px]">
              <h3 className="font-medium text-gray-800 mb-2 text-sm">Contact Information</h3>
              <div className="space-y-2">
              <div className="flex flex-wrap">
 <div className="grid grid-cols-3 gap-2 items-start">
  <TextInput
    name="Mobile No"
    type="number"
    value={mobile}
    width="w-24" // Tailwind class to reduce width
    setValue={setMobile}
    readOnly={readOnly}
    disabled={childRecord.current > 0}
  />
  {errors.mobile && (
    <span className="text-red-500 text-xs ml-1 col-span-2">
      {errors.mobile}
    </span>
  )}
  <div className="col-span-2">
    <TextInput
      name="Email Id"
      type="email"
      value={email}
      setValue={setEmail}
      readOnly={readOnly}
      disabled={childRecord.current > 0}
    />
    {errors.email && <span className="text-red-500 text-xs ml-1">{errors.email}</span>}
  </div>
</div>


  
</div>

                <TextArea
                  name="Address"
                  rows="2"
                  value={localAddress}
                  setValue={setlocalAddress}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                {errors.localAddress && <span className="text-red-500 text-xs ml-1">{errors.localAddress}</span>}

                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    name="Pincode"
                    type="number"
                    value={permPincode}
                    setValue={setPermPincode}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  <DropdownInput
                    name="City/State"
                    options={dropDownListMergedObject(
                      (cityList?.data || []).filter((item) => id || item.active),
                      "name",
                      "id"
                    )}
                    value={permCity}
                    setValue={setPermCity}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

     
    </div>

    <Modal isOpen={cameraOpen} onClose={() => setCameraOpen(false)}>
      <LiveWebCam
        picture={image}
        setPicture={setImage}
        onClose={() => setCameraOpen(false)}
      />
    </Modal>

    <Modal isOpen={leavingForm} onClose={() => setLeavingForm(false)}>
      <EmployeeLeavingForm
        leavingReason={leavingReason}
        setLeavingReason={setLeavingReason}
        leavingDate={leavingDate}
        setLeavingDate={setLeavingDate}
        canRejoin={canRejoin}
        setCanRejoin={setCanRejoin}
        rejoinReason={rejoinReason}
        setRejoinReason={setRejoinReason}
        onSubmit={submitLeavingForm}
        onClose={() => setLeavingForm(false)}
      />
    </Modal>
    {/* the real Employee Category master "Add New Employee Category" modal, opened on top of this form */}
    {categoryDialog && (
      <EmployeeCategory
        startNew
        onClose={() => setCategoryDialog(false)}
        onSaved={(newCategoryId) => {
          if (newCategoryId) {
            setEmployeeCategory(newCategoryId);
            setErrors((prev) => ({ ...prev, employeeCategory: "" }));
          }
        }}
      />
    )}
    {/* the real Department master "Add New Department" modal, opened on top of this form */}
    {departmentDialog && (
      <DepartmentMaster
        startNew
        onClose={() => setDepartmentDialog(false)}
        onSaved={(newDepartmentId) => {
          if (newDepartmentId) {
            setDepartment(newDepartmentId);
            setErrors((prev) => ({ ...prev, department: "" }));
          }
        }}
      />
    )}
  </Modal>
)}
    </div>
  );
}
