// Shared by the Measurement Check Report list, form and PDF.

export const REPORT_TITLE = "Measurement Check Report";

export const MAX_SIZES = 8;
export const MAX_PIECES = 5;
export const MAX_POINTS = 40;
export const DEFAULT_PIECES = 2; // the sheet has two sample columns under each size

// The size columns printed on the sheet; a new report starts with them (unused ones are not saved).
export const DEFAULT_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
export const SIZE_SUGGESTIONS = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];
export const STAGE_SUGGESTIONS = ["BEFORE IRONING", "AFTER IRONING", "BEFORE WASH", "AFTER WASH", "FINAL"];

// The measurement points written on the sheet with their tolerances (inches); a new report starts with them.
export const DEFAULT_POINTS = [
  ["NECK WIDTH", 0.25],
  ["FRONT NECK DROP", 0.125],
  ["SHOULDER WIDTH", 0.375],
  ["ARMHOLE CURVE", 0.25],
  ["SLEEVE LENGTH", 0.5],
  ["SLEEVE OPEN", 0.25],
  ["CHEST", 0.5],
  ["BOTTOM OPEN", 0.5],
  ["BODY LENGTH HPS", 0.375],
];

const OK_MARKS = /^(✓|✔|√|v|ok)$/i;
// "+1/4", "-1/2", "1 1/4", "+ 3/8", "0.25", "-.5", "20", "9 3/4"
const MEASURE = /^([+-])?\s*(?:(\d*\.\d+|\d+)(?:\s+(\d+)\s*\/\s*(\d+))?|(\d+)\s*\/\s*(\d+))$/;

/**
 * A measurement as typed on the sheet -> number. "" -> null; not readable -> NaN.
 * With okMark, a tick ("✓", "v", "ok") means 0 (on spec), as the checkers write it.
 */
export const parseMeasure = (value, { okMark = false } = {}) => {
  const t = String(value ?? "").trim();
  if (t === "") return null;
  if (okMark && OK_MARKS.test(t)) return 0;
  const m = MEASURE.exec(t);
  if (!m) return NaN;
  const [, sign, whole, fracNum, fracDen, onlyNum, onlyDen] = m;
  let n;
  if (onlyNum !== undefined) {
    if (Number(onlyDen) === 0) return NaN;
    n = Number(onlyNum) / Number(onlyDen);
  } else {
    n = Number(whole);
    if (fracNum !== undefined) {
      if (Number(fracDen) === 0) return NaN;
      n += Number(fracNum) / Number(fracDen);
    }
  }
  return sign === "-" ? -n : n;
};

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// 0.25 -> "1/4", 1.25 -> "1 1/4" (to the 1/16 inch); other values stay decimals.
const asFraction = (abs) => {
  const whole = Math.floor(abs + 1e-9);
  const sixteenths = (abs - whole) * 16;
  const rounded = Math.round(sixteenths);
  if (Math.abs(sixteenths - rounded) > 1e-6) return String(Math.round(abs * 10000) / 10000);
  if (rounded === 0) return String(whole);
  if (rounded === 16) return String(whole + 1);
  const d = gcd(rounded, 16);
  const frac = `${rounded / d}/${16 / d}`;
  return whole ? `${whole} ${frac}` : frac;
};

// A deviation as the checkers write it: 0 -> "✓", 0.25 -> "+1/4", -0.5 -> "-1/2". null -> "".
export const formatDeviation = (n) => {
  if (n === null || n === undefined || n === "" || Number.isNaN(Number(n))) return "";
  const v = Number(n);
  if (Math.abs(v) < 1e-9) return "✓";
  return `${v > 0 ? "+" : "-"}${asFraction(Math.abs(v))}`;
};

// Spec and tolerance as on the sheet: decimals (9.75, 0.375). null -> "".
export const formatNumber = (n) =>
  n === null || n === undefined || n === "" || Number.isNaN(Number(n)) ? "" : String(Math.round(Number(n) * 10000) / 10000);

// Out of tolerance: the deviation is beyond + / - the tolerance (circled on the paper sheet).
export const isOutOfTolerance = (deviation, tolerance) =>
  deviation !== null && deviation !== undefined && !Number.isNaN(deviation) &&
  tolerance !== null && tolerance !== undefined && !Number.isNaN(tolerance) &&
  Math.abs(deviation) > tolerance + 1e-9;

// "2026-12-15" -> "15-12-2026" (the date format used across the app)
export const formatDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
