import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { push, remove } from "../../../redux/features/opentabs";
import { useModal } from "../../pages/home/context/ModalContext";
import {
  CountryMaster, PageMaster, StateMaster, CityMaster,
  DepartmentMaster, EmployeeCategoryMaster, FinYearMaster, UserAndRolesMaster,
  AccountSettings, ControlPanel, EmployeeMaster,
  PartyMaster,
  PartyCategorymaster,
  CurrencyMaster,
  ColorMaster,
  StyleMaster,
  PayTermMaster,
  SizeMaster,
  LocationMaster,
  MachineMaster,
  ProcessMaster,
  InlineQualityReport,
  CriticalCheckPointReport,
  FirstOutputInspection,
  FusingMachineQualityCheck,
  EndLineCheckingReport,
  MeasurementCheckReport,
  FinalInspectionReport,
  MachineOilLeakage,
  MachineOilLeakageSummary,
  PageGroupMaster,
  CompanyMaster,
  Dashboard,
  Role,
  LineMaster, OrderImport, Allocation, Aql, SevenPointReport,
  DefectMaster, DefectCorrectionmaster, DefectGroupMaster,
  InchargeLineListMaster,
  OperationMaster,
  BranchTypeMaster,
  EmployeeCategory

} from "../../components";
import useOutsideClick from "../../../CustomHooks/handleOutsideClick";
import secureLocalStorage from "react-secure-storage";

// Display-only tab names. The page name stays the key for routing, permissions and saved tabs.
const TAB_LABELS = {
  "BUYER MASTER": "CUSTOMER / SUPPLIER MASTER",
};
const tabLabel = (name) => TAB_LABELS[name] || name;

const ActiveTabList = ({ topMargin = "mt-[55px]" }) => {
  const openTabs = useSelector((state) => state.openTabs);

  const dispatch = useDispatch();
  const [showHidden, setShowHidden] = useState(false);
  const [isAllowableUser, setIsAllowableUser] = useState(false)
  const { showAddModal } = useModal()
  const ref = useOutsideClick(() => { setShowHidden(false) })


  const tabs = {
    "PAGE MASTER": <PageMaster />,
    "DEFECT GROUP MASTER": <DefectGroupMaster />,
    "DEFECT GROUP": <DefectGroupMaster />,
    "DEFECT MASTER": <DefectMaster />,
    "DEFECT CORRECTION": <DefectCorrectionmaster />,
    "COMPANY MASTER": <CompanyMaster />,
    "PAGE GROUP MASTER": <PageGroupMaster />,
    "COUNTRY MASTER": <CountryMaster />,
    "MACHINE MASTER": <MachineMaster />,
    "PROCESS MASTER": <ProcessMaster />,
    "MACHINE OIL LEAKAGE REPORT": <MachineOilLeakage />,
    "MACHINE OIL LEAKAGE SUMMARY REPORT": <MachineOilLeakageSummary />,
    "INLINE QUALITY 7 POINT REPORT": <InlineQualityReport />,
    "CRITICAL CHECK POINT REPORT": <CriticalCheckPointReport />,
    "FIRST OUTPUT / MID INSPECTION REPORT": <FirstOutputInspection />,
    "FUSING MACHINE QUALITY CHECK": <FusingMachineQualityCheck />,
    "100% END LINE CHECKING REPORT": <EndLineCheckingReport />,
    "MEASUREMENT CHECK REPORT": <MeasurementCheckReport />,
    "FINAL INSPECTION REPORT": <FinalInspectionReport />,
    "STATE MASTER": <StateMaster />,
    "CITY MASTER": <CityMaster />,
    "DEPARTMENT MASTER": <DepartmentMaster />,
    "DESIGNATION MASTER": <EmployeeCategoryMaster />,
    "FIN YEAR MASTER": <FinYearMaster />,
    "USERS & ROLES": <UserAndRolesMaster />,
    "ROLE": <Role />,
    "ACCOUNT SETTINGS": <AccountSettings />,
    "CONTROL PANEL": <ControlPanel />,
    "EMPLOYEE MASTER": <EmployeeMaster />,
    "BUYER MASTER": <PartyMaster />,
    "PARTY CATEGORY MASTER": <PartyCategorymaster />,
    "CURRENCY MASTER": <CurrencyMaster />,
    "COLOR MASTER": <ColorMaster />,
    "STYLE MASTER": <StyleMaster />,
    "PAY TERM MASTER": <PayTermMaster />,
    "SIZE MASTER": <SizeMaster />,
    "LOCATION MASTER": <LocationMaster />,
    // "DASHBOARD": <Dashboard />,
    "LINE MASTER": <LineMaster />,
    "ORDER IMPORT": <OrderImport />,
    "ALLOCATION": <Allocation />,
    "AQL": <Aql />,
    "7POINT REPORT": <SevenPointReport />,
    "INCHARGE LINE LIST MASTER": <InchargeLineListMaster />,
    "OPERATION MASTER": <OperationMaster />,
    "BRANCH TYPE": <BranchTypeMaster />,
    "EMPLOYEE CATEGORY MASTER": <EmployeeCategory />





  };
  const innerWidth = window.innerWidth;
  const itemsToShow = innerWidth / 130;

  let currentShowingTabs = openTabs.tabs.slice(0, parseInt(itemsToShow));

  const hiddenTabs = openTabs.tabs.slice(parseInt(itemsToShow));
  const userId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userId"
  )
  return (
    <>

      <div className={`relative ${topMargin} bg-[f1f1f0] rounded-md flex flex-col flex-1 min-h-0`}>
        <div className="flex justify-between items-center bg-[#f1f1f0] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide px-0.5 py-0.3">
            {(currentShowingTabs)?.map((tab, index) => (
              <div
                key={index}
                className={`flex items-center flex-shrink-0 rounded-full border border-gray-500 transition-all ${tab.active
                  ? "bg-gray-500 text-white"
                  : "bg-transparent text-gray-600 hover:bg-gray-200"
                  }`}
              >
                <button
                  onClick={() => dispatch(push({ name: tab.name }))}
                  className={`pl-2 pr-1 py-0 text-[10px] leading-4 font-medium whitespace-nowrap ${tab.active ? "text-white" : "text-gray-600"
                    }`}
                >
                  {tabLabel(tab.name)}
                </button>
                <button
                  className="pr-1.5 pl-0.5 py-0 flex items-center rounded-r-full hover:opacity-70"
                  onClick={() => dispatch(remove({ name: tab.name }))}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-2.5 w-2.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          {hiddenTabs.length !== 0 && (
            <button
              onClick={() => setShowHidden(!showHidden)}
              className="ml-1 p-1 rounded hover:bg-gray-200"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 text-gray-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z"
                />
              </svg>
            </button>
          )}
        </div>

        {showHidden && (
          <div
            ref={ref}
            className="absolute right-0 top-8 bg-white shadow-md rounded-sm z-50 border border-gray-200 w-40"
          >
            <div className="py-0.5">
              {hiddenTabs.map(tab => (
                <div
                  key={tab.name}
                  className={`flex justify-between items-center px-2 py-1 text-xs ${tab.active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-gray-700 hover:bg-gray-100"
                    }`}
                >
                  <button
                    className="flex-grow text-left"
                    onClick={() => {
                      dispatch(push({ name: tab.name }));
                      setShowHidden(false);
                    }}
                  >
                    {tabLabel(tab.name)}
                  </button>
                  <button
                    className="ml-1 p-0.5 rounded hover:bg-gray-200"
                    onClick={() => dispatch(remove({ name: tab.name }))}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-3 w-3"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-1 flex-1 min-h-0 overflow-y-auto">
          {(openTabs?.tabs)?.map((tab, index) => (
            <div key={index} className={`${tab.active ? "block h-full" : "hidden"}`}>
              {tabs[tab.name]}
            </div>
          ))}
        </div>
      </div>
    </>

  );
};


export default ActiveTabList;
