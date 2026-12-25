// Status codes are stored as-is; keep in step with STATUSES in machineOilLeakage.service.js.
// mark/cell: what a day cell shows, like the marks on the paper Oil Maintenance Report.
export const STATUS_OPTIONS = [
  { value: "NO_LEAK", label: "No Leak", mark: "✓", cell: "text-green-700 font-bold text-[14px]", chip: "bg-green-50 border-green-300 text-green-800", brush: "bg-green-600 border-green-600 text-white" },
  { value: "LEAK", label: "Leak", mark: "L", cell: "bg-red-500 text-white font-bold", chip: "bg-red-50 border-red-300 text-red-800", brush: "bg-red-600 border-red-600 text-white" },
  { value: "UNDER_REPAIR", label: "Under Repair", mark: "R", cell: "bg-amber-400 text-white font-bold", chip: "bg-amber-50 border-amber-300 text-amber-800", brush: "bg-amber-500 border-amber-500 text-white" },
  { value: "NOT_RUNNING", label: "Not Running", mark: "NR", cell: "bg-gray-300 text-gray-700 text-[10px] font-semibold", chip: "bg-gray-50 border-gray-300 text-gray-700", brush: "bg-gray-500 border-gray-500 text-white" },
];
export const STATUS_BY_VALUE = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.value, s]));
