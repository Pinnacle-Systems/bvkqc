import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LineMaster from "./index";

const mockSave = jest.fn();
let mockLine;
jest.mock("react-secure-storage", () => ({ __esModule: true, default: { getItem: () => "1" } }));
jest.mock("../../../redux/services/LineMasterService", () => {
  const save = (body) => ({ unwrap: async () => { mockSave(body); return { statusCode: 0, data: { id: 9 } }; } });
  const list = { data: { data: [] } };
  return {
    useGetLineMasterQuery: () => list,
    useGetLineMasterByIdQuery: () => mockLine,
    useAddLineMasterMutation: () => [save],
    useUpdateLineMasterMutation: () => [save],
    useDeleteLineMasterMutation: () => [save],
  };
});
jest.mock("../../../redux/services/BranchMasterService", () => ({
  useGetBranchQuery: () => ({ data: { data: [{ id: 4, branchName: "UNIT 1" }, { id: 5, branchName: "UNIT 2" }] } }),
}));
jest.mock("../../../redux/services/EmployeeMasterService", () => ({
  useGetEmployeeQuery: () => ({ data: { data: [{ id: 7, name: "RAVI" }] } }),
}));

const inputs = () => screen.getAllByRole("textbox"); // Line No, Code, Line Incharge, Branch

beforeEach(() => {
  mockSave.mockClear();
  mockLine = {};
  window.confirm = () => true;
  Element.prototype.scrollIntoView = () => {}; // not available in jsdom
});

test("new line: no Line Name field, searchable branch, name saved as the line no", async () => {
  render(<LineMaster onSuccess={() => {}} />);
  expect(screen.queryByText("Line Name")).toBeNull();
  fireEvent.change(inputs()[0], { target: { value: "l1" } });
  fireEvent.change(inputs()[1], { target: { value: "c1" } });
  const branch = screen.getByPlaceholderText("Search or select branch");
  fireEvent.change(branch, { target: { value: "unit 2" } });
  expect(screen.queryByText("UNIT 1")).toBeNull();
  fireEvent.click(screen.getByText("UNIT 2"));
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(mockSave.mock.calls[0][0]).toMatchObject({ lineNo: "L1", lineName: "L1", code: "C1", branchId: 5 });
});

test("edit: an earlier own name is kept and the branch can be cleared", async () => {
  mockLine = { data: { data: { id: 3, lineNo: "L3", lineName: "OLD NAME", code: "C3", empId: 7, branchId: 4, active: true } } };
  render(<LineMaster onSuccess={() => {}} editId={3} />);
  expect(screen.getByDisplayValue("RAVI")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Clear Branch"));
  fireEvent.click(screen.getByText("Update"));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(mockSave.mock.calls[0][0]).toMatchObject({ lineName: "OLD NAME", empId: 7, branchId: "" });
});
