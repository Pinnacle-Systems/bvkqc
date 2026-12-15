import React, { useState } from "react";
import { useDispatch } from "react-redux";
import secureLocalStorage from "react-secure-storage";
import { push } from "../../../redux/features/opentabs";
import { Building2, BriefcaseBusiness, Coins, FolderKanban, LayoutGrid, Search, Workflow } from "lucide-react";
import country from "./images/flag.png";
import employee from "./images/employee.png";
import state from "./images/map.png";
import city from "./images/city.png";
import empcategory from "./images/empcategory.png";
import layers from "./images/layers.png";
import party from "./images/party.png";
import Line from "./images/line.png";
import imp from "./images/import.png";
import all from "./images/resource.png";
import aql from "./images/quality-control (1).png";
import bug from "./images/bug.png";
import corrected from "./images/corrected.png";
import operation from "./images/op.png";
import seven from "./images/seven.png";
import machine from "./images/Machine.jpeg";

// Icon per page name (the schema has no icon column). A page without an entry gets the default icon.
const ICON_MAP = {
  "COUNTRY MASTER": country,
  "STATE MASTER": state,
  "CITY MASTER": city,
  "BUYER MASTER": party,
  "DEPARTMENT MASTER": layers,
  "EMPLOYEE MASTER": employee,
  "EMPLOYEE CATEGORY MASTER": empcategory,
  "LINE MASTER": Line,
  "MACHINE MASTER": machine,
  "DEFECT CORRECTION": corrected,
  "OPERATION MASTER": operation,
  "DEFECT MASTER": bug,
  "ORDER IMPORT": imp,
  "ALLOCATION": all,
  "AQL": aql,
  "7POINT REPORT": seven,
};

// Pages that have no image file get a lucide icon (same 40px tile as the image icons).
const LUCIDE_ICON_MAP = {
  "CURRENCY MASTER": { Icon: Coins, color: "text-amber-500" },
  "BRANCH TYPE": { Icon: Building2, color: "text-indigo-500" },
  "DESIGNATION MASTER": { Icon: BriefcaseBusiness, color: "text-teal-600" },
  "DEFECT GROUP": { Icon: FolderKanban, color: "text-rose-500" },
  "DEFECT GROUP MASTER": { Icon: FolderKanban, color: "text-rose-500" },
  "PROCESS MASTER": { Icon: Workflow, color: "text-violet-500" },
};

// Display-label overrides only (keeps the current tile text); every other label comes from Page.name.
const LABEL_OVERRIDES = {
  "BUYER MASTER": "Customer / Supplier Master",
  "OPERATION MASTER": "Process / Operation",
};

// Tile label: Page.name without "MASTER", in Title Case (unless overridden above).
const getLabel = (page) => {
  if (LABEL_OVERRIDES[page?.name]) return LABEL_OVERRIDES[page.name];
  return (page?.name || "")
    .replace(/\bMASTER\b/g, "")
    .trim()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// Icon for a page; a missing entry or an image that fails to load falls back to the default icon.
const MenuIcon = ({ name, label }) => {
  const [broken, setBroken] = useState(false);
  const src = ICON_MAP[name];
  const lucide = LUCIDE_ICON_MAP[name];
  if (!src && lucide) {
    const { Icon, color } = lucide;
    return (
      <div className={`w-10 h-10 flex items-center justify-center p-0.5 bg-white rounded border border-gray-200 shadow-sm ${color}`}>
        <Icon size={22} strokeWidth={1.75} />
      </div>
    );
  }
  if (!src || broken) {
    return (
      <div className="w-10 h-10 flex items-center justify-center p-0.5 bg-white rounded border border-gray-200 shadow-sm text-gray-400">
        <LayoutGrid size={20} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={label}
      onError={() => setBroken(true)}
      className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
    />
  );
};

// `groups` = [{ id, name, pages: [{ id, name, link, type, pageGroupId }] }] from GET /menu/:type
// (active groups with their active pages, ordered by id; role permission applied by the server).
const SidebarComponent = ({
  groups,
  loading,
  error,
  isMainDropdownOpen,
  setIsMainDropdownOpen,
  setIsOpen,
}) => {
  const dispatch = useDispatch();
  const [search, setSearch] = useState("");

  const term = search.trim().toLowerCase();
  const sections = (groups || [])
    .map((group) => ({
      key: group.id,
      name: group.name,
      items: (group.pages || []).filter(
        (page) =>
          !term ||
          page.name?.toLowerCase().includes(term) ||
          getLabel(page).toLowerCase().includes(term)
      ),
    }))
    .filter((section) => section.items.length > 0);

  const hasMenu = (groups || []).some((group) => (group.pages || []).length > 0);

  return (
    <div className="fixed top-[3.5%] left-[116px] z-50 bg">
      {isMainDropdownOpen && (
        <div
          onClick={() => setIsMainDropdownOpen(false)}
          className="fixed inset-0 bg-[ff1f0] z-40"
        ></div>
      )}

      <div className="fixed top-[3.5%] left-[116px] z-50">
        {isMainDropdownOpen && (
          <>
            <div
              onClick={() => setIsMainDropdownOpen(false)}
              className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm z-40 transition-opacity duration-300"
            ></div>

            <div onClick={(e) => e.stopPropagation()} className="bg-white p-4 rounded-2xl shadow-xl border border-gray-200 h-[650px] overflow-y-auto w-[440px] max-w-[calc(100vw-130px)] transition-all duration-200 space-y-4 z-50 relative">
              <div className="sticky top-0 bg-white z-20 pb-3 pt-2">
                <div className="relative">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Global Search..."
                    className="w-full pl-4 pr-10 py-2.5 text-sm text-gray-700 bg-[#F1F2F4] rounded-full border-0 outline-none focus:ring-2 focus:ring-indigo-500 transition-all duration-200"
                  />
                  <div className="absolute inset-y-0 right-3 flex items-center text-gray-500">
                    <Search size={18} />
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="text-center text-sm text-gray-500 py-10">Loading menu...</div>
              ) : error ? (
                <div className="text-center text-sm text-red-500 py-10">Unable to load the menu</div>
              ) : !hasMenu ? (
                <div className="text-center text-sm text-gray-500 py-10">No menu items available</div>
              ) : sections.length === 0 ? (
                <div className="text-center text-sm text-gray-500 py-10">No matching items</div>
              ) : (
                <ul className="space-y-5">
                  {sections.map((section) => (
                    <li key={section.key} className="space-y-3">
                      {search.length === 0 && (
                        <h3 className="text-[13px] font-bold text-gray-700 px-1 uppercase tracking-wide">
                          {section.name?.replace(/\b[a-z]/g, (char) =>
                            char.toUpperCase()
                          )}
                        </h3>
                      )}
                      <ul className="grid grid-cols-[repeat(4,minmax(0,1fr))] gap-3">
                        {section.items.map((page) => (
                          <li
                            key={page.id}
                            title={page.link ? undefined : "No page link configured"}
                            onClick={() => {
                              if (!page.link) return; // null link: the tile is disabled
                              dispatch(push(page));
                              secureLocalStorage.setItem(
                                sessionStorage.getItem("sessionId") +
                                "currentPage",
                                page?.id
                              );
                              setIsMainDropdownOpen(false);
                              setIsOpen(false);
                            }}
                            className={`bg-[#F1F2F4] rounded-xl p-3 text-xs text-center transition-all duration-200 ${page.link
                                ? "hover:bg-indigo-100 cursor-pointer hover:shadow-md"
                                : "opacity-50 cursor-not-allowed"
                              }`}
                          >
                            <div className="flex flex-col items-center justify-center space-y-2">
                              <div className="flex items-center justify-center bg-white rounded-lg  shadow-inner">
                                <MenuIcon name={page.name} label={getLabel(page)} />
                              </div>
                              <div className="text-[11px] font-medium text-gray-700 leading-tight text-wrap break-words">
                                {getLabel(page)}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SidebarComponent;
