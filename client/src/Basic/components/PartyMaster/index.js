import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import secureLocalStorage from "react-secure-storage";
import { useGetCityQuery } from "../../../redux/services/CityMasterService";
import {
  useAddPartyMutation,
  useDeletePartyMutation,
  useGetPartyByIdQuery,
  useGetPartyQuery,
  useUpdatePartyMutation,
  useUploadPartyAttachmentMutation,
} from "../../../redux/services/PartyMasterService";
import moment from "moment";
import {
  dropDownListMergedObject,
  dropDownListObject,
} from "../../../Utils/contructObject";
import PartyOnItems from "./PartyOnItems";
import { statusDropdown } from "../../../Utils/DropdownData";
import { Plus, Trash2 } from "lucide-react";

import {
  Modal,
  ToggleButton,
  DateInput,
  DropdownInput,
  SearchableDropdown,
  TextInput,
  TextArea,
  FancyCheckBox,
} from "../../../Inputs";
import CompactMasterTable from "../CompactMaster/CompactMasterTable";
import CompactMasterFormModal from "../CompactMaster/CompactMasterFormModal";
import CityMaster from "../CityMaster";
import BranchTypeMaster from "../BranchTypeMaster";
import { useGetBranchTypeQuery } from "../../../redux/services/BranchTypeServices";

import { toast } from "react-toastify";

import GarmentBranchForm from "./GarmentBranchForm.jsx";
import { confirmDelete } from "../../../ReusableComponents/ConfirmDialog";

// Add Party form: card-based sections (3 columns on large screens, stacked on small ones)
const CARD_CLASS = "bg-white p-3 rounded-md border border-gray-200";
const CARD_TITLE_CLASS = "font-medium text-gray-800 mb-2 text-sm";
const CHECK_LABEL_CLASS =
  "flex items-center gap-1.5 text-xs font-bold text-gray-600 cursor-pointer";

// Inline validation message under a field (sits in the input's bottom margin)
const FieldError = ({ message }) =>
  message ? <p className="text-red-500 text-[11px] -mt-2 mb-2">{message}</p> : null;

// Customer / Supplier column: derived from the two flags saved on every party
const PARTY_TYPE_OPTIONS = ["Customer", "Supplier", "Both"].map((label) => ({ value: label, label }));
const partyTypeOf = (row) =>
  row.isClient && row.isSupplier
    ? "Both"
    : row.isClient
    ? "Customer"
    : row.isSupplier
    ? "Supplier"
    : "-";
const hasValue = (value) => value !== undefined && value !== null && String(value).trim() !== "" && String(value) !== "0";

export default function Form({ partyId, onCloseForm }) {
  const [isAddressExpanded, setIsAddressExpanded] = useState(false);
  const [form, setForm] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [id, setId] = useState("");
  const [panNo, setPanNo] = useState("");
  const [name, setName] = useState("");
  const [aliasName, setAliasName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tinNo, setTinNo] = useState("");
  const [cstNo, setCstNo] = useState("");
  const [cinNo, setCinNo] = useState("");
  const [faxNo, setFaxNo] = useState("");
  const [website, setWebsite] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [contactPersonName, setContactPersionName] = useState("");
  const [igst, setIgst] = useState(false);
  const [gstNo, setGstNo] = useState("");
  const [costCode, setCostCode] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [isGy, setIsGy] = useState(false);
  const [isDy, setIsDy] = useState(false);
  const [isAcc, setIsAcc] = useState(false);
  const [payTermDay, setPayTermDay] = useState("0");
  const [processDetails, setProcessDetails] = useState([]);
  const [cstDate, setCstDate] = useState("");
  const [mail, setMail] = useState("");
  const [accessoryItemList, setAccessoryItemList] = useState([]);
  const [accessoryGroup, setAccessoryGroup] = useState(false);
  const [accessoryGroupPrev, setAccessoryGroupPrev] = useState(false);
  const [priceTemplateId, setPriceTemplateId] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [active, setActive] = useState(true);
  const [isSupplier, setSupplier] = useState(true);
  const [isClient, setClient] = useState(true);
  const [itemsPopup, setItemsPopup] = useState(false);
  const [backUpItemsList, setBackUpItemsList] = useState([]);
  const [shippingAddress, setShippingAddress] = useState([]);
  const [contactDetails, setContactDetails] = useState([]);
  const [certificate, setCertificate] = useState([]);
  const [email, setEmail] = useState("");
  const [branch, setBranch] = useState(false);
  const [errors, setErrors] = useState({});
  const [image, setImage] = useState({});
  // Full Add Party form (Basic / Address / Contact / Business / Bank / Attachments)
  const [landMark, setLandMark] = useState("");
  const [designation, setDesignation] = useState("");
  const [department, setDepartment] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [aadharNo, setAadharNo] = useState("");
  const [msmeNo, setMsmeNo] = useState("");
  const [bankname, setBankName] = useState("");
  const [bankBranchName, setBankBranchName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [isBranch, setIsBranch] = useState(false);
  const [parentId, setParentId] = useState("");
  const [branchTypeId, setBranchTypeId] = useState("");
  const [itemTypes, setItemTypes] = useState([]);
  const [attachments, setAttachments] = useState([{ name: "", filePath: "" }]);
  const [branchTypeDialog, setBranchTypeDialog] = useState(false);
  const [cityDialog, setCityDialog] = useState(false);
  const childRecord = useRef(0);
  const dispatch = useDispatch();
  const companyId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userCompanyId"
  );

  // const { data: accessoryItemsMasterList, isLoading: isItemsLoading, isFetching: isItemsFetching } = useGetAccessoryItemMasterQuery({ companyId })
  let accessoryItemsMasterList;

  const userId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userId"
  );
  const params = {
    companyId,
  };
  const { data: cityList } = useGetCityQuery({ params });

  const { data: branchTypeList } = useGetBranchTypeQuery({});
  const [uploadAttachment] = useUploadPartyAttachmentMutation();

  const {
    data: allData,
    isLoading,
    isFetching,
  } = useGetPartyQuery({ params, searchParams: "" }, { refetchOnMountOrArgChange: true });

  const activeTab = useSelector(
    (state) => state.openTabs.tabs.find((tab) => tab.active).name
  );

  const {
    data: singleData,
    isFetching: isSingleFetching,
    isLoading: isSingleLoading,
  } = useGetPartyByIdQuery(id, { skip: !id });

  console.log(singleData, "singgg");

  const [addData] = useAddPartyMutation();
  const [updateData] = useUpdatePartyMutation();
  const [removeData] = useDeletePartyMutation();

  const syncFormWithDb = useCallback(
    (data) => {
      if (!id) {
        setReadOnly(false);
        setPanNo("");
        setMail("");
        setCertificate([]);
        setName("");
        setImage("");
        setAliasName("");
        setDisplayName("");
        setAddress("");
        setTinNo("");
        setCstNo("");
        setCinNo("");
        setFaxNo("");
        setCinNo("");
        setContactPersionName("");
        setGstNo("");
        setCostCode("");
        setPayTermDay("0");
        setCstDate("");
        setCode("");
        setPincode("");
        setWebsite("");
        setEmail("");
        setCity("");
        setCurrency("");
        setActive(id ? data?.active : true);
        setSupplier(false);
        setClient(false);
        setContactMobile("");
        setAccessoryGroup(false);
        setAccessoryItemList([]);
        setPriceTemplateId("");
        setProcessDetails([]);
        setErrors({});
        setClient(true); // new party defaults to Customer
        setLandMark("");
        setDesignation("");
        setDepartment("");
        setContactNumber("");
        setAadharNo("");
        setMsmeNo("");
        setBankName("");
        setBankBranchName("");
        setAccountNumber("");
        setIfscCode("");
        setIsBranch(false);
        setParentId("");
        setBranchTypeId("");
        setItemTypes([]);
        setAttachments([{ name: "", filePath: "" }]);
      } else {
        // if (partyId) {
        //   setReadOnly(false);
        // } else {
        // }

        setPanNo(data?.panNo || "");
        setName(data?.name || "");
        setMail(data?.mailId || "");
        setAliasName(data?.aliasName || "");
        setImage(data?.image || "");
        setDisplayName(data?.displayName || "");
        setAddress(data?.address || "");
        setTinNo(data?.tinNo || "");
        setCstNo(data?.cstNo || "");
        setIsGy(data?.isGy || false);
        setIsDy(data?.isDy || false);
        setIsAcc(data?.isAcc || false);
        setCinNo(data?.cinNo || "");
        setFaxNo(data?.faxNo || "");
        setCinNo(data?.cinNo || "");
        setContactPersionName(data?.contactPersonName || "");
        setGstNo(data?.gstNo || "");
        setCostCode(data?.costCode || "");
        setCstDate(
          data?.cstDate ? moment.utc(data?.cstDate).format("YYYY-MM-DD") : ""
        );
        setPayTermDay(data?.payTermDay);
        setCode(data?.code || "");
        setPincode(data?.pincode || "");
        setWebsite(data?.website || "");
        setEmail(data?.email || "");
        setCity(data?.cityId || "");
        setCurrency(data?.currencyId || "");
        setActive(id ? data?.active ?? false : true);
        setSupplier(data?.yarn || false);
        setClient(data?.fabric || false);
        setAccessoryGroup(data?.accessoryGroup || false);
        setAccessoryItemList(
          data?.PartyOnAccessoryItems
            ? data.PartyOnAccessoryItems.map((item) =>
                parseInt(item.accessoryItemId)
              )
            : []
        );
        setPriceTemplateId(data?.priceTemplateId || "");
        setShippingAddress(data?.ShippingAddress ? data?.ShippingAddress : []);
        setContactDetails(data?.ContactDetails ? data.ContactDetails : "");
        setSupplier(data?.isSupplier || false);
        setClient(data?.isClient || false);
        setLandMark(data?.landMark || "");
        setDesignation(data?.designation || "");
        setDepartment(data?.department || "");
        setContactNumber(data?.contactNumber || "");
        setAadharNo(data?.aadharNo || "");
        setMsmeNo(data?.msmeNo || "");
        setBankName(data?.bankname || "");
        setBankBranchName(data?.bankBranchName || "");
        setAccountNumber(data?.accountNumber || "");
        setIfscCode(data?.ifscCode || "");
        setIsBranch(data?.isBranch || false);
        setParentId(data?.parentId || "");
        setBranchTypeId(data?.branchTypeId || "");
        setItemTypes(
          (data?.PartyItemType || []).map((item) => ({
            label: item.name || item.value,
            value: item.value,
          }))
        );
        setAttachments(
          data?.PartyAttachment?.length
            ? data.PartyAttachment.map((item) => ({
                name: item.name || "",
                filePath: item.filePath || "",
              }))
            : [{ name: "", filePath: "" }]
        );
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
    // Alias Name is no longer on the form: an existing alias is kept, a new party uses its name
    aliasName: aliasName?.trim() ? aliasName : name,
    displayName,
    address,
    cityId: city,
    pincode,
    panNo,
    tinNo,
    certificate,
    cstNo,
    cstDate,
    cinNo,
    faxNo,
    email,
    website,
    contactPersonName,
    igst,
    companyId,
    currencyId: currency,
    costCode,
    contactMobile,
    gstNo,
    active,
    isSupplier,
    isClient,
    accessoryGroup,
    companyId,
    shippingAddress,
    contactDetails,
    payTermDay,
    accessoryItemList,
    processDetails: processDetails
      ? processDetails.map((item) => item.value)
      : undefined,
    id,
    userId,
    priceTemplateId,
    image,
    isAcc,
    certificate,
    mail,
    isGy,
    isDy,
    landMark,
    designation,
    department,
    contactNumber,
    aadharNo,
    msmeNo,
    bankname,
    bankBranchName,
    accountNumber,
    ifscCode,
    isBranch,
    parentId,
    branchTypeId,
    itemTypes,
    attachments: attachments.filter((item) => item.filePath),
  };

  // Required fields carry a * in the form (Name, City/State, Contact Number). Parent / Branch Type are only required when "Add Branch" is ticked.
  const validateData = (data) => {
    const newErrors = {};
    if (!data.name?.trim()) newErrors.name = "Name is required";
    if (!data.cityId) newErrors.city = "City/State Name is required";
    if (!String(data.contactNumber ?? "").trim()) {
      newErrors.contactNumber = "Contact Number is required";
    } else if (!/^[0-9+\-\s()]{7,15}$/.test(String(data.contactNumber).trim())) {
      newErrors.contactNumber = "Enter a valid Contact Number";
    }
    if (data.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      newErrors.email = "Enter a valid Email";
    }
    if (data.isBranch && !data.parentId) newErrors.parentId = "Customer/Supplier is required";
    if (data.isBranch && !data.branchTypeId) newErrors.branchTypeId = "Branch Type is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const clearError = (field) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  // Attachments: each picked file is uploaded straight away; the row keeps the stored file name.
  const addAttachmentRow = () =>
    setAttachments((prev) => [...prev, { name: "", filePath: "" }]);
  const deleteAttachmentRow = (index) =>
    setAttachments((prev) =>
      prev.length > 1
        ? prev.filter((_, i) => i !== index)
        : [{ name: "", filePath: "" }]
    );
  const updateAttachment = (index, field, value) =>
    setAttachments((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  const handleAttachmentFile = async (index, file) => {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const result = await uploadAttachment(formData).unwrap();
      if (result?.statusCode === 1) {
        toast.error(result?.message || "File upload failed");
        return;
      }
      setAttachments((prev) =>
        prev.map((item, i) =>
          i === index
            ? { name: item.name || file.name, filePath: result.data.filePath }
            : item
        )
      );
    } catch (error) {
      toast.error("File upload failed");
    }
  };
  const attachmentUrl = (filePath) =>
    `${(process.env.REACT_APP_SERVER_URL || "").replace(/\/$/, "")}/uploads/${filePath}`;

  const handleSubmitCustom = async (callback, data, text, exit = false) => {
    try {
      let returnData;
      if (text === "Updated") {
        returnData = await callback({ id, body: data }).unwrap();
      } else {
        returnData = await callback(data).unwrap();
      }
      if (returnData?.statusCode === 1) {
        toast.error(returnData?.message || "Operation failed");
        return;
      }
      toast.success(`${text} Successfully`);
      dispatch({
        type: `accessoryItemMaster/invalidateTags`,
        payload: ["AccessoryItemMaster"],
      });
      dispatch({
        type: `CityMaster/invalidateTags`,
        payload: ["City/State Name"],
      });
      dispatch({
        type: `CurrencyMaster/invalidateTags`,
        payload: ["Currency"],
      });

      setId(returnData.data.id);
      onNew();
      setStep(1);
      if (exit) {
        setForm(false);
      }
    } catch (error) {
      console.error("Submission error:", error);
      toast.error("Something went wrong during submission");
    }
  };

  useEffect(() => {
    if (itemsPopup) {
      setBackUpItemsList(accessoryItemList);
    }
  }, [itemsPopup]);
  useEffect(() => {
    if (accessoryGroup) {
      if (accessoryItemsMasterList) {
        setAccessoryItemList(
          accessoryItemsMasterList.data.map((item) => parseInt(item.id))
        );
      }
    }
  }, [accessoryGroup, accessoryItemsMasterList]);

  const saveData = () => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields...!", {
        position: "top-center",
      });
      return;
    }
    if (id) {
      handleSubmitCustom(updateData, data, "Updated");
    } else {
      console.log("hit");
      handleSubmitCustom(addData, data, "Added");
    }
  };
  const saveExitData = () => {
    if (!validateData(data)) {
      toast.error("Please fill all required fields...!", {
        position: "top-center",
      });
      return;
    }
    if (id) {
      handleSubmitCustom(updateData, data, "Updated", true);
    } else {
      console.log("hit");
      handleSubmitCustom(addData, data, "Added", true);
    }
  };
  console.log(id, "id");

  // rowId is passed when deleting from the list icon (no popup); the popup's Delete button uses the open record's id.
  const deleteData = async (rowId = id) => {
    if (rowId) {
      if (!await confirmDelete()) {
        return;
      }
      try {
        let deldata = await removeData(rowId).unwrap();
        if (deldata?.statusCode == 1) {
          toast.error(deldata?.message);
          return;
        }
        dispatch({
          type: `accessoryItemMaster/invalidateTags`,
          payload: ["AccessoryItemMaster"],
        });
        setId("");
        dispatch({
          type: `CityMaster/invalidateTags`,
          payload: ["City/State Name"],
        });
        dispatch({
          type: `CurrencyMaster/invalidateTags`,
          payload: ["Currency"],
        });
        syncFormWithDb(undefined);
        toast.success("Deleted Successfully");
        setForm(false);
      } catch (error) {
        toast.error("something went wrong");
      }
    }
  };

  const handleNext = () => {
    setStep(step + 1);
  };

  const handlePrevious = () => {
    setStep(step - 1);
  };

  const handleKeyDown = (event) => {
    let charCode = String.fromCharCode(event.which).toLowerCase();
    if ((event.ctrlKey || event.metaKey) && charCode === "s") {
      event.preventDefault();
      saveData();
    }
  };

  const onNew = () => {
    setReadOnly(false);
    setForm(true);
    setId("");
    syncFormWithDb(undefined);
  };

  function onDataClick(id) {
    setId(id);
    setForm(true);
  }
  function handleInputAddress(value, index, field) {
    const newBlend = structuredClone(shippingAddress);
    newBlend[index][field] = value;
    setShippingAddress(newBlend);
  }

  function deleteAddress(index) {
    setShippingAddress((prev) => prev.filter((_, i) => i !== index));
  }
  function addNewAddress() {
    setShippingAddress((prev) => [...prev, { address: "" }]);
  }

  function removeItem(index) {
    setContactDetails((contactDetails) => {
      return contactDetails.filter((_, i) => parseInt(i) !== parseInt(index));
    });
  }

  const tableHeaders = [
    "S.NO",
    "Party Name",
    "Alias Name",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
  ];
  const tableDataNames = [
    "index+1",
    "dataObj.name",
    "dataObj.aliasName",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
    " ",
  ];
  const [step, setStep] = useState(1);
  useEffect(() => {
    if (!partyId) return;
    if (partyId == "new") {
      onNew();
    } else {
      setId(partyId);
    }

    setForm(true);
    setReadOnly(false);
  }, [partyId]);

  console.log(readOnly, "readOnly");

  const columns = [
    {
      header: "Name.",
      accessor: (item) => item.name,
      cellClass: () => "font-medium text-gray-900",
    },
    {
      header: "Alias Name",
      accessor: (item) => item.aliasName,
    },
  ];
  const closeForm = () => {
    setForm(false);
    onCloseForm?.();
    setErrors({});
    setStep(1);
    setId("");
  };

  // List columns: S.No | Name | Branch Type | Customer / Supplier | Address | Contact Number | Status
  const tableColumns = useMemo(
    () => [
      { key: "sno", header: "S.No", width: 70, type: "sno" },
      { key: "name", header: "Name", width: 240, type: "text", searchable: true },
      {
        key: "branchTypeName",
        header: "Branch Type",
        width: 150,
        type: "text",
        filterOptions: (branchTypeList?.data || []).map((item) => ({ value: item.name, label: item.name })),
      },
      {
        key: "partyType",
        header: "Customer / Supplier",
        width: 150,
        type: "text",
        filterOptions: PARTY_TYPE_OPTIONS,
      },
      { key: "address", header: "Address", width: 260, type: "text" },
      { key: "contactNo", header: "Contact Number", width: 130, type: "text" },
      { key: "active", header: "Status", width: 97, type: "status" },
    ],
    [branchTypeList]
  );

  // Flatten what the list shows; old parties without a saved address / contact number fall back to
  // their city / old mobile number.
  const tableRows = useMemo(
    () =>
      allData?.data?.map((row) => ({
        ...row,
        branchTypeName: row.BranchType?.name || "-",
        partyType: partyTypeOf(row),
        address: hasValue(row.address) ? row.address : row.City?.name || "-",
        contactNo: hasValue(row.contactNumber)
          ? row.contactNumber
          : hasValue(row.contactMobile)
          ? String(row.contactMobile)
          : "-",
      })),
    [allData]
  );

  // Label (and, because TextInput uses its name as placeholder, the placeholder) of the name field
  // follows the Customer / Supplier ticks; a branch keeps its "Branch Name" label.
  const partyNameLabel = isBranch
    ? "Branch Name"
    : isSupplier && isClient
    ? "Customer / Supplier Name"
    : isSupplier
    ? "Supplier Name"
    : "Customer Name";

  const modalTitle = !id
    ? "Add New Customer/Supplier"
    : readOnly
    ? "View Customer/Supplier"
    : "Edit Customer/Supplier";

  return (
    <div onKeyDown={handleKeyDown} className="px-0">
      <div className="w-full flex justify-between mb-2 my-2 bg-white mx-1 p-2 items-center">
        <h1 className="text-[17px] font-bold text-gray-800">Customer / Supplier Master</h1>
        <button
          onClick={onNew}
          className="hover:bg-indigo-500 bg-white hover:text-white text-[13px] px-3 py-1 border border-indigo-600 text-indigo-600 rounded"
        >
          + Add Party
        </button>
      </div>

      <div className="w-full">
        <CompactMasterTable
          columns={tableColumns}
          onDataClick={onDataClick}
          data={tableRows}
          loading={isLoading || isFetching}
          setReadOnly={setReadOnly}
          deleteData={deleteData}
          onDelete={deleteData}
        />
      </div>

      {form === true && (
        <>
          <Modal
            isOpen={itemsPopup}
            onClose={() => {
              setAccessoryGroup(accessoryGroupPrev);
              setAccessoryItemList(structuredClone(backUpItemsList));
              setItemsPopup(false);
            }}
            widthClass={"w-[55%] h-[45%] "}
          >
            <PartyOnItems
              readOnly={readOnly}
              setItemsPopup={setItemsPopup}
              accessoryItemsMasterList={accessoryItemsMasterList}
              accessoryItemList={accessoryItemList}
              setAccessoryItemList={setAccessoryItemList}
            />
          </Modal>

          <CompactMasterFormModal
            title={modalTitle}
            widthClass="w-[92vw]"
            heightClass="h-[94vh]"
            bodyClass=""
            onClose={closeForm}
            onSaveAndClose={saveExitData}
            onSaveAndNew={saveData}
            setReadOnly={setReadOnly}
            deleteData={deleteData}
            readOnly={readOnly}
            childRecord={childRecord.current}
          >
            <div
              className={`grid grid-cols-1 lg:grid-cols-3 gap-3 items-start [&_label]:font-semibold [&_label]:text-gray-800 ${readOnly ? "opacity-80" : ""}`}
            >
              {/* ───────── Basic Details ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Basic Details</h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
                  <label className={CHECK_LABEL_CLASS}>
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={isClient}
                      disabled={readOnly}
                      onChange={(e) => setClient(e.target.checked)}
                    />
                    Customer
                  </label>
                  <label className={CHECK_LABEL_CLASS}>
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={isSupplier}
                      disabled={readOnly}
                      onChange={(e) => setSupplier(e.target.checked)}
                    />
                    Supplier
                  </label>
                  <label className={CHECK_LABEL_CLASS}>
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={isBranch}
                      disabled={readOnly}
                      onChange={(e) => {
                        setIsBranch(e.target.checked);
                        if (!e.target.checked) {
                          setParentId("");
                          setBranchTypeId("");
                          clearError("parentId");
                          clearError("branchTypeId");
                        }
                      }}
                    />
                    Add Branch
                  </label>
                </div>

                <DropdownInput
                  name="Customer/supplier"
                  options={dropDownListObject(
                    (allData?.data || []).filter(
                      (item) =>
                        String(item.id) !== String(id) &&
                        !item.isBranch &&
                        (item.active || String(item.id) === String(parentId))
                    ),
                    "name",
                    "id"
                  )}
                  value={parentId}
                  setValue={(value) => {
                    setParentId(value);
                    clearError("parentId");
                    // a branch starts with its parent's name; the user can edit it
                    const parent = allData?.data?.find(
                      (item) => String(item.id) === String(value)
                    );
                    if (parent && !name) setName(parent.name || "");
                  }}
                  required={true}
                  readOnly={readOnly}
                  disabled={!isBranch}
                />
                <FieldError message={errors.parentId} />

                <SearchableDropdown
                  name="Branch Type"
                  placeholder="Select Branch Type"
                  addNewLabel="+ Add New Branch Type"
                  onAddNew={() => setBranchTypeDialog(true)}
                  options={dropDownListObject(
                    (branchTypeList?.data || []).filter(
                      (item) =>
                        item.active || String(item.id) === String(branchTypeId)
                    ),
                    "name",
                    "id"
                  )}
                  value={branchTypeId}
                  setValue={(value) => {
                    setBranchTypeId(value);
                    clearError("branchTypeId");
                  }}
                  required={true}
                  readOnly={readOnly}
                  disabled={!isBranch}
                />
                <FieldError message={errors.branchTypeId} />

                <TextInput
                  name={partyNameLabel}
                  type="text"
                  value={name}
                  setValue={(value) => {
                    setName(value);
                    clearError("name");
                  }}
                  required={true}
                  readOnly={readOnly}
                  disabled={childRecord.current > 0}
                />
                <FieldError message={errors.name} />

                <div className="grid grid-cols-2 gap-x-3">
                  <TextInput
                    name="Code"
                    type="text"
                    value={code}
                    setValue={setCode}
                    readOnly={readOnly}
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
                      readOnly={readOnly}
                    />
                  </div>
                </div>
              </div>

              {/* ───────── Address Details ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Address Details</h3>
                <TextArea
                  name="Address"
                  rows={3}
                  value={address}
                  setValue={setAddress}
                  readOnly={readOnly}
                />
                <TextInput
                  name="Land Mark"
                  type="text"
                  value={landMark}
                  setValue={setLandMark}
                  readOnly={readOnly}
                />
                <div className="grid grid-cols-[1fr_96px] gap-x-3">
                  <div>
                    <SearchableDropdown
                      name="City/State Name"
                      placeholder="Select City/State Name"
                      addNewLabel="+ Add New City"
                      onAddNew={() => setCityDialog(true)}
                      options={dropDownListMergedObject(
                        id
                          ? cityList?.data
                          : cityList?.data?.filter((item) => item.active),
                        "name",
                        "id"
                      )}
                      value={city}
                      setValue={(value) => {
                        setCity(value);
                        clearError("city");
                      }}
                      required={true}
                      readOnly={readOnly}
                    />
                    <FieldError message={errors.city} />
                  </div>
                  <TextInput
                    name="Pincode"
                    type="number"
                    value={pincode}
                    setValue={setPincode}
                    readOnly={readOnly}
                  />
                </div>
              </div>

              {/* ───────── Contact Details ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Contact Details</h3>
                <TextInput
                  name="Contact Person Name"
                  type="text"
                  value={contactPersonName}
                  setValue={setContactPersionName}
                  readOnly={readOnly}
                />
                <div className="grid grid-cols-2 gap-x-3">
                  <TextInput
                    name="Designation"
                    type="text"
                    value={designation}
                    setValue={setDesignation}
                    readOnly={readOnly}
                  />
                  <TextInput
                    name="Department"
                    type="text"
                    value={department}
                    setValue={setDepartment}
                    readOnly={readOnly}
                  />
                </div>
                {/* plain input: TextInput upper-cases whatever is typed, which is wrong for an e-mail address */}
                <div className="mb-3 w-full">
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError("email");
                    }}
                    placeholder="Email"
                    readOnly={readOnly}
                    className={`w-full px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all duration-150 shadow-sm ${
                      readOnly
                        ? "bg-gray-100 text-gray-500 cursor-not-allowed"
                        : "bg-white hover:border-gray-400"
                    }`}
                  />
                  <FieldError message={errors.email} />
                </div>
                <TextInput
                  name="Contact Number"
                  type="text"
                  value={contactNumber}
                  setValue={(value) => {
                    setContactNumber(value);
                    clearError("contactNumber");
                  }}
                  required={true}
                  readOnly={readOnly}
                />
                <FieldError message={errors.contactNumber} />
              </div>

              {/* ───────── Business Details ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Business Details</h3>
                <div className="grid grid-cols-2 gap-x-3">
                  <TextInput
                    name="Pan No"
                    type="pan_no"
                    value={panNo}
                    setValue={setPanNo}
                    readOnly={readOnly}
                    disabled={childRecord.current > 0}
                  />
                  <TextInput
                    name="Aadhar No"
                    type="text"
                    value={aadharNo}
                    setValue={setAadharNo}
                    readOnly={readOnly}
                  />
                  <TextInput
                    name="GST No"
                    type="text"
                    value={gstNo}
                    setValue={setGstNo}
                    readOnly={readOnly}
                  />
                  <TextInput
                    name="MSME CERTIFICATE No"
                    type="text"
                    value={msmeNo}
                    setValue={setMsmeNo}
                    readOnly={readOnly}
                  />
                  <TextInput
                    name="CIN No"
                    type="text"
                    value={cinNo}
                    setValue={setCinNo}
                    readOnly={readOnly}
                  />
                </div>
              </div>

              {/* ───────── Bank Details ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Bank Details</h3>
                <TextInput
                  name="Bank Name"
                  type="text"
                  value={bankname}
                  setValue={setBankName}
                  readOnly={readOnly}
                />
                <TextInput
                  name="Branch Name"
                  type="text"
                  value={bankBranchName}
                  setValue={setBankBranchName}
                  readOnly={readOnly}
                />
                <div className="grid grid-cols-2 gap-x-3">
                  <TextInput
                    name="Account Number"
                    type="text"
                    value={accountNumber}
                    setValue={setAccountNumber}
                    readOnly={readOnly}
                  />
                  <TextInput
                    name="IFSC CODE"
                    type="text"
                    value={ifscCode}
                    setValue={setIfscCode}
                    readOnly={readOnly}
                  />
                </div>
              </div>

              {/* ───────── Attachments ───────── */}
              <div className={CARD_CLASS}>
                <h3 className={CARD_TITLE_CLASS}>Attachments</h3>
                <div className="max-h-[230px] overflow-auto border border-gray-200 rounded">
                  <table className="w-full text-xs table-auto">
                    <thead className="bg-gray-200 text-gray-800 sticky top-0">
                      <tr>
                        <th className="py-1.5 w-10 text-center border-r border-white/60">S.No</th>
                        <th className="py-1.5 text-left px-2 border-r border-white/60">Name</th>
                        <th className="py-1.5 text-left px-2 border-r border-white/60">File</th>
                        <th className="py-1.5 w-16 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attachments.map((item, index) => (
                        <tr
                          key={index}
                          className={`border-b border-gray-200 ${index % 2 === 0 ? "bg-white" : "bg-gray-50"}`}
                        >
                          <td className="text-center">{index + 1}</td>
                          <td className="px-1 py-1">
                            <input
                              type="text"
                              value={item.name}
                              readOnly={readOnly}
                              placeholder="Attachment name"
                              onChange={(e) => updateAttachment(index, "name", e.target.value)}
                              className="w-full px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                          </td>
                          <td className="px-1 py-1">
                            {item.filePath ? (
                              <div className="flex items-center gap-2">
                                <a
                                  href={attachmentUrl(item.filePath)}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={item.filePath}
                                  className="truncate max-w-[110px] text-blue-600 hover:underline"
                                >
                                  View
                                </a>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    title="Remove file"
                                    onClick={() => updateAttachment(index, "filePath", "")}
                                    className="text-red-600"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            ) : (
                              !readOnly && (
                                <input
                                  type="file"
                                  onChange={(e) => {
                                    handleAttachmentFile(index, e.target.files?.[0]);
                                    e.target.value = "";
                                  }}
                                  className="w-full text-[11px] file:mr-2 file:px-2 file:py-0.5 file:border file:border-gray-300 file:rounded file:bg-white file:text-xs"
                                />
                              )
                            )}
                          </td>
                          <td className="text-center">
                            {!readOnly && (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  title="Add row"
                                  onClick={addAttachmentRow}
                                  className="p-1 rounded bg-blue-50 text-blue-800 hover:bg-blue-100"
                                >
                                  <Plus size={14} />
                                </button>
                                <button
                                  type="button"
                                  title="Delete row"
                                  onClick={() => deleteAttachmentRow(index)}
                                  className="p-1 rounded bg-red-50 text-red-700 hover:bg-red-100"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {branch && <GarmentBranchForm onClose={() => setBranch(false)} />}
            </div>

            {cityDialog && (
              <CityMaster
                startNew
                onClose={() => setCityDialog(false)}
                onSaved={(newCityId) => {
                  if (newCityId) {
                    setCity(newCityId);
                    clearError("city");
                  }
                }}
              />
            )}

            {/* the real Branch Type master "Add New Branch Type" modal, opened on top of this form */}
            {branchTypeDialog && (
              <BranchTypeMaster
                startNew
                onClose={() => setBranchTypeDialog(false)}
                onSaved={(newTypeId) => {
                  if (newTypeId) {
                    setBranchTypeId(newTypeId);
                    clearError("branchTypeId");
                  }
                }}
              />
            )}
          </CompactMasterFormModal>
        </>
      )}
    </div>
  );
}
