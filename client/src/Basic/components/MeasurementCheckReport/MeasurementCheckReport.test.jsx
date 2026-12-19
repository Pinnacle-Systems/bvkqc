import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import store from "../../../redux/store";
import measurementApi from "../../../redux/services/MeasurementCheckReportService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import MeasurementCheckReport from "./index";
import printReport from "./printReport";
import { formatDeviation, formatNumber, isOutOfTolerance, parseMeasure } from "./options";

jest.mock("./printReport", () => ({ __esModule: true, default: jest.fn(() => Promise.resolve()) }));

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      return "1";
    },
    setItem: () => {},
    removeItem: () => {},
  },
}));

const json = (body) =>
  Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    clone() { return this; },
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  });
const readBody = (req, init) => (req.text ? req.text() : Promise.resolve(init?.body));

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const STYLES = [{ id: 1, styleNo: "TM110-CTO", active: true }];
const COLORS = [{ id: 1, name: "BLACK", hex: "#000000", active: true }];

const SAVED = {
  id: 1,
  companyName: "BVK EXPORTS INDIA PVT.LTD",
  branchName: "UNIT - II",
  reportDate: "2026-12-05",
  stage: "AFTER IRONING",
  orderNo: "TRST",
  styleNo: "TM110-CTO",
  colour: "BLACK",
  fabric: "LIJ",
  gsm: "160",
  destination: "CARROLLTON",
  toNo: "0668",
  poNo: "1887",
  orderQty: 5123,
  inspectionQty: null,
  pieceCount: 2,
  comments: "",
  sizes: ["S", "M"],
  points: [
    { description: "CHEST", tolerance: 0.5, values: [{ sizeNo: 1, spec: 20, readings: [-0.75, 0] }, { sizeNo: 2, spec: 21.5, readings: [-0.5, -0.25] }] },
    { description: "BODY LENGTH HPS", tolerance: 0.375, values: [{ sizeNo: 2, spec: 29, readings: [0.625, null] }] },
  ],
};
const TEMPLATE = {
  id: 1,
  reportDate: "2026-12-05",
  pieceCount: 3,
  sizes: ["S", "M"],
  points: [{ description: "CHEST", tolerance: 0.5, values: [{ sizeNo: 1, spec: 20 }, { sizeNo: 2, spec: 21.5 }] }],
};

let reports;
let calls;
let bodies;
let template;

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(measurementApi.util.resetApiState());
  printReport.mockClear();
  reports = [
    { id: 1, reportDate: "2026-12-05", stage: "AFTER IRONING", styleNo: "TM110-CTO", colour: "BLACK", orderNo: "TRST", sizes: "S, M", pointCount: 2, outOfTolerance: 2 },
  ];
  calls = [];
  bodies = [];
  template = TEMPLATE;
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const url = new URL(req.url);
    const path = url.pathname;
    calls.push(`${method} ${path}${url.search}`);

    if (method === "GET" && path === "/style") return json({ statusCode: 0, data: STYLES });
    if (method === "GET" && path === "/color") return json({ statusCode: 0, data: COLORS });

    if (method === "GET" && path === "/measurementCheckReport") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/measurementCheckReport/template") return json({ statusCode: 0, data: template });
    if (method === "GET" && path === "/measurementCheckReport/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/measurementCheckReport") || (method === "PUT" && /^\/measurementCheckReport\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    return json({ statusCode: 0, data: [] });
  });
});

const renderScreen = () =>
  render(
    <Provider store={store}>
      <MeasurementCheckReport />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const typeAndLeave = (label, value) => {
  type(label, value);
  fireEvent.blur(screen.getByLabelText(label));
};
const choose = async (placeholder, option) => {
  fireEvent.click(screen.getByText(placeholder));
  fireEvent.click(await screen.findByText(option, { selector: "li, li span" }));
};
const openAdd = async () => {
  renderScreen();
  await screen.findByText("05-12-2026");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
  // let the Style / Colour lists arrive (or come from the cache) before the test goes on
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
};
const fillHeader = async () => {
  await choose("Select style", "TM110-CTO");
  await choose("Select colour", "BLACK");
};

describe("helpers", () => {
  test("parseMeasure reads the ways the sheet is written", () => {
    expect(parseMeasure("+1/4")).toBe(0.25);
    expect(parseMeasure("-1/2")).toBe(-0.5);
    expect(parseMeasure("1 1/4")).toBe(1.25);
    expect(parseMeasure("+ 3/8")).toBe(0.375);
    expect(parseMeasure("-.5")).toBe(-0.5);
    expect(parseMeasure("9 3/4")).toBe(9.75);
    expect(parseMeasure("")).toBeNull();
    expect(parseMeasure("ok", { okMark: true })).toBe(0);
    expect(parseMeasure("✓", { okMark: true })).toBe(0);
    expect(parseMeasure("ok")).toBeNaN();
    expect(parseMeasure("1/0")).toBeNaN();
    expect(parseMeasure("abc")).toBeNaN();
  });

  test("formatDeviation writes fractions to the 1/16 inch, and ✓ for on spec", () => {
    expect([0.25, -0.5, 1.25, 0.625, 0, -1, 0.0625].map(formatDeviation)).toEqual(["+1/4", "-1/2", "+1 1/4", "+5/8", "✓", "-1", "+1/16"]);
    expect(formatDeviation(0.3)).toBe("+0.3");
    expect(formatDeviation(null)).toBe("");
    expect(formatNumber(8.625)).toBe("8.625");
  });

  test("isOutOfTolerance is beyond + / - the tolerance, not on it", () => {
    expect(isOutOfTolerance(-0.75, 0.5)).toBe(true);
    expect(isOutOfTolerance(0.5, 0.5)).toBe(false);
    expect(isOutOfTolerance(-0.5, 0.5)).toBe(false);
    expect(isOutOfTolerance(null, 0.5)).toBe(false);
  });
});

test("List shows Date, Stage, Style, Colour, Order No, Sizes, Points and Out of Tol", async () => {
  renderScreen();
  expect(await screen.findByText("05-12-2026")).toBeTruthy();
  ["S.No", "Date", "Stage", "Style", "Colour", "Order No", "Sizes", "Points", "Out of Tol"].forEach((h) =>
    expect(screen.getAllByText(h).length).toBeGreaterThan(0)
  );
  expect(screen.getByText("S, M")).toBeTruthy();
});

test("Add screen: today's date, the sheet's sizes and points; readings are tidied and flagged against tolerance", async () => {
  await openAdd();
  expect(document.querySelector('input[type="date"]').value).toBe(today());
  expect(["XS", "S", "M", "L", "XL", "2XL", "3XL"].map((_, i) => screen.getByLabelText(`Size ${i + 1}`).value)).toEqual(
    ["XS", "S", "M", "L", "XL", "2XL", "3XL"]
  );
  expect(screen.getByLabelText("Description row 1").value).toBe("NECK WIDTH");
  expect(screen.getByLabelText("Description row 7").value).toBe("CHEST");
  expect(screen.getByLabelText("Tolerance row 7").value).toBe("0.5");

  typeAndLeave("Spec XS row 7", "20");
  typeAndLeave("XS piece 1 row 7", "-3/4");
  typeAndLeave("XS piece 2 row 7", "ok");
  typeAndLeave("S piece 1 row 7", "1/4");
  expect(screen.getByLabelText("XS piece 2 row 7").value).toBe("✓");
  expect(screen.getByLabelText("S piece 1 row 7").value).toBe("+1/4");
  expect(screen.getByLabelText("XS piece 1 row 7").dataset.out).toBe("true");
  expect(screen.getByLabelText("XS piece 1 row 7").title).toBe("Out of tolerance. Measured 19.25");
  expect(screen.getByLabelText("XS piece 2 row 7").dataset.out).toBeUndefined();
  expect(screen.getByTestId("measurement-summary").textContent).toMatch(/Readings: 3\s*\|\s*Out of tolerance: 1/);

  // a spec written as a fraction becomes a decimal
  typeAndLeave("Spec XS row 4", "9 3/4");
  expect(screen.getByLabelText("Spec XS row 4").value).toBe("9.75");
});

test("Validation: header, spec missing for readings, unreadable reading; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await fillHeader();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Enter the measurements")).toBeTruthy();

  type("M piece 1 row 7", "+1/2");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 7, M: Spec is required for its readings")).toBeTruthy();

  typeAndLeave("Spec M row 7", "23");
  type("M piece 2 row 7", "half");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText('Row 7, M: piece 2 "half" is not a measurement (use +1/4, -1/2, 0.25 or ✓)')).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: only the sizes and rows with measurements are sent, sizes renumbered in order", async () => {
  await openAdd();
  await fillHeader();
  type("Stage", "AFTER IRONING");
  type("Order Qty", "5123");
  type("Order Qty", "51x");
  typeAndLeave("Spec M row 7", "23");
  typeAndLeave("M piece 1 row 7", "+1/2");
  typeAndLeave("M piece 2 row 7", "-1/2");
  typeAndLeave("Spec XL row 9", "33");
  typeAndLeave("XL piece 1 row 9", "1/4");
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({
    companyId: "1", branchId: "1", reportDate: today(), styleNo: "TM110-CTO", colour: "BLACK",
    stage: "AFTER IRONING", orderQty: "5123", pieceCount: 2, sizes: ["M", "XL"],
  });
  expect(bodies[0].points).toEqual([
    { description: "CHEST", tolerance: 0.5, values: [{ sizeNo: 1, spec: 23, readings: [0.5, -0.5] }] },
    { description: "BODY LENGTH HPS", tolerance: 0.375, values: [{ sizeNo: 2, spec: 33, readings: [0.25, null] }] },
  ]);
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
});

test("Load from last report copies sizes, points, tolerances and specs of the style, without readings", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Load from last report"));
  expect(await screen.findByText("Select the Style first")).toBeTruthy();

  await fillHeader();
  typeAndLeave("Spec M row 7", "23");
  fireEvent.click(screen.getByText("Load from last report"));
  // there is data on the sheet, so it asks first
  fireEvent.click(await screen.findByText("Yes, Continue"));
  await waitFor(() => expect(screen.getByLabelText("Size 1").value).toBe("S"));
  expect(calls).toContain("GET /measurementCheckReport/template?companyId=1&styleNo=TM110-CTO");
  expect(screen.queryByLabelText("Size 3")).toBeNull();
  expect(screen.getByLabelText("Description row 1").value).toBe("CHEST");
  expect(screen.queryByLabelText("Description row 2")).toBeNull();
  expect(screen.getByLabelText("Spec M row 1").value).toBe("21.5");
  expect(screen.getByLabelText("Pieces per size").value).toBe("3");
  expect(screen.getByLabelText("S piece 3 row 1").value).toBe("");

  template = null; // every click asks the server again
  fireEvent.click(screen.getByText("Load from last report"));
  expect(await screen.findByText("No earlier report of style TM110-CTO")).toBeTruthy();
});

test("Pieces per size cannot drop below a piece that has readings", async () => {
  await openAdd();
  fireEvent.change(screen.getByLabelText("Pieces per size"), { target: { value: "3" } });
  type("S piece 3 row 1", "+1/4");
  fireEvent.change(screen.getByLabelText("Pieces per size"), { target: { value: "2" } });
  expect(await screen.findByText("Clear the readings of the pieces after piece 2 first")).toBeTruthy();
  expect(screen.getByLabelText("Pieces per size").value).toBe("3");
});

test("View is read-only with Print; Edit loads the saved readings and PUTs the change", async () => {
  renderScreen();
  await screen.findByText("05-12-2026");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  expect(await screen.findByText("View Report")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("S piece 1 row 1").value).toBe("-3/4"));
  expect(screen.getByLabelText("S piece 2 row 1").value).toBe("✓");
  expect(screen.getByLabelText("M piece 1 row 2").value).toBe("+5/8");
  expect(screen.getByLabelText("M piece 1 row 2").dataset.out).toBe("true");
  expect(screen.getByLabelText("Spec S row 1").readOnly).toBe(true);
  expect(screen.getByLabelText("Stage").value).toBe("AFTER IRONING");
  expect(screen.queryByText("Add Row")).toBeNull();

  fireEvent.click(screen.getByText("Print"));
  await waitFor(() => expect(printReport).toHaveBeenCalledWith(expect.objectContaining({ id: 1, styleNo: "TM110-CTO" })));

  fireEvent.click(screen.getByText("Edit"));
  typeAndLeave("S piece 1 row 1", "-1/4");
  fireEvent.click(screen.getByText("Update"));
  fireEvent.click(await screen.findByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /measurementCheckReport/1"));
  expect(bodies[0].sizes).toEqual(["S", "M"]);
  expect(bodies[0].points[0].values[0]).toEqual({ sizeNo: 1, spec: 20, readings: [-0.25, 0] });
  expect(bodies[0].points[1]).toEqual({ description: "BODY LENGTH HPS", tolerance: 0.375, values: [{ sizeNo: 2, spec: 29, readings: [0.625, null] }] });
});

describe("tablet (iPad portrait)", () => {
  beforeEach(() => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes("pointer: coarse") || query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterEach(() => {
    delete window.matchMedia;
    window.localStorage.clear();
  });

  test("One size at a time with out-of-tolerance badges on the size buttons; All sizes shows the full grid", async () => {
    await openAdd();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["XS", "S", "M", "L", "XL", "2XL", "3XL"]);
    expect(screen.getByLabelText("Spec XS row 7")).toBeTruthy();
    expect(screen.queryByLabelText("Spec S row 7")).toBeNull();

    type("Spec XS row 7", "20");
    type("XS piece 1 row 7", "-3/4");
    expect(screen.getByRole("tab", { name: "XS 1 out of tolerance" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "S" }));
    expect(screen.getByLabelText("Spec S row 7")).toBeTruthy();
    expect(screen.queryByLabelText("Spec XS row 7")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "All sizes" }));
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.getByLabelText("Spec XS row 7").value).toBe("20");
    expect(screen.getByLabelText("Spec S row 7")).toBeTruthy();
  });

  test("Keypad: no on-screen keyboard; − then 3/4 writes -3/4 and moves on; ✓; 1 then 1/2; Prev; Hide", async () => {
    await openAdd();
    type("Spec XS row 7", "20");
    const first = screen.getByLabelText("XS piece 1 row 7");
    expect(first.getAttribute("inputmode")).toBe("none");

    fireEvent.focus(first);
    let pad = screen.getByRole("group", { name: "Reading keypad" });
    expect(within(pad).getByText("CHEST · XS · piece 1")).toBeTruthy();

    fireEvent.click(within(pad).getByRole("button", { name: "Minus" }));
    fireEvent.click(within(pad).getByRole("button", { name: "3/4" }));
    expect(first.value).toBe("-3/4");
    expect(first.getAttribute("data-out")).toBe("true");
    pad = screen.getByRole("group", { name: "Reading keypad" });
    expect(within(pad).getByText("CHEST · XS · piece 2")).toBeTruthy();

    fireEvent.click(within(pad).getByRole("button", { name: "✓ On spec" }));
    expect(screen.getByLabelText("XS piece 2 row 7").value).toBe("✓");
    // the last piece of a row goes on to the next row (only the shown size)
    pad = screen.getByRole("group", { name: "Reading keypad" });
    expect(within(pad).getByText("BOTTOM OPEN · XS · piece 1")).toBeTruthy();

    fireEvent.click(within(pad).getByRole("button", { name: "1" }));
    fireEvent.click(within(pad).getByRole("button", { name: "1/2" }));
    expect(screen.getByLabelText("XS piece 1 row 8").value).toBe("+1 1/2");

    fireEvent.click(within(screen.getByRole("group", { name: "Reading keypad" })).getByRole("button", { name: "Prev" }));
    pad = screen.getByRole("group", { name: "Reading keypad" });
    expect(within(pad).getByText("BOTTOM OPEN · XS · piece 1")).toBeTruthy();

    fireEvent.click(within(pad).getByRole("button", { name: "Hide keypad" }));
    expect(screen.queryByRole("group", { name: "Reading keypad" })).toBeNull();

    // the Keypad switch turns it off: the reading boxes use the keyboard again
    fireEvent.click(screen.getByRole("button", { name: "Keypad" }));
    expect(screen.getByLabelText("XS piece 1 row 7").getAttribute("inputmode")).toBeNull();
  });
});
