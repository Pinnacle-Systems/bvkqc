import React, { useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../../../UiComponents/Modal";
import { SearchableDropdown } from "../../../Inputs";
import DefectMaster from "../DefectMaster";

let reasonKey = 0;
const newReason = (reason = {}) => {
  reasonKey += 1;
  return { key: reasonKey, defectId: reason.defectId ?? "", count: reason.count === undefined ? "" : String(reason.count) };
};

/**
 * Defect Reasons popup for one hourly cell (row + time slot) of the Inline Quality 7 Point Report.
 * The defect reasons' values must add up to the cell's quantity (`requiredTotal`) before Save is accepted.
 *
 *   reasons         saved reasons of this cell: [{ defectId, count }]
 *   defectOptions   [{ value, show }] the INLINE QUALITY defects (plus any already saved on this cell)
 *   defectGroupId   Defect Group a defect added from the dropdown starts in (INLINE QUALITY)
 *   onSave(list)    called with the validated [{ defectId, count }]
 *   onClose()       Cancel / the header X (closes without saving)
 */
export default function DefectReasonsModal({ title = "Defect Reasons", subtitle, requiredTotal, reasons, defectOptions, defectGroupId = "", readOnly = false, onSave, onClose }) {
  const [items, setItems] = useState(() => (reasons?.length ? reasons.map(newReason) : [newReason()]));
  // Key of the row whose "+ Add New Defect" form is open (null = closed); the new defect is picked on that row.
  const [addDefectFor, setAddDefectFor] = useState(null);

  const total = useMemo(() => items.reduce((sum, item) => sum + (Number(item.count) || 0), 0), [items]);
  const matches = total === requiredTotal;

  const setCount = (key, value) => {
    if (!/^\d*$/.test(value)) return;
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, count: value } : item)));
  };
  const setDefect = (key, defectId) =>
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, defectId } : item)));
  const addRow = () => setItems((prev) => [...prev, newReason()]);
  // Deleting the last row leaves one empty row, so the table is never empty.
  const deleteRow = (key) =>
    setItems((prev) => (prev.length <= 1 ? [newReason()] : prev.filter((item) => item.key !== key)));

  const save = () => {
    if (items.some((item) => !item.defectId)) {
      toast.error("Select a defect reason in every row");
      return;
    }
    if (items.some((item) => !(Number(item.count) >= 1))) {
      toast.error("Enter a value of 1 or more in every row");
      return;
    }
    const allowed = new Set(defectOptions.map((option) => String(option.value)));
    if (items.some((item) => !allowed.has(String(item.defectId)))) {
      toast.error("Select an INLINE QUALITY defect in every row");
      return;
    }
    const ids = items.map((item) => String(item.defectId));
    if (new Set(ids).size !== ids.length) {
      toast.error("A defect reason is selected more than once");
      return;
    }
    if (total < requiredTotal) {
      toast.error(`Total (${total}) is less than the required total (${requiredTotal})`);
      return;
    }
    if (total > requiredTotal) {
      toast.error(`Total (${total}) is more than the required total (${requiredTotal})`);
      return;
    }
    onSave(items.map((item) => ({ defectId: item.defectId, count: Number(item.count) })));
  };

  return (
    <>
    {/* No onClose here: the shared Modal would draw its own corner X; the header has the X instead. */}
    <Modal isOpen widthClass="w-[92%] max-w-[600px] h-auto !p-0 overflow-hidden">
      <div className="bg-white rounded-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between bg-sky-700 text-white px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {subtitle && <p className="text-[11px] opacity-90 mt-0.5">{subtitle}</p>}
          </div>
          {/* Same as Cancel: closes without saving. */}
          <button type="button" aria-label="Close" title="Close" onClick={onClose} className="p-0.5 rounded hover:bg-sky-600">
            <X size={18} />
          </button>
        </div>

        {/* Required total + Add Row */}
        <div className="flex items-center justify-between px-4 pt-3">
          <p className="text-xs text-gray-700">
            Required Total: <span className="font-bold text-sky-800">{requiredTotal}</span>
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={addRow}
              className="flex items-center gap-1 px-3 py-1 text-xs rounded bg-sky-700 text-white hover:bg-sky-800"
            >
              <Plus size={13} />
              Add Row
            </button>
          )}
        </div>

        {/* Table */}
        <div className="px-4 py-3 max-h-[50vh] overflow-auto">
          <table className="w-full text-xs border border-sky-200">
            <thead>
              <tr className="bg-sky-700 text-white">
                <th className="px-2 py-1.5 text-left font-semibold w-12">S.No</th>
                <th className="px-2 py-1.5 text-left font-semibold">Defect Reason</th>
                <th className="px-2 py-1.5 text-right font-semibold w-28">Value</th>
                <th className="px-2 py-1.5 text-center font-semibold w-16">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.key} className="border-t border-sky-100">
                  <td className="px-2 py-1 text-gray-600">{index + 1}</td>
                  <td className="px-2 py-1 [&>div>div]:mb-0">
                    <div>
                      <SearchableDropdown
                        width=""
                        placeholder="Select defect reason"
                        addNewLabel="+ Add New Defect"
                        onAddNew={() => setAddDefectFor(item.key)}
                        options={defectOptions}
                        value={item.defectId}
                        setValue={(value) => setDefect(item.key, value)}
                        readOnly={readOnly}
                        className="!py-1 !text-xs !rounded !shadow-none !px-2"
                      />
                    </div>
                  </td>
                  <td className="px-2 py-1">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      aria-label={`Value row ${index + 1}`}
                      value={item.count}
                      readOnly={readOnly}
                      onKeyDown={(e) => ["e", "E", "+", "-", ".", ","].includes(e.key) && e.preventDefault()}
                      onChange={(e) => setCount(item.key, e.target.value)}
                      className="w-full h-7 px-2 text-right text-xs border border-gray-300 rounded focus:outline-none focus:border-blue-500 read-only:bg-gray-50"
                    />
                  </td>
                  <td className="px-2 py-1 text-center">
                    {!readOnly && (
                      <button
                        type="button"
                        title="Delete"
                        aria-label={`Delete row ${index + 1}`}
                        onClick={() => deleteRow(item.key)}
                        className="p-1 text-red-500 hover:bg-red-50 rounded"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-sky-200 bg-sky-50">
                <td colSpan={2} className="px-2 py-1.5 text-right font-semibold text-gray-700">Total</td>
                <td className={`px-2 py-1.5 text-right font-bold ${matches ? "text-green-600" : "text-red-600"}`}>{total}</td>
                <td />
              </tr>
            </tfoot>
          </table>
          {!readOnly && !matches && (
            <p className="mt-2 text-[11px] text-red-600">
              {total < requiredTotal
                ? `The values add up to ${total}; they must add up to ${requiredTotal}.`
                : `The values add up to ${total}, which is more than ${requiredTotal}.`}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-gray-200 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs rounded border border-gray-400 text-gray-700 bg-white hover:bg-gray-100"
          >
            {readOnly ? "Close" : "Cancel"}
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={save}
              className="px-4 py-1.5 text-xs rounded bg-sky-700 text-white hover:bg-sky-800"
            >
              Save
            </button>
          )}
        </div>
      </div>
    </Modal>
    {addDefectFor !== null && (
      // The real Defect Master "Add New Defect" modal, opened on top of this popup.
      <DefectMaster
        startNew
        defaultGroupId={defectGroupId}
        onSaved={(newDefectId) => setDefect(addDefectFor, newDefectId)}
        onClose={() => setAddDefectFor(null)}
      />
    )}
    </>
  );
}
