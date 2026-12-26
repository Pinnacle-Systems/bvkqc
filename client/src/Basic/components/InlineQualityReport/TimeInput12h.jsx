import React from "react";
import CellSelect from "./CellSelect";

const pad = (n) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, show: pad(i + 1) }));
const MINUTES = Array.from({ length: 60 }, (_, i) => ({ value: pad(i), show: pad(i) }));
const PERIODS = ["AM", "PM"].map((p) => ({ value: p, show: p }));

// "14:30" -> { hour: 2, minute: "30", period: "PM" }; null when empty or not a time
const parse = (value) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ""));
  if (!match || Number(match[1]) > 23) return null;
  const hours = Number(match[1]);
  return { hour: hours % 12 || 12, minute: match[2], period: hours < 12 ? "AM" : "PM" };
};
const toValue = ({ hour, minute, period }) => `${pad((hour % 12) + (period === "PM" ? 12 : 0))}:${minute}`;

export const formatTime12h = (value) => {
  const time = parse(value);
  return time ? `${pad(time.hour)}:${time.minute} ${time.period}` : "";
};

/**
 * Hour / minute / AM-PM picker. The browser's own time box follows the computer's clock setting, so it can
 * show railway time; this one never does. `value` and onChange(value) stay "HH:mm" on the 24 hour clock.
 */
export default function TimeInput12h({ label, value, onChange, readOnly = false, className = "" }) {
  if (readOnly) return <input aria-label={label} value={formatTime12h(value)} readOnly className={className} />;

  const time = parse(value);
  const pickHour = (picked) => {
    if (!picked) return onChange("");
    const hour = Number(picked);
    // A new time starts inside the working day: 8 to 11 is AM, 12 to 7 is PM.
    const period = time?.period ?? (hour >= 8 && hour <= 11 ? "AM" : "PM");
    return onChange(toValue({ hour, minute: time?.minute ?? "00", period }));
  };

  return (
    <div className="flex items-center gap-0.5">
      <CellSelect label={`${label} hour`} placeholder="--" value={time?.hour ?? ""} options={HOURS} onChange={pickHour} />
      <CellSelect
        label={`${label} minute`}
        placeholder="--"
        value={time?.minute ?? ""}
        options={MINUTES}
        disabled={!time}
        clearable={false}
        onChange={(minute) => onChange(toValue({ ...time, minute }))}
      />
      <CellSelect
        label={`${label} AM/PM`}
        placeholder="--"
        value={time?.period ?? ""}
        options={PERIODS}
        disabled={!time}
        clearable={false}
        onChange={(period) => onChange(toValue({ ...time, period }))}
      />
    </div>
  );
}
