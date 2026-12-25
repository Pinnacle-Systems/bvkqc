import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import Modal from "../UiComponents/Modal";

const normalize = (value) => String(value ?? "").toLowerCase().trim();
const LIST_MAX_HEIGHT = 208; // px, matches max-h-52

/**
 * Form dropdown with type-to-search and an optional "+ Add New" entry.
 * Looks like DropdownInput (label above, same input styling) and takes the same options
 * shape: [{ value, show }].
 *
 * The option list is drawn in <body> at a fixed position, so a modal or scrolling form
 * around it cannot clip it.
 *
 * Add new: pass childComponent (e.g. a master form). It opens in a modal with
 * { ...childProps, onSuccess, onClose }; onSuccess(newId) selects the new record.
 */
export default function DropdownInputWithSearchNew({
  name,
  options = [],
  value,
  setValue,
  required = false,
  readOnly = false,
  disabled = false,
  placeholder,
  // Shows an x that empties an optional field.
  clearable = false,
  width = "full",
  // Classes for the outer wrapper (spacing); the default suits a form, "" suits a toolbar.
  containerClassName = "mb-3",
  className = "",
  childComponent = null,
  childProps = {},
  addNewLabel = "+ Add New",
  addNewModalWidth = "w-[92%] max-w-[560px] h-auto",
}) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  // -1 = the "+ Add New" row, -2 = nothing highlighted.
  const [highlighted, setHighlighted] = useState(-2);
  const [position, setPosition] = useState(null);
  const [showAddNew, setShowAddNew] = useState(false);

  const isDisabled = readOnly || disabled;
  const canClear = clearable && !isDisabled && value !== "" && value !== null && value !== undefined;
  const canAddNew = Boolean(childComponent) && !isDisabled;

  const selected = useMemo(
    () => options.find((option) => String(option.value) === String(value)),
    [options, value]
  );

  const filtered = useMemo(() => {
    const query = normalize(search);
    if (!isSearching || !query) return options;
    const words = query.split(/\s+/);
    return options
      .filter((option) => words.every((word) => normalize(option.show).includes(word)))
      .sort((a, b) => normalize(b.show).startsWith(query) - normalize(a.show).startsWith(query));
  }, [options, search, isSearching]);

  // Place the list under the input, or above it when there is no room below.
  const place = () => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < LIST_MAX_HEIGHT + 8 && rect.top > spaceBelow;
    setPosition({
      left: rect.left,
      width: rect.width,
      ...(openUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [isOpen]);

  // Start on the selected option when opening; on the first match while typing.
  useEffect(() => {
    if (!isOpen) return;
    if (isSearching && search.trim()) {
      setHighlighted(filtered.length > 0 ? 0 : canAddNew ? -1 : -2);
      return;
    }
    const index = filtered.findIndex((option) => String(option.value) === String(value));
    setHighlighted(index);
  }, [isOpen, isSearching, search, filtered, value, canAddNew]);

  useEffect(() => {
    if (!isOpen || highlighted < -1 || !listRef.current) return;
    const row = listRef.current.querySelector(`[data-index="${highlighted}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [highlighted, isOpen]);

  const open = () => {
    if (isDisabled) return;
    setIsOpen(true);
    setIsSearching(false);
    setSearch("");
  };

  const close = () => {
    setIsOpen(false);
    setIsSearching(false);
    setSearch("");
    setHighlighted(-2);
  };

  const choose = (nextValue) => {
    setValue(nextValue);
    close();
  };

  const openAddNew = () => {
    close();
    setShowAddNew(true);
  };

  const handleKeyDown = (event) => {
    if (isDisabled) return;
    const minIndex = canAddNew ? -1 : 0;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) return open();
      setHighlighted((i) => Math.min(filtered.length - 1, Math.max(minIndex, i + 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) return open();
      setHighlighted((i) => Math.max(minIndex, i - 1));
    } else if (event.key === "Enter") {
      if (!isOpen) return;
      event.preventDefault();
      if (highlighted === -1 && canAddNew) openAddNew();
      else if (filtered[highlighted]) choose(filtered[highlighted].value);
    } else if (event.key === "Escape") {
      if (isOpen) {
        event.stopPropagation();
        close();
      }
    } else if (event.key === "Tab") {
      close();
    }
  };

  const displayValue = isOpen && isSearching ? search : selected?.show ?? "";
  const AddNew = childComponent;

  return (
    <div className={`${containerClassName} ${width}`}>
      {name && (
        <label className="block text-xs font-medium text-gray-600 mb-1.5">
          {name}
          {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          placeholder={placeholder ?? `Select ${name || "option"}`}
          disabled={isDisabled}
          autoComplete="off"
          onFocus={open}
          onMouseDown={() => {
            if (!isOpen) open();
          }}
          onBlur={close}
          onChange={(event) => {
            setIsOpen(true);
            setIsSearching(true);
            setSearch(event.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full pl-3 ${canClear ? "pr-12" : "pr-7"} py-1.5 text-xs border border-gray-300 rounded-lg
            focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500
            transition-all duration-150 shadow-sm
            ${isDisabled
              ? "bg-gray-100 text-gray-500 cursor-not-allowed"
              : "bg-white hover:border-gray-400 cursor-pointer"}
            ${className}`}
        />
        {canClear && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Clear ${name || "selection"}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose("")}
            className="absolute right-6 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-red-600"
          >
            <X size={13} />
          </button>
        )}
        <ChevronDown
          size={14}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-500"
        />
      </div>

      {isOpen && position &&
        createPortal(
          <div
            ref={listRef}
            // Keep focus in the input so a click on a row is not lost to its blur.
            onMouseDown={(event) => event.preventDefault()}
            style={{ position: "fixed", ...position, maxHeight: LIST_MAX_HEIGHT }}
            className="z-[10000] overflow-auto rounded-md border border-gray-300 bg-white shadow-lg"
          >
            {canAddNew && (
              <button
                type="button"
                data-index={-1}
                onClick={openAddNew}
                onMouseEnter={() => setHighlighted(-1)}
                className={`block w-full border-b border-gray-100 px-3 py-1.5 text-left text-xs font-semibold text-blue-600 ${highlighted === -1 ? "bg-blue-50" : ""
                  }`}
              >
                {addNewLabel}
              </button>
            )}
            {filtered.length > 0 ? (
              filtered.map((option, index) => {
                const isSelected = String(option.value) === String(value);
                return (
                  <button
                    type="button"
                    key={option.value}
                    data-index={index}
                    onClick={() => choose(option.value)}
                    onMouseEnter={() => setHighlighted(index)}
                    className={`block w-full px-3 py-1.5 text-left text-xs ${index === highlighted
                      ? "bg-blue-600 text-white"
                      : isSelected
                        ? "bg-blue-50 font-medium text-blue-700"
                        : "text-gray-700"
                      }`}
                  >
                    {option.show}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-1.5 text-xs text-gray-500">No matches</div>
            )}
          </div>,
          document.body
        )}

      {showAddNew && AddNew &&
        createPortal(
          <Modal isOpen={showAddNew} onClose={() => setShowAddNew(false)} widthClass={addNewModalWidth}>
            <AddNew
              {...childProps}
              onSuccess={(newId) => {
                if (newId) setValue(newId);
                setShowAddNew(false);
              }}
              onClose={() => setShowAddNew(false)}
            />
          </Modal>,
          document.body
        )}
    </div>
  );
}
