import React from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import secureLocalStorage from "react-secure-storage";
import { Check, X } from "lucide-react";
import { useGetPagePermissionsByIdQuery } from "../../../redux/services/PageMasterService";
import { DeleteButton, EditButton } from "../../../UiComponents/Buttons/Buttons";

/**
 * Add / Edit / View modal shell shared by the compact masters (Country, Line).
 * Permission handling mirrors MastersForm so behaviour is unchanged.
 */
const CompactMasterFormModal = ({
  title,
  onClose,
  onSaveAndClose,
  onSaveAndNew,
  setReadOnly,
  deleteData,
  readOnly,
  childRecord = 0,
  widthClass = "w-[546px]",
  heightClass = "", // optional, e.g. "h-[94vh]" for a tall, scrolling modal; default keeps the compact modal
  bodyClass = "bg-white rounded px-4 pt-4 pb-5 min-h-[130px]", // optional, e.g. grey body for white cards
  children,
}) => {
  const openTabs = useSelector((state) => state?.openTabs);
  const activeTab = openTabs?.tabs?.find((tab) => tab.active);
  const currentPageId = activeTab?.id;
  const userRoleId = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userRoleId"
  );

  const { data: currentPagePermissions } = useGetPagePermissionsByIdQuery(
    { currentPageId, userRoleId },
    { skip: !(currentPageId && userRoleId) }
  );

  const sessionFlag = (key) =>
    JSON.parse(
      secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + key)
    );

  const hasPermission = (callback, type) => {
    if (["edit", "delete"].includes(type) && childRecord !== 0) {
      toast.error("Child Record Exists", { position: "top-center" });
      return;
    }
    if (sessionFlag("superAdmin")) {
      callback();
      return;
      
    }
    const finYearActive = Boolean(
      secureLocalStorage.getItem(
        sessionStorage.getItem("sessionId") + "currentFinYearActive"
      )
    );
    if (!finYearActive) {
      toast.error(" Past Fin Year Only can view!", { position: "top-center" });
      return;
    }
    if (sessionFlag("defaultAdmin") || currentPagePermissions?.data?.[type]) {
      callback();
    } else {
      toast.error(`No Permission to ${type}...!`, { position: "top-center" });
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[rgba(0,0,0,0.5)] p-3">
      <div className={`relative bg-white rounded-lg shadow-xl ${widthClass} max-w-full max-h-full px-6 pt-6 pb-6 ${heightClass ? `${heightClass} flex flex-col overflow-hidden` : "overflow-auto"}`}>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute top-2 right-3 text-gray-700 hover:text-black"
        >
          <X size={18} strokeWidth={2.5} />
        </button>

        <div className={`bg-gray-200 p-3 ${heightClass ? "flex-1 min-h-0 flex flex-col" : ""}`}>
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-5 py-2.5">
            <h2 className="text-[15px] font-semibold text-gray-800">{title}</h2>
            <div className="flex items-center gap-2">
              {!readOnly ? (
                <>
                  <button
                    type="button"
                    onClick={() => hasPermission(onSaveAndClose, "edit")}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs rounded border border-blue-600 text-blue-600 bg-white hover:bg-blue-600 hover:text-white transition-colors"
                  >
                    <Check size={12} />
                    Save &amp; close
                  </button>
                  <button
                    type="button"
                    onClick={() => hasPermission(onSaveAndNew, "edit")}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs rounded border border-green-600 text-green-600 bg-white hover:bg-green-600 hover:text-white transition-colors"
                  >
                    <Check size={12} />
                    Save &amp; New
                  </button>
                </>
              ) : (
                <>
                  <DeleteButton
                    onClick={() => hasPermission(deleteData, "delete")}
                  />
                  <EditButton
                    onClick={() => hasPermission(() => setReadOnly(false), "edit")}
                  />
                </>
              )}
            </div>
          </div>

          {/* Form body */}
          <div className={`mt-3 ${bodyClass} ${heightClass ? "flex-1 min-h-0 overflow-auto" : ""}`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CompactMasterFormModal;
