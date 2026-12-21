import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import StyleMaster from "./index";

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

let styles;
let sent;

const json = (body) =>
  Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    clone() { return this; },
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  });

beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  styles = [
    { id: 1, styleNo: "66655", description: "MENS POLO", active: true },
    { id: 2, styleNo: "PL-1", description: null, active: false },
  ];
  sent = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const method = (req.method || "GET").toUpperCase();
    const path = new URL(req.url).pathname;
    if (method === "POST" || method === "PUT") {
      const read = req.text ? req.text() : Promise.resolve(init?.body);
      return read.then((raw) => {
        const body = JSON.parse(raw);
        sent.push({ method, path, body });
        if (body.styleNo === "66655" && method === "POST") return json({ statusCode: 1, message: "Style No already exists" });
        return json({ statusCode: 0, data: { id: 3, ...body } });
      });
    }
    if (path === "/style/1") return json({ statusCode: 0, data: { ...styles[0], childRecord: 0 } });
    if (path === "/style") return json({ statusCode: 0, data: styles });
    return json({ statusCode: 0, data: [] });
  });
});

const renderPage = () =>
  render(
    <Provider store={store}>
      <StyleMaster />
      <ConfirmDialogHost />
    </Provider>
  );

test("list shows Style No, Description and Status", async () => {
  renderPage();
  expect(await screen.findByText("66655")).toBeTruthy();
  expect(screen.getByText("MENS POLO")).toBeTruthy();
  expect(screen.getByText("PL-1")).toBeTruthy();
  ["S.No", "Style No", "Description", "Status"].forEach((h) => expect(screen.getAllByText(h).length).toBeGreaterThan(0));
});

test("Style No is required: nothing is sent without it", async () => {
  renderPage();
  fireEvent.click(await screen.findByText("+ Add New Style"));
  fireEvent.click(screen.getByText(/Save & close/i));
  expect(await screen.findByText("Style No is required")).toBeTruthy();
  expect(screen.queryByText("Yes, Save")).toBeNull();
  expect(sent).toHaveLength(0);
});

test("saving sends style no, description, status and company", async () => {
  renderPage();
  fireEvent.click(await screen.findByText("+ Add New Style"));
  fireEvent.change(screen.getByPlaceholderText("Style No"), { target: { value: " crc-123 " } });
  fireEvent.change(screen.getByPlaceholderText("e.g. MENS POLO T-SHIRT"), { target: { value: "ladies top" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    method: "POST",
    path: "/style",
    body: { styleNo: "CRC-123", description: "LADIES TOP", active: true, companyId: "1" },
  });
  await waitFor(() => expect(screen.queryByText("Add New Style")).toBeNull());
});

test("a duplicate from the server keeps the form open", async () => {
  renderPage();
  fireEvent.click(await screen.findByText("+ Add New Style"));
  fireEvent.change(screen.getByPlaceholderText("Style No"), { target: { value: "66655" } });
  fireEvent.click(screen.getByText(/Save & close/i));
  fireEvent.click(await screen.findByText("Yes, Save"));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(screen.getByText("Add New Style")).toBeTruthy();
  expect(screen.getByPlaceholderText("Style No").value).toBe("66655");
});
