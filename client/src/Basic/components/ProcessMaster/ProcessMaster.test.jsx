import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ToastContainer } from "react-toastify";
import store from "../../../redux/store";
import ProcessApi from "../../../redux/uniformService/ProcessMasterService";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import ProcessMaster from "./index";

// react-secure-storage fingerprints a canvas, which jsdom does not have. The form modal only allows
// saving in an active fin year and with the save permission, so report both.
jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (String(key).endsWith("userCompanyId")) return "1";
      return null;
    },
    setItem: () => {},
    removeItem: () => {},
  },
}));

let rows;
let calls;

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

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  store.dispatch(ProcessApi.util.resetApiState());
  rows = [
    { id: 1, name: "CUTTING", code: "CUT", active: true },
    { id: 2, name: "STITCHING", code: "STI", active: false },
  ];
  calls = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    calls.push(`${method} ${path}`);

    if (method === "GET" && path === "/process") return json({ statusCode: 0, data: rows });
    const one = path.match(/^\/process\/(\d+)$/);
    if (method === "GET" && one) {
      return json({ statusCode: 0, data: { ...rows.find((r) => r.id === Number(one[1])), childRecord: 0 } });
    }
    if (method === "POST" && path === "/process") {
      return readBody(req, init).then((raw) => {
        const created = { ...JSON.parse(raw), id: 3 };
        rows = [...rows, created];
        calls.push(`BODY ${raw}`);
        return json({ statusCode: 0, data: created });
      });
    }
    if (method === "PUT" && one) {
      return readBody(req, init).then((raw) => {
        const body = JSON.parse(raw);
        rows = rows.map((r) => (r.id === Number(one[1]) ? { ...r, ...body } : r));
        calls.push(`BODY ${raw}`);
        return json({ statusCode: 0, data: rows.find((r) => r.id === Number(one[1])) });
      });
    }
    if (method === "DELETE" && one) {
      rows = rows.filter((r) => r.id !== Number(one[1]));
      return json({ statusCode: 0, data: {} });
    }
    return json({ statusCode: 0, data: [] });
  });
});

const renderScreen = () =>
  render(
    <Provider store={store}>
      <ProcessMaster />
      <ConfirmDialogHost />
      <ToastContainer />
    </Provider>
  );

const bodyOf = (prefix) => JSON.parse(calls.find((c) => c.startsWith("BODY ")).slice(5));

test("lists processes with S.No, Name, Code, Status and Edit / Delete actions", async () => {
  renderScreen();
  expect(await screen.findByText("CUTTING")).toBeTruthy();
  ["S.No", "Name", "Code", "Status"].forEach((h) => expect(screen.getByText(h)).toBeTruthy());
  expect(screen.getByText("STITCHING")).toBeTruthy();
  expect(screen.getByText("CUT")).toBeTruthy();
  expect(screen.getAllByTitle("Edit")).toHaveLength(2);
  expect(screen.getAllByLabelText("Delete")).toHaveLength(2);
  // one list request only
  expect(calls.filter((c) => c === "GET /process")).toHaveLength(1);
});

test("Name and Code are mandatory; a duplicate name or code is rejected before any save", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Process"));
  fireEvent.click(await screen.findByText(/Save & close/i));
  expect(await screen.findByText("Please fill all required fields...!")).toBeTruthy();

  fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "cutting" } });
  fireEvent.change(screen.getByPlaceholderText("Code"), { target: { value: "NEW" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  expect(await screen.findByText("The Process Name already exists.")).toBeTruthy();

  fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "FINISHING" } });
  fireEvent.change(screen.getByPlaceholderText("Code"), { target: { value: "sti" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  expect(await screen.findByText("The Process Code already exists.")).toBeTruthy();

  expect(calls.some((c) => c.startsWith("POST"))).toBe(false);
});

test("Add: confirmation popup, then POST with upper-cased name/code and the list refreshes", async () => {
  renderScreen();
  fireEvent.click(await screen.findByText("+ Add New Process"));
  fireEvent.change(await screen.findByPlaceholderText("Name"), { target: { value: "Finishing" } });
  fireEvent.change(screen.getByPlaceholderText("Code"), { target: { value: "fin" } });
  fireEvent.click(screen.getByText(/Save & close/i));

  expect(await screen.findByText("Are you sure you want to save the details?")).toBeTruthy();
  expect(calls.some((c) => c.startsWith("POST"))).toBe(false); // nothing sent before confirming
  fireEvent.click(screen.getByText("Yes, Save"));

  await waitFor(() => expect(calls.filter((c) => c.startsWith("POST"))).toHaveLength(1));
  expect(bodyOf()).toMatchObject({ name: "FINISHING", code: "FIN", active: true, companyId: "1" });
  expect(await screen.findByText("FINISHING")).toBeTruthy();
  expect(calls.filter((c) => c === "GET /process")).toHaveLength(2);
});

test("Edit: loads the record, confirms, then PUTs the change", async () => {
  renderScreen();
  await screen.findByText("CUTTING");
  fireEvent.click(screen.getAllByTitle("Edit")[0]);
  const nameInput = await screen.findByDisplayValue("CUTTING");
  fireEvent.change(nameInput, { target: { value: "Cutting Room" } });
  fireEvent.click(screen.getByText(/Save & close/i));

  expect(await screen.findByText("Are you sure you want to update the details?")).toBeTruthy();
  fireEvent.click(screen.getByText("Yes, Update"));

  await waitFor(() => expect(calls).toContain("PUT /process/1"));
  expect(bodyOf()).toMatchObject({ name: "CUTTING ROOM", code: "CUT" });
  expect(await screen.findByText("CUTTING ROOM")).toBeTruthy();
});

test("Delete: confirmation popup, then DELETE and the row disappears; Cancel sends nothing", async () => {
  renderScreen();
  await screen.findByText("CUTTING");

  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  expect(await screen.findByText("Are you sure you want to delete this record?")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  await waitFor(() => expect(screen.queryByText("Are you sure you want to delete this record?")).toBeNull());
  expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);

  fireEvent.click(screen.getAllByLabelText("Delete")[0]);
  fireEvent.click(await screen.findByText("Yes, Delete"));
  await waitFor(() => expect(calls).toContain("DELETE /process/1"));
  await waitFor(() => expect(screen.queryByText("CUTTING")).toBeNull());
  expect(await screen.findByText("STITCHING")).toBeTruthy();
  expect(within(document.body).queryByText("CUT")).toBeNull();
});
