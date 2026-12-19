import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import firstOutputInspectionApi from "../../../redux/services/FirstOutputInspectionService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import FirstOutputInspection from "./index";
import printReport from "./printReport";
import { defectPercentOf } from "./options";

jest.mock("./printReport", () => ({ __esModule: true, default: jest.fn(() => Promise.resolve()) }));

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

const EMPLOYEES = [
  { id: 10, name: "SAGAR", active: true },
  { id: 11, name: "SUVITHA", active: true },
  { id: 12, name: "LEFT LONG AGO", active: false },
];

// The sheet in the photo: first output, style 66622, dark purple, stitch, 20 checked / 2 defective.
const SAVED = {
  id: 1,
  companyId: 1,
  companyName: "BVK EXPORTS INDIA PVT.LTD",
  branchId: 1,
  branchName: "UNIT - II",
  inspectionType: "FIRST_OUTPUT",
  reportDate: "2026-12-07",
  styleNo: "66622",
  colour: "DARK PURPLE",
  poNo: "",
  orderQty: null,
  nqaId: 10,
  nqaName: "SAGAR",
  qaId: 11,
  qaName: "SUVITHA",
  productionStatus: "STITCH",
  pcsChecked: 20,
  defectivePcs: 2,
  defectPercent: 10,
  firstOfBulk: ["STITCH", "WASH"],
  observations: "Neck tape up and down (2)",
  measurement: "All measurement are to spec and within tolerance",
  correctiveAction: "Inform to supervisor and operator properly check the check point",
  qaComments: "",
  result: "OK",
  resubmission: false,
  headOfProductionId: 10,
  headOfProductionName: "SAGAR",
  qcId: null,
  qcName: "",
};

let reports;
let calls;
let bodies;

// Style Master / Color Master rows for the Style and Colour dropdowns.
const STYLES = ["CRC-123", "66655", "70000", "66622", "PL-1"].map((styleNo, i) => ({ id: i + 1, styleNo, active: true }));
const COLORS = [
  { id: 1, name: "WHITE", hex: "#FFFFFF", active: true },
  { id: 2, name: "BLACK", hex: "#000000", active: true },
  { id: 3, name: "DARK PURPLE", hex: "#4B2D73", active: true },
];

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(firstOutputInspectionApi.util.resetApiState());
  printReport.mockClear();
  reports = [
    { ...SAVED },
    { ...SAVED, id: 2, inspectionType: "MID", reportDate: "2026-12-08", styleNo: "PL-1", colour: "WHITE", poNo: "PO-77", result: "HOLD", defectPercent: 12.5 },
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
    if (method === "GET" && path === "/employees") return json({ statusCode: 0, data: EMPLOYEES });
    if (method === "GET" && path === "/firstOutputInspection") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/firstOutputInspection/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/firstOutputInspection") || (method === "PUT" && /^\/firstOutputInspection\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/firstOutputInspection\/\d+$/.test(path)) {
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
      <FirstOutputInspection />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

// Style / Colour are master dropdowns: find the dropdown button by its label, and pick an option.
const fieldButton = (label) => {
  const el = Array.from(document.querySelectorAll("label")).find((l) => l.textContent.replace(/\*/g, "").trim() === label);
  return el ? el.parentElement.querySelector("button") : null;
};
const pickFrom = async (label, option) => {
  fireEvent.click(fieldButton(label));
  fireEvent.click(await screen.findByText(option, { selector: "li span" }));
};
const choose = async (placeholder, option) => {
  fireEvent.click(screen.getAllByText(placeholder)[0]);
  fireEvent.click(await screen.findByText(option, { selector: "li" }));
};

const openAdd = async () => {
  renderScreen();
  await screen.findByText("66622");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
};

const fillRequired = async () => {
  fireEvent.click(screen.getByLabelText("First Output"));
  await pickFrom("Style", "66622");
  await pickFrom("Colour", "DARK PURPLE");
  fireEvent.click(screen.getByLabelText("Stitch"));
  fireEvent.change(screen.getByLabelText("Pcs Checked"), { target: { value: "20" } });
  fireEvent.change(screen.getByLabelText("Defective Pcs"), { target: { value: "2" } });
  fireEvent.click(screen.getByLabelText("OK"));
  fireEvent.click(screen.getByLabelText("No"));
};

test("Defect % is defective / checked to 2 decimals, blank until both are entered", () => {
  expect(defectPercentOf("20", "2")).toBe(10);
  expect(defectPercentOf("3", "1")).toBe(33.33);
  expect(defectPercentOf("20", "")).toBe("");
  expect(defectPercentOf("0", "0")).toBe("");
});

test("List shows date, type, style, colour, PO, pcs, defect % and result with View / Edit / Delete", async () => {
  renderScreen();
  expect(await screen.findByText("66622")).toBeTruthy();
  ["S.No", "Date", "Type", "Style", "Colour", "PO", "Pcs Checked", "Defect %", "Result"].forEach((h) =>
    expect(Array.from(document.querySelectorAll("th")).some((th) => th.textContent.startsWith(h))).toBe(true)
  );
  expect(screen.getByText("07-12-2026")).toBeTruthy();
  expect(screen.getByText("First Output", { selector: "td, td *" })).toBeTruthy();
  expect(screen.getByText("Mid Inspection", { selector: "td, td *" })).toBeTruthy();
  expect(screen.getByText("12.5 %")).toBeTruthy();
  expect(screen.getByText("Hold", { selector: "td, td *" })).toBeTruthy();
  expect(screen.getAllByTitle("View")).toHaveLength(2);
  expect(calls.filter((c) => c === "GET /firstOutputInspection")).toHaveLength(1);
});

test("Add screen: every section of the paper sheet, today's date, Defect % worked out as you type", async () => {
  await openAdd();
  ["Inspection Details", "Production", "Findings", "Result & Sign-off"].forEach((t) => expect(screen.getByText(t)).toBeTruthy());
  expect(document.querySelector('input[type="date"]').value).toBe(today());
  ["Observations", "Measurement", "Corrective Action", "QA Comments"].forEach((p) => expect(screen.getByPlaceholderText(p)).toBeTruthy());
  ["1 - Fabric", "2 - Print / HT Print", "3 - Emb", "4 - Stitch", "5 - Wash", "6 - Pack"].forEach((l) => expect(screen.getByLabelText(l)).toBeTruthy());

  fireEvent.change(screen.getByLabelText("Pcs Checked"), { target: { value: "20" } });
  fireEvent.change(screen.getByLabelText("Defective Pcs"), { target: { value: "2" } });
  expect(screen.getByLabelText("Defect %").value).toBe("10 %");
  fireEvent.change(screen.getByLabelText("Pcs Checked"), { target: { value: "2.5" } }); // whole numbers only
  expect(screen.getByLabelText("Pcs Checked").value).toBe("20");

  // inactive employees are not offered
  fireEvent.click(screen.getByText("Select NQA"));
  expect(await screen.findByText("SUVITHA", { selector: "li" })).toBeTruthy();
  expect(screen.queryByText("LEFT LONG AGO", { selector: "li" })).toBeNull();
});

test("Validation: inspection type, required fields, defective more than checked, result; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Select First Output or Mid Inspection")).toBeTruthy();

  fireEvent.click(screen.getByLabelText("Mid Inspection"));
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await fillRequired();
  fireEvent.change(screen.getByLabelText("Defective Pcs"), { target: { value: "25" } });
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Defective Pcs cannot be more than Pcs Checked")).toBeTruthy();
  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation popup, then POST of the whole sheet; list refreshes", async () => {
  await openAdd();
  await fillRequired();
  fireEvent.click(screen.getByLabelText("4 - Stitch"));
  fireEvent.click(screen.getByLabelText("5 - Wash"));
  fireEvent.change(screen.getByPlaceholderText("Observations"), { target: { value: "Neck tape up and down (2)" } });
  await choose("Select NQA", "SAGAR");
  await choose("Select Head of Production", "SUVITHA");

  fireEvent.click(screen.getByText("Save"));
  expect(calls.some((c) => c.startsWith("POST"))).toBe(false); // not before confirming
  fireEvent.click(await screen.findByText("Yes, Save"));
  expect(await screen.findByText("Added Successfully")).toBeTruthy();

  expect(bodies[0]).toMatchObject({
    companyId: "1",
    branchId: "1",
    inspectionType: "FIRST_OUTPUT",
    reportDate: today(),
    styleNo: "66622",
    colour: "DARK PURPLE",
    productionStatus: "STITCH",
    pcsChecked: 20,
    defectivePcs: 2,
    firstOfBulk: ["STITCH", "WASH"],
    observations: "Neck tape up and down (2)",
    result: "OK",
    resubmission: false,
    nqaId: 10,
    headOfProductionId: 11,
  });
  await waitFor(() => expect(calls.filter((c) => c === "GET /firstOutputInspection").length).toBe(2));
});

test("View loads the saved sheet read-only; Print hands the saved report to the PDF; Edit then Update sends PUT", async () => {
  renderScreen();
  await screen.findByText("66622");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  await screen.findByText("View Report", { selector: "span" });

  await waitFor(() => expect(fieldButton("Style").textContent).toContain("66622"));
  expect(screen.getByLabelText("First Output").checked).toBe(true);
  expect(screen.getByLabelText("Stitch").checked).toBe(true);
  expect(screen.getByLabelText("5 - Wash").checked).toBe(true);
  expect(screen.getByLabelText("1 - Fabric").checked).toBe(false);
  expect(screen.getByLabelText("Defect %").value).toBe("10 %");
  expect(screen.getByLabelText("No").checked).toBe(true);
  expect(screen.getByLabelText("OK").disabled).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Print" }));
  await waitFor(() => expect(printReport).toHaveBeenCalledWith(expect.objectContaining({ id: 1, companyName: "BVK EXPORTS INDIA PVT.LTD" })));

  fireEvent.click(screen.getByText("Edit"));
  expect(screen.queryByRole("button", { name: "Print" })).toBeNull();
  fireEvent.click(screen.getByLabelText("Hold"));
  fireEvent.click(screen.getByText("Update"));
  fireEvent.click(await screen.findByText("Yes, Update"));
  expect(await screen.findByText("Updated Successfully")).toBeTruthy();
  expect(calls).toContain("PUT /firstOutputInspection/1");
  expect(bodies[0]).toMatchObject({ result: "HOLD", styleNo: "66622", firstOfBulk: ["STITCH", "WASH"] });
});

test("Delete: confirmation popup, then the report is removed and the list refreshes", async () => {
  renderScreen();
  await screen.findByText("PL-1");
  fireEvent.click(screen.getAllByLabelText("Delete")[1]);
  fireEvent.click(await screen.findByText("Yes, Delete"));
  expect(await screen.findByText("Deleted Successfully")).toBeTruthy();
  expect(calls).toContain("DELETE /firstOutputInspection/2");
  await waitFor(() => expect(screen.queryByText("PL-1")).toBeNull());
});
