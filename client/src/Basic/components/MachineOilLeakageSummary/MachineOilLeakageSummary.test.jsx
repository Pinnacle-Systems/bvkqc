import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useGetOilLeakageReportQuery } from "../../../redux/services/MachineOilLeakageService";
import MachineOilLeakageSummary from "./index";
import { exportExcel, buildSheetRows } from "./exportExcel";
import { buildGroups, totalsOf, withLeakRate } from "./reportData";

jest.mock("react-secure-storage", () => ({ __esModule: true, default: { getItem: () => "1" } }));
jest.mock("../../../redux/services/MachineOilLeakageService", () => ({ useGetOilLeakageReportQuery: jest.fn() }));
jest.mock("../Loader", () => () => null);
jest.mock("../../../Inputs", () => ({
  DropdownInputWithSearchNew: ({ options, value, setValue, placeholder }) => (
    <select aria-label={placeholder} value={value} onChange={(e) => setValue(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.show}</option>)}
    </select>
  ),
}));
jest.mock("./exportExcel", () => ({ ...jest.requireActual("./exportExcel"), exportExcel: jest.fn() }));

const machine = (machineId, name, line, branch, counts = {}) => {
  const row = {
    machineId, name, code: `C${machineId}`, machineActive: true,
    lineId: line, lineName: line ? "LINE 1" : "", branchId: branch, branchName: branch ? `UNIT ${branch}` : "",
    noLeak: 0, leak: 0, underRepair: 0, notRunning: 0, lastStatus: "", lastCheckedDate: "", lastCheckedBy: "",
    lastLeakDate: "", entries: [], ...counts,
  };
  row.checked = row.noLeak + row.leak + row.underRepair + row.notRunning;
  row.pending = 4 - row.checked;
  return row;
};
const ROWS = [
  machine(1, "OVERLOCK", 11, 1, { noLeak: 3, leak: 1, lastStatus: "LEAK", entries: [{ date: "2026-12-02", status: "LEAK", by: "vinoth" }] }),
  machine(2, "FLATLOCK", 22, 2, { leak: 2, lastStatus: "LEAK" }),
  machine(3, "IRON", null, null),
];

beforeEach(() => {
  jest.clearAllMocks();
  useGetOilLeakageReportQuery.mockReturnValue({
    currentData: { statusCode: 0, data: { fromDate: "2026-12-01", toDate: "2026-12-04", days: 4, rows: ROWS } },
    refetch: jest.fn(),
  });
  render(<MachineOilLeakageSummary />);
});

const table = () => screen.getByRole("table");
const header = (name) => within(table()).getByRole("columnheader", { name });

test("groups by branch and line at first, including machines without a line", () => {
  expect(within(table()).getByText("UNIT 1")).toBeTruthy();
  expect(within(table()).getByText("No Branch")).toBeTruthy();
  expect(within(table()).getByText("IRON")).toBeTruthy();
});

test("dragging a header to the bar groups by it; the x removes the group", () => {
  const bar = screen.getByTestId("group-bar");
  fireEvent.dragStart(header("Last Status"));
  fireEvent.dragOver(bar);
  fireEvent.drop(bar);
  expect(within(bar).getByLabelText("Remove Last Status group")).toBeTruthy();
  fireEvent.click(within(bar).getByLabelText("Remove Branch group"));
  expect(header("Branch")).toBeTruthy();
});

test("dragging a header onto another one moves the column", () => {
  fireEvent.dragStart(header("Leak"));
  fireEvent.dragOver(header("Machine Name / Type"));
  fireEvent.drop(header("Machine Name / Type"));
  const names = within(table()).getAllByRole("columnheader").map((h) => h.textContent);
  expect(names.indexOf("Leak")).toBe(names.indexOf("Machine Name / Type") - 1);
});

test("branch filter, cards and collapse narrow the list", () => {
  fireEvent.change(screen.getByLabelText("Search branch"), { target: { value: "1" } });
  expect(within(table()).queryByText("FLATLOCK")).toBeNull();
  fireEvent.change(screen.getByLabelText("Search branch"), { target: { value: "" } });
  fireEvent.click(screen.getByText("Machines With Leak"));
  expect(within(table()).queryByText("IRON")).toBeNull();
  expect(within(table()).getByText("FLATLOCK")).toBeTruthy();
  fireEvent.click(screen.getByText("Collapse All"));
  expect(within(table()).queryByText("FLATLOCK")).toBeNull();
});

test("opening a machine shows its daily marks", () => {
  fireEvent.click(screen.getByLabelText("Daily marks of OVERLOCK C1"));
  expect(screen.getByTitle("02/12/2026: Leak (vinoth)")).toBeTruthy();
  expect(screen.getByTitle("03/12/2026: Not Checked")).toBeTruthy();
});

test("Excel gets what is on screen", () => {
  fireEvent.click(screen.getByText("Machines With Leak"));
  fireEvent.click(screen.getByText("Download Excel"));
  const [report] = exportExcel.mock.calls[0];
  expect(report.rows).toHaveLength(2);
  const lines = buildSheetRows(report);
  const leak = lines[3].cells.indexOf("Leak");
  expect(lines[lines.length - 1].cells[leak]).toBe(3);
});

test("group order follows a count sort, and leak % is of the days checked", () => {
  const rows = ROWS.map(withLeakRate);
  const labels = (direction) => buildGroups(rows, ["branch"], { key: "leakRate", direction }).map((g) => g.label);
  expect(labels("desc")).toEqual(["UNIT 2", "UNIT 1", "No Branch"]);
  expect(labels("asc")).toEqual(["UNIT 1", "UNIT 2", "No Branch"]);
  expect(totalsOf(rows).leakRate).toBe(50);
});
