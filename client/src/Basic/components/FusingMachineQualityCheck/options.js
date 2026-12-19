// Shared by the Fusing Machine Quality Check list, form and PDF.

export const REPORT_TITLE = "Fusing Machine Quality Check";

export const RESULTS = [
  { value: "OK", label: "OK" },
  { value: "NOT_OK", label: "Not OK" },
];
export const resultLabel = (value) => RESULTS.find((r) => r.value === value)?.label ?? "";

// The machine setting groups of the sheet: [group heading, [[field, column label, required]]]
export const READING_GROUPS = [
  ["Temp (°C)", [["tempReq", "Req", true], ["tempAct", "Act", true], ["tempSample", "Sample", false]]],
  ["Pressure (bar)", [["pressureReq", "Req", true], ["pressureAct", "Act", true], ["pressureSample", "Sample", false]]],
  ["Time (sec)", [["timeReq", "Req", true], ["timeAct", "Act", true]]],
];
export const READING_FIELDS = READING_GROUPS.flatMap(([group, fields]) =>
  fields.map(([field, label, required]) => ({ field, label, required, group, name: `${group.split(" ")[0]} ${label}` }))
);
// Act / Sample field -> the Req it is compared with
export const REQ_OF = {
  tempAct: "tempReq", tempSample: "tempReq",
  pressureAct: "pressureReq", pressureSample: "pressureReq",
  timeAct: "timeReq",
};

// A reading that is filled in and not equal to its filled-in Req.
export const differsFromReq = (row, field) => {
  const req = REQ_OF[field];
  if (!req) return false;
  const value = row[field];
  const target = row[req];
  if (value === "" || value === null || value === undefined) return false;
  if (target === "" || target === null || target === undefined) return false;
  return Number(value) !== Number(target);
};

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
// "08:30" -> "8:30" (the sheet writes the hours without a leading zero)
export const shortTime = (value) => (value ? value.replace(/^0/, "") : "");
// 165 -> "165", 4.5 -> "4.5", null -> ""
export const showReading = (value) => (value === null || value === undefined || value === "" ? "" : String(Number(value)));

// Consecutive rows of the same machine and operator form one block (blank rows stand alone).
export const groupRows = (rows) => {
  const groups = [];
  rows.forEach((row, index) => {
    const last = groups[groups.length - 1];
    const same = last && row.machineId && last.machineId === row.machineId && last.operatorId === row.operatorId;
    if (same) last.rows.push({ row, sno: index + 1 });
    else groups.push({ machineId: row.machineId, operatorId: row.operatorId, rows: [{ row, sno: index + 1 }] });
  });
  return groups;
};
