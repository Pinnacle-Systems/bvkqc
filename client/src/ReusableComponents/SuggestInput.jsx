import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const MIN_MENU_WIDTH = 190;
const MENU_MAX_HEIGHT = 180;
const GAP = 2;

// "MENS" -> { value: "MENS", label: "" };  ["ST", "Skip Stitch"] -> { value: "ST", label: "Skip Stitch" }
const toItem = (option) =>
  Array.isArray(option)
    ? { value: String(option[0] ?? ""), label: String(option[1] ?? "") }
    : { value: String(option ?? ""), label: "" };

/**
 * Text box with a small list of suggestions under it. Use it in place of <input list> + <datalist>:
 * Chrome draws that popup as tall as the screen, and CSS cannot size it.
 *
 * options: plain values (["MENS", "LADIES"]) or [value, label] pairs ([["ST", "Skip Stitch"]]).
 * Any text can still be typed; the list only suggests. onChange gets the new text.
 * The list opens on click, typing or the down arrow (not on focus, so tabbing past does not pop it
 * up), and is drawn in document.body with a fixed position, so a scrolling table does not clip it.
 */
export default function SuggestInput({ value, onChange, options = [], readOnly = false, className = "", ...inputProps }) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false); // filter only after typing, so opening shows everything
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);

  const all = useMemo(() => options.map(toItem).filter((item) => item.value), [options]);

  // Values starting with the typed text first, then values or labels containing it.
  const items = useMemo(() => {
    const query = String(value ?? "").trim().toUpperCase();
    if (!typed || !query) return all;
    const starts = all.filter((item) => item.value.toUpperCase().startsWith(query));
    const rest = all.filter(
      (item) =>
        !item.value.toUpperCase().startsWith(query) &&
        (item.value.toUpperCase().includes(query) || item.label.toUpperCase().includes(query))
    );
    return [...starts, ...rest];
  }, [all, value, typed]);

  const show = open && !readOnly && items.length > 0;

  const openList = () => {
    if (readOnly) return;
    setTyped(false);
    const current = all.findIndex((item) => item.value.toUpperCase() === String(value ?? "").trim().toUpperCase());
    setActive(Math.max(0, current));
    setOpen(true);
  };

  const pick = (picked) => {
    onChange(picked);
    setOpen(false);
  };

  // Keep the list under (or, near the bottom of the screen, above) the box while the page scrolls.
  useLayoutEffect(() => {
    if (!show) return undefined;
    const place = () => {
      const box = inputRef.current?.getBoundingClientRect();
      if (!box) return;
      const width = Math.max(MIN_MENU_WIDTH, box.width);
      const below = window.innerHeight - box.bottom;
      const up = below < MENU_MAX_HEIGHT + GAP && box.top > below;
      const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
      setPos(up ? { left, width, bottom: window.innerHeight - box.top + GAP } : { left, width, top: box.bottom + GAP });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [show]);

  useEffect(() => {
    if (!show) return;
    listRef.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [show, active]);

  const onKeyDown = (e) => {
    if (readOnly) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!show) {
        openList();
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + items.length) % items.length);
    } else if (e.key === "Enter" && show) {
      e.preventDefault();
      pick(items[Math.min(active, items.length - 1)].value);
    } else if (e.key === "Escape" && show) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <>
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        value={value}
        readOnly={readOnly}
        onClick={() => (open ? setOpen(false) : openList())}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setActive(0);
          setOpen(true);
        }}
        className={className}
      />
      {show &&
        pos &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            className="fixed z-[1000] overflow-y-auto rounded border border-gray-300 bg-white py-0.5 shadow-lg"
            style={{ ...pos, maxHeight: MENU_MAX_HEIGHT }}
          >
            {items.map((item, i) => (
              <li
                key={item.value}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: picking must happen before the box loses focus and closes the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(item.value);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-2 px-2 py-0.5 text-[11px] leading-4 ${
                  i === active ? "bg-blue-500 text-white" : "text-gray-700"
                }`}
              >
                {item.label ? (
                  <>
                    <span className="min-w-[2rem] shrink-0 font-semibold">{item.value}</span>
                    <span className="truncate">{item.label}</span>
                  </>
                ) : (
                  <span className="truncate">{item.value}</span>
                )}
              </li>
            ))}
          </ul>,
          document.body
        )}
    </>
  );
}
