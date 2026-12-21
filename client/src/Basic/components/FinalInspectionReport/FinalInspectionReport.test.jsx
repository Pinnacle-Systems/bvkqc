import React from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import store from "../../../redux/store";
import finalInspectionApi from "../../../redux/services/FinalInspectionReportService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import FinalInspectionReport from "./index";
import printReport from "./printReport";
import {
  PARTICULARS,
  acceptNumberOf,
  codeLetterOf,
  CATEGORIES,
  parseCartonNumbers,
  pickCartons,
  samplingOf,
  suggestedCartonsOf,
  suggestedResultOf,
  totalsOf,
} from "./options";
import { effectiveSampling, isBlankRow } from "./FinalInspectionReportForm";

jest.mock("./printReport", () => ({ __esModule: true, default: jest.fn(() => Promise.resolve()) }));

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (String(key).endsWith("username")) return "vinoth";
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

const STYLES = [{ id: 1, styleNo: "TM-110", description: "Grandeur Polo", active: true }];

// The paper sheet of the photo: 1500 packed, AQL 1.5 / 4.0 -> 125 checked, 0 / 5 / 10 allowed; passed.
const SAVED = {
  id: 1,
  companyId: 1,
  companyName: "BVK EXPORTS INDIA PVT.LTD",
  auditDate: "2026-12-05",
  bySea: true,
  byAir: false,
  supplierName: "BVK-2",
  buyerName: "TAG",
  styleNo: "TM-110",
  styleName: "GRANDEUR POLO",
  poNumber: "1901",
  category: "MENS",
  auditRound: 1,
  orderQty: 1490,
  packedQty: 1500,
  colours: "CLASSIC NAVY, IRON GREY",
  particulars: ["CARTON_STICKER", "HTL", "UPC_HANGTAG", "SOLID_PACK"],
  aqlMajor: "1.5",
  aqlMinor: "4.0",
  sampleSize: 125,
  allowedCritical: 0,
  allowedMajor: 5,
  allowedMinor: 10,
  seaCartonCount: 25,
  seaCartonNumbers: "1,4,6,10,11 / 1,4,11,14,15",
  airCartonCount: null,
  airCartonNumbers: "",
  totalCartons: 25,
  generalComments: "",
  result: "PASS",
  inspectorName: "VINOTH",
  inspectorUserId: 1,
  defects: [
    { sno: 1, defectName: "OIL STAIN", critical: 0, major: 1, minor: 0 },
    { sno: 2, defectName: "PRESSING MARK", critical: 0, major: 0, minor: 2 },
    { sno: 3, defectName: "SKIP STITCH", critical: 0, major: 1, minor: 0 },
  ],
};

let reports;
let calls;
let bodies;

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(finalInspectionApi.util.resetApiState());
  printReport.mockClear();
  reports = [
    {
      id: 1, auditDate: "2026-12-05", poNumber: "1901", styleNo: "TM-110", buyerName: "TAG", auditRound: 1,
      packedQty: 1500, sampleSize: 125, totalCartons: 25, result: "PASS", totalCritical: 0, totalMajor: 2, totalMinor: 2,
    },
  ];
  calls = [];
  bodies = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    calls.push(`${method} ${path}`);

    if (method === "GET" && path === "/style") return json({ statusCode: 0, data: STYLES });
    if (method === "GET" && path === "/finalInspectionReport") return json({ statusCode: 0, data: reports });
    if (method === "GET" && path === "/finalInspectionReport/1") return json({ statusCode: 0, data: SAVED });
    if ((method === "POST" && path === "/finalInspectionReport") || (method === "PUT" && /^\/finalInspectionReport\/\d+$/.test(path))) {
      return readBody(req, init).then((raw) => {
        bodies.push(JSON.parse(raw));
        return json({ statusCode: 0, data: { id: 3 } });
      });
    }
    if (method === "DELETE" && /^\/finalInspectionReport\/\d+$/.test(path)) {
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
      <FinalInspectionReport />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const typeIn = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });

const openAdd = async () => {
  renderScreen();
  await screen.findByText("05-12-2026");
  fireEvent.click(screen.getByText("+ Add New Report"));
  await screen.findByText("Add New Report", { selector: "span" });
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
};
const fillHeader = async () => {
  typeIn("Supplier Name", "bvk-2");
  typeIn("Buyer Name", "tag");
  typeIn("PO Number", "1901");
  // the option reads "TM-110 - Grandeur Polo"
  fireEvent.click(screen.getByText("Select style"));
  fireEvent.click((await screen.findAllByText(/^TM-110/, { selector: "li, li span" }))[0]);
  type("Order Qty", "1490");
  type("Packed Qty", "1500");
  typeIn("Colours of the lot, e.g. CLASSIC NAVY, IRON GREY", "classic navy, iron grey");
};
const fillDefects = () => {
  type("Defect type 1", "oil stain");
  type("Major 1", "1");
  type("Defect type 2", "pressing mark");
  type("Minor 2", "2");
  type("Defect type 3", "skip stitch");
  type("Major 3", "1");
};
const pressed = (name) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

describe("AQL sampling (ISO 2859-1, general level II)", () => {
  test("lot sizes map to the code letters of the table", () => {
    expect([1, 2, 8, 9, 50, 51, 280, 281, 1200, 1201, 1500, 3200, 3201, 500001].map(codeLetterOf)).toEqual(
      [null, "A", "A", "B", "D", "E", "G", "H", "J", "K", "K", "K", "L", "Q"]
    );
  });

  test("the photo's sheet: 1500 packed at AQL 1.5 / 4.0 -> 125 checked, 0 / 5 / 10 allowed", () => {
    expect(samplingOf(1500, "1.5", "4.0")).toEqual({ letter: "K", sampleSize: 125, allowedCritical: 0, allowedMajor: 5, allowedMinor: 10 });
  });

  test("accept numbers follow Table II-A, arrows taken to the next plan", () => {
    // [letter, AQL, accept number] read off the table
    const table = [
      ["J", "0.65", 1], ["J", "1.0", 2], ["J", "1.5", 3], ["J", "2.5", 5], ["J", "4.0", 7], ["J", "6.5", 10],
      ["H", "2.5", 3], ["H", "4.0", 5], ["G", "1.5", 1], ["G", "6.5", 5],
      ["L", "1.5", 7], ["L", "2.5", 10], ["L", "4.0", 14], ["M", "2.5", 14], ["M", "4.0", 21], ["N", "2.5", 21],
      ["D", "1.5", 0], ["E", "1.5", 0], ["F", "1.5", 1], ["E", "2.5", 1], ["A", "2.5", 0], ["Q", "4.0", 21],
    ];
    table.forEach(([letter, aql, ac]) => expect([letter, aql, acceptNumberOf(letter, aql)]).toEqual([letter, aql, ac]));
  });

  test("a lot smaller than the sample is checked in full; no packed qty, no plan", () => {
    expect(samplingOf(1, "2.5", "4.0")).toMatchObject({ sampleSize: 1, allowedMajor: 0 });
    expect(samplingOf(4, "2.5", "4.0")).toMatchObject({ letter: "A", sampleSize: 2 });
    expect(samplingOf("", "2.5", "4.0")).toBeNull();
  });

  test("effectiveSampling uses the table unless changed by hand", () => {
    const base = { aqlMajor: "1.5", aqlMinor: "4.0", manual: false, sampleSize: "", allowedCritical: "", allowedMajor: "", allowedMinor: "" };
    expect(effectiveSampling(base, "1500")).toMatchObject({ sampleSize: "125", allowedMajor: "5", allowedMinor: "10" });
    expect(effectiveSampling({ ...base, manual: true, sampleSize: "200" }, "1500").sampleSize).toBe("200");
  });
});

describe("defects, result and cartons", () => {
  test("totals and the suggested result", () => {
    const totals = totalsOf([{ critical: "", major: "1", minor: "" }, { major: "", minor: "2" }, { major: 1 }]);
    expect(totals).toEqual({ critical: 0, major: 2, minor: 2 });
    expect(suggestedResultOf(totals, { critical: 0, major: 5, minor: 10 })).toBe("PASS");
    expect(suggestedResultOf({ ...totals, critical: 1 }, { critical: 0, major: 5, minor: 10 })).toBe("FAIL");
    expect(suggestedResultOf({ ...totals, minor: 11 }, { critical: 0, major: 5, minor: 10 })).toBe("FAIL");
    expect(isBlankRow({ defectName: " ", critical: "", major: "", minor: "" })).toBe(true);
  });

  test("carton numbers: groups by '/', numbers in range, no repeats in a group", () => {
    expect(parseCartonNumbers("1,4,6,10,11 / 1,4,11,14,15", 25)).toEqual({ groups: [[1, 4, 6, 10, 11], [1, 4, 11, 14, 15]], count: 10 });
    expect(parseCartonNumbers("3 7  9", 25).count).toBe(3);
    expect(parseCartonNumbers("", 25)).toEqual({ groups: [], count: 0 });
    expect(parseCartonNumbers("1, 26", 25).error).toBe("Carton 26 is more than the 25 cartons");
    expect(parseCartonNumbers("2, 2", 25).error).toBe("Carton 2 is entered twice");
    expect(parseCartonNumbers("2, x", 25).error).toBe('"x" is not a carton number');
    expect(parseCartonNumbers("0", 25).error).toBe("Carton numbers start at 1");
  });

  test("about the square root of the cartons is drawn, all different and in range", () => {
    expect([1, 4, 25, 26, 100].map(suggestedCartonsOf)).toEqual([1, 2, 5, 6, 10]);
    const drawn = pickCartons(25, 5);
    expect(drawn).toHaveLength(5);
    expect(new Set(drawn).size).toBe(5);
    expect(drawn.every((n) => n >= 1 && n <= 25)).toBe(true);
    expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    expect(pickCartons(3, 10)).toEqual([1, 2, 3]);
  });

  test("the sheet has 13 particulars with unique keys", () => {
    expect(PARTICULARS).toHaveLength(13);
    expect(new Set(PARTICULARS.map((p) => p.key)).size).toBe(13);
  });
});

test("List shows the audits with their result", async () => {
  renderScreen();
  expect(await screen.findByText("05-12-2026")).toBeTruthy();
  ["Audit Date", "PO No", "Style", "Buyer", "Round", "Packed Qty", "Checked", "Defects C / Ma / Mi", "Cartons", "Result"].forEach((h) =>
    expect(screen.getAllByText(h).length).toBeGreaterThan(0)
  );
  expect(screen.getByText("0 / 2 / 2")).toBeTruthy();
  expect(screen.getByText("First")).toBeTruthy();
  expect(screen.getByText("PASS", { selector: "span" })).toBeTruthy();
});

test("Add screen: inspector and today filled; sampling, totals and result follow the entries", async () => {
  await openAdd();
  expect(screen.getByLabelText("Audit Date").value).toBe(today());
  expect(screen.getByPlaceholderText("Inspector").value).toBe("VINOTH");
  expect(pressed("Shipment SEA")).toBe("true");
  expect(pressed("Audit Round First")).toBe("true");

  await fillHeader();
  // the style's description fills an empty Style Name
  expect(screen.getByPlaceholderText("Style Name").value).toBe("GRANDEUR POLO");
  expect(screen.getByLabelText("Total Pieces Checked").value).toBe("125");
  expect(screen.getByTestId("sampling-note").textContent).toContain("code letter K");

  // Category: the compact list of categories, filtered as typed; any text can still be typed
  fireEvent.click(screen.getByLabelText("Category"));
  const categoryList = () => within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
  expect(categoryList()).toEqual(CATEGORIES);
  type("Category", "gi");
  expect(categoryList()).toEqual(["GIRLS"]);
  fireEvent.mouseDown(within(screen.getByRole("listbox")).getByRole("option", { name: "GIRLS" }));
  expect(screen.getByLabelText("Category").value).toBe("GIRLS");
  expect(screen.queryByRole("listbox")).toBeNull();

  fillDefects();
  expect(screen.getByLabelText("Defect type 1").value).toBe("OIL STAIN");
  expect(["critical", "major", "minor"].map((k) => screen.getByTestId(`observed-${k}`).textContent)).toEqual(["0", "2", "2"]);
  expect(["critical", "major", "minor"].map((k) => screen.getByTestId(`allowed-${k}`).textContent)).toEqual(["0", "5", "10"]);
  expect(pressed("PASS")).toBe("true");

  // counts take whole numbers only
  type("Major 1", "1.5");
  expect(screen.getByLabelText("Major 1").value).toBe("1");

  // a higher AQL allows more; a critical defect fails the lot
  fireEvent.change(screen.getByLabelText("AQL (Major)"), { target: { value: "2.5" } });
  expect(screen.getByTestId("allowed-major").textContent).toBe("7");
  type("Critical 1", "1");
  expect(pressed("FAIL")).toBe("true");
  type("Critical 1", "");

  // changing a sampling value by hand keeps it, until "Use AQL table"
  type("Total Pieces Checked", "200");
  expect(screen.getByTestId("sampling-note").textContent).toContain("Changed by hand");
  fireEvent.click(screen.getByText("Use AQL table"));
  expect(screen.getByLabelText("Total Pieces Checked").value).toBe("125");

  // cartons: count drawn follows the numbers; errors show; AIR adds its own row
  type("SEA cartons", "25");
  type("SEA carton numbers", "1,4,6,10,11 / 1,4,11,14,15");
  expect(screen.getByTestId("sea-drawn").textContent).toBe("10");
  type("SEA carton numbers", "1, 30");
  expect(screen.getByText("Carton 30 is more than the 25 cartons")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Draw SEA cartons"));
  expect(screen.getByTestId("sea-drawn").textContent).toBe("5");
  fireEvent.click(screen.getByRole("button", { name: "Shipment AIR" }));
  type("AIR cartons", "4");
  expect(screen.getByTestId("total-cartons").textContent).toContain("29");
});

test("Validation: required fields, defect rows, cartons, PASS over the allowance; nothing is sent", async () => {
  await openAdd();
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  await fillHeader();
  type("Major 1", "2");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("Defect 1: enter the defect type")).toBeTruthy();

  type("Defect type 1", "oil stain");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("SEA: number of cartons is required")).toBeTruthy();

  type("SEA cartons", "25");
  type("SEA carton numbers", "4, 4");
  fireEvent.click(screen.getByText("Save"));
  expect(await screen.findByText("SEA: Carton 4 is entered twice")).toBeTruthy();

  type("SEA carton numbers", "4, 9");
  type("Major 1", "6");
  fireEvent.click(screen.getByRole("button", { name: "PASS" }));
  fireEvent.click(screen.getByText("Save"));
  expect(
    await screen.findByText("Defects are over the allowed count: write in General Comments why the lot is passed")
  ).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Save: confirmation, then POST of the sheet with only the filled defect rows", async () => {
  await openAdd();
  await fillHeader();
  fillDefects();
  fireEvent.click(screen.getByText("Add Defect"));
  fireEvent.click(screen.getByLabelText("Carton Sticker"));
  fireEvent.click(screen.getByLabelText("HTL"));
  type("SEA cartons", "25");
  type("SEA carton numbers", "1,4,6,10,11 / 1,4,11,14,15");
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({
    companyId: "1", branchId: "1", auditDate: today(), bySea: true, byAir: false,
    supplierName: "BVK-2", buyerName: "TAG", poNumber: "1901", styleNo: "TM-110", styleName: "GRANDEUR POLO",
    inspectorName: "VINOTH", inspectorUserId: 1, auditRound: 1, orderQty: "1490", packedQty: "1500",
    colours: "CLASSIC NAVY, IRON GREY", particulars: ["CARTON_STICKER", "HTL"],
    aqlMajor: "1.5", aqlMinor: "4.0", sampleSize: "125", allowedCritical: "0", allowedMajor: "5", allowedMinor: "10",
    seaCartonCount: "25", seaCartonNumbers: "1,4,6,10,11 / 1,4,11,14,15", airCartonCount: "", airCartonNumbers: "",
    result: "PASS",
  });
  expect(bodies[0].defects).toEqual([
    { defectName: "OIL STAIN", critical: "", major: "1", minor: "" },
    { defectName: "PRESSING MARK", critical: "", major: "", minor: "2" },
    { defectName: "SKIP STITCH", critical: "", major: "1", minor: "" },
  ]);
  expect(await screen.findByText("+ Add New Report")).toBeTruthy();
});

test("View is read-only with Print; Edit loads the sheet, keeps HOLD and PUTs the change", async () => {
  renderScreen();
  await screen.findByText("05-12-2026");
  fireEvent.click(screen.getAllByTitle("View")[0]);
  expect(await screen.findByText("View Report")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Defect type 2").value).toBe("PRESSING MARK"));
  expect(screen.getByLabelText("Minor 2").value).toBe("2");
  expect(screen.getByLabelText("Defect type 1").readOnly).toBe(true);
  expect(screen.getByLabelText("SEA carton numbers").value).toBe("1,4,6,10,11 / 1,4,11,14,15");
  expect(screen.getByTestId("sea-drawn").textContent).toBe("10");
  expect(screen.getByLabelText("HTL").checked).toBe(true);
  expect(screen.getByLabelText("Main Mark").checked).toBe(false);
  expect(screen.getByTestId("sampling-note").textContent).not.toContain("Changed by hand");
  expect(pressed("PASS")).toBe("true");
  expect(screen.queryByText("Add Defect")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Print" }));
  await waitFor(() => expect(printReport).toHaveBeenCalledWith(expect.objectContaining({ id: 1, poNumber: "1901" })));

  fireEvent.click(screen.getByText("Edit"));
  fireEvent.click(screen.getByRole("button", { name: "HOLD" }));
  fireEvent.click(screen.getByText("Update"));
  fireEvent.click(await screen.findByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /finalInspectionReport/1"));
  expect(bodies[0]).toMatchObject({ result: "HOLD", sampleSize: "125", allowedMajor: "5", orderQty: "1490" });
  expect(bodies[0].defects).toHaveLength(3);
});
