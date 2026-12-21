// Shared by the Final Inspection Report list, form and PDF.

export const REPORT_TITLE = "Final Inspection Report";

// The Particulars boxes of the paper sheet, column by column as printed. The keys are what the server
// stores; keep in step with PARTICULAR_KEYS in finalInspectionReport.service.js.
export const PARTICULAR_COLUMNS = [
  [["MAIN_MARK", "Main Mark"], ["CARTON_STICKER", "Carton Sticker"], ["PRINT", "Print"], ["PATCH_LABEL", "Patch Label"]],
  [["SIDE_MARK", "Side Mark"], ["SIZE_COLOUR_CODE", "Size / Colour Code Details"], ["HTL", "HTL"]],
  [["UPC_POLYBAG", "UPC Barcode at Polybag"], ["UPC_HANGTAG", "UPC Barcode at Hangtag"], ["EMBROIDERY", "Embroidery"]],
  [["SOLID_PACK", "Solid Pack: Size / Colour"], ["ASSORTMENT_PACK", "Assortment Pack: Size / Colour"], ["WRAP_LABEL", "Wrap Label"]],
];
export const PARTICULARS = PARTICULAR_COLUMNS.flat().map(([key, label]) => ({ key, label }));

export const AUDIT_ROUNDS = [
  [1, "First"],
  [2, "Second"],
  [3, "Third"],
];
export const roundLabel = (n) => AUDIT_ROUNDS.find(([v]) => v === Number(n))?.[1] ?? "";

export const CATEGORIES = ["MENS", "LADIES", "BOYS", "GIRLS", "KIDS", "INFANTS", "UNISEX"];

export const RESULTS = ["PASS", "FAIL", "HOLD"];
export const RESULT_STYLE = {
  PASS: "bg-green-100 text-green-800 border-green-400",
  FAIL: "bg-red-100 text-red-700 border-red-400",
  HOLD: "bg-amber-100 text-amber-800 border-amber-400",
};

export const DEFAULT_AQL_MAJOR = "1.5";
export const DEFAULT_AQL_MINOR = "4.0";

// ---------- AQL sampling: ISO 2859-1 (ANSI Z1.4), single sampling, normal inspection, general level II ----------

// Lot size (up to) -> sample size code letter.
const LOT_LETTERS = [
  [8, "A"], [15, "B"], [25, "C"], [50, "D"], [90, "E"], [150, "F"], [280, "G"], [500, "H"],
  [1200, "J"], [3200, "K"], [10000, "L"], [35000, "M"], [150000, "N"], [500000, "P"], [Infinity, "Q"],
];
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", "N", "P", "Q", "R"];
const SAMPLE_SIZES = [2, 3, 5, 8, 13, 20, 32, 50, 80, 125, 200, 315, 500, 800, 1250, 2000];

// The AQL levels offered, and for each the code letter whose plan is Ac 0 / Re 1 in Table II-A.
// Down the column the accept numbers then run 0 (arrow up), 1 (arrow down), 1, 2, 3, 5, 7, 10, 14, 21.
export const AQL_LEVELS = ["0.65", "1.0", "1.5", "2.5", "4.0", "6.5"];
const ZERO_AT = { "0.65": "F", "1.0": "E", "1.5": "D", "2.5": "C", "4.0": "B", "6.5": "A" };
// Accept number by how many letters below the Ac 0 plan the lot's letter is (0 = the plan itself).
const AFTER_ZERO = [0, 0, 1, 1, 2, 3, 5, 7, 10, 14, 21];

export const codeLetterOf = (lotSize) => {
  const lot = Number(lotSize);
  if (!lot || lot < 2) return null;
  return LOT_LETTERS.find(([max]) => lot <= max)[1];
};

/**
 * Defects allowed (accept number) for a code letter and AQL level, from Table II-A.
 * An arrow in the table is followed to the first plan below / above it, and its accept number is used
 * with the code letter's own sample size (one sample is drawn for the whole audit).
 */
export const acceptNumberOf = (letter, aql) => {
  const zero = LETTERS.indexOf(ZERO_AT[aql]);
  const at = LETTERS.indexOf(letter);
  if (zero < 0 || at < 0) return null;
  if (at <= zero) return 0; // the plan itself, or an arrow down to it
  return AFTER_ZERO[Math.min(at - zero, AFTER_ZERO.length - 1)];
};

/**
 * The sampling plan of a lot: { letter, sampleSize, allowedCritical, allowedMajor, allowedMinor },
 * or null when the lot size is not entered. Critical defects are never accepted. A lot smaller than
 * the sample size is checked in full.
 */
export const samplingOf = (lotSize, aqlMajor, aqlMinor) => {
  const lot = Number(lotSize);
  if (!lot || lot < 1) return null;
  const letter = codeLetterOf(lot) || "A";
  const sampleSize = Math.min(lot, SAMPLE_SIZES[LETTERS.indexOf(letter)]);
  return {
    letter,
    sampleSize,
    allowedCritical: 0,
    allowedMajor: acceptNumberOf(letter, aqlMajor) ?? 0,
    allowedMinor: acceptNumberOf(letter, aqlMinor) ?? 0,
  };
};

// ---------- defects and result ----------

const count = (value) => (value === "" || value === null || value === undefined ? 0 : Number(value) || 0);

// Totals of the defect rows: { critical, major, minor }.
export const totalsOf = (rows) =>
  rows.reduce(
    (sum, r) => ({ critical: sum.critical + count(r.critical), major: sum.major + count(r.major), minor: sum.minor + count(r.minor) }),
    { critical: 0, major: 0, minor: 0 }
  );

// FAIL when any kind is over its allowance, else PASS. allowed: { critical, major, minor }.
export const suggestedResultOf = (totals, allowed) =>
  totals.critical > count(allowed.critical) || totals.major > count(allowed.major) || totals.minor > count(allowed.minor)
    ? "FAIL"
    : "PASS";

// ---------- cartons ----------

/**
 * Carton numbers as written on the sheet: groups split by "/", numbers by commas or spaces.
 * -> { groups: [[1, 4, 6], [2, 9]], count } or { error }. Keep in step with parseCartonNumbers on the server.
 */
export const parseCartonNumbers = (value, cartonCount) => {
  const raw = String(value ?? "").trim();
  if (raw === "") return { groups: [], count: 0 };
  const groups = [];
  for (const part of raw.split("/")) {
    const tokens = part.split(/[\s,]+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const group = [];
    for (const token of tokens) {
      if (!/^\d{1,5}$/.test(token)) return { error: `"${token}" is not a carton number` };
      const n = Number(token);
      if (n < 1) return { error: "Carton numbers start at 1" };
      if (cartonCount && n > Number(cartonCount)) return { error: `Carton ${n} is more than the ${cartonCount} cartons` };
      if (group.includes(n)) return { error: `Carton ${n} is entered twice` };
      group.push(n);
    }
    groups.push(group);
  }
  return { groups, count: groups.reduce((sum, g) => sum + g.length, 0) };
};

// Cartons usually drawn for an audit: the square root of the cartons in the lot, rounded up.
export const suggestedCartonsOf = (cartonCount) => {
  const n = Number(cartonCount);
  return n > 0 ? Math.ceil(Math.sqrt(n)) : 0;
};

// `pick` different carton numbers out of 1..cartonCount, at random, in order. random() is injectable for tests.
export const pickCartons = (cartonCount, pick, random = Math.random) => {
  const all = Array.from({ length: Number(cartonCount) || 0 }, (_, i) => i + 1);
  for (let i = all.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, Math.min(pick, all.length)).sort((a, b) => a - b);
};

export const SHIPMENT_MODES = [
  ["sea", "SEA", "bySea"],
  ["air", "AIR", "byAir"],
];

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
