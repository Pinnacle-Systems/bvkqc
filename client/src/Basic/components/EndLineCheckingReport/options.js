// Shared by the 100% End Line Checking Report list, form and PDF.

export const REPORT_TITLE = "100% End Line Checking Report";

export const DEFAULT_HOURS = 8;
export const MAX_HOURS = 12;

// The defect columns of the paper sheet, in its order: group heading, optional sub heading, columns.
// The keys are what the server stores; keep in step with END_LINE_DEFECTS in endLineCheckingReport.service.js.
export const DEFECT_GROUPS = [
  {
    group: "CUTTING - FABRIC",
    subs: [{ items: [
      ["FABRIC_PRINT_EMB", "PRINT/EMB"], ["FABRIC_SHADE", "SHADE"], ["FABRIC_FUSING", "FUSING"],
      ["FABRIC_LINE", "LINE"], ["FABRIC_HOLES", "HOLES"], ["FABRIC_STAIN", "STAIN"],
    ] }],
  },
  {
    group: "FLATLOCK",
    subs: [
      { name: "OIL STAIN", items: [["FL_OIL_SLEEVE_HEM", "SLEEVE HEM"], ["FL_OIL_BTM_HEM", "BTM HEM"], ["FL_OIL_V_TOP", "V TOP"]] },
      { name: "REWORK", items: [["FL_RW_ARMHOLE_ATTACH", "ARMHOLE ATTACH"], ["FL_RW_SLEEVE", "SLEEVE"], ["FL_RW_BOTTOM_HEM", "BOTTOM HEM"]] },
    ],
  },
  {
    group: "OVERLOCK",
    subs: [
      { name: "OIL STAIN", items: [["OL_OIL_SHOULDER", "SHOULDER"], ["OL_OIL_SLEEVE", "SLEEVE"], ["OL_OIL_SIDE", "SIDE"]] },
      { name: "REWORK", items: [["OL_RW_NECK_RIB", "NECK RIB"], ["OL_RW_SLEEVE", "SLEEVE"], ["OL_RW_SIDE", "SIDE"]] },
    ],
  },
  {
    group: "SINGLE NEEDLE",
    subs: [
      { name: "OIL STAIN", items: [["SN_OIL_COLLAR", "COLLAR"], ["SN_OIL_NECK_TAPE", "NECK TAPE"], ["SN_OIL_PLACKET", "PLACKET"], ["SN_OIL_SLIT", "SLIT"]] },
      { name: "REWORK", items: [["SN_RW_TABLE_LABEL", "TABLE LABEL"], ["SN_RW_ZIPPER", "ZIPPER"], ["SN_RW_LABEL", "LABEL"]] },
      { name: "SEWING", items: [["SN_SEW_PEEK", "PEEK"], ["SN_SEW_OIL", "SEWING OIL"]] },
    ],
  },
  { group: "M'MENT", subs: [{ items: [["MM_SIZE_JUMP", "SIZE JUMP"]] }] },
  { group: "LABEL", subs: [{ items: [["LABEL_HANDLING_STAIN", "HANDLING STAIN"]] }] },
  { group: "CHECKING", subs: [{ items: [["CHK_TRIMMER_CUT", "TRIMMER CUT"], ["CHK_MACHINE_CUT", "MACHINE CUT"]] }] },
];

// Flat list of the columns: { key, label, group, sub, name } (name = full label for messages / tooltips).
export const DEFECTS = DEFECT_GROUPS.flatMap(({ group, subs }) =>
  subs.flatMap(({ name: sub, items }) =>
    items.map(([key, label]) => ({
      key,
      label,
      group,
      sub: sub || "",
      name: [group, sub, label].filter(Boolean).join(" - "),
    }))
  )
);
export const defectName = (key) => DEFECTS.find((d) => d.key === key)?.name ?? key;
// Groups with sub headings take three heading rows; the others span the sub heading row.
export const hasSubs = (group) => group.subs.some((s) => s.name);

export const CODE_MAX = 20;

/**
 * The defect codes written next to a count (e.g. "3 ST"), from Defect Master: [[code, name]] of the
 * active defects that have a code, in the master's order, each code once (upper-cased).
 * Defects of the groups in excludeGroups (e.g. Inline Quality's "CAP" corrective actions) are left out.
 */
export const defectCodesOf = (defects = [], excludeGroups = []) => {
  const skip = new Set(excludeGroups.map((g) => String(g).trim().toUpperCase()));
  const seen = new Set();
  const codes = [];
  defects.forEach((d) => {
    const code = String(d?.code ?? "").trim().toUpperCase().slice(0, CODE_MAX);
    if (!code || d.active === false || seen.has(code)) return;
    if (skip.has(String(d.DefectGroup?.name ?? "").trim().toUpperCase())) return;
    seen.add(code);
    codes.push([code, String(d.name ?? "").trim()]);
  });
  return codes;
};

// 1 -> "1st Hr", 2 -> "2nd Hr", 3 -> "3rd Hr", 11 -> "11th Hr"
export const hourLabel = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th";
  return `${n}${suffix} Hr`;
};

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");

const count = (value) => (value === "" || value === null || value === undefined ? 0 : Number(value) || 0);
const filled = (value) => value !== "" && value !== null && value !== undefined;

// Defect pcs = output - good; % of the output. null when the output is not entered.
export const defectPcsOf = (prodOutput, goodPcs) =>
  filled(prodOutput) && filled(goodPcs) ? count(prodOutput) - count(goodPcs) : null;
export const defectPercentOf = (defectPcs, prodOutput) =>
  defectPcs === null || !count(prodOutput) ? null : Math.round((defectPcs / count(prodOutput)) * 10000) / 100;
export const showPercent = (value) => (value === null || value === undefined ? "" : `${value.toFixed(2)}%`);

/**
 * Totals of the sheet's TOTAL row. hours: [{ prodOutput, goodPcs, defects: { [key]: { qty } } }]
 * -> { defects: { [key]: sum }, prodOutput, goodPcs, defectPcs, defectPercent }
 */
export const totalsOf = (hours) => {
  const defects = Object.fromEntries(DEFECTS.map(({ key }) => [key, 0]));
  let prodOutput = 0;
  let goodPcs = 0;
  let any = false;
  hours.forEach((hour) => {
    DEFECTS.forEach(({ key }) => {
      defects[key] += count(hour.defects?.[key]?.qty);
    });
    if (filled(hour.prodOutput) && filled(hour.goodPcs)) {
      prodOutput += count(hour.prodOutput);
      goodPcs += count(hour.goodPcs);
      any = true;
    }
  });
  const defectPcs = any ? prodOutput - goodPcs : null;
  return { defects, prodOutput: any ? prodOutput : null, goodPcs: any ? goodPcs : null, defectPcs, defectPercent: defectPercentOf(defectPcs, prodOutput) };
};

// The three defect columns with the highest totals (ties keep the sheet's order), as names.
export const topDefectsOf = (totals) =>
  DEFECTS.map((d, order) => ({ ...d, order, qty: totals.defects[d.key] || 0 }))
    .filter((d) => d.qty > 0)
    .sort((a, b) => b.qty - a.qty || a.order - b.order)
    .slice(0, 3)
    .map((d) => d.name);

// Saved API hour ({ defects: [{ defect, qty, code }] }) -> the form / PDF shape ({ defects: { key: { qty, code } } }).
export const defectMapOf = (list = []) =>
  Object.fromEntries(list.map((d) => [d.defect, { qty: d.qty === null || d.qty === undefined ? "" : String(d.qty), code: d.code || "" }]));
