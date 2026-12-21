import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SearchableDropdown } from "../../../Inputs";
import { LayoutSwitch, useCompactLayout } from "./index";

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: { getItem: () => "1", setItem: () => {}, removeItem: () => {} },
}));

const mockScreen = ({ touch, narrow }) => {
  window.matchMedia = jest.fn((query) => ({
    matches: (query.includes("pointer: coarse") && touch) || (query.includes("max-width") && narrow),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

afterEach(() => {
  delete window.matchMedia;
  window.localStorage.clear();
});

function LayoutProbe() {
  const { compact, setCompact, canSwitch } = useCompactLayout();
  return (
    <div>
      <span data-testid="layout">{compact ? "cards" : "table"}</span>
      {canSwitch && <LayoutSwitch compact={compact} setCompact={setCompact} />}
    </div>
  );
}

test("Layout follows the screen width until the user picks one; the pick is kept on the device", () => {
  mockScreen({ touch: true, narrow: true });
  const { unmount } = render(<LayoutProbe />);
  expect(screen.getByTestId("layout").textContent).toBe("cards");
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  expect(screen.getByTestId("layout").textContent).toBe("table");
  unmount();

  render(<LayoutProbe />);
  expect(screen.getByTestId("layout").textContent).toBe("table");
});

test("Desktop (mouse, wide window): the table, and no layout switch", () => {
  mockScreen({ touch: false, narrow: false });
  render(<LayoutProbe />);
  expect(screen.getByTestId("layout").textContent).toBe("table");
  expect(screen.queryByRole("button", { name: "Cards" })).toBeNull();
});

function Dropdown() {
  const [value, setValue] = useState("");
  return (
    <SearchableDropdown
      name="Machine"
      options={[{ value: 1, show: "MN1 - MACHINE 1" }, { value: 2, show: "MN2 - MACHINE 2" }]}
      value={value}
      setValue={setValue}
    />
  );
}

const openDropdown = async () => {
  jest.useFakeTimers();
  fireEvent.click(screen.getByRole("button", { name: /Select Machine/ }));
  act(() => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  return screen.getByPlaceholderText("Search...");
};

test("Dropdown on a touch screen: opening it does not focus the search box (no keyboard), the list is at least 260px wide", async () => {
  mockScreen({ touch: true, narrow: true });
  render(<Dropdown />);
  const search = await openDropdown();
  expect(document.activeElement).not.toBe(search);
  expect(search.closest("[style]").style.width).toBe("260px");
  fireEvent.click(screen.getByText("MN2 - MACHINE 2"));
  expect(screen.getByRole("button", { name: /MN2 - MACHINE 2/ })).toBeTruthy();
});

test("Dropdown with a mouse: opening it focuses the search box, as before", async () => {
  mockScreen({ touch: false, narrow: false });
  render(<Dropdown />);
  const search = await openDropdown();
  expect(document.activeElement).toBe(search);
});
