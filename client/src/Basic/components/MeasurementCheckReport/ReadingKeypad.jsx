import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDeviation, parseMeasure } from "./options";

// Fractions of an inch the checkers write, in 1/16 steps.
const FRACTIONS = [
  ["1/16", 1 / 16], ["1/8", 1 / 8], ["3/16", 3 / 16], ["1/4", 1 / 4],
  ["5/16", 5 / 16], ["3/8", 3 / 8], ["7/16", 7 / 16], ["1/2", 1 / 2],
  ["5/8", 5 / 8], ["3/4", 3 / 4], ["7/8", 7 / 8],
];
const WHOLES = [1, 2];

const key =
  "h-11 touch:h-12 rounded-lg border text-[15px] font-semibold select-none active:scale-95 transition-transform disabled:opacity-40";

/**
 * Tap pad for the measurement readings (deviation from spec), docked under the grid on tablets so the
 * on-screen keyboard never opens. A fraction finishes the reading and moves to the next piece; a whole
 * inch waits for a fraction (1 then 1/4 = +1 1/4). + / − sets the sign (and flips a reading already there).
 *
 * value: the cell's current text. setValue(text). onNext / onPrev move to the next / previous reading box.
 * label, spec, tolerance, measured, out: shown above the keys.
 */
export default function ReadingKeypad({ value, setValue, onNext, onPrev, onClose, label, spec, tolerance, measured, out }) {
  const [sign, setSign] = useState(() => (parseMeasure(value, { okMark: true }) < 0 ? -1 : 1));
  const [whole, setWhole] = useState(0);

  const current = parseMeasure(value, { okMark: true });
  const write = (n) => setValue(formatDeviation(n));

  const pickSign = (next) => {
    setSign(next);
    if (current !== null && !Number.isNaN(current) && current !== 0) write(next * Math.abs(current));
  };
  const pickWhole = (n) => {
    setWhole(n);
    write(sign * n);
  };
  const pickFraction = (f) => {
    write(sign * (whole + f));
    onNext();
  };
  const onSpec = () => {
    setValue("✓");
    onNext();
  };
  const clear = () => {
    setValue("");
    setWhole(0);
    setSign(1);
  };

  const signKey = (s, text, aria) => (
    <button
      type="button"
      aria-label={aria}
      aria-pressed={sign === s}
      onClick={() => pickSign(s)}
      className={`${key} ${sign === s ? "bg-sky-700 border-sky-700 text-white" : "bg-white border-gray-300 text-gray-800"}`}
    >
      {text}
    </button>
  );

  return (
    <div
      role="group"
      aria-label="Reading keypad"
      className="shrink-0 bg-gray-100 border-t-2 border-sky-400 px-2 pt-2 pb-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]"
      // keep the focus (and the highlighted box) on the reading while the keys are tapped
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 text-[13px] text-gray-700">
        <span className="font-semibold text-sky-900">{label}</span>
        <span>
          Reading: <b className={out ? "text-red-600" : "text-gray-900"}>{value || "—"}</b>
        </span>
        {spec !== "" && <span>Spec {spec}</span>}
        {measured !== undefined && <span>Measured <b>{measured}</b></span>}
        {tolerance !== "" && <span>Tol ±{tolerance}</span>}
        {out && <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[12px] font-bold">Out of tolerance</span>}
        <button
          type="button"
          onClick={onClose}
          className="ml-auto h-9 px-3 rounded-md border border-gray-400 bg-white text-[13px] font-medium text-gray-700"
        >
          Hide keypad
        </button>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        <button
          type="button"
          onClick={onSpec}
          className={`${key} col-span-2 bg-green-600 border-green-600 text-white`}
        >
          ✓ On spec
        </button>
        {signKey(1, "+", "Plus")}
        {signKey(-1, "−", "Minus")}
        <button type="button" onClick={clear} className={`${key} col-span-2 bg-white border-gray-300 text-gray-700`}>
          Clear
        </button>

        {WHOLES.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={whole === n}
            onClick={() => pickWhole(n)}
            className={`${key} ${whole === n ? "bg-sky-100 border-sky-600 text-sky-900" : "bg-white border-gray-300 text-gray-800"}`}
          >
            {n}
          </button>
        ))}
        {FRACTIONS.map(([text, f]) => (
          <button
            key={text}
            type="button"
            onClick={() => pickFraction(f)}
            className={`${key} bg-white border-gray-300 text-gray-900`}
          >
            {text}
          </button>
        ))}
        <button type="button" onClick={onPrev} className={`${key} col-span-2 bg-white border-gray-300 text-gray-700 flex items-center justify-center`}>
          <ChevronLeft size={18} />
          Prev
        </button>
        <button type="button" onClick={onNext} className={`${key} col-span-3 bg-sky-700 border-sky-700 text-white flex items-center justify-center`}>
          Next
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
