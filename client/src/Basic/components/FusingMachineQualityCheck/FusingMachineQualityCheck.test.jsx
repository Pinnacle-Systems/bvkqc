import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import store from "../../../redux/store";
import fusingApi from "../../../redux/services/FusingMachineQualityCheckService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import FusingMachineQualityCheck from "./index";
import printReport from "./printReport";
import { differsFromReq, groupRows } from "./options";
import { isBlankRow, startRow } from "./FusingMachineQualityCheckForm";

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

// Master data, in the shapes the real list APIs return.
const LINES = [
  { id: 12, lineNo: "12", lineName: "FUSING", active: true },
  { id: 13, lineNo: "13", lineName: "OTHER", active: true },
];
const MACHINES = [
  { id: 1, code: "152", name: "FUSING 1", lineId: 12, active: true },
  { id: 2, code: "153", name: "FUSING 2", lineId: 12, active: true },
  { id: 3, code: "900", name: "OTHER LINE", lineId: 13, active: true },
];
const EMPLOYEES = [
  { id: 10, name: "SAI", active: true },
  { id: 11, name: "RAVI", active: true },
];
const STYLES = [{ id: 1, styleNo: "TW9087", active: true }];
const COLORS = [{ id: 1, name: "BLACK", hex: "#000000", active: true }];

const savedRow = (over) => ({
  machineId: 1, machineNo: "152 - FUSING 1", operatorId: 10, operatorName: "SAI",
  hourFrom: "08:30", hourTo: "09:30", styleNo: "TW9087", colour: "BLACK",
  tempReq: 165, tempAct: 165, tempSample: 156, pressureReq: 5, pressureAct: 5, pressureSample: 5,
  timeReq: 5, timeAct: 5, remarks: "", result: "OK", correctiveAction: "",
  ...over,
});
const SAVED = {
  id: 1,
  companyId: 1,
  companyName: "BVK EXPORTS INDIA PVT.LTD",
  branchName: "UNIT - II",
  reportDate: "2026-12-08",
  lineId: 12,
  teamNo: "12",
  rows: [
    savedRow({ id: 7 }),
    savedRow({ id: 8, hourFrom: "09:30", hourTo: "10:30", tempAct: 160, result: "NOT_OK", correctiveAction: "TEMP RESET" }),
  ],
};

let reports;
let calls;
let bodies;

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(fusingApi.util.resetApiState());
  printReport.mockClear();
  reports = [
    { id: 1, reportDate: "2026-12-08", teamNo: "12", machines: "152", styles: "TW9087", rowCount: 2, notOkCount: 1 },
    { id: 2, reportDate: "2026-12-09", teamNo: "13", machines: "900", styles: "TW9087", rowCount: 1, notOkCount: 0 },
  ];
  calls = [];
  bodies = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    calls.push(`${method} ${path}`);

    if (method === "GET" && path === "/lineMaster") return json({ statusCode: 0, data: LINES });
    if (method === "GET" && path === "/machine") return json({ statusCode: 0, data: MACHINES });
    if (method === "GET" && path === "/employees") return json({ statusCode: 0, data: EMPLOYEES });
    if (method === "GET" && path === "/style") return json({ statusCode: 0, data: STYLES });
    if (method === "GET" && path === "/color") return json({ statusCode: 0, data: COLORS });

    if (method === "GET" && path === "/fusingMachineQualityCheck") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/fusingMachineQualityCheck/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/fusingMachineQualityCheck") || (method === "PUT" && /^\/fusingMachineQualityCheck\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/fusingMachineQualityCheck\/\d+$/.test(path)) {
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
      <FusingMachineQualityCheck />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

const tableRow = (n) => document.querySelectorAll("tbody tr")[n - 1];
// Open a dropdown inside one grid row (by its placeholder) and pick an option.
const chooseInRow = async (n, placeholder, option) => {
  fireEvent.click(within(tableRow(n)).getByText(placeholder));
  fireEvent.click(await screen.findByText(option, { selector: "li, li span" }));
};
const optionsOf = async (n, placeholder) => {
  fireEvent.click(within(tableRow(n)).getByText(placeholder));
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeTruthy());
  const list = document.querySelector('[role="listbox"]');
  await waitFor(() => expect(list.querySelectorAll('[role="option"]').length).toBeGreaterThan(0));
  const labels = Array.from(list.querySelectorAll('[role="option"]')).map((o) => o.textContent);
  fireEvent.keyDown(list.parentElement, { key: "Escape" });
  await waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull());
  return labels;
};
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openAdd = async () => {
  renderScreen();
  await screen.findByText("TW9087", { selector: "td" }).catch(() => null);
  fireEvent.click(await screen.findByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
};
const chooseTeam = async (team) => {
  fireEvent.click(screen.getByText("Select team no"));
  fireEvent.click(await screen.findByText(team, { selector: "li" }));
};
// A complete first row.
const fillRow1 = async () => {
  await chooseInRow(1, "Select machine", "152 - FUSING 1");
  await chooseInRow(1, "Select operator", "SAI");
  type("Time from row 1", "08:30");
  type("Time to row 1", "09:30");
  await chooseInRow(1, "Select style", "TW9087");
  await chooseInRow(1, "Select colour", "BLACK");
  [["Temp Req", "165"], ["Temp Act", "165"], ["Temp Sample", "156"], ["Pressure Req", "5"], ["Pressure Act", "5"],
    ["Time Req", "5"], ["Time Act", "5"]].forEach(([name, v]) => type(`${name} row 1`, v));
  fireEvent.change(screen.getByLabelText("Result row 1"), { target: { value: "OK" } });
};

describe("helpers", () => {
  test("differsFromReq flags an Act / Sample reading that does not match its Req", () => {
    expect(differsFromReq({ tempReq: "165", tempAct: "160" }, "tempAct")).toBe(true);
    expect(differsFromReq({ tempReq: "165", tempAct: "165.0" }, "tempAct")).toBe(false);
    expect(differsFromReq({ tempReq: "", tempAct: "160" }, "tempAct")).toBe(false);
    expect(differsFromReq({ tempReq: "165", tempSample: "" }, "tempSample")).toBe(false);
    expect(differsFromReq({ tempReq: "165" }, "tempReq")).toBe(false);
  });

  test("groupRows joins consecutive rows of the same machine and operator, as on the paper sheet", () => {
    const groups = groupRows([
      { machineId: 1, operatorId: 10 }, { machineId: 1, operatorId: 10 },
      { machineId: 2, operatorId: 10 }, { machineId: 1, operatorId: 10 }, {}, {},
    ]);
    expect(groups.map((g) => g.rows.map((r) => r.sno))).toEqual([[1, 2], [3], [4], [5], [6]]);
  });

  test("startRow copies machine, operator, style, colour and Req values from the filled row above", () => {
    const filled = { key: 1, machineId: 1, operatorId: 10, hourFrom: "08:30", hourTo: "09:30", styleNo: "TW9087", colour: "BLACK",
      tempReq: "165", tempAct: "165", tempSample: "", pressureReq: "5", pressureAct: "5", pressureSample: "",
      timeReq: "5", timeAct: "5", remarks: "x", result: "OK", correctiveAction: "" };
    const blank = Object.fromEntries(Object.keys(filled).map((k) => [k, k === "key" ? 2 : ""]));
    expect(isBlankRow(blank)).toBe(true);
    const started = startRow([filled, { ...blank, key: 3 }, blank], 2, "tempAct");
    expect(started).toMatchObject({ machineId: 1, operatorId: 10, styleNo: "TW9087", colour: "BLACK",
      tempReq: "165", pressureReq: "5", timeReq: "5", hourFrom: "09:30", tempAct: "", result: "", remarks: "" });
    expect(startRow([filled, blank], 1, "machineId").machineId).toBe(""); // the field being set is left alone
    expect(startRow([blank], 0, "tempAct")).toBe(blank); // nothing above to copy from
  });
});

test("List shows Date, Team No, Machines, Style No, Checks and Not OK", async () => {
  renderScreen();
  expect(await screen.findByText("08-12-2026")).toBeTruthy();
  ["S.No", "Date", "Team No", "Machines", "Style No", "Checks", "Not OK"].forEach((h) =>
    expect(screen.getAllByText(h).length).toBeGreaterThan(0)
  );
  expect(screen.getByText("152")).toBeTruthy();
  expect(screen.getAllByTitle("View").length).toBe(2);
});

test("Add screen: today's date, grouped headings, 10 rows; machines are only those of the chosen team", async () => {
  await openAdd();
  expect(document.querySelector('input[type="date"]').value).toBe(today());
  const heads = Array.from(document.querySelectorAll("thead th")).map((th) => th.textContent).filter(Boolean);
  expect(heads).toEqual([
    "S.No", "Machine No", "Operator Name", "Time", "Style No", "Colour", "Temp (°C)", "Pressure (bar)", "Time (sec)",
    "Remarks", "Result", "If Fail - Corrective Action", "Req", "Act", "Sample", "Req", "Act", "Sample", "Req", "Act",
  ]);
  expect(document.querySelectorAll("tbody tr")).toHaveLength(10);

  expect(await optionsOf(1, "Select machine")).toEqual(["152 - FUSING 1", "153 - FUSING 2", "900 - OTHER LINE"]);
  await chooseTeam("12");
  expect(await optionsOf(1, "Select machine")).toEqual(["152 - FUSING 1", "153 - FUSING 2"]);
  expect(await optionsOf(1, "Select operator")).toEqual(["SAI", "RAVI"]);
});

test("A new row takes Machine, Operator, Style, Colour, Req values and its start time from the row above", async () => {
  await openAdd();
  await chooseTeam("12");
  await fillRow1();
  type("Temp Act row 2", "164");

  const row2 = within(tableRow(2));
  expect(row2.getByText("152 - FUSING 1")).toBeTruthy();
  expect(row2.getByText("SAI")).toBeTruthy();
  expect(row2.getByText("TW9087")).toBeTruthy();
  expect(row2.getByText("BLACK")).toBeTruthy();
  expect(screen.getByLabelText("Temp Req row 2").value).toBe("165");
  expect(screen.getByLabelText("Pressure Req row 2").value).toBe("5");
  expect(screen.getByLabelText("Time Req row 2").value).toBe("5");
  expect(screen.getByLabelText("Time from row 2").value).toBe("09:30");
  // actuals and the result are never copied
  expect(screen.getByLabelText("Pressure Act row 2").value).toBe("");
  expect(screen.getByLabelText("Result row 2").value).toBe("");
  // 164 against a Req of 165 is highlighted
  expect(screen.getByLabelText("Temp Act row 2").getAttribute("title")).toBe("Does not match the required value");
  expect(screen.getByLabelText("Temp Act row 1").getAttribute("title")).toBeNull();
});

test("Readings take numbers up to 9999.99 only", async () => {
  await openAdd();
  type("Pressure Act row 1", "4.5");
  expect(screen.getByLabelText("Pressure Act row 1").value).toBe("4.5");
  type("Pressure Act row 1", "4.555");
  type("Pressure Act row 1", "abc");
  type("Pressure Act row 1", "12345");
  expect(screen.getByLabelText("Pressure Act row 1").value).toBe("4.5");
});

test("Validation: team, Not OK without corrective action, same machine twice in an hour; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await chooseTeam("12");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Add at least one machine check row")).toBeTruthy();

  await fillRow1();
  fireEvent.change(screen.getByLabelText("Result row 1"), { target: { value: "NOT_OK" } });
  expect(screen.getByLabelText("Corrective Action row 1").getAttribute("placeholder")).toBe("Required when Not OK");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 1: Corrective Action is required when the result is Not OK")).toBeTruthy();
  type("Corrective Action row 1", "temp reset");

  // row 2 copies row 1's machine; the same hour again is refused
  type("Temp Act row 2", "165");
  type("Time from row 2", "08:30");
  type("Time to row 2", "09:30");
  ["Pressure Act", "Time Act"].forEach((name) => type(`${name} row 2`, "5"));
  fireEvent.change(screen.getByLabelText("Result row 2"), { target: { value: "OK" } });
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Row 2: this machine is already checked at 8:30 - 9:30")).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation, then POST of the header and only the filled rows", async () => {
  await openAdd();
  await chooseTeam("12");
  await fillRow1();
  type("Remarks row 1", "fine");
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ companyId: "1", branchId: "1", reportDate: today(), lineId: 12 });
  expect(bodies[0].rows).toEqual([
    {
      machineId: 1, operatorId: 10, hourFrom: "08:30", hourTo: "09:30", styleNo: "TW9087", colour: "BLACK",
      tempReq: "165", tempAct: "165", tempSample: "156", pressureReq: "5", pressureAct: "5", pressureSample: "",
      timeReq: "5", timeAct: "5", remarks: "fine", result: "OK", correctiveAction: "",
    },
  ]);
  // back on the list
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
});

test("View is read-only with Print; Edit loads every saved row and PUTs the change", async () => {
  renderScreen();
  await screen.findByText("08-12-2026");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  expect(await screen.findByText("View Report")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Temp Act row 2").value).toBe("160"));
  expect(screen.getByLabelText("Result row 2").value).toBe("NOT_OK");
  expect(screen.getByLabelText("Temp Act row 1").readOnly).toBe(true);
  expect(screen.getByLabelText("Result row 1").disabled).toBe(true);
  expect(screen.queryByText("Add Row")).toBeNull();

  fireEvent.click(screen.getByText("Print"));
  await waitFor(() => expect(printReport).toHaveBeenCalledWith(expect.objectContaining({ id: 1, teamNo: "12" })));

  fireEvent.click(screen.getByText("Edit"));
  type("Temp Act row 2", "165");
  fireEvent.change(screen.getByLabelText("Result row 2"), { target: { value: "OK" } });
  fireEvent.click(screen.getByText("Update"));
  fireEvent.click(await screen.findByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /fusingMachineQualityCheck/1"));
  expect(bodies[0].rows).toHaveLength(2);
  expect(bodies[0].rows[1]).toMatchObject({ hourFrom: "09:30", tempAct: "165", result: "OK", correctiveAction: "TEMP RESET" });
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

  test("Cards: Result as OK / Not OK buttons, Not OK asks for the corrective action, readings off Req are marked", async () => {
    await openAdd();
    expect(screen.getAllByTestId("row-card")).toHaveLength(10);
    expect(screen.queryByLabelText("Corrective Action row 1")).toBeNull();

    const result = screen.getByRole("radiogroup", { name: "Result row 1" });
    const notOk = within(result).getByRole("radio", { name: "Not OK" });
    fireEvent.click(notOk);
    expect(notOk.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Corrective Action row 1").placeholder).toBe("Required when Not OK");

    type("Temp Req row 1", "165");
    type("Temp Act row 1", "160");
    expect(within(screen.getAllByTestId("row-card")[0]).getByText("not Req")).toBeTruthy();

    // tapping the chosen result again clears it
    fireEvent.click(notOk);
    expect(notOk.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByLabelText("Corrective Action row 1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(screen.getByLabelText("Result row 1").tagName).toBe("SELECT");
    expect(screen.getByLabelText("Temp Act row 1").value).toBe("160");
  });
});
