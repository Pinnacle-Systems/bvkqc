import React, { useMemo, useState } from "react";
import secureLocalStorage from "react-secure-storage";
import { SearchableDropdown } from "../../../Inputs";
import { useGetColorMasterQuery } from "../../../redux/uniformService/ColorMasterService";
import { useGetStyleMasterQuery } from "../../../redux/uniformService/StyleMasterService";
import { Swatch } from "../CompactMaster/CompactMasterTable";
import ColorMaster from "../ColorMaster";
import StyleMaster from "../StyleMaster";

/**
 * Style and Colour pickers for the QC reports (Inline Quality 7 Point, Critical Check Point,
 * First Output / Mid Inspection). Options come from Style Master / Color Master (active rows only);
 * "+ Add New ..." opens the real master's Add New modal and selects the saved record.
 *
 * The reports still store the plain text (style no / colour name), so value / setValue are strings.
 * A saved value that is not in the master any more (typed before the dropdowns, renamed, made
 * inactive) is kept as an extra option, so opening an old report never blanks the field.
 *
 * name="" with width="" and className (e.g. cellSelect) gives the compact look used inside table cells.
 */

const companyParams = () => ({
  companyId: secureLocalStorage.getItem(sessionStorage.getItem("sessionId") + "userCompanyId"),
  active: true,
});

// Adds the saved value as an option when the master list does not have it.
export function withSavedValue(options, value) {
  const saved = String(value ?? "").trim();
  if (!saved || options.some((o) => String(o.value) === saved)) return options;
  return [...options, { value: saved, show: saved, notInMaster: true }];
}

const NotInMaster = () => (
  <span className="ml-1 text-[10px] italic text-gray-400">(not in master)</span>
);

export function StyleDropdown({ name = "Style", value, setValue, required = false, readOnly = false, width, className }) {
  const [addOpen, setAddOpen] = useState(false);
  const { data } = useGetStyleMasterQuery({ params: companyParams(), searchParams: "" });

  const options = useMemo(
    () =>
      withSavedValue(
        (data?.data || []).map((s) => ({
          value: s.styleNo,
          show: s.styleNo,
          searchText: `${s.styleNo} ${s.description || ""}`,
          description: s.description,
        })),
        value
      ),
    [data, value]
  );

  return (
    <>
      <SearchableDropdown
        name={name}
        placeholder="Select style"
        addNewLabel="+ Add New Style"
        onAddNew={() => setAddOpen(true)}
        options={options}
        value={value}
        setValue={setValue}
        required={required}
        readOnly={readOnly}
        width={width}
        className={className}
        renderOption={(o) => (
          <span className="truncate">
            {o.show}
            {o.description && <span className="ml-1 text-gray-400">- {o.description}</span>}
            {o.notInMaster && <NotInMaster />}
          </span>
        )}
      />
      {addOpen && (
        // Ctrl+S inside the master's form must not also save the report around it.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <StyleMaster
            startNew
            onClose={() => setAddOpen(false)}
            onSaved={(style) => style?.styleNo && setValue(style.styleNo)}
          />
        </div>
      )}
    </>
  );
}

export function ColourDropdown({ name = "Colour", value, setValue, required = false, readOnly = false, width, className }) {
  const [addOpen, setAddOpen] = useState(false);
  const { data } = useGetColorMasterQuery({ params: companyParams(), searchParams: "" });

  const options = useMemo(
    () =>
      withSavedValue(
        (data?.data || []).map((c) => ({
          value: c.name,
          show: c.name,
          searchText: `${c.name} ${c.pantone || ""}`,
          hex: c.hex,
        })),
        value
      ),
    [data, value]
  );

  return (
    <>
      <SearchableDropdown
        name={name}
        placeholder="Select colour"
        addNewLabel="+ Add New Color"
        onAddNew={() => setAddOpen(true)}
        options={options}
        value={value}
        setValue={setValue}
        required={required}
        readOnly={readOnly}
        width={width}
        className={className}
        renderOption={(o) => (
          <span className="flex items-center gap-1.5 min-w-0">
            <Swatch hex={o.hex} size={12} />
            <span className="truncate">{o.show}</span>
            {o.notInMaster && <NotInMaster />}
          </span>
        )}
      />
      {addOpen && (
        // Ctrl+S inside the master's form must not also save the report around it.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <ColorMaster
            startNew
            onClose={() => setAddOpen(false)}
            onSaved={(colour) => colour?.name && setValue(colour.name)}
          />
        </div>
      )}
    </>
  );
}
