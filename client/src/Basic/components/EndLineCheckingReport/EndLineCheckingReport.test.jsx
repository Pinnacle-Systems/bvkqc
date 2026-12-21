import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import endLineApi from "../../../redux/services/EndLineCheckingReportService";
import defectMasterApi from "../../../redux/services/DefectMasterService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import EndLineCheckingReport from "./index";
import printReport from "./printReport";
import { DEFECTS, defectCodesOf, defectName, hourLabel, topDefectsOf, totalsOf } from "./options";
import { isBlankHour } from "./EndLineCheckingReportForm";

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

const LINES = [{ id: 12, lineNo: "12", lineName: "LINE 12", active: true }];
const STYLES = [{ id: 1, styleNo: "TM-110", active: true }];
const COLORS = [{ id: 1, name: "WHITE", hex: "#ffffff", active: true }];
// Defect Master: codes come from here. Inactive, code-less and repeated codes are left out.
const DEFECT_ROWS = [
  { id: 1, name: "Skip Stitch", code: "ST", active: true },
  { id: 2, name: "Broken Stitch", code: " bs ", active: true },
  { id: 3, name: "Open Seam", code: "OS", active: false },
  { id: 4, name: "Puckering", code: "", active: true },
  { id: 5, name: "Skipped Stitch", code: "ST", active: true },
];
const MASTER_CODES = [["BS", "Broken Stitch"], ["ST", "Skip Stitch"]];

const HANDLING = "LABEL - HANDLING STAIN";
const TRIMMER = "CHECKING - TRIMMER CUT";
const BOTTOM_HEM = "FLATLOCK - REWORK - BOTTOM HEM";

const SAVED = {
  id: 1,
  companyId: 1,
  companyName: "BVK EXPORTS INDIA PVT LTD",
  branchName: "UNIT - II",
  reportDate: "2026-12-01",
  lineId: 12,
  lineNo: "12",
  styleNo: "TM-110",
  colour: "WHITE",
  topDefect1: "Handling stain", rootCause1: "Garment improper handling", correctiveAction1: "Use gloves",
  topDefect2: "", rootCause2: "", correctiveAction2: "",
  topDefect3: "", rootCause3: "", correctiveAction3: "",
  hours: [
    { hourNo: 1, prodOutput: 115, goodPcs: 110, defects: [{ defect: "LABEL_HANDLING_STAIN", qty: 2, code: "" }, { defect: "CHK_TRIMMER_CUT", qty: 3, code: "" }] },
    { hourNo: 3, prodOutput: 113, goodPcs: 110, defects: [{ defect: "FL_RW_BOTTOM_HEM", qty: 3, code: "ST" }] },
  ],
};

let reports;
let calls;
let bodies;

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(endLineApi.util.resetApiState());
  store.dispatch(defectMasterApi.util.resetApiState());
  printReport.mockClear();
  reports = [
    { id: 1, reportDate: "2026-12-01", lineNo: "12", styleNo: "TM-110", colour: "WHITE", prodOutput: 910, goodPcs: 880, defectPcs: 30, defectPercent: 3.3 },
  ];
  calls = [];
  bodies = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    calls.push(`${method} ${path}`);

    if (method === "GET" && path === "/lineMaster") return json({ statusCode: 0, data: LINES });
    if (method === "GET" && path === "/style") return json({ statusCode: 0, data: STYLES });
    if (method === "GET" && path === "/color") return json({ statusCode: 0, data: COLORS });
    if (method === "GET" && path === "/defects") return json({ statusCode: 0, data: DEFECT_ROWS });

    if (method === "GET" && path === "/endLineCheckingReport") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/endLineCheckingReport/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/endLineCheckingReport") || (method === "PUT" && /^\/endLineCheckingReport\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/endLineCheckingReport\/\d+$/.test(path)) {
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
      <EndLineCheckingReport />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = async (placeholder, option) => {
  fireEvent.click(screen.getByText(placeholder));
  fireEvent.click(await screen.findByText(option, { selector: "li, li span" }));
};

const openAdd = async () => {
  renderScreen();
  await screen.findByText("01-12-2026");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
  // let the Line / Style / Colour lists arrive (or come from the cache) before the test goes on
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
};
const fillHeader = async () => {
  await choose("Select line", "12");
  await choose("Select style", "TM-110");
  await choose("Select colour", "WHITE");
};

describe("helpers", () => {
  test("hourLabel names the hours as on the sheet", () => {
    expect([1, 2, 3, 4, 11, 12].map(hourLabel)).toEqual(["1st Hr", "2nd Hr", "3rd Hr", "4th Hr", "11th Hr", "12th Hr"]);
  });

  test("the sheet has 31 defect columns with unique keys", () => {
    expect(DEFECTS).toHaveLength(31);
    expect(new Set(DEFECTS.map((d) => d.key)).size).toBe(31);
    expect(defectName("FL_RW_BOTTOM_HEM")).toBe(BOTTOM_HEM);
  });

  test("totalsOf sums defects, output and good pcs; defect pcs = output - good", () => {
    const totals = totalsOf([
      { prodOutput: "115", goodPcs: "110", defects: { LABEL_HANDLING_STAIN: { qty: "2" }, CHK_TRIMMER_CUT: { qty: "3" } } },
      { prodOutput: "113", goodPcs: "110", defects: { LABEL_HANDLING_STAIN: { qty: "1" } } },
      { prodOutput: "", goodPcs: "", defects: {} },
    ]);
    expect(totals).toMatchObject({ prodOutput: 228, goodPcs: 220, defectPcs: 8, defectPercent: 3.51 });
    expect(totals.defects.LABEL_HANDLING_STAIN).toBe(3);
    // 3 each: a tie keeps the order of the sheet
    expect(topDefectsOf(totals)).toEqual([HANDLING, TRIMMER]);
  });

  test("isBlankHour ignores the hour number", () => {
    expect(isBlankHour({ hourNo: 3, prodOutput: "", goodPcs: "", defects: { X: { qty: "", code: "" } } })).toBe(true);
    expect(isBlankHour({ hourNo: 3, prodOutput: "", goodPcs: "", defects: { X: { qty: "", code: "ST" } } })).toBe(false);
  });

  test("defectCodesOf: active Defect Master rows with a code, trimmed, upper-cased, once each, by code", () => {
    expect(defectCodesOf(DEFECT_ROWS)).toEqual(MASTER_CODES);
    expect(defectCodesOf(undefined)).toEqual([]);
  });
});

test("List shows Date, Line, Style, Colour, output and Defect %", async () => {
  renderScreen();
  expect(await screen.findByText("01-12-2026")).toBeTruthy();
  ["S.No", "Date", "Line", "Style", "Colour", "Prod Output", "Good Pcs", "Defect Pcs", "Defect %"].forEach((h) =>
    expect(screen.getAllByText(h).length).toBeGreaterThan(0)
  );
  expect(screen.getByText("3.30%")).toBeTruthy();
});

test("Add screen: today's date, 8 hours, the sheet's headings; Defect Pcs, % and totals follow the entries", async () => {
  await openAdd();
  expect(document.querySelector('input[type="date"]').value).toBe(today());
  const bodyRows = Array.from(document.querySelector("table").querySelectorAll("tbody tr")).filter((tr) => tr.dataset.testid !== "total-row");
  expect(bodyRows.map((tr) => tr.cells[0].textContent)).toEqual(
    ["1st Hr", "2nd Hr", "3rd Hr", "4th Hr", "5th Hr", "6th Hr", "7th Hr", "8th Hr"]
  );
  const heads = Array.from(document.querySelector("thead tr").cells).map((th) => th.textContent);
  expect(heads).toEqual([
    "Hour", "CUTTING - FABRIC", "FLATLOCK", "OVERLOCK", "SINGLE NEEDLE", "M'MENT", "LABEL", "CHECKING",
    "Prod Output", "Good Pcs", "Defect Pcs", "Defect %",
  ]);

  type("Prod Output 1st Hr", "115");
  type("Good Pcs 1st Hr", "110");
  type(`${HANDLING} count 1st Hr`, "2");
  type(`${TRIMMER} count 1st Hr`, "3");
  type("Prod Output 2nd Hr", "113");
  type("Good Pcs 2nd Hr", "110");
  type(`${HANDLING} count 2nd Hr`, "2");
  expect(screen.getByTestId("defect-pcs-1").textContent).toBe("5");
  expect(screen.getByTestId("defect-percent-1").textContent).toBe("4.35%");
  const total = screen.getByTestId("total-row");
  expect(total.textContent).toContain("228");
  expect(total.textContent).toContain("220");
  expect(total.textContent).toContain("3.51%");

  // counts take whole numbers only; codes are upper-cased
  type(`${TRIMMER} count 1st Hr`, "1.5");
  type(`${TRIMMER} count 1st Hr`, "x");
  expect(screen.getByLabelText(`${TRIMMER} count 1st Hr`).value).toBe("3");
  type(`${BOTTOM_HEM} code 1st Hr`, "st");
  expect(screen.getByLabelText(`${BOTTOM_HEM} code 1st Hr`).value).toBe("ST");

  // The code list and the legend come from Defect Master
  fireEvent.blur(screen.getByLabelText(`${BOTTOM_HEM} code 1st Hr`)); // typing there opened its list
  expect(screen.getByTestId("code-legend").textContent).toBe("BS-Broken StitchST-Skip Stitch");
  fireEvent.click(screen.getByLabelText(`${TRIMMER} code 1st Hr`));
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["BSBroken Stitch", "STSkip Stitch"]);
  fireEvent.mouseDown(screen.getByRole("option", { name: /Broken Stitch/ }));
  expect(screen.getByLabelText(`${TRIMMER} code 1st Hr`).value).toBe("BS");

  // Add / remove hours
  fireEvent.click(screen.getByText("Add Hour"));
  expect(screen.getByLabelText("Prod Output 9th Hr")).toBeTruthy();
  fireEvent.click(screen.getByText("Remove Last Hour"));
  expect(screen.queryByLabelText("Prod Output 9th Hr")).toBeNull();

  // Top 3 from the totals: Handling stain (4) then Trimmer cut (3)
  fireEvent.click(screen.getByText("Fill from totals"));
  expect(screen.getByLabelText("Top Defect 1").value).toBe(HANDLING);
  expect(screen.getByLabelText("Top Defect 2").value).toBe(TRIMMER);
  expect(screen.getByLabelText("Top Defect 3").value).toBe("");
});

test("Validation: header, hour output / good pcs, code without count; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await fillHeader();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Fill at least one hour")).toBeTruthy();

  type(`${HANDLING} count 2nd Hr`, "2");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("2nd Hr: Prod Output is required")).toBeTruthy();

  type("Prod Output 2nd Hr", "100");
  type("Good Pcs 2nd Hr", "120");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("2nd Hr: Good Pcs cannot be more than Prod Output")).toBeTruthy();

  type("Good Pcs 2nd Hr", "98");
  type(`${BOTTOM_HEM} code 2nd Hr`, "ST");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText(`2nd Hr: enter the count for ${BOTTOM_HEM} (code ST)`)).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation, then POST of the header and only the filled hours and counted defects", async () => {
  await openAdd();
  await fillHeader();
  type("Prod Output 2nd Hr", "113");
  type("Good Pcs 2nd Hr", "110");
  type(`${BOTTOM_HEM} count 2nd Hr`, "3");
  type(`${BOTTOM_HEM} code 2nd Hr`, "st");
  type("Top Defect 1", "Skip stitch");
  type("Root Cause 1", "Needle oscillation");
  type("Corrective Action 1", "Replaced damaged needle");
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({
    companyId: "1", branchId: "1", reportDate: today(), lineId: 12, styleNo: "TM-110", colour: "WHITE",
    topDefect1: "Skip stitch", rootCause1: "Needle oscillation", correctiveAction1: "Replaced damaged needle", topDefect2: "",
  });
  expect(bodies[0].hours).toEqual([
    { hourNo: 2, prodOutput: "113", goodPcs: "110", defects: [{ defect: "FL_RW_BOTTOM_HEM", qty: "3", code: "ST" }] },
  ]);
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
});

test("View is read-only with Print; Edit loads the saved hours in their slots and PUTs the change", async () => {
  renderScreen();
  await screen.findByText("01-12-2026");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  expect(await screen.findByText("View Report")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Prod Output 1st Hr").value).toBe("115"));
  expect(screen.getByLabelText(`${TRIMMER} count 1st Hr`).value).toBe("3");
  expect(screen.getByLabelText("Prod Output 2nd Hr").value).toBe("");
  expect(screen.getByLabelText(`${BOTTOM_HEM} code 3rd Hr`).value).toBe("ST");
  expect(screen.getByLabelText("Prod Output 1st Hr").readOnly).toBe(true);
  expect(screen.getByLabelText("Top Defect 1").value).toBe("Handling stain");
  expect(screen.queryByText("Add Hour")).toBeNull();

  fireEvent.click(screen.getByText("Print"));
  await waitFor(() =>
    expect(printReport).toHaveBeenCalledWith(expect.objectContaining({ id: 1, lineNo: "12" }), MASTER_CODES)
  );

  fireEvent.click(screen.getByText("Edit"));
  type("Good Pcs 3rd Hr", "111");
  fireEvent.click(screen.getByText("Update"));
  fireEvent.click(await screen.findByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /endLineCheckingReport/1"));
  expect(bodies[0].hours.map((h) => h.hourNo)).toEqual([1, 3]);
  expect(bodies[0].hours[1]).toMatchObject({ goodPcs: "111", defects: [{ defect: "FL_RW_BOTTOM_HEM", qty: "3", code: "ST" }] });
});
