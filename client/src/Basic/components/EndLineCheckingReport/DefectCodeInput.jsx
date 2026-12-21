import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const MENU_WIDTH = 190;
const MENU_MAX_HEIGHT = 180;
const GAP = 2;

/**
 * Text box for a defect code with a small list of the known codes under it. Replaces the browser's
 * own <datalist> popup, which Chrome draws as tall as the screen and which CSS cannot size.
 * Any text can still be typed; the list only suggests. The list is drawn in document.body with a
 * fixed position, so the scrolling grid does not clip it.
 */
export default function DefectCodeInput({ value, onChange, codes, readOnly = false, className = "", ...inputProps }) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false); // filter only after typing, so opening shows every code
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);

  const items = useMemo(() => {
    const query = String(value ?? "").trim().toUpperCase();
    if (!typed || !query) return codes;
    const starts = codes.filter(([code]) => code.startsWith(query));
    const rest = codes.filter(([code, name]) => !code.startsWith(query) && name.toUpperCase().includes(query));
    return [...starts, ...rest];
  }, [codes, value, typed]);

  const show = open && !readOnly && items.length > 0;

  const openList = () => {
    if (readOnly) return;
    setTyped(false);
    const current = codes.findIndex(([code]) => code === String(value ?? "").toUpperCase());
    setActive(Math.max(0, current));
    setOpen(true);
  };

  const pick = (code) => {
    onChange(code);
    setOpen(false);
  };

  // Keep the list under (or, near the bottom of the screen, above) the box while the page scrolls.
  useLayoutEffect(() => {
    if (!show) return undefined;
    const place = () => {
      const box = inputRef.current?.getBoundingClientRect();
      if (!box) return;
      const below = window.innerHeight - box.bottom;
      const up = below < MENU_MAX_HEIGHT + GAP && box.top > below;
      const left = Math.max(4, Math.min(box.left, window.innerWidth - MENU_WIDTH - 4));
      setPos(up ? { left, bottom: window.innerHeight - box.top + GAP } : { left, top: box.bottom + GAP });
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
      pick(items[Math.min(active, items.length - 1)][0]);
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
        // Opens on click, typing or ↓, not on focus, so tabbing across the grid does not pop it up.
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
            style={{ ...pos, width: MENU_WIDTH, maxHeight: MENU_MAX_HEIGHT }}
          >
            {items.map(([code, name], i) => (
              <li
                key={code}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: picking must happen before the box loses focus and closes the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(code);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-2 px-2 py-0.5 text-[11px] leading-4 ${
                  i === active ? "bg-blue-500 text-white" : "text-gray-700"
                }`}
              >
                <span className="w-8 shrink-0 font-semibold">{code}</span>
                <span className="truncate">{name}</span>
              </li>
            ))}
          </ul>,
          document.body
        )}
    </>
  );
}
