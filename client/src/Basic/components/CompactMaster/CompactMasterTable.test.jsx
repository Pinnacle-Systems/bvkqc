import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CompactMasterTable from "./CompactMasterTable";

const columns = [
  { key: "sno", header: "S.No", width: 70, type: "sno" },
  { key: "name", header: "Country Name", width: 200, type: "text", searchable: true },
  { key: "active", header: "Status", width: 97, type: "status" },
];

const data = [
  { id: 1, name: "INDIA", active: true, hasChildRecords: true },
  { id: 2, name: "USA", active: true, hasChildRecords: false },
  { id: 3, name: "OLD", active: true }, // masters whose list API has no flag keep working as before
];

const renderTable = (onDelete) =>
  render(
    <CompactMasterTable
      columns={columns}
      data={data}
      onDataClick={() => {}}
      setReadOnly={() => {}}
      deleteData={() => {}}
      onDelete={onDelete}
    />
  );

describe("CompactMasterTable delete icon", () => {
  test("rows with child records get a disabled icon and a tooltip; others stay enabled", () => {
    renderTable(jest.fn());
    const disabled = screen.getAllByLabelText("Delete (disabled: child records exist)");
    expect(disabled).toHaveLength(1);
    expect(disabled[0].disabled).toBe(true);
    expect(screen.getAllByText("Cannot delete. Child records exist.")).toHaveLength(1);
    expect(screen.getAllByLabelText("Delete")).toHaveLength(2);
    screen.getAllByLabelText("Delete").forEach((b) => expect(b.disabled).toBe(false));
  });

  test("clicking the disabled icon does nothing; enabled icons still delete the row", () => {
    const onDelete = jest.fn();
    renderTable(onDelete);
    fireEvent.click(screen.getByLabelText("Delete (disabled: child records exist)"));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByLabelText("Delete")[0]);
    expect(onDelete).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getAllByLabelText("Delete")[1]);
    expect(onDelete).toHaveBeenCalledWith(3);
  });
});

describe("CompactMasterTable swatch column", () => {
  test("renders a colour chip from the hex and a hatched chip when it is empty", () => {
    render(
      <CompactMasterTable
        columns={[
          { key: "hex", header: "Color", width: 80, type: "swatch" },
          { key: "name", header: "Name", width: 200, type: "text" },
        ]}
        data={[
          { id: 1, name: "RED", hex: "#FF0000" },
          { id: 2, name: "NONE", hex: null },
        ]}
        onDataClick={() => {}}
        setReadOnly={() => {}}
        deleteData={() => {}}
      />
    );
    const [red, none] = screen.getAllByTestId("swatch");
    expect(red.getAttribute("title")).toBe("#FF0000");
    expect(red.style.background).toMatch(/rgb\(255, 0, 0\)|#FF0000/i);
    expect(none.getAttribute("title")).toBe("No colour");
    // jsdom drops gradient backgrounds, so only check that no solid colour was applied
    expect(none.style.background).not.toMatch(/rgb/);
  });
});
