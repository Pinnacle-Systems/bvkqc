import React, { useEffect, useState } from "react";
import { Power, SkipBack, SkipForward, ChevronLeft, ChevronRight } from "lucide-react";
import Loader from "../Loader";

const PAGE_SIZES = [10, 16, 25, 50];
const ACTIONS_WIDTH = 80;
const TOUCH_ACTIONS_WIDTH = 132; // three 40px buttons on touch screens
const isTouchScreen = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

const ActiveBadge = ({ active }) => (
  <div
    title={active ? "Active" : "Inactive"}
    className={`inline-flex items-center justify-center rounded-full border w-7 h-3.5 shadow-sm text-white bg-gradient-to-r ${
      active
        ? "from-green-200 to-green-500 border-green-500"
        : "from-red-200 to-red-500 border-red-500"
    }`}
  >
    <Power size={9} />
  </div>
);

// Colour chip for "swatch" columns: row[key] is a #RRGGBB hex. Empty -> hatched "no colour" chip.
// The gray-300 border keeps white / very light colours visible on the white rows.
const NO_COLOUR_BG =
  "repeating-linear-gradient(45deg, #e5e7eb 0, #e5e7eb 2px, #ffffff 2px, #ffffff 5px)";
export const Swatch = ({ hex, size = 16 }) => (
  <span
    data-testid="swatch"
    title={hex || "No colour"}
    className="inline-block align-middle rounded border border-gray-300 shadow-sm"
    style={{ width: size, height: size, background: hex || NO_COLOUR_BG }}
  />
);

// touch:... = larger sizes on touch screens (iPad); desktops keep the compact sizes.
const pageBtn =
  "w-8 h-7 flex items-center justify-center rounded text-gray-500 bg-gray-200 hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-gray-200 touch:w-11 touch:h-10";

const inputClass =
  "mt-1.5 mb-1 w-full px-1.5 py-0.5 text-[11px] font-normal normal-case border border-gray-300 rounded bg-white text-gray-700 focus:outline-none focus:border-blue-500 touch:py-1.5 touch:text-[13px]";

// Row action buttons (View / Edit / Delete): a 40px tap area on touch screens.
const actionBtn = "touch:p-2.5 touch:-m-1 touch:[&>svg]:h-[18px] touch:[&>svg]:w-[18px]";

/**
 * Compact list table shared by Country Master and Line Master.
 *
 * columns: [{ key, header, width, type?: "sno" | "text" | "status" | "swatch",
 *             searchable?, filterOptions?, align? }]
 *   - "sno"    serial number column
 *   - "text"   plain value of row[key]; `searchable` adds a filter input;
 *              `filterOptions` ([{ value, label }]) adds an All / <options> dropdown
 *              that keeps rows whose row[key] equals the chosen value
 *   - "status" green/red badge from row[key]; adds an All/Active/Inactive filter
 *   - "swatch" colour chip from row[key] (#RRGGBB), hatched when empty (Color Master)
 *   - `render(row)` (any type) draws the cell instead; filters still use row[key]
 *
 * Column filters, status filter and pagination run in the browser.
 * Optionally one text column can be bound to the parent's (API) search via
 * `apiSearchKey` + `searchValue` / `setSearchValue`.
 */
const CompactMasterTable = ({
  columns,
  data,
  loading,
  apiSearchKey,
  searchValue = "",
  setSearchValue = () => {},
  onDataClick,
  setReadOnly,
  deleteData,
  onDelete,
}) => {
  const [filters, setFilters] = useState({});
  const [rowsPerPage, setRowsPerPage] = useState(16);
  const [currentPage, setCurrentPage] = useState(1);

  const getFilter = (col) =>
    col.key === apiSearchKey ? searchValue : filters[col.key] ?? "";
  const setFilter = (col, value) =>
    col.key === apiSearchKey
      ? setSearchValue(value)
      : setFilters((prev) => ({ ...prev, [col.key]: value }));

  const filteredData = (data || []).filter((row) =>
    columns.every((col) => {
      if (col.type === "status") {
        const f = filters[col.key] ?? "all";
        if (f === "active") return Boolean(row[col.key]);
        if (f === "inactive") return !row[col.key];
        return true;
      }
      if (col.filterOptions) {
        const f = filters[col.key] ?? "all";
        if (f !== "all") return String(row[col.key] ?? "") === f;
        return true;
      }
      // API-bound column is already filtered by the server.
      if (col.searchable && col.key !== apiSearchKey) {
        const f = (filters[col.key] ?? "").trim().toLowerCase();
        if (f) return String(row[col.key] ?? "").toLowerCase().includes(f);
      }
      return true;
    })
  );

  const total = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const currentData = filteredData.slice(startIndex, startIndex + rowsPerPage);
  const colCount = columns.length + 1;
  const actionsWidth = isTouchScreen() ? TOUCH_ACTIONS_WIDTH : ACTIONS_WIDTH;
  const tableWidth =
    columns.reduce((sum, c) => sum + c.width, 0) + actionsWidth;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchValue, filters, rowsPerPage]);

  // Keep the page valid after deletes / refetches.
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const openView = (id) => {
    onDataClick(id);
    setReadOnly(true);
  };

  const openEdit = (id) => {
    onDataClick(id);
    setReadOnly(false);
  };

  const thClass =
    "px-2 pt-2 pb-1 text-[12px] font-medium text-gray-800 uppercase text-center align-top bg-gray-200 border-r border-white/60 last:border-r-0";

  const renderCell = (col, row, index) => {
    if (col.type === "sno") return startIndex + index + 1;
    if (col.type === "status") return <ActiveBadge active={Boolean(row[col.key])} />;
    if (col.type === "swatch") return <Swatch hex={row[col.key]} />;
    if (col.render) return col.render(row);
    return row[col.key];
  };

  return (
    <div className="flex flex-col bg-[#f1f1f0] h-[calc(100vh-150px)] min-h-[320px]">
      <div className="flex-1 overflow-auto custom-scrollbar">
        <table
          style={{ width: tableWidth, minWidth: "100%" }}
          className="table-fixed border-collapse text-[12px]"
        >
          <colgroup>
            {columns.map((col) => (
              <col key={col.key} style={{ width: col.width }} />
            ))}
            <col style={{ width: actionsWidth }} />
          </colgroup>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={thClass}>
                  <div>{col.header}</div>
                  {col.type === "status" && (
                    <select
                      value={filters[col.key] ?? "all"}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          [col.key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="all">All</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  )}
                  {col.type !== "status" && col.filterOptions && (
                    <select
                      value={filters[col.key] ?? "all"}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          [col.key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="all">All</option>
                      {col.filterOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {col.type !== "status" && col.searchable && !col.filterOptions && (
                    <input
                      type="text"
                      value={getFilter(col)}
                      onChange={(e) => setFilter(col, e.target.value)}
                      placeholder="SEARCH..."
                      className={inputClass}
                    />
                  )}
                </th>
              ))}
              <th className={`${thClass} sticky right-0 z-10`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colCount} className="bg-white py-6">
                  <Loader />
                </td>
              </tr>
            ) : currentData.length === 0 ? (
              <tr>
                <td
                  colSpan={colCount}
                  className="bg-white py-4 text-center text-gray-600 text-[13px]"
                >
                  No Data Found...!
                </td>
              </tr>
            ) : (
              currentData.map((row, index) => (
                <tr
                  key={row.id ?? index}
                  className={`h-[29px] touch:h-11 touch:text-[13px] cursor-pointer hover:bg-gray-50 ${
                    index % 2 === 0 ? "bg-white" : "bg-gray-100"
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      title={col.type === "text" ? row[col.key] : undefined}
                      className={`px-2 text-gray-900 ${
                        col.type === "text" ? "text-left truncate" : "text-center"
                      }`}
                      onClick={() => openView(row.id)}
                    >
                      {renderCell(col, row, index)}
                    </td>
                  ))}
                  <td className={`px-2 sticky right-0 z-10 ${index % 2 === 0 ? "bg-white" : "bg-gray-100"}`}>
                    <div className="flex items-center justify-center gap-2 touch:gap-1">
                      <button
                        type="button"
                        title="View"
                        onClick={() => openView(row.id)}
                        className={`text-blue-600 hover:text-blue-800 ${actionBtn}`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-3.5 w-3.5"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                          <path
                            fillRule="evenodd"
                            d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                      <button
                        type="button"
                        title="Edit"
                        onClick={() => openEdit(row.id)}
                        className={`text-green-600 hover:text-green-800 ${actionBtn}`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-3.5 w-3.5"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                        </svg>
                      </button>
                      {/* A list API that sends hasChildRecords lets us block Delete up front (no per-click check).
                          The tooltip sits on the wrapper because a disabled button gets no hover events. */}
                      <span className={`relative inline-flex ${row.hasChildRecords ? "group" : ""}`}>
                      {row.hasChildRecords && (
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute right-full top-1/2 z-30 mr-2 -translate-y-1/2 whitespace-nowrap rounded bg-gray-900 px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
                        >
                          Cannot delete. Child records exist.
                        </span>
                      )}
                      <button
                        type="button"
                        title={row.hasChildRecords ? undefined : "Delete"}
                        disabled={Boolean(row.hasChildRecords)}
                        aria-label={row.hasChildRecords ? "Delete (disabled: child records exist)" : "Delete"}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (row.hasChildRecords) return;
                          // Masters that provide onDelete delete straight from the row (no View popup).
                          if (onDelete) {
                            onDelete(row.id);
                            return;
                          }
                          onDataClick(row.id);
                          deleteData();
                        }}
                        className={`${actionBtn} ${
                          row.hasChildRecords
                            ? "text-red-800 opacity-40 cursor-not-allowed"
                            : "text-red-800 hover:text-red-900"
                        }`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-3.5 w-3.5"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                      </span>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer: entries info + page size (left), pagination (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-t border-gray-200 text-[12px] text-gray-700">
        <div className="flex items-center gap-2">
          <span>
            Showing {total === 0 ? 0 : startIndex + 1} to{" "}
            {Math.min(startIndex + rowsPerPage, total)} of {total} entries
          </span>
          <select
            value={rowsPerPage}
            onChange={(e) => setRowsPerPage(Number(e.target.value))}
            className="px-1 py-0.5 border border-gray-300 rounded bg-white touch:py-2 touch:px-2 touch:text-[14px]"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="First"
            className={pageBtn}
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(1)}
          >
            <SkipBack size={12} />
          </button>
          <button
            type="button"
            title="Previous"
            className={pageBtn}
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={14} />
          </button>
          <span className="w-8 h-7 flex items-center justify-center rounded bg-indigo-800 text-white font-medium touch:w-11 touch:h-10">
            {currentPage}
          </span>
          <button
            type="button"
            title="Next"
            className={pageBtn}
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            title="Last"
            className={pageBtn}
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(totalPages)}
          >
            <SkipForward size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompactMasterTable;
