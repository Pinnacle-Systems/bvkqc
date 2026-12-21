import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import SuggestInput from "./SuggestInput";

const CODES = [["ST", "Skip Stitch"], ["BS", "Broken Stitch"], ["SV", "Shade Variation"], ["OL", "Oil Stain"]];

function Harness({ initial = "", readOnly = false }) {
  const [value, setValue] = useState(initial);
  return (
    <SuggestInput
      options={CODES}
      aria-label="code"
      value={value}
      readOnly={readOnly}
      onChange={(v) => setValue(v.toUpperCase())}
    />
  );
}

const box = () => screen.getByLabelText("code");
const options = () => screen.queryAllByRole("option").map((o) => o.textContent);

test("opens on click with every code, not on focus, and picks with the mouse", () => {
  render(<Harness />);
  fireEvent.focus(box());
  expect(screen.queryByRole("listbox")).toBeNull();

  fireEvent.click(box());
  expect(options()).toEqual(["STSkip Stitch", "BSBroken Stitch", "SVShade Variation", "OLOil Stain"]);

  fireEvent.mouseDown(screen.getByText("Shade Variation"));
  expect(box().value).toBe("SV");
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("typing filters by code first, then by name; free text is kept", () => {
  render(<Harness />);
  fireEvent.change(box(), { target: { value: "s" } });
  // codes starting with S, then names containing S
  expect(options()).toEqual(["STSkip Stitch", "SVShade Variation", "BSBroken Stitch", "OLOil Stain"]);

  fireEvent.change(box(), { target: { value: "oil" } });
  expect(options()).toEqual(["OLOil Stain"]);

  fireEvent.change(box(), { target: { value: "XYZ" } });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(box().value).toBe("XYZ");
});

test("arrow keys, Enter and Escape", () => {
  render(<Harness initial="BS" />);
  fireEvent.keyDown(box(), { key: "ArrowDown" }); // opens on the current code
  expect(screen.getByRole("option", { selected: true }).textContent).toBe("BSBroken Stitch");

  fireEvent.keyDown(box(), { key: "ArrowDown" });
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(box().value).toBe("SV");
  expect(screen.queryByRole("listbox")).toBeNull();

  fireEvent.keyDown(box(), { key: "ArrowUp" });
  expect(screen.getByRole("listbox")).toBeTruthy();
  fireEvent.keyDown(box(), { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("closes on blur and never opens when read only", () => {
  const { unmount } = render(<Harness />);
  fireEvent.click(box());
  fireEvent.blur(box());
  expect(screen.queryByRole("listbox")).toBeNull();
  unmount();

  render(<Harness initial="ST" readOnly />);
  fireEvent.click(box());
  fireEvent.keyDown(box(), { key: "ArrowDown" });
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("plain values: one line each, filtered as typed", () => {
  function Plain() {
    const [value, setValue] = useState("");
    return <SuggestInput options={["MENS", "LADIES", "BOYS"]} aria-label="category" value={value} onChange={setValue} />;
  }
  render(<Plain />);
  const input = screen.getByLabelText("category");
  fireEvent.click(input);
  expect(options()).toEqual(["MENS", "LADIES", "BOYS"]);
  fireEvent.change(input, { target: { value: "S" } });
  expect(options()).toEqual(["MENS", "LADIES", "BOYS"].filter((c) => c.includes("S")));
  fireEvent.change(input, { target: { value: "L" } });
  expect(options()).toEqual(["LADIES"]);
  fireEvent.mouseDown(screen.getByText("LADIES"));
  expect(input.value).toBe("LADIES");
});
