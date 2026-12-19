// The choices printed on the First Output / Mid Inspection sheet: the stored value and the label shown.
// The server accepts the same values (src/services/firstOutputInspection.service.js).

export const INSPECTION_TYPES = [
  { value: "FIRST_OUTPUT", label: "First Output" },
  { value: "MID", label: "Mid Inspection" },
];

export const PRODUCTION_STATUSES = [
  { value: "CUT", label: "Cut" },
  { value: "PRINT", label: "Print" },
  { value: "EMB", label: "Emb" },
  { value: "STITCH", label: "Stitch" },
  { value: "PACK", label: "Pack" },
];

// Numbered as on the sheet: 1-Fabric ... 6-Pack.
export const FIRST_OF_BULK = [
  { value: "FABRIC", label: "1 - Fabric" },
  { value: "PRINT", label: "2 - Print / HT Print" },
  { value: "EMB", label: "3 - Emb" },
  { value: "STITCH", label: "4 - Stitch" },
  { value: "WASH", label: "5 - Wash" },
  { value: "PACK", label: "6 - Pack" },
];

export const RESULTS = [
  { value: "OK", label: "OK" },
  { value: "NOT_OK", label: "Not OK" },
  { value: "HOLD", label: "Hold" },
];

export const DEVIATION_NOTE =
  "**INCASE OF ANY DEVIATION FROM APPROVED STD...NQA MUST TAKE APPROVAL FROM QA BEFORE BULK START";

export const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? "";

// Defective pieces as a percentage of the pieces checked, to 2 decimals ("" until both are entered).
export const defectPercentOf = (checked, defective) => {
  if (checked === "" || defective === "" || checked === undefined || defective === undefined) return "";
  const c = Number(checked);
  const d = Number(defective);
  if (!c) return "";
  return Math.round((d / c) * 10000) / 100;
};

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
