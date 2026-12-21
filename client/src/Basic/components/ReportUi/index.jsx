import React, { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, LayoutGrid, Printer, Rows3, Trash2 } from "lucide-react";
import { cellInput, cellSelect, headCell } from "../InlineQualityReport/InlineQualityReportForm";

// Shared by the QC report forms that are filled in on iPads (portrait) as well as on desktops.
//
// Sizes: the `touch:` Tailwind variant (tailwind.config.js) applies only when the main pointer is a finger,
// so desktops keep the compact look and tablets get 40-44px targets and larger text.
// Layout: below 1024px (iPad portrait) the wide grids switch to one card per row (Measurement: one size at a
// time). The user can switch between the two on the form; the choice is kept on the device.

export const TOUCH_QUERY = "(pointer: coarse)";
export const NARROW_QUERY = "(max-width: 1023.98px)";
const LAYOUT_KEY = "qcReportLayout";

// Tracks a CSS media query. Without matchMedia (tests, old browsers) it is false.
export function useMediaQuery(query) {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    if (media.addEventListener) {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }
    media.addListener?.(onChange);
    return () => media.removeListener?.(onChange);
  }, [query]);
  return Boolean(matches);
}

export const isTouchDevice = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(TOUCH_QUERY).matches;

const readChoice = () => {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) || "";
  } catch (e) {
    return "";
  }
};

/**
 * compact: show the narrow (card / one size) layout. Follows the screen width until the user picks a layout.
 * canSwitch: show the layout switch (tablets, narrow windows, or once a choice was made).
 */
export function useCompactLayout() {
  const narrow = useMediaQuery(NARROW_QUERY);
  const touch = useMediaQuery(TOUCH_QUERY);
  const [choice, setChoice] = useState(readChoice);
  const setCompact = (value) => {
    const next = value ? "cards" : "table";
    setChoice(next);
    try {
      window.localStorage.setItem(LAYOUT_KEY, next);
    } catch (e) {
      // private mode: the choice lasts until the page is reloaded
    }
  };
  return { compact: choice ? choice === "cards" : narrow, setCompact, canSwitch: narrow || touch || Boolean(choice), touch };
}

// Grid cells: the compact desktop cell, larger on touch screens.
export const tCellInput = `${cellInput} touch:h-10 touch:text-[14px] touch:px-1.5`;
export const tCellSelect = `${cellSelect} touch:!py-2.5 touch:!text-[14px]`;
export const tHeadCell = `${headCell} touch:text-[12px] touch:py-2`;
// Small icon button (delete row, remove size): 44px tap area on touch.
export const tIconButton = "inline-flex items-center justify-center rounded touch:min-w-[40px] touch:min-h-[40px]";
// Inputs inside row cards (narrow layout): roomier than grid cells, larger again on touch.
export const cardInput =
  "w-full min-w-0 h-9 px-2 text-[13px] border border-gray-300 rounded-md bg-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 read-only:bg-gray-50 read-only:text-gray-600 disabled:bg-gray-50 disabled:text-gray-600 touch:h-11 touch:text-[15px]";
export const cardSelect = "!py-2 !text-[13px] !rounded-md !shadow-none touch:!py-3 touch:!text-[15px]";
// Secondary buttons inside a form (Add Row, Add Size, Load from last report).
export const tSmallButton = "touch:h-11 touch:px-4 touch:text-[14px] touch:rounded-lg";

const toolbarButton =
  "px-3 py-1 text-xs rounded border flex items-center justify-center gap-1 disabled:opacity-50 touch:h-11 touch:px-4 touch:text-[15px] touch:rounded-lg touch:gap-1.5";

/**
 * Title bar of a report form: title, mode, then Cancel / Close, Print (view), Edit (view) or Save / Update.
 * children: extra controls before the buttons (the layout switch).
 */
export function ReportToolbar({
  title,
  subtitle,
  readOnly,
  isEdit,
  saving,
  onClose,
  onEdit,
  onSave,
  onPrint,
  printing,
  printDisabled,
  children,
}) {
  return (
    <div className="w-full flex flex-wrap justify-between gap-2 my-1 md:my-2 py-1 bg-white px-2 items-center shrink-0">
      <div className="flex items-baseline gap-2 min-w-0">
        <h1 className="text-[17px] font-bold text-gray-800 touch:text-[19px]">{title}</h1>
        <span className="text-[12px] text-gray-500 touch:text-[13px] shrink-0">{subtitle}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
        {children}
        <button
          type="button"
          onClick={onClose}
          className={`${toolbarButton} text-red-600 hover:bg-red-600 hover:text-white border-red-600`}
        >
          {readOnly ? "Close" : "Cancel"}
        </button>
        {onPrint && (
          <button
            type="button"
            disabled={printing || printDisabled}
            onClick={onPrint}
            className={`${toolbarButton} hover:bg-gray-700 hover:text-white text-gray-700 border-gray-600`}
          >
            <Printer size={14} />
            {printing ? "Preparing..." : "Print"}
          </button>
        )}
        {readOnly ? (
          <button
            type="button"
            onClick={onEdit}
            className={`${toolbarButton} hover:bg-green-600 hover:text-white text-green-700 border-green-600`}
          >
            Edit
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className={`${toolbarButton} hover:bg-blue-600 hover:text-white text-blue-600 border-blue-600`}
          >
            <Check size={14} />
            {isEdit ? "Update" : "Save"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Two-button switch between the full grid and the narrow layout. */
export function LayoutSwitch({ compact, setCompact, tableLabel = "Table", compactLabel = "Cards" }) {
  const option = (value, label, Icon) => (
    <button
      type="button"
      aria-pressed={compact === value}
      onClick={() => setCompact(value)}
      className={`flex items-center gap-1 px-2.5 text-xs touch:px-3 touch:text-[14px] ${
        compact === value ? "bg-sky-700 text-white" : "bg-white text-sky-800 hover:bg-sky-50"
      }`}
    >
      <Icon size={14} />
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="Layout" className="flex h-7 touch:h-11 rounded border border-sky-600 overflow-hidden">
      {option(false, tableLabel, LayoutGrid)}
      {option(true, compactLabel, Rows3)}
    </div>
  );
}

/** A labelled field inside a row card. */
export function CardField({ label, className = "", children }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className="block text-[11px] font-semibold text-gray-600 mb-1 touch:text-[12px]">{label}</span>
      {children}
    </div>
  );
}

/** One row of a grid shown as a card: "#3" and the delete button on top, the fields below. */
export function RowCard({ number, onDelete, readOnly, highlight = "", children }) {
  return (
    <div data-testid="row-card" className={`bg-white border rounded-lg p-3 ${highlight || "border-sky-300"}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[13px] font-bold text-sky-900">Row {number}</span>
        {!readOnly && onDelete && (
          <button
            type="button"
            title="Delete row"
            aria-label={`Delete row ${number}`}
            onClick={onDelete}
            className={`${tIconButton} text-red-700 hover:text-red-900 px-1`}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * Header card that can be collapsed on compact/portrait screens to leave more room for row entry
 * and the on-screen keyboard.
 */
export function CollapsibleHeaderCard({ title, summary = "", collapsible = false, defaultCollapsed = false, children }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const isCollapsed = collapsible && collapsed;
  return (
    <div className="bg-white border border-gray-200 rounded-md p-2 sm:p-3">
      <div className={`flex items-center justify-between gap-2 ${isCollapsed ? "" : "mb-1.5"}`}>
        <div className="flex items-baseline gap-2 min-w-0">
          <h3 className="text-[12px] font-semibold text-gray-700 uppercase tracking-wide shrink-0">{title}</h3>
          {isCollapsed && summary && (
            <span className="text-[12px] text-gray-500 truncate">{summary}</span>
          )}
        </div>
        {collapsible && (
          <button
            type="button"
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded touch:min-h-[36px] touch:px-3 touch:text-[13px] shrink-0"
          >
            {isCollapsed ? (
              <>
                Show
                <ChevronDown size={14} />
              </>
            ) : (
              <>
                Hide
                <ChevronUp size={14} />
              </>
            )}
          </button>
        )}
      </div>
      {!isCollapsed && children}
    </div>
  );
}
