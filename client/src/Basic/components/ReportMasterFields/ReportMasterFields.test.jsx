import React, { useState } from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import { ColourDropdown, StyleDropdown, withSavedValue } from "./index";

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (String(key).endsWith("userCompanyId")) return "1";
      return null;
    },
    setItem: () => {},
    removeItem: () => {},
  },
}));

let styles;
let colors;
let posted;
let queries;

const json = (body) =>
  Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    clone() { return this; },
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  });

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  styles = [{ id: 1, styleNo: "66655", description: "MENS POLO", active: true }];
  colors = [
    { id: 1, name: "BLACK", hex: "#000000", active: true },
    { id: 2, name: "WHITE", hex: "#FFFFFF", active: true },
  ];
  posted = [];
  queries = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const url = new URL(req.url);
    if (method === "GET") queries.push(`${url.pathname}?${url.searchParams.toString()}`);
    if (method === "POST") {
      const read = req.text ? req.text() : Promise.resolve(init?.body);
      return read.then((raw) => {
        const body = JSON.parse(raw);
        posted.push({ path: url.pathname, body });
        if (url.pathname === "/color") {
          const created = { id: 9, ...body };
          colors = [...colors, created];
          return json({ statusCode: 0, data: created });
        }
        const created = { id: 9, ...body };
        styles = [...styles, created];
        return json({ statusCode: 0, data: created });
      });
    }
    if (url.pathname === "/style") return json({ statusCode: 0, data: styles });
    if (url.pathname === "/color") return json({ statusCode: 0, data: colors });
    return json({ statusCode: 0, data: [] });
  });
});

// Holds the report's style / colour text the way the report forms do.
function Harness({ initialStyle = "", initialColour = "", readOnly = false }) {
  const [style, setStyle] = useState(initialStyle);
  const [colour, setColour] = useState(initialColour);
  return (
    <>
      <StyleDropdown name="Style" value={style} setValue={setStyle} required readOnly={readOnly} />
      <ColourDropdown name="Colour" value={colour} setValue={setColour} readOnly={readOnly} />
      <output data-testid="values">{`${style}|${colour}`}</output>
    </>
  );
}

const renderHarness = (props) =>
  render(
    <Provider store={store}>
      <Harness {...props} />
      <ConfirmDialogHost />
    </Provider>
  );

test("withSavedValue keeps a saved value that the master does not have", () => {
  const options = [{ value: "BLACK", show: "BLACK" }];
  expect(withSavedValue(options, "BLACK")).toBe(options);
  expect(withSavedValue(options, "")).toBe(options);
  expect(withSavedValue(options, "OLD GREY")).toEqual([...options, { value: "OLD GREY", show: "OLD GREY", notInMaster: true }]);
});

test("only active master rows are asked for, and picking fills the report's text values", async () => {
  renderHarness();
  await waitFor(() => expect(queries.some((q) => q.startsWith("/style?") && q.includes("active=true"))).toBe(true));
  expect(queries.some((q) => q.startsWith("/color?") && q.includes("active=true"))).toBe(true);

  fireEvent.click(screen.getByText("Select style"));
  // description is shown and searchable
  expect(await screen.findByText("- MENS POLO")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "polo" } });
  fireEvent.click(await screen.findByText("66655", { selector: "li span" }));

  fireEvent.click(screen.getByText("Select colour"));
  expect(await screen.findAllByTestId("swatch")).toHaveLength(2);
  fireEvent.click(await screen.findByText("WHITE", { selector: "li span" }));

  expect(screen.getByTestId("values").textContent).toBe("66655|WHITE");
});

test("an old report's typed value still shows, marked as not in the master", async () => {
  renderHarness({ initialStyle: "OLD-1", initialColour: "OLD GREY", readOnly: true });
  expect(await screen.findByText("OLD-1")).toBeTruthy();
  expect(screen.getByText("OLD GREY")).toBeTruthy();
  expect(screen.getAllByText("(not in master)")).toHaveLength(2);
});

test("+ Add New Color opens the real Color Master form and selects the saved colour", async () => {
  renderHarness();
  fireEvent.click(screen.getByText("Select colour"));
  fireEvent.click(await screen.findByText("+ Add New Color"));

  expect(await screen.findByText("Add New Color")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Color Name"), { target: { value: "navy" } });
  fireEvent.change(screen.getByPlaceholderText("#RRGGBB"), { target: { value: "1f3a93" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({ path: "/color", body: { name: "NAVY", hex: "#1F3A93", companyId: "1" } });
  await waitFor(() => expect(screen.queryByText("Add New Color")).toBeNull());
  expect(screen.getByTestId("values").textContent).toBe("|NAVY");
});

test("+ Add New Style opens the real Style Master form and selects the saved style", async () => {
  renderHarness();
  fireEvent.click(screen.getByText("Select style"));
  fireEvent.click(await screen.findByText("+ Add New Style"));

  expect(await screen.findByText("Add New Style")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Style No"), { target: { value: "crc-9" } });
  fireEvent.click(screen.getByText(/Save & New/i)); // embedded: closes after any save
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({ path: "/style", body: { styleNo: "CRC-9", active: true } });
  await waitFor(() => expect(screen.queryByText("Add New Style")).toBeNull());
  expect(screen.getByTestId("values").textContent).toBe("CRC-9|");
});
