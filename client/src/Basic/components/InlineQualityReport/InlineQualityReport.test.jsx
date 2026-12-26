import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import inlineQualityReportApi from "../../../redux/services/InlineQualityReportService";
import defectMasterApi from "../../../redux/services/DefectMasterService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import TimeInput12h, { formatTime12h } from "./TimeInput12h";
import InlineQualityReport from "./index";

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (String(key) === "partialDefectSaves") return "[]";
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

// Master data, in the shapes the real list APIs return.
const LINES = [
  { id: 1, lineNo: "AGF-001", lineName: "ANUGRAHA --001", active: true },
  { id: 2, lineNo: "AGF-002", lineName: "OLD LINE", active: false },
];
const MACHINES = [
  { id: 1, name: "MACHINE 1", code: "MN1", active: true },
  { id: 2, name: "MACHINE 2", code: "MN2", active: true },
];
const EMPLOYEES = [
  { id: 10, name: "SAGAR", active: true, EmployeeCategory: { id: 17, name: "OPERATOR" } },
  { id: 11, name: "MANAGER ONE", active: true, EmployeeCategory: { id: 1, name: "ADM-MANAGER" } },
  { id: 12, name: "CIPLA", active: true, EmployeeCategory: { id: 17, name: "OPERATOR" } },
];
const PROCESSES = [
  { id: 5, name: "COLLER ATTACH", code: "CA", active: true },
  { id: 6, name: "SHOULDER", code: "SH", active: true },
];
const DEFECTS = [
  { id: 1, name: "RAW EDGE", active: true, DefectGroup: { id: 3, name: "CAP" } },
  { id: 3, name: "DROP STITCHES", code: "DS", active: true, DefectGroup: { id: 4, name: "INLINE QUALITY" } },
  { id: 4, name: "FABRIC DEFECTS", active: true, DefectGroup: { id: 3, name: "CAP" } },
  { id: 11, name: "MACHINE POWER ISSUE", active: true, DefectGroup: { id: 4, name: "INLINE QUALITY" } },
  { id: 12, name: "NO GROUP DEFECT", active: true, DefectGroup: null },
];

let reports;
let calls;
let bodies;

const SAVED = {
  id: 1,
  companyId: 1,
  reportDate: "2026-12-10",
  lineId: 1,
  lineNo: "AGF-001",
  style: "CRC-123",
  ioNo: "IO-9",
  colour: "WHITE",
  product: "T-SHIRT",
  buyerName: "SKECHERS",
  capDefectId: 1,
  rows: [
    {
      id: 7, machineId: 1, operatorId: 10, operationId: 5, spi: "10", needleType: "S/N", needleSize: "9",
      needleChangeTime: "11:10", fault: "SB", capDefectId: 4, slots: { 1: 3, 4: 0, 8: 7 },
      slotDefects: { 1: [{ defectId: 3, count: 3 }], 8: [{ defectId: 3, count: 7 }] },
    },
  ],
};

// Style Master / Color Master rows for the Style and Colour dropdowns.
const STYLES = ["CRC-123", "66655", "70000", "66622", "PL-1"].map((styleNo, i) => ({ id: i + 1, styleNo, active: true }));
const COLORS = [
  { id: 1, name: "WHITE", hex: "#FFFFFF", active: true },
  { id: 2, name: "BLACK", hex: "#000000", active: true },
  { id: 3, name: "DARK PURPLE", hex: "#4B2D73", active: true },
];

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(inlineQualityReportApi.util.resetApiState());
  reports = [
    { id: 1, reportDate: "2026-12-10", product: "T-SHIRT", buyerName: "SKECHERS", style: "CRC-123", colour: "WHITE", rowCount: 1 },
    { id: 2, reportDate: "2026-12-11", product: "POLO", buyerName: "ACME", style: "PL-1", colour: "BLACK", rowCount: 3 },
  ];
  calls = [];
  bodies = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    calls.push(`${method} ${path}`);

    if (method === "GET" && path === "/style") return json({ statusCode: 0, data: STYLES });
    if (method === "GET" && path === "/color") return json({ statusCode: 0, data: COLORS });
    if (method === "GET" && path === "/lineMaster") return json({ statusCode: 0, data: LINES });
    if (method === "GET" && path === "/machine") return json({ statusCode: 0, data: MACHINES });
    if (method === "GET" && path === "/employees") return json({ statusCode: 0, data: EMPLOYEES });
    if (method === "GET" && path === "/process") return json({ statusCode: 0, data: PROCESSES });
    if (method === "GET" && path === "/defects") return json({ statusCode: 0, data: DEFECTS });
    if (method === "GET" && path === "/defectGroup") {
      return json({ statusCode: 0, data: [{ id: 4, name: "INLINE QUALITY", active: true }, { id: 3, name: "CAP", active: true }] });
    }
    if (method === "POST" && path === "/defects") {
      return readBody(req, init).then((raw) => {
        const body = JSON.parse(raw);
        bodies.push(body);
        DEFECTS.push({ id: 99, name: body.name, active: true, DefectGroup: { id: body.defectGroupId, name: "INLINE QUALITY" } });
        return json({ statusCode: 0, data: { id: 99 } });
      });
    }

    if (method === "GET" && path === "/inlineQualityReport") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/inlineQualityReport/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/inlineQualityReport") || (method === "PUT" && /^\/inlineQualityReport\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/inlineQualityReport\/\d+$/.test(path)) {
      const id = Number(path.split("/").pop());
      reports = reports.filter((r) => r.id !== id);
      return json({ statusCode: 0, data: { id } });
    }
    return json({ statusCode: 0, data: [] });
  });
});

const renderScreen = () =>
  render(
    <Provider store={store}>
      <InlineQualityReport />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

// Open a dropdown (by its placeholder) and pick an option from its list.
// Style / Colour are master dropdowns: find the dropdown button by its label, and pick an option.
const fieldButton = (label) => {
  const el = Array.from(document.querySelectorAll("label")).find((l) => l.textContent.replace(/\*/g, "").trim() === label);
  return el ? el.parentElement.querySelector("button") : null;
};
const pickFrom = async (label, option) => {
  fireEvent.click(fieldButton(label));
  fireEvent.click(await screen.findByText(option, { selector: "li span" }));
};
const choose = async (placeholder, option, index = 0) => {
  fireEvent.click(screen.getAllByText(placeholder)[index]);
  fireEvent.click(await screen.findByText(option, { selector: "li" }));
};
// The SPI / needle dropdowns of a row, by their label.
const pickCell = async (label, option) => {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(await screen.findByText(option, { selector: "li" }));
};
const optionsOf = async (placeholder, index = 0) => {
  fireEvent.click(screen.getAllByText(placeholder)[index]);
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeTruthy());
  const list = document.querySelector('[role="listbox"]');
  // the master lists arrive from the API; wait for the options to show
  await waitFor(() => expect(list.querySelectorAll('[role="option"]').length).toBeGreaterThan(0));
  const labels = Array.from(list.querySelectorAll('[role="option"]')).map((o) => o.textContent);
  fireEvent.keyDown(list.parentElement, { key: "Escape" });
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull());
  return labels;
};

test("List shows Product, Date, Buyer, Style, Colour with View / Edit / Delete", async () => {
  renderScreen();
  expect(await screen.findByText("T-SHIRT")).toBeTruthy();
  ["S.No", "Product", "Date", "Buyer", "Style", "Colour"].forEach((h) =>
    expect(Array.from(document.querySelectorAll("th")).some((th) => th.textContent.startsWith(h))).toBe(true)
  );
  expect(screen.getByText("10-12-2026")).toBeTruthy();
  expect(screen.getByText("SKECHERS")).toBeTruthy();
  expect(screen.getByText("PL-1")).toBeTruthy();
  expect(screen.getAllByTitle("View")).toHaveLength(2);
  expect(screen.getAllByTitle("Edit")).toHaveLength(2);
  expect(screen.getAllByLabelText("Delete")).toHaveLength(2);
  expect(calls.filter((c) => c === "GET /inlineQualityReport")).toHaveLength(1);
});

test("Add screen: header sections, 18 grid columns, today's date, dynamic filtered dropdowns, number boxes", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  expect(await screen.findByText("Add New Report", { selector: "span" })).toBeTruthy();

  ["PO No", "Product", "Buyer Name"].forEach((p) => expect(screen.getByPlaceholderText(p)).toBeTruthy());
  // Style and Colour are dropdowns fed by Style Master / Color Master
  expect(screen.getByText("Select style")).toBeTruthy();
  expect(screen.getByText("Select colour")).toBeTruthy();
  // single header panel only (Report Details card removed): no Corrective Action section
  expect(screen.getByText("Order Details")).toBeTruthy();
  expect(screen.queryByText("Report Details")).toBeNull();
  expect(screen.queryByText(/Corrective Action/)).toBeNull();
  expect(document.querySelector('input[type="date"]').value).toBe(today());

  const heads = Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent);
  expect(heads.filter(Boolean)).toEqual([
    "S.No", "Machine No", "Operator Name", "Operation Name", "SPI", "Needle Type", "Needle Size", "Needle Change Time",
    "8:30 - 9:30", "9:30 - 10:30", "10:45 - 11:45", "11:45 - 12:45", "12:45 - 2:30", "2:30 - 3:30", "3:45 - 4:45", "4:45 - 5:30",
    "Fault", "CAP",
  ]);
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);

  // 8 independent number boxes per row
  const slotInputs = document.querySelectorAll('tbody tr:first-child input[type="number"]');
  expect(slotInputs).toHaveLength(8);
  slotInputs.forEach((input) => expect(input.value).toBe(""));
  expect(document.querySelectorAll('tbody input[type="number"]')).toHaveLength(80);

  // every dropdown is filled from the master APIs and filtered as specified
  expect(await optionsOf("Select line")).toEqual(["AGF-001"]); // inactive line not offered
  expect(await optionsOf("Select machine")).toEqual(["MN1 - MACHINE 1", "MN2 - MACHINE 2"]);
  expect(await optionsOf("Select operator")).toEqual(["SAGAR", "CIPLA"]); // OPERATOR category only
  expect(await optionsOf("Select operation")).toEqual(["COLLER ATTACH", "SHOULDER"]);
  expect(screen.queryByText("Select defect")).toBeNull(); // the time-slot columns are number boxes now
  expect(await optionsOf("Select CAP")).toEqual(["RAW EDGE", "FABRIC DEFECTS"]); // CAP only

  // only one request per master
  ["/lineMaster", "/machine", "/employees", "/process", "/defects"].forEach((p) =>
    expect(calls.filter((c) => c === `GET ${p}`)).toHaveLength(1)
  );
});

test("Add Row / Delete Row keep S.No in step", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  await screen.findByText("Add Row");
  fireEvent.click(screen.getByText("Add Row"));
  expect(document.querySelectorAll("tbody tr")).toHaveLength(11);
  fireEvent.click(screen.getByLabelText("Delete row 2"));
  fireEvent.click(screen.getByLabelText("Delete row 2"));
  expect(document.querySelectorAll("tbody tr")).toHaveLength(9);
  const snos = Array.from(document.querySelectorAll("tbody tr")).map((tr) => tr.querySelector("td").textContent);
  expect(snos).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
});

test("Time-slot boxes take 0 to 7 only, are independent, and work on rows added later", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  await screen.findByText("Add Row");

  const box = (label, row) => screen.getByLabelText(`${label} row ${row}`);
  fireEvent.change(box("8:30 - 9:30", 1), { target: { value: "5" } });
  fireEvent.change(box("8:30 - 9:30", 1), { target: { value: "8" } }); // ignored
  fireEvent.change(box("8:30 - 9:30", 1), { target: { value: "12" } }); // ignored
  fireEvent.change(box("9:30 - 10:30", 1), { target: { value: "-5" } }); // ignored
  fireEvent.change(box("10:45 - 11:45", 1), { target: { value: "2.5" } }); // ignored
  expect(box("8:30 - 9:30", 1).value).toBe("5");
  expect(box("9:30 - 10:30", 1).value).toBe("");
  expect(box("10:45 - 11:45", 1).value).toBe("");

  // letters / signs cannot even be typed
  const blocked = [];
  ["e", "-", "+", ".", "5"].forEach((key) => {
    const notPrevented = fireEvent.keyDown(box("8:30 - 9:30", 1), { key });
    blocked.push(!notPrevented);
  });
  expect(blocked).toEqual([true, true, true, true, false]);

  // each cell is independent
  fireEvent.change(box("9:30 - 10:30", 1), { target: { value: "7" } });
  fireEvent.change(box("8:30 - 9:30", 2), { target: { value: "4" } });
  expect(box("8:30 - 9:30", 1).value).toBe("5");
  expect(box("9:30 - 10:30", 1).value).toBe("7");
  expect(box("8:30 - 9:30", 2).value).toBe("4");
  expect(box("9:30 - 10:30", 2).value).toBe("");

  // a row added with Add Row has its own eight boxes
  fireEvent.click(screen.getByText("Add Row"));
  expect(document.querySelectorAll('tbody tr:last-child input[type="number"]')).toHaveLength(8);
  fireEvent.change(box("4:45 - 5:30", 11), { target: { value: "6" } });
  expect(box("4:45 - 5:30", 11).value).toBe("6");
  expect(box("4:45 - 5:30", 10).value).toBe("");
});

test("Validation: required header fields, at least one row, complete rows; nothing is sent", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  fireEvent.click(await screen.findByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await pickFrom("Style", "CRC-123");
  fireEvent.change(screen.getByPlaceholderText("Product"), { target: { value: "shirt" } });
  fireEvent.change(screen.getByPlaceholderText("Buyer Name"), { target: { value: "acme" } });
  await choose("Select line", "AGF-001");

  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Add at least one machine row")).toBeTruthy();

  // a half-filled row names the row number
  await pickCell("SPI row 3", "12");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Machine No, Operator Name and Operation Name are required")).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation popup, then POST of the header and only the filled rows", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  await pickFrom("Style", "CRC-123");
  fireEvent.change(screen.getByPlaceholderText("PO No"), { target: { value: "io-9" } });
  await pickFrom("Colour", "WHITE");
  fireEvent.change(screen.getByPlaceholderText("Product"), { target: { value: "t-shirt" } });
  fireEvent.change(screen.getByPlaceholderText("Buyer Name"), { target: { value: "skechers" } });
  await choose("Select line", "AGF-001");

  // row 1
  await choose("Select machine", "MN1 - MACHINE 1");
  await choose("Select operator", "SAGAR");
  await choose("Select operation", "COLLER ATTACH");
  await pickCell("SPI row 1", "10");
  await pickCell("Needle type row 1", "S/N");
  await pickCell("Needle size row 1", "9");
  await pickCell("Needle change time row 1 hour", "11");
  await pickCell("Needle change time row 1 minute", "10");
  fireEvent.change(screen.getByLabelText("8:30 - 9:30 row 1"), { target: { value: "3" } });
  fireEvent.change(screen.getByLabelText("4:45 - 5:30 row 1"), { target: { value: "0" } }); // 0 is an entry too
  await choose("Select CAP", "FABRIC DEFECTS");

  // the 3 in 8:30 - 9:30 needs its defect reasons: saving is refused until they are entered
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText(/Row 1, 8:30 - 9:30: defect reasons are mandatory/)).toBeTruthy();
  expect(screen.queryByText("Are you sure you want to save the details?")).toBeNull();
  fireEvent.click(screen.getByTitle(/Mandatory/));
  await screen.findByText("Required Total:");
  fireEvent.click(screen.getByText("Select defect reason"));
  fireEvent.click(await screen.findByText("DROP STITCHES", { selector: "li" }));
  fireEvent.change(screen.getByLabelText("Value row 1"), { target: { value: "3" } });
  fireEvent.click(popupButton("Save"));
  await waitFor(() => expect(screen.queryByText("Required Total:")).toBeNull());

  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Are you sure you want to save the details?")).toBeTruthy();
  expect(calls.some((c) => c.startsWith("POST"))).toBe(false); // not before confirming
  fireEvent.click(screen.getByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(calls.filter((c) => c === "POST /inlineQualityReport")).toHaveLength(1);
  expect(bodies[0]).toMatchObject({
    companyId: "1",
    reportDate: today(),
    lineId: 1,
    style: "CRC-123",
    ioNo: "IO-9",
    colour: "WHITE",
    product: "T-SHIRT",
    buyerName: "SKECHERS",
    capDefectId: null, // the report-level corrective action is no longer entered on this screen
  });
  expect(bodies[0].rows).toEqual([
    {
      machineId: 1, operatorId: 10, operationId: 5, spi: "10", needleType: "S/N", needleSize: "9",
      needleChangeTime: "11:10", fault: "DS", capDefectId: 4, slots: { 1: 3, 8: 0 }, slotDefects: { 1: [{ defectId: 3, count: 3 }] },
    },
  ]);

  // back on the list, which refreshed
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
  await waitFor(() => expect(calls.filter((c) => c === "GET /inlineQualityReport")).toHaveLength(2));
});

test("Edit loads the saved report and rows, then PUTs the change", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getAllByTitle("Edit")[0]);

  await waitFor(() => expect(fieldButton("Style")?.textContent).toContain("CRC-123"));
  expect(screen.getByDisplayValue("IO-9")).toBeTruthy();
  expect(fieldButton("Colour").textContent).toContain("WHITE");
  expect(screen.getByDisplayValue("T-SHIRT")).toBeTruthy();
  expect(screen.getByDisplayValue("SKECHERS")).toBeTruthy();
  expect(document.querySelector('input[type="date"]').value).toBe("2026-12-10");
  // header dropdowns, and row 1's dropdowns, show the saved selections
  expect(screen.getByText("AGF-001")).toBeTruthy();
  await waitFor(() => expect(screen.getByText("MN1 - MACHINE 1")).toBeTruthy());
  expect(screen.getByText("SAGAR")).toBeTruthy();
  expect(screen.getByText("COLLER ATTACH")).toBeTruthy();
  expect(screen.getByLabelText("8:30 - 9:30 row 1").value).toBe("3"); // slot 1
  expect(screen.getByLabelText("11:45 - 12:45 row 1").value).toBe("0"); // slot 4 (a saved 0 shows)
  expect(screen.getByLabelText("4:45 - 5:30 row 1").value).toBe("7"); // slot 8
  expect(screen.getByLabelText("9:30 - 10:30 row 1").value).toBe(""); // nothing entered
  expect(screen.getByLabelText("Needle change time row 1 hour").textContent).toBe("11");
  expect(screen.getByLabelText("Needle change time row 1 minute").textContent).toBe("10");
  expect(screen.getByLabelText("Needle change time row 1 AM/PM").textContent).toBe("AM");
  await waitFor(() => expect(screen.getByLabelText("Fault row 1").value).toBe("DS"));
  // the saved row, then blank rows up to 10
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);

  fireEvent.change(screen.getByPlaceholderText("Product"), { target: { value: "polo" } });
  fireEvent.click(screen.getByText("Update"));
  expect(await screen.findByText("Are you sure you want to update the details?")).toBeTruthy();
  fireEvent.click(screen.getByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /inlineQualityReport/1"));
  expect(bodies[0]).toMatchObject({ product: "POLO", style: "CRC-123", lineId: 1 });
  expect(bodies[0].rows).toHaveLength(1);
  expect(bodies[0].rows[0]).toMatchObject({ machineId: 1, operatorId: 10, operationId: 5, slots: { 1: 3, 4: 0, 8: 7 }, capDefectId: 4 });
});

test("View is read-only: no Save, no Add Row, inputs locked; Edit makes it editable", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  await waitFor(() => expect(fieldButton("Style")?.textContent).toContain("CRC-123"));
  expect(screen.getByText("View Report")).toBeTruthy();
  expect(screen.queryByText("Update")).toBeNull();
  expect(screen.queryByText("Add Row")).toBeNull();
  expect(screen.queryByLabelText("Delete row 1")).toBeNull();
  expect(fieldButton("Style").disabled).toBe(true);
  expect(screen.getByLabelText("SPI row 1").disabled).toBe(true);
  expect(screen.getByLabelText("Needle change time row 1").value).toBe("11:10 AM");
  expect(screen.getByLabelText("8:30 - 9:30 row 1").readOnly).toBe(true);

  fireEvent.click(screen.getByText("Edit"));
  expect(screen.getByText("Update")).toBeTruthy();
  expect(fieldButton("Style").disabled).toBe(false);
});

test("Delete: confirmation popup; Cancel sends nothing, Yes, Delete removes the report", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  expect(await screen.findByText("Are you sure you want to delete this record?")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  await waitFor(() => expect(screen.queryByText("Are you sure you want to delete this record?")).toBeNull());
  expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);

  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  fireEvent.click(await screen.findByText("Yes, Delete"));
  await waitFor(() => expect(calls).toContain("DELETE /inlineQualityReport/1"));
  await waitFor(() => expect(screen.queryByText("T-SHIRT")).toBeNull());
  expect(await screen.findByText("POLO")).toBeTruthy();
});

// The popup is rendered after the page, so its buttons are the last ones with that name.
const popupButton = (name) => screen.getAllByText(name, { selector: "button" }).pop();

test("Defect Reasons popup: info icon on filled hourly cells, INLINE QUALITY defects only, total must equal the quantity", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report");

  // no quantity, no icon; with a quantity the icon appears on that cell only
  expect(screen.queryByTitle("View Defect Reasons")).toBeNull();
  fireEvent.change(screen.getByLabelText("8:30 - 9:30 row 1"), { target: { value: "2" } });
  // red = reasons still mandatory
  expect(screen.getAllByTitle(/Mandatory/)).toHaveLength(1);
  expect(screen.getByTitle(/Mandatory/).className).toMatch(/text-red-600/);

  fireEvent.click(screen.getByTitle(/Mandatory/));
  expect(await screen.findByText("Required Total:")).toBeTruthy();
  expect(screen.getByText("Defect Reasons")).toBeTruthy();

  // only INLINE QUALITY defects are offered
  fireEvent.click(screen.getByText("Select defect reason"));
  expect(await screen.findByText("DROP STITCHES", { selector: "li" })).toBeTruthy();
  expect(screen.getByText("MACHINE POWER ISSUE", { selector: "li" })).toBeTruthy();
  expect(screen.queryByText("RAW EDGE", { selector: "li" })).toBeNull();
  expect(screen.queryByText("NO GROUP DEFECT", { selector: "li" })).toBeNull();
  fireEvent.click(screen.getByText("DROP STITCHES", { selector: "li" }));

  // 1 of 2: not accepted
  fireEvent.change(screen.getByLabelText("Value row 1"), { target: { value: "1" } });
  fireEvent.click(popupButton("Save"));
  expect(await screen.findByText("Total (1) is less than the required total (2)")).toBeTruthy();
  expect(screen.getByText("Defect Reasons")).toBeTruthy(); // still open

  // 3 of 2: not accepted
  fireEvent.change(screen.getByLabelText("Value row 1"), { target: { value: "3" } });
  fireEvent.click(popupButton("Save"));
  expect(await screen.findByText("Total (3) is more than the required total (2)")).toBeTruthy();

  // 1 + 1 = 2: accepted
  fireEvent.change(screen.getByLabelText("Value row 1"), { target: { value: "1" } });
  fireEvent.click(popupButton("Add Row"));
  fireEvent.click(screen.getAllByText("Select defect reason")[0]);
  fireEvent.click(await screen.findByText("MACHINE POWER ISSUE", { selector: "li" }));
  fireEvent.change(screen.getByLabelText("Value row 2"), { target: { value: "1" } });
  fireEvent.click(popupButton("Save"));
  await waitFor(() => expect(screen.queryByText("Required Total:")).toBeNull());

  // complete: the icon is no longer red
  expect(screen.getByTitle("View Defect Reasons").className).not.toMatch(/text-red-600/);

  // reopening shows what was saved
  fireEvent.click(screen.getByTitle("View Defect Reasons"));
  expect(await screen.findByText("DROP STITCHES")).toBeTruthy();
  expect(screen.getByLabelText("Value row 2").value).toBe("1");
  fireEvent.click(popupButton("Cancel"));

  // deleting the quantity drops its reasons and the icon
  fireEvent.change(screen.getByLabelText("8:30 - 9:30 row 1"), { target: { value: "" } });
  expect(screen.queryByLabelText(/^Defect reasons/)).toBeNull();
});

test("Red info icon: every time-slot column and every row (also added rows) asks for its own reasons", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report");

  const labels = ["8:30 - 9:30", "9:30 - 10:30", "10:45 - 11:45", "11:45 - 12:45", "12:45 - 2:30", "2:30 - 3:30", "3:45 - 4:45", "4:45 - 5:30"];
  expect(screen.queryByLabelText(/^Defect reasons/)).toBeNull(); // nothing permanent in the headers or empty cells
  labels.forEach((label, i) => {
    fireEvent.change(screen.getByLabelText(`${label} row 1`), { target: { value: "2" } });
    expect(screen.getAllByLabelText(/^Defect reasons/)).toHaveLength(i + 1);
    expect(screen.getByLabelText(`Defect reasons ${label} row 1`).className).toMatch(/text-red-600/);
  });
  fireEvent.click(popupButton("Add Row"));
  fireEvent.change(screen.getByLabelText("10:45 - 11:45 row 11"), { target: { value: "1" } });
  expect(screen.getByLabelText("Defect reasons 10:45 - 11:45 row 11").className).toMatch(/text-red-600/);
  expect(screen.getAllByLabelText(/^Defect reasons/)).toHaveLength(9);
});

test("Defect Reasons popup: + Add New Defect opens the Defect Master form (INLINE QUALITY preselected) and selects the new defect", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report");
  fireEvent.change(screen.getByLabelText("8:30 - 9:30 row 1"), { target: { value: "2" } });
  fireEvent.click(screen.getByTitle(/Mandatory/));
  await screen.findByText("Required Total:");

  fireEvent.click(screen.getByText("Select defect reason"));
  fireEvent.click(await screen.findByText("+ Add New Defect"));
  expect(await screen.findByText("Add New Defect", { selector: "h2" })).toBeTruthy();
  // the new defect starts in the INLINE QUALITY group
  await waitFor(() => expect(screen.getByText("INLINE QUALITY", { selector: "input, span, div" })).toBeTruthy());

  fireEvent.change(screen.getByPlaceholderText("Defect Name"), { target: { value: "VISIBLE PUCKER" } });
  fireEvent.change(screen.getByPlaceholderText("Code"), { target: { value: "VP" } });
  fireEvent.click(screen.getByText("Save & close"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies.some((b) => b.name === "VISIBLE PUCKER" && b.defectGroupId === 4)).toBe(true));
  // back on the popup with the new defect chosen in row 1
  expect(await screen.findByText("VISIBLE PUCKER")).toBeTruthy();
  expect(screen.queryByText("Add New Defect", { selector: "h2" })).toBeNull();
  DEFECTS.pop();
});

test("CAP column: + Add New Defect opens the Defect Master form (CAP group preselected) and selects the new defect on that row", async () => {
  renderScreen();
  await screen.findByText("T-SHIRT");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report");

  fireEvent.click(screen.getAllByText("Select CAP")[1]); // row 2
  fireEvent.click(await screen.findByText("+ Add New Defect"));
  expect(await screen.findByText("Add New Defect", { selector: "h2" })).toBeTruthy();

  fireEvent.change(screen.getByPlaceholderText("Defect Name"), { target: { value: "BROKEN STITCH" } });
  fireEvent.change(screen.getByPlaceholderText("Code"), { target: { value: "BS" } });
  fireEvent.click(screen.getByText("Save & close"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies.some((b) => b.name === "BROKEN STITCH" && b.defectGroupId === 3)).toBe(true));
  expect(await screen.findByText("BROKEN STITCH")).toBeTruthy();
  expect(screen.getAllByText("Select CAP")).toHaveLength(9); // only row 2 changed (10 rows, 9 still empty)
  DEFECTS.pop();
});

test("Edit keeps every saved row when there are more than 10, and Update does not send the blank rows", async () => {
  const original = SAVED.rows;
  SAVED.rows = Array.from({ length: 12 }, (_, i) => ({ ...original[0], id: 100 + i, spi: `SPI${i + 1}` }));
  try {
    renderScreen();
    await screen.findByText("T-SHIRT");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    expect(await screen.findByText("SPI12")).toBeTruthy();
    expect(document.querySelectorAll("tbody tr")).toHaveLength(12); // none dropped, none added

    fireEvent.click(popupButton("Add Row"));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(13);
    expect(screen.getByText("SPI1")).toBeTruthy(); // earlier values untouched

    fireEvent.click(screen.getByText("Update"));
    fireEvent.click(await screen.findByText("Yes, Update"));
    await waitFor(() => expect(calls).toContain("PUT /inlineQualityReport/1"));
    expect(calls.filter((c) => c === "POST /inlineQualityReport")).toHaveLength(0); // no duplicate report
    expect(bodies[0].rows).toHaveLength(12); // the blank 13th row is not sent
  } finally {
    SAVED.rows = original;
  }
});

const openAdd = async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Report"));
  await screen.findByText("Add Row");
};
const choices = async (label) => {
  fireEvent.click(screen.getByLabelText(label));
  await screen.findByRole("listbox");
  const shown = screen.getAllByRole("option").map((o) => o.textContent);
  fireEvent.click(screen.getByLabelText(label)); // close it again
  return shown;
};

test("SPI, Needle Size and Needle Type offer the fixed choices", async () => {
  await openAdd();
  expect(await choices("SPI row 1")).toEqual(["10", "11", "12", "13", "14"]);
  expect(await choices("Needle size row 1")).toEqual(["7", "8", "9", "10", "11", "12"]);
  expect(await choices("Needle type row 1")).toEqual([
    "O/L", "S/N", "F/L", "F/S", "Button Hole", "Button", "Bartack", "M/N Chain Stitch",
  ]);
  // a choice can be taken back
  await pickCell("SPI row 1", "12");
  expect(screen.getByLabelText("SPI row 1").textContent).toBe("12");
  await pickCell("SPI row 1", "Clear");
  expect(screen.getByLabelText("SPI row 1").textContent).toBe("Select");
});

test("Hourly cells: empty and 0 green, 1 - 2 yellow, 3 - 7 red", async () => {
  await openAdd();
  const box = screen.getByLabelText("8:30 - 9:30 row 1");
  expect(box.className).toMatch(/bg-green-200/);
  [["0", /bg-green-200/], ["1", /bg-yellow-300/], ["2", /bg-yellow-300/], ["3", /bg-red-500/], ["7", /bg-red-500/]].forEach(([value, tone]) => {
    fireEvent.change(box, { target: { value } });
    expect(box.value).toBe(value);
    expect(box.className).toMatch(tone);
  });
});

test("Needle Change Time is picked with AM/PM and kept on the 24 hour clock", async () => {
  const Host = () => {
    const [time, setTime] = React.useState("");
    return <><TimeInput12h label="T" value={time} onChange={setTime} /><output>{time}</output></>;
  };
  render(<Host />);
  const out = () => document.querySelector("output").textContent;
  const set = (part, option) => pickCell(`T ${part}`, option);
  await set("hour", "02");
  expect(out()).toBe("14:00"); // afternoon by default
  await set("minute", "30");
  expect(out()).toBe("14:30");
  await set("AM/PM", "AM");
  expect(out()).toBe("02:30");
  await set("hour", "12");
  expect(out()).toBe("00:30");
  await set("AM/PM", "PM");
  expect(out()).toBe("12:30");
  await set("hour", "Clear");
  expect(out()).toBe("");
  expect(["00:05", "12:00", "14:30", ""].map(formatTime12h)).toEqual(["12:05 AM", "12:00 PM", "02:30 PM", ""]);
});

test("Fault lists every hourly defect code once, and its column widens to show them all", async () => {
  const original = SAVED.rows;
  const extra = Array.from({ length: 6 }, (_, i) => ({
    id: 50 + i, name: `DEFECT ${i}`, code: `CODE${i}`, active: true, DefectGroup: { id: 4, name: "INLINE QUALITY" },
  }));
  DEFECTS.push(...extra);
  store.dispatch(defectMasterApi.util.resetApiState()); // drop the list an earlier test loaded
  SAVED.rows = [
    {
      ...original[0],
      slots: { 1: 3, 2: 7 },
      slotDefects: {
        1: [{ defectId: 3, count: 2 }, { defectId: 11, count: 1 }],
        2: [{ defectId: 3, count: 1 }, ...extra.map((d) => ({ defectId: d.id, count: 1 }))],
      },
    },
    { ...original[0], id: 8, spi: "9", slots: {}, slotDefects: {}, fault: "OLD TEXT" },
  ];
  try {
    renderScreen();
    await screen.findByText("T-SHIRT");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    const text = "DS/MACHINE POWER ISSUE/CODE0/CODE1/CODE2/CODE3/CODE4/CODE5"; // the name where there is no code
    await waitFor(() => expect(screen.getByLabelText("Fault row 1").value).toBe(text));
    expect(screen.getByLabelText("Fault row 1").readOnly).toBe(true);
    const cols = document.querySelectorAll("col");
    expect(parseInt(cols[cols.length - 3].style.width)).toBeGreaterThan(text.length * 8);
    // older values outside the new rules are kept
    expect(screen.getByLabelText("Fault row 2").value).toBe("OLD TEXT");
    expect(screen.getByLabelText("SPI row 2").textContent).toBe("9");
  } finally {
    SAVED.rows = original;
    DEFECTS.splice(-extra.length);
    store.dispatch(defectMasterApi.util.resetApiState());
  }
});

test("An older hourly number above 7 still shows, and must be corrected before saving", async () => {
  const original = SAVED.rows;
  SAVED.rows = [{ ...original[0], slots: { 1: 12 }, slotDefects: { 1: [{ defectId: 3, count: 12 }] } }];
  try {
    renderScreen();
    await screen.findByText("T-SHIRT");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    await waitFor(() => expect(screen.getByLabelText("8:30 - 9:30 row 1").value).toBe("12"));
    fireEvent.click(screen.getByText("Update"));
    expect(await screen.findByText("Row 1, 8:30 - 9:30: the hourly entry must be from 0 to 7")).toBeTruthy();
    expect(bodies).toHaveLength(0);
  } finally {
    SAVED.rows = original;
  }
});
