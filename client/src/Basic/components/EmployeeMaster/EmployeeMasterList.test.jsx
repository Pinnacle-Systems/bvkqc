import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ToastContainer } from "react-toastify";
import store from "../../../redux/store";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import EmployeeMaster from "./index";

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

const employees = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  regNo: `MAX/EMP/${i + 1}`,
  biometricNo: `00${i + 1}`,
  name: i === 0 ? "LOGESHWARAN S" : `EMPLOYEE ${i + 1}`,
  gender: i % 2 ? "FEMALE" : "MALE",
  mobile: `90000000${String(i).padStart(2, "0")}`,
  email: `emp${i + 1}@mail.com`,
  active: i !== 1,
  hasChildRecords: i === 2,
  EmployeeCategory: { name: i === 0 ? "ADM-MANAGER" : "IT MANAGER" },
}));

let calls;
let postReply;
let posted;
beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  calls = [];
  posted = [];
  postReply = { statusCode: 0, data: { id: 21 } };
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const u = new URL(req.url);
    calls.push(`${method} ${u.pathname}${u.search}`);
    if (method === "POST" && u.pathname === "/employees") {
      posted.push(Object.fromEntries((init?.body ?? req.body ?? req._bodyInit).entries()));
      return json(postReply);
    }
    if (method === "GET" && u.pathname === "/employees") return json({ statusCode: 0, data: employees });
    return json({ statusCode: 0, data: [] });
  });
});

const renderScreen = () =>
  render(
    <Provider store={store}>
      <EmployeeMaster />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

test("Employee list uses the Machine Master layout: header, filters, all columns, actions, footer pagination", async () => {
  renderScreen();
  expect(await screen.findByText("LOGESHWARAN S")).toBeTruthy();

  expect(screen.getByText("Employee Master", { selector: "h1" })).toBeTruthy();
  expect(screen.getByText("+ Add New Employee")).toBeTruthy();

  const head = Array.from(document.querySelectorAll("th")).map((h) => h.textContent);
  ["S.No", "Employee Id", "Employee name", "Bio Metric Number", "Employee Category", "Gender", "Contact", "Email", "Employee status", "Actions"]
    .forEach((h) => expect(head.some((t) => t.toUpperCase().startsWith(h.toUpperCase()))).toBe(true));
  expect(screen.getAllByPlaceholderText("SEARCH...")).toHaveLength(7);

  // cells carry the employee fields, with the category flattened from EmployeeCategory
  expect(screen.getByText("MAX/EMP/1")).toBeTruthy();
  expect(screen.getByText("ADM-MANAGER")).toBeTruthy();
  expect(screen.getByText("emp1@mail.com")).toBeTruthy();

  // View / Edit / Delete on every row; the row with child records has Delete disabled
  expect(screen.getAllByTitle("View")).toHaveLength(16);
  expect(screen.getAllByTitle("Edit")).toHaveLength(16);
  expect(screen.getAllByLabelText("Delete")).toHaveLength(15);
  expect(screen.getAllByLabelText("Delete (disabled: child records exist)")).toHaveLength(1);

  // bottom pagination: 16 rows per page of 20
  expect(screen.getByText("Showing 1 to 16 of 20 entries")).toBeTruthy();
  fireEvent.click(screen.getByTitle("Next"));
  expect(screen.getByText("Showing 17 to 20 of 20 entries")).toBeTruthy();

  // one list request, no duplicates from the table
  expect(calls.filter((c) => c.startsWith("GET /employees?"))).toHaveLength(1);
});

test("column filters narrow the list; status filter works", async () => {
  renderScreen();
  await screen.findByText("LOGESHWARAN S");
  const [, name, , category] = screen.getAllByPlaceholderText("SEARCH...");
  fireEvent.change(name, { target: { value: "logesh" } });
  expect(screen.getByText("Showing 1 to 1 of 1 entries")).toBeTruthy();
  fireEvent.change(name, { target: { value: "" } });
  fireEvent.change(category, { target: { value: "adm" } });
  expect(screen.getByText("Showing 1 to 1 of 1 entries")).toBeTruthy();
  fireEvent.change(category, { target: { value: "" } });

  fireEvent.change(screen.getByDisplayValue("All"), { target: { value: "inactive" } });
  expect(screen.getByText("Showing 1 to 1 of 1 entries")).toBeTruthy();
});

test("row Delete asks for confirmation and deletes that employee; View opens the form", async () => {
  renderScreen();
  await screen.findByText("LOGESHWARAN S");
  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  expect(await screen.findByText("Are you sure you want to delete this record?")).toBeTruthy();
  fireEvent.click(screen.getByText("Yes, Delete"));
  await waitFor(() => expect(calls).toContain("DELETE /employees/1"));

  fireEvent.click((await screen.findAllByTitle("View"))[0]);
  expect(await screen.findByText("Employee Master", { selector: "h2" })).toBeTruthy();
});

test("Cards view is still available", async () => {
  renderScreen();
  await screen.findByText("LOGESHWARAN S");
  fireEvent.click(screen.getByText("Cards"));
  expect(await screen.findAllByText("Department")).not.toHaveLength(0);
  expect(screen.queryByText(/Showing 1 to/)).toBeNull();
  fireEvent.click(screen.getByText("Table"));
  expect(await screen.findByText(/Showing 1 to 16/)).toBeTruthy();
});

test("Only Full Name and Bio Metric Number are mandatory; a repeated number keeps the form open", async () => {
  renderScreen();
  await screen.findByText("LOGESHWARAN S");
  fireEvent.click(screen.getByText("+ Add New Employee"));
  fireEvent.click(await screen.findByText("Save & Exit"));
  expect(await screen.findByText("Name is required")).toBeTruthy();
  expect(screen.getByText("Bio Metric Number is required")).toBeTruthy();
  ["Gender", "Employee Category", "Department", "Mobile No"].forEach((f) =>
    expect(screen.queryByText(`${f} is required`)).toBeNull()
  );
  expect(posted).toHaveLength(0);

  fireEvent.change(screen.getByPlaceholderText("Full Name"), { target: { value: "NEW PERSON" } });
  fireEvent.change(screen.getByPlaceholderText("Bio Metric Number"), { target: { value: "0042" } });

  postReply = { statusCode: 1, message: "Bio Metric Number Already exists" };
  fireEvent.click(screen.getByText("Save & Exit"));
  fireEvent.click(await screen.findByText("Yes, Save"));
  expect(await screen.findByText("Bio Metric Number Already exists")).toBeTruthy();
  expect(screen.getByPlaceholderText("Bio Metric Number").value).toBe("0042");

  postReply = { statusCode: 0, data: { id: 21 } };
  await waitFor(() => expect(screen.queryByText("Yes, Save")).toBeNull());
  fireEvent.click(screen.getByText("Save & Exit"));
  fireEvent.click(await screen.findByText("Yes, Save"));
  await waitFor(() => expect(screen.queryByPlaceholderText("Bio Metric Number")).toBeNull());
  expect(posted).toHaveLength(2);
  expect(posted[1]).toMatchObject({ name: "NEW PERSON", biometricNo: "0042" });
});
