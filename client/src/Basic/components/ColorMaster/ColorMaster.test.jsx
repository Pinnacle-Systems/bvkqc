import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import store from "../../../redux/store";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import ColorMaster, { formatHex, isValidHex } from "./index";

// react-secure-storage fingerprints a canvas, which jsdom does not have. The form modal only allows
// saving in an active fin year and with the save permission, so report both.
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

let colors;
let posted;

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
  colors = [
    { id: 1, name: "NAVY", pantone: "19-4052 TCX", hex: "#1F3A93", isGrey: false, active: true },
    { id: 2, name: "GREIGE", pantone: null, hex: null, isGrey: true, active: false },
  ];
  posted = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    if (method === "POST" && /\/color/.test(req.url)) {
      const read = req.text ? req.text() : Promise.resolve(init?.body);
      return read.then((raw) => {
        const body = JSON.parse(raw);
        posted.push(body);
        const created = { id: 3, ...body };
        colors = [...colors, created];
        return json({ statusCode: 0, data: created });
      });
    }
    if (/\/color/.test(req.url)) return json({ statusCode: 0, data: colors });
    return json({ statusCode: 0, data: [] });
  });
});

const renderPage = () =>
  render(
    <Provider store={store}>
      <ColorMaster />
      <ConfirmDialogHost />
    </Provider>
  );

describe("hex helpers", () => {
  test("formatHex adds '#', upper-cases and drops non-hex characters", () => {
    expect(formatHex("ff0000")).toBe("#FF0000");
    expect(formatHex(" #1f3a93 ")).toBe("#1F3A93");
    expect(formatHex("#12zz34ab99")).toBe("#1234AB");
    expect(formatHex("")).toBe("");
  });

  test("isValidHex accepts empty or #RRGGBB only", () => {
    expect(isValidHex("")).toBe(true);
    expect(isValidHex("#1F3A93")).toBe(true);
    expect(isValidHex("#1F3")).toBe(false);
  });
});

test("list shows a swatch per row: filled for a hex, hatched when there is none", async () => {
  renderPage();
  expect(await screen.findByText("NAVY")).toBeTruthy();
  expect(screen.getByText("19-4052 TCX")).toBeTruthy();
  const swatches = screen.getAllByTestId("swatch");
  expect(swatches).toHaveLength(2);
  expect(swatches[0].getAttribute("title")).toBe("#1F3A93");
  expect(swatches[1].getAttribute("title")).toBe("No colour");
});

test("an incomplete hex blocks the save and shows a field error", async () => {
  renderPage();
  fireEvent.click(await screen.findByText("+ Add New Color"));
  fireEvent.change(screen.getByPlaceholderText("Color Name"), { target: { value: "RED" } });
  fireEvent.change(screen.getByPlaceholderText("#RRGGBB"), { target: { value: "f00" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  expect(await screen.findByText("Use #RRGGBB, e.g. #1F3A93")).toBeTruthy();
  expect(screen.queryByText("Yes, Save")).toBeNull();
  expect(posted).toHaveLength(0);
});

test("saving sends name, pantone, hex, isGrey, status and company", async () => {
  renderPage();
  fireEvent.click(await screen.findByText("+ Add New Color"));
  fireEvent.change(screen.getByPlaceholderText("Color Name"), { target: { value: "red" } });
  fireEvent.change(screen.getByPlaceholderText("e.g. 19-4052 TCX"), { target: { value: "18-1662 tpx" } });
  fireEvent.change(screen.getByPlaceholderText("#RRGGBB"), { target: { value: "c8102e" } });
  fireEvent.click(screen.getByLabelText("Is Grey"));

  const preview = screen.getByTestId("color-preview");
  expect(within(preview).getByText("#C8102E")).toBeTruthy();

  fireEvent.click(screen.getByText(/Save & close/i));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({
    name: "RED",
    pantone: "18-1662 TPX",
    hex: "#C8102E",
    isGrey: true,
    active: true,
    companyId: "1",
  });
  await waitFor(() => expect(screen.queryByText("Add New Color")).toBeNull());
});
