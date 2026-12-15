import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Mastertable from "./Mastertable";

// Employee Master (and other older masters) list through this table. Same rule as CompactMasterTable:
// a row the list API marks hasChildRecords gets a disabled Delete icon with a tooltip.
const data = [
  { id: 1, name: "ASHA", hasChildRecords: true },
  { id: 2, name: "RAVI", hasChildRecords: false },
];

const renderTable = (onDelete) =>
  render(
    <Mastertable
      header="Employees list"
      searchValue=""
      setSearchValue={() => {}}
      tableHeaders={["S.No", "Name"]}
      tableDataNames={["dataObj.name"]}
      data={data}
      onDataClick={() => {}}
      setReadOnly={() => {}}
      deleteData={() => {}}
      onDelete={onDelete}
    />
  );

beforeEach(() => {
  jest.spyOn(console, "log").mockImplementation(() => {}); // the table logs its props
});
afterEach(() => jest.restoreAllMocks());

test("disables Delete with a tooltip for rows with child records; other rows still delete", () => {
  const onDelete = jest.fn();
  renderTable(onDelete);

  const blocked = screen.getByLabelText("Delete (disabled: child records exist)");
  expect(blocked.disabled).toBe(true);
  expect(screen.getAllByText("Cannot delete. Child records exist.")).toHaveLength(1);

  fireEvent.click(blocked);
  expect(onDelete).not.toHaveBeenCalled();

  fireEvent.click(screen.getByLabelText("Delete"));
  expect(onDelete).toHaveBeenCalledWith(2);
});
