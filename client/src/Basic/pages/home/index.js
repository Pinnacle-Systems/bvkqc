import React, { useEffect, useState } from "react";
import { Sidebar,  Header, HomePage } from "../../components";
import Modal from "../../../UiComponents/Modal";
import { BranchAndFinyearForm, LogoutConfirm } from "../../components";
import ActiveTabList from "../../components/ActiveTabList";
import secureLocalStorage from "react-secure-storage";
import SuperAdminHeader from "../../components/SuperAdminHeader";
import { useDispatch, useSelector } from "react-redux";
import { ModalProvider, useModal } from "./context/ModalContext";
import { push } from "../../../redux/features/opentabs";

const Home = () => {
  const [isGlobalOpen, setIsGlobalOpen] = useState(false);
  const [logout, setLogout] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [profile, setProfile] = useState(false);
  const [isMainDropdownOpen, setIsMainDropdownOpen] = useState(false);

  const isSuperAdmin = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "superAdmin"
  );
  const userRole = secureLocalStorage.getItem(
    sessionStorage.getItem("sessionId") + "userRole"
  );
  const dispatch = useDispatch();
  const openTabs = useSelector((state) => state.openTabs);

  // Open a default tab when none is open. Must run as an effect, not inside JSX
  // (dispatch() returns the action object, which React cannot render as a child).
  useEffect(() => {
    if (isSuperAdmin || openTabs.tabs.length !== 0) return;
    const isVendorOrManufacture = userRole === "MANUFACTURE" || userRole === "VENDOR";
    dispatch(push({ name: isVendorOrManufacture ? "HOMEPAGE" : "DASHBOARD" }));
  }, [openTabs.tabs.length, isSuperAdmin, userRole, dispatch]);

  const handleCloseDropdowns = () => {
    if (isOpen) setIsOpen(false);
    if (profile) setProfile(false);
  };

  return (
    <>
      <ModalProvider>
        <Modal
          isOpen={isGlobalOpen}
          onClose={() => setIsGlobalOpen(false)}
          widthClass={""}
        >
          <BranchAndFinyearForm setIsGlobalOpen={setIsGlobalOpen} />
        </Modal>

        <Modal
          isOpen={logout}
          onClose={() => {
            setLogout(false);
            setProfile(false);
          }}
          widthClass={""}
        >
          <LogoutConfirm setLogout={setLogout} />
        </Modal>

        <div style={{ backgroundColor: "#F1F1F0" }}>
          {isSuperAdmin ? (
            <>
              <SuperAdminHeader
                setIsGlobalOpen={setIsGlobalOpen}
                setLogout={setLogout}
              />
              <div className="bg-[#F1F1F0]">
                <ActiveTabList />
              </div>
            </>
          ) : userRole === "MANUFACTURE" || userRole === "VENDOR" ? (
            <div className="h-[100dvh] flex flex-col overflow-hidden" onClick={handleCloseDropdowns}>
              <Header
                profile={profile}
                setProfile={setProfile}
                setLogout={setLogout}
                setIsGlobalOpen={setIsGlobalOpen}
              />
              <Sidebar
                isOpen={isOpen}
                setIsOpen={setIsOpen}
                isMainDropdownOpen={isMainDropdownOpen}
                setIsMainDropdownOpen={setIsMainDropdownOpen}
              />

              <div className="p-2 flex-1 min-h-0 flex flex-col">
                <ActiveTabList topMargin="mt-[47px]" />
              </div>
            </div>
          ) : (
            <div className="h-[100dvh] flex flex-col overflow-hidden" onClick={handleCloseDropdowns}>
              <Header
                profile={profile}
                setProfile={setProfile}
                setLogout={setLogout}
                setIsGlobalOpen={setIsGlobalOpen}
              />
               <Sidebar
                isOpen={isOpen}
                setIsOpen={setIsOpen}
                isMainDropdownOpen={isMainDropdownOpen}
                setIsMainDropdownOpen={setIsMainDropdownOpen}
              />

              <div className="p-2 flex-1 min-h-0 flex flex-col">
                <ActiveTabList topMargin="mt-[47px]" />
              </div>
            </div>
          )}
        </div>
      </ModalProvider>
    </>
  );
};

export default Home;
