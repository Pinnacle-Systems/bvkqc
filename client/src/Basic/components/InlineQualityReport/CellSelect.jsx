import React from "react";
import { SearchableDropdown } from "../../../Inputs";

/**
 * Fixed-choice grid cell, drawn with the same searchable dropdown as the master data columns.
 * options: [{ value, show }]. A saved value that is not one of them stays visible and selected.
 * clearable: offer "Clear" once something is picked.
 */
export default function CellSelect({
  label, value, options, onChange, readOnly = false, disabled = false, placeholder = "Select", clearable = true,
}) {
  const known = options.some((o) => String(o.value) === String(value));
  const items = [
    ...(clearable && value ? [{ value: "", show: "Clear" }] : []),
    ...(value && !known ? [{ value, show: value }] : []),
    ...options,
  ];
  return (
    <div className="w-full min-w-0 [&>div]:mb-0">
      <SearchableDropdown
        ariaLabel={label}
        width=""
        placeholder={placeholder}
        options={items}
        value={value}
        setValue={onChange}
        readOnly={readOnly}
        disabled={disabled}
        minListWidth={110}
        // same size as cellSelect in InlineQualityReportForm.jsx
        className="!py-0.5 !text-[11px] !rounded !shadow-none !px-1.5 !gap-0.5"
      />
    </div>
  );
}
