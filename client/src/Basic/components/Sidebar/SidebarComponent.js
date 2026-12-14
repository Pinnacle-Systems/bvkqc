import React, { useCallback, useState } from "react";
import { useDispatch } from "react-redux";
import secureLocalStorage from "react-secure-storage";
import { push } from "../../../redux/features/opentabs";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import country from "./images/flag.png";
import employee from "./images/employee.png";
import state from "./images/map.png";
import city from "./images/city.png";
import empcategory from "./images/empcategory.png";
import layers from "./images/layers.png";
import party from "./images/party.png";
import Line from "./images/line.png";
import imp from "./images/import.png"
import all from "./images/resource.png"
import aql from "./images/quality-control (1).png";
import bug from "./images/bug.png"
import corrected from "./images/corrected.png"
import operation from "./images/op.png"
import seven from "./images/seven.png"
import machine from "./images/Machine.jpeg"

// Display grouping for the "Masters" popup (keyed by existing page names, so ids/routes/permissions are untouched).
const MASTER_SECTIONS = [
  { name: "Location & Geography Master", pages: ["COUNTRY MASTER", "STATE MASTER", "CITY MASTER"] },
  { name: "Business & Parties Master", pages: ["BUYER MASTER", "PARTY MASTER"] },
  { name: "People Management Master", pages: ["DEPARTMENT MASTER", "EMPLOYEE MASTER", "DESIGNATION MASTER"] },
  { name: "Management Master", pages: ["LINE MASTER", "MACHINE MASTER", "DEFECT CORRECTION", "OPERATION MASTER", "DEFECT GROUP MASTER", "DEFECT MASTER"] },
];
// Display-label overrides only; page names stay the same.
const LABEL_OVERRIDES = {
  "BUYER MASTER": "Customer / Supplier",
  "PARTY MASTER": "Customer / Supplier",
  "OPERATION MASTER": "Process / Operation",
};

const SidebarComponent = ({
  logo,
  groups,
  pages,
  isMainDropdownOpen,
  setIsMainDropdownOpen,
  heading,
  setIsOpen,
}) => {
  const dispatch = useDispatch();
  const [hoveredGroupId, setHoveredGroupId] = useState(null);
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const filteredData = pages.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  const getLabel = (page) => {
    if (LABEL_OVERRIDES[page?.name]) return LABEL_OVERRIDES[page.name];
    const cleanedName = page?.name.replace(/\bMASTER\b/g, "").trim();
    if (cleanedName.toUpperCase() === "PARTY") return "Buyer";
    return cleanedName
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  // Masters: fixed sections in the specified order. Masters not listed in MASTER_SECTIONS
  // are not shown (the former "Other Masters" group was removed).
  // Other headings (Transactions): keep the DB page groups.
  const sections = (() => {
    if (heading !== "Masters") {
      return (groups || []).map((group) => ({
        key: group?.id,
        name: group?.name,
        items: filteredData.filter(
          (page) => parseInt(page.pageGroupId) === parseInt(group.id)
        ),
      }));
    }
    const result = MASTER_SECTIONS.map((s) => ({
      key: s.name,
      name: s.name,
      items: s.pages
        .map((n) => filteredData.find((page) => page.name === n))
        .filter(Boolean),
    }));
    return result.filter((s) => s.items.length > 0);
  })();

  const iconMapping = {
    "COUNTRY MASTER": (
      <img
        src={country}
        alt="country"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "DEFECT GROUP MASTER": (
      <img
        src={layers}
        alt="Defect Group"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
     "DEFECT MASTER": (
      <img
        src={bug}
        alt="Defect"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
        "DEFECT CORRECTION": (
      <img
        src={corrected}
        alt="Defect"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "EMPLOYEE MASTER": (
      <img
        src={employee}
        alt="employee"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "STATE MASTER": (
      <img
        src={state}
        alt="state"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "CITY MASTER": (
      <img
        src={city}
        alt="city"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "DEPARTMENT MASTER": (
      <img
        src={layers}
        alt="department"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "DESIGNATION MASTER": (
      <img
        src={empcategory}
        alt="designation"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "BUYER MASTER": (
      <img
        src={party}
        alt="party"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),

    "LINE MASTER": (
      <img
        src={Line}
        alt="party category"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
        "ORDER IMPORT": (
      <img
        src={imp}
        alt="Order Import"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
        "ALLOCATION": (
      <img
        src={all}
        alt="Allocation"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
      "AQL": (
      <img
        src={aql}
        alt="Aql"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),  "OPERATION MASTER" : (
       <img
        src={operation}
        alt="Aql"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "MACHINE MASTER": (
      <img
        src={machine}
        alt="Machine"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "MACHINE OIL LEAKAGE": (
      <img
        src={machine}
        alt="Machine Oil Leakage"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    ),
    "7POINT REPORT" : (
       <img
        src={seven}
        alt="Aql"
        className="w-10 h-10 object-contain p-0.5 bg-white rounded border border-gray-200 shadow-sm"
      />
    )
  };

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
                          onClick={() => {
                            dispatch(push(page));
                            secureLocalStorage.setItem(
                              sessionStorage.getItem("sessionId") +
                                "currentPage",
                              page?.id
                            );
                            setIsMainDropdownOpen(false);
                            setIsOpen(false);
                          }}
                          className="bg-[#F1F2F4] hover:bg-indigo-100 rounded-xl p-3 text-xs text-center cursor-pointer transition-all duration-200 hover:shadow-md"
                        >
                          <div className="flex flex-col items-center justify-center space-y-2">
                            <div className="flex items-center justify-center bg-white rounded-lg  shadow-inner">
                              {iconMapping[page?.name] || (
                                <span className="text-gray-400 text-xl">
                                  •
                                </span>
                              )}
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
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SidebarComponent;
