import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import store from "../../../redux/store";
import criticalCheckPointReportApi from "../../../redux/services/CriticalCheckPointReportService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import CriticalCheckPointReport from "./index";

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (String(key).endsWith("userId")) return "7";
      if (String(key).endsWith("username")) return "SUPERVISOR1";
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
const MACHINES = [
  { id: 1, name: "MACHINE 1", code: "MN1", active: true },
  { id: 2, name: "MACHINE 2", code: "MN2", active: true },
  { id: 3, name: "OLD MACHINE", code: "MN3", active: false },
];
const EMPLOYEES = [
  { id: 10, name: "SAGAR", active: true, EmployeeCategory: { id: 17, name: "OPERATOR" } },
  { id: 11, name: "SUVITHA", active: true, EmployeeCategory: { id: 1, name: "ADM-MANAGER" } },
];
const PROCESSES = [
  { id: 5, name: "SIDE POCKET", code: "SP", active: true },
  { id: 6, name: "SHOULDER", code: "SH", active: true },
];
const DEFECTS = [
  { id: 2, name: "OPEN", active: true, DefectGroup: { id: 4, name: "INLINE QUALITY" } },
  { id: 3, name: "PUCKERING", active: true, DefectGroup: { id: 3, name: "CAP" } },
  { id: 4, name: "OLD DEFECT", active: false, DefectGroup: null },
];

let reports;
let calls;
let bodies;
let failSave;

const SAVED = {
  id: 1,
  companyId: 1,
  reportDate: "2026-12-04",
  machineId: 1,
  teamNo: "MN1 - MACHINE 1",
  employeeId: 11,
  employeeName: "SUVITHA",
  operationId: 5,
  operationName: "SIDE POCKET",
  styleNo: "66655",
  colour: "BLACK",
  rows: [
    { id: 7, hourFrom: "08:30", hourTo: "09:30", chkQty: 31, operationId: 5, defectId: 2, okPcs: 30, totalDefect: 1, rectified: "OK", supSign: "NK" },
    { id: 8, hourFrom: "09:30", hourTo: "10:30", chkQty: 34, operationId: 5, defectId: 3, okPcs: 32, totalDefect: 2, rectified: "OK", supSign: "NK" },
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
  store.dispatch(criticalCheckPointReportApi.util.resetApiState());
  failSave = false;
  reports = [
    { id: 1, reportDate: "2026-12-04", teamNo: "MN1 - MACHINE 1", employeeName: "SUVITHA", operationName: "SIDE POCKET", styleNo: "66655", colour: "BLACK", rowCount: 2 },
    { id: 2, reportDate: "2026-12-05", teamNo: "MN2 - MACHINE 2", employeeName: "SAGAR", operationName: "SHOULDER", styleNo: "PL-1", colour: "WHITE", rowCount: 1 },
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
    if (method === "GET" && path === "/machine") return json({ statusCode: 0, data: MACHINES });
    if (method === "GET" && path === "/employees") return json({ statusCode: 0, data: EMPLOYEES });
    if (method === "GET" && path === "/process") return json({ statusCode: 0, data: PROCESSES });
    if (method === "GET" && path === "/defects") return json({ statusCode: 0, data: DEFECTS });

    if (method === "GET" && path === "/criticalCheckPointReport") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/criticalCheckPointReport/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/criticalCheckPointReport") || (method === "PUT" && /^\/criticalCheckPointReport\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        if (failSave) return json({ statusCode: 1, message: "Row 1: server says no" });
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/criticalCheckPointReport\/\d+$/.test(path)) {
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
      <CriticalCheckPointReport />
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
// Same, inside one table row (the placeholders of filled rows are gone, so a document-wide index would drift).
const chooseInRow = async (row, placeholder, option) => {
  fireEvent.click(within(document.querySelectorAll("tbody tr")[row - 1]).getByText(placeholder));
  fireEvent.click(await screen.findByText(option, { selector: "li" }));
};
const optionsOf = async (placeholder, index = 0) => {
  fireEvent.click(screen.getAllByText(placeholder)[index]);
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeTruthy());
  const list = document.querySelector('[role="listbox"]');
  await waitFor(() => expect(list.querySelectorAll('[role="option"]').length).toBeGreaterThan(0));
  const labels = Array.from(list.querySelectorAll('[role="option"]')).map((o) => o.textContent);
  fireEvent.keyDown(list.parentElement, { key: "Escape" });
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull());
  return labels;
};

const openAdd = async () => {
  renderScreen();
  await screen.findByText("66655");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
};
const setHour = (row, from, to) => {
  fireEvent.change(screen.getByLabelText(`Hour from row ${row}`), { target: { value: from } });
  fireEvent.change(screen.getByLabelText(`Hour to row ${row}`), { target: { value: to } });
};
const fillHeader = async () => {
  await choose("Select team no", "MN1 - MACHINE 1");
  await choose("Select name", "SUVITHA");
  await choose("Select operation", "SIDE POCKET", 0); // header operation
  await pickFrom("Style No", "66655");
  await pickFrom("Color", "BLACK");
};
const fillRow = async (row, { from, to, chk, ok, total, rectified = "OK", sign = "NK" }) => {
  setHour(row, from, to);
  fireEvent.change(screen.getByLabelText(`CHK Qty row ${row}`), { target: { value: chk } });
  await chooseInRow(row, "Select operation", "SIDE POCKET");
  await chooseInRow(row, "Select defect", "OPEN");
  fireEvent.change(screen.getByLabelText(`OK PES row ${row}`), { target: { value: ok } });
  fireEvent.change(screen.getByLabelText(`Total Defect row ${row}`), { target: { value: total } });
  fireEvent.change(screen.getByLabelText(`Rectified row ${row}`), { target: { value: rectified } });
  fireEvent.change(screen.getByLabelText(`Sup Sign row ${row}`), { target: { value: sign } });
};

test("List shows Team No, Name, Operation, Style No, Date, Color with View / Edit / Delete", async () => {
  renderScreen();
  expect(await screen.findByText("66655")).toBeTruthy();
  ["S.No", "Team No", "Name", "Operation", "Style No", "Date", "Color"].forEach((h) =>
    expect(Array.from(document.querySelectorAll("th")).some((th) => th.textContent.startsWith(h))).toBe(true)
  );
  expect(screen.getByText("MN1 - MACHINE 1")).toBeTruthy();
  expect(screen.getByText("SUVITHA")).toBeTruthy();
  expect(screen.getByText("04-12-2026")).toBeTruthy();
  expect(screen.getByText("WHITE")).toBeTruthy();
  expect(screen.getAllByTitle("View")).toHaveLength(2);
  expect(screen.getAllByTitle("Edit")).toHaveLength(2);
  expect(screen.getAllByLabelText("Delete")).toHaveLength(2);
  expect(calls.filter((c) => c === "GET /criticalCheckPointReport")).toHaveLength(1);
});

test("Add screen: report details, 9 table columns, today's date, dropdowns fed by the masters", async () => {
  await openAdd();
  expect(screen.getByText("Report Details")).toBeTruthy();
  // Style No and Color are dropdowns fed by Style Master / Color Master
  expect(screen.getByText("Select style")).toBeTruthy();
  expect(screen.getByText("Select colour")).toBeTruthy();
  expect(document.querySelector('input[type="date"]').value).toBe(today());

  const headers = Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent).filter(Boolean);
  expect(headers).toEqual(["S.No", "Hour", "CHK Qty", "Operation", "Defects", "OK PES", "Total Defect", "Rectified", "Sup Sign"]);
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);

  // from the masters, never hardcoded: machine code - name (inactive ones are not offered), employee, process, defect
  expect(await optionsOf("Select team no")).toEqual(["MN1 - MACHINE 1", "MN2 - MACHINE 2"]);
  expect(await optionsOf("Select name")).toEqual(["SAGAR", "SUVITHA"]);
  expect(await optionsOf("Select operation", 0)).toEqual(["SIDE POCKET", "SHOULDER"]);
  expect(await optionsOf("Select operation", 1)).toEqual(["SIDE POCKET", "SHOULDER"]);
  expect(await optionsOf("Select defect")).toEqual(["OPEN", "PUCKERING"]);
  expect(await optionsOf("Select style")).toEqual(STYLES.map((st) => st.styleNo));
  expect(await optionsOf("Select colour")).toEqual(["WHITE", "BLACK", "DARK PURPLE"]);
  ["GET /machine", "GET /employees", "GET /process", "GET /defects"].forEach((c) => expect(calls).toContain(c));
});

test("Team No dropdown offers + Add New Machine No, which opens the real Machine Master form and keeps the report data", async () => {
  await openAdd();
  await pickFrom("Style No", "66655");
  fireEvent.change(screen.getByLabelText("CHK Qty row 1"), { target: { value: "31" } });

  fireEvent.click(screen.getAllByText("Select team no")[0]);
  expect(await screen.findByText("MN1 - MACHINE 1", { selector: "li" })).toBeTruthy();
  fireEvent.click(await screen.findByText("+ Add New Machine No"));

  // the Machine Master add form (same fields as the master), in a popup
  expect(await screen.findByText("Add New Machine", { selector: "h2" })).toBeTruthy();
  expect(screen.getByPlaceholderText("Machine Name")).toBeTruthy();
  expect(screen.getByPlaceholderText("Code")).toBeTruthy();

  fireEvent.click(screen.getAllByText("Cancel", { selector: "button" }).pop()); // the popup's, rendered last
  await waitFor(() => expect(screen.queryByText("Add New Machine", { selector: "h2" })).toBeNull());
  expect(fieldButton("Style No").textContent).toContain("66655");
  expect(screen.getByLabelText("CHK Qty row 1").value).toBe("31");
});

test("Name dropdown offers + Add New Employee, which opens the real Employee Master form and keeps the report data", async () => {
  await openAdd();
  await pickFrom("Style No", "66655");

  fireEvent.click(screen.getAllByText("Select name")[0]);
  expect(await screen.findByText("SAGAR", { selector: "li" })).toBeTruthy();
  fireEvent.click(await screen.findByText("+ Add New Employee"));

  // the Employee Master add form, in a popup
  expect(await screen.findByText(/Add New Employee/i, { selector: "h2, h1, h3" })).toBeTruthy();
  fireEvent.click(screen.getAllByText("Cancel", { selector: "button" }).pop()); // the popup's, rendered last
  await waitFor(() => expect(screen.queryByText(/Add New Employee/i, { selector: "h2, h1, h3" })).toBeNull());
  expect(fieldButton("Style No").textContent).toContain("66655");
});

test("Operation dropdown offers + Add New Operation, which opens the real Process Master form and keeps the report data", async () => {
  await openAdd();
  await pickFrom("Style No", "66655");

  fireEvent.click(screen.getAllByText("Select operation")[0]);
  expect(await screen.findByText("SHOULDER", { selector: "li" })).toBeTruthy();
  fireEvent.click(await screen.findByText("+ Add New Operation"));

  expect(await screen.findByText("Add New Process", { selector: "h2" })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Close"));
  await waitFor(() => expect(screen.queryByText("Add New Process", { selector: "h2" })).toBeNull());
  expect(fieldButton("Style No").textContent).toContain("66655");
});

test("Quantity boxes take whole numbers only; Add Row / Delete Row keep what was typed and S.No in step", async () => {
  await openAdd();
  const chk = (row) => screen.getByLabelText(`CHK Qty row ${row}`);
  fireEvent.change(chk(1), { target: { value: "12" } });
  fireEvent.change(chk(1), { target: { value: "1.5" } });
  expect(chk(1).value).toBe("12");
  ["e", "-", "+", "."].forEach((key) => expect(fireEvent.keyDown(chk(1), { key })).toBe(false)); // blocked

  fireEvent.change(screen.getByLabelText("Rectified row 2"), { target: { value: "ok" } });
  fireEvent.click(screen.getByText("Add Row"));
  expect(document.querySelectorAll("tbody tr")).toHaveLength(11);
  expect(chk(1).value).toBe("12");
  expect(screen.getByLabelText("Rectified row 2").value).toBe("ok");

  fireEvent.click(screen.getByLabelText("Delete row 1"));
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);
  expect(screen.getByLabelText("Rectified row 1").value).toBe("ok"); // row 2 moved up with its value
  expect(Array.from(document.querySelectorAll("tbody tr td:first-child")).map((td) => td.textContent)).toEqual(
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]
  );
});

test("Validation: required header fields, at least one row, complete rows, hour order, duplicate hours; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await fillHeader();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Add at least one check point row")).toBeTruthy();

  // a half-filled row names the row and the missing field
  fireEvent.change(screen.getByLabelText("CHK Qty row 3"), { target: { value: "5" } });
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Hour (from and to) is required")).toBeTruthy();

  setHour(3, "10:30", "09:30");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Hour end time must be after the start time")).toBeTruthy();

  setHour(3, "09:30", "10:30");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Operation is required")).toBeTruthy();
  await chooseInRow(3, "Select operation", "SIDE POCKET");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Defects is required")).toBeTruthy();
  await chooseInRow(3, "Select defect", "OPEN");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: OK PES is required")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("OK PES row 3"), { target: { value: "5" } });
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 3: Total Defect is required")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Total Defect row 3"), { target: { value: "0" } });

  // the same hour range twice
  await fillRow(4, { from: "09:30", to: "10:30", chk: "7", ok: "7", total: "0" });
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 4: Hour 9:30 - 10:30 is entered more than once")).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation popup, then POST of the header and every filled row; list refreshes", async () => {
  await openAdd();
  await fillHeader();
  await fillRow(1, { from: "08:30", to: "09:30", chk: "31", ok: "30", total: "1" });
  await fillRow(2, { from: "09:30", to: "19:30", chk: "32", ok: "32", total: "0", rectified: "", sign: "" });
  // Tapping Sign stamps the logged-in username and its userId
  fireEvent.click(screen.getByLabelText("Sign row 2"));

  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Are you sure you want to save the details?")).toBeTruthy();
  expect(calls.some((c) => c.startsWith("POST"))).toBe(false); // not before confirming
  fireEvent.click(screen.getByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(calls.filter((c) => c === "POST /criticalCheckPointReport")).toHaveLength(1);
  expect(bodies[0]).toMatchObject({
    companyId: "1",
    reportDate: today(),
    machineId: 1,
    employeeId: 11,
    operationId: 5,
    styleNo: "66655",
    colour: "BLACK",
  });
  expect(bodies[0].rows).toEqual([
    { hourFrom: "08:30", hourTo: "09:30", chkQty: 31, operationId: 5, defectId: 2, okPcs: 30, totalDefect: 1, rectified: "OK", supSign: "NK", supSignUserId: null },
    { hourFrom: "09:30", hourTo: "19:30", chkQty: 32, operationId: 5, defectId: 2, okPcs: 32, totalDefect: 0, rectified: "", supSign: "SUPERVISOR1", supSignUserId: 7 },
  ]);

  // back on the list, which refreshed
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
  await waitFor(() => expect(calls.filter((c) => c === "GET /criticalCheckPointReport")).toHaveLength(2));
});

test("Save failure: the server message is shown, the form stays open and keeps its values", async () => {
  await openAdd();
  await fillHeader();
  await fillRow(1, { from: "08:30", to: "09:30", chk: "31", ok: "30", total: "1" });
  failSave = true;
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(await screen.findByText("Yes, Save"));
  expect(await screen.findByText("Row 1: server says no")).toBeTruthy();
  expect(screen.getByLabelText("CHK Qty row 1").value).toBe("31");
  expect(screen.queryByText("+ Add New Report")).toBeNull();
});

test("Edit loads the header and every saved row, then PUTs the change", async () => {
  renderScreen();
  await screen.findByText("66655");
  fireEvent.click(screen.getAllByTitle("Edit")[0]);
  await waitFor(() => expect(fieldButton("Style No")?.textContent).toContain("66655"));
  expect(screen.getByText("Edit Report")).toBeTruthy();
  expect(fieldButton("Color").textContent).toContain("BLACK");
  expect(screen.getByText("MN1 - MACHINE 1")).toBeTruthy();
  expect(screen.getByText("SUVITHA")).toBeTruthy();
  expect(screen.getByLabelText("Hour from row 1").value).toBe("08:30");
  expect(screen.getByLabelText("Hour to row 2").value).toBe("10:30");
  expect(screen.getByLabelText("CHK Qty row 2").value).toBe("34");
  expect(screen.getByLabelText("Total Defect row 2").value).toBe("2");
  expect(screen.getAllByText("PUCKERING").length).toBeGreaterThan(0);
  // the saved rows, then blank rows up to 10
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);

  await pickFrom("Style No", "70000");
  fireEvent.click(screen.getByText("Update"));
  expect(await screen.findByText("Are you sure you want to update the details?")).toBeTruthy();
  fireEvent.click(screen.getByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /criticalCheckPointReport/1"));
  expect(bodies[0]).toMatchObject({ styleNo: "70000", colour: "BLACK", machineId: 1, employeeId: 11 });
  expect(bodies[0].rows).toHaveLength(2); // both saved rows, blank rows not sent
  expect(bodies[0].rows[1]).toMatchObject({ hourFrom: "09:30", hourTo: "10:30", chkQty: 34, defectId: 3, okPcs: 32, totalDefect: 2 });
});

test("Edit keeps every saved row when there are more than 10, and Update does not send the blank rows", async () => {
  const original = SAVED.rows;
  SAVED.rows = Array.from({ length: 12 }, (_, i) => ({ ...original[0], id: 100 + i, hourFrom: `${String(8 + i).padStart(2, "0")}:00`, hourTo: `${String(8 + i).padStart(2, "0")}:45` }));
  try {
    renderScreen();
    await screen.findByText("66655");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    await waitFor(() => expect(fieldButton("Style No")?.textContent).toContain("66655"));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(12); // none dropped, none added
    fireEvent.click(screen.getByText("Add Row"));
    fireEvent.click(screen.getByText("Update"));
    fireEvent.click(await screen.findByText("Yes, Update"));
    await waitFor(() => expect(calls).toContain("PUT /criticalCheckPointReport/1"));
    expect(calls.filter((c) => c === "POST /criticalCheckPointReport")).toHaveLength(0);
    expect(bodies[0].rows).toHaveLength(12);
  } finally {
    SAVED.rows = original;
  }
});

test("View is read-only: no Save, no Add Row, inputs locked; Edit makes it editable", async () => {
  renderScreen();
  await screen.findByText("66655");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  await waitFor(() => expect(fieldButton("Style No")?.textContent).toContain("66655"));
  expect(screen.getByText("View Report")).toBeTruthy();
  expect(screen.queryByText("Update")).toBeNull();
  expect(screen.queryByText("Add Row")).toBeNull();
  expect(screen.queryByLabelText("Delete row 1")).toBeNull();
  expect(fieldButton("Style No").disabled).toBe(true);
  expect(screen.getByLabelText("CHK Qty row 1").readOnly).toBe(true);
  expect(screen.getByLabelText("Hour from row 1").disabled).toBe(true);
  expect(screen.getByLabelText("Rectified row 1").readOnly).toBe(true);

  fireEvent.click(screen.getByText("Edit"));
  expect(screen.getByText("Update")).toBeTruthy();
  expect(fieldButton("Style No").disabled).toBe(false);
});

test("Delete: confirmation popup; Cancel sends nothing, Yes, Delete removes the report and refreshes the list", async () => {
  renderScreen();
  await screen.findByText("66655");
  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  expect(await screen.findByText("Are you sure you want to delete this record?")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  await waitFor(() => expect(screen.queryByText("Are you sure you want to delete this record?")).toBeNull());
  expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);

  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  fireEvent.click(await screen.findByText("Yes, Delete"));
  await waitFor(() => expect(calls).toContain("DELETE /criticalCheckPointReport/1"));
  await waitFor(() => expect(screen.queryByText("66655")).toBeNull());
  expect(await screen.findByText("Deleted Successfully")).toBeTruthy();
  expect(screen.getByText("PL-1")).toBeTruthy();
});

describe("tablet (iPad portrait)", () => {
  const mockTablet = () => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes("pointer: coarse") || query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  };
  afterEach(() => {
    delete window.matchMedia;
    window.localStorage.clear();
  });

  test("Starting a new row fills the next hour after the row above; a row started with its own hour keeps it", async () => {
    await openAdd();
    setHour(1, "09:30", "10:30");
    fireEvent.change(screen.getByLabelText("CHK Qty row 2"), { target: { value: "5" } });
    expect(screen.getByLabelText("Hour from row 2").value).toBe("10:30");
    expect(screen.getByLabelText("Hour to row 2").value).toBe("11:30");

    fireEvent.change(screen.getByLabelText("Hour from row 3"), { target: { value: "13:00" } });
    expect(screen.getByLabelText("Hour to row 3").value).toBe("");
  });

  test("One card per row with the same fields; Delete row; the layout switch brings the table back with the values", async () => {
    mockTablet();
    await openAdd();
    expect(document.querySelector("table")).toBeNull();
    expect(screen.getAllByTestId("row-card")).toHaveLength(10);

    const card = screen.getAllByTestId("row-card")[0];
    setHour(1, "09:30", "10:30");
    fireEvent.change(screen.getByLabelText("CHK Qty row 1"), { target: { value: "31" } });
    fireEvent.click(within(card).getByText("Select operation"));
    fireEvent.click(await screen.findByText("SIDE POCKET", { selector: "li" }));
    fireEvent.click(within(card).getByText("Select defect"));
    fireEvent.click(await screen.findByText("OPEN", { selector: "li" }));
    expect(within(card).getByText("SIDE POCKET")).toBeTruthy();
    expect(within(card).getByText("OPEN")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Delete row 2"));
    expect(screen.getAllByTestId("row-card")).toHaveLength(9);

    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(document.querySelector("table")).toBeTruthy();
    expect(screen.queryAllByTestId("row-card")).toHaveLength(0);
    expect(screen.getByLabelText("CHK Qty row 1").value).toBe("31");
    expect(screen.getByLabelText("Hour to row 1").value).toBe("10:30");
    expect(window.localStorage.getItem("qcReportLayout")).toBe("table");
  });
});
