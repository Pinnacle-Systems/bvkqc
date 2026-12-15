import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import DefectMaster from "./index";

// react-secure-storage fingerprints a canvas, which jsdom does not have. The form modal only allows
// saving in an active fin year and with the save permission, so report both.
jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      return null;
    },
    setItem: () => {},
    removeItem: () => {},
  },
}));

// Defect Master -> Add New Defect -> Defect Group dropdown -> "+ Add New Defect Group":
// opens the real Defect Group master modal; saving it selects the new group in the defect form.
let groups;
let posted;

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
  groups = [{ id: 1, name: "GROUP1", code: "G1", active: true }];
  posted = [];
  global.fetch = jest.fn((input, init) => {
    const req = typeof input === "string" ? { url: input, method: init?.method || "GET" } : input;
    const url = req.url;
    const method = (req.method || "GET").toUpperCase();
    if (method === "POST" && /defectGroup/.test(url)) {
      const read = req.text ? req.text() : Promise.resolve(init?.body);
      return read.then((raw) => {
        const body = JSON.parse(raw);
        posted.push(body);
        const created = { id: 2, name: body.name, code: body.code, active: body.active };
        groups = [...groups, created];
        return json({ statusCode: 0, data: created });
      });
    }
    if (/defectGroup/.test(url)) return json({ statusCode: 0, data: groups });
    return json({ statusCode: 0, data: [] });
  });
});

test("Add New Defect Group from the Defect Group dropdown selects the new group", async () => {
  render(
    <Provider store={store}>
      <DefectMaster />
      <ConfirmDialogHost />
    </Provider>
  );

  fireEvent.click(await screen.findByText("+ Add New Defect"));
  fireEvent.click(await screen.findByText("Select Defect Group"));

  // search box + "+ Add New Defect Group" + existing groups
  expect(await screen.findByPlaceholderText("Search...")).toBeTruthy();
  expect(await screen.findByText("GROUP1")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "zzz" } });
  expect(screen.queryByText("GROUP1")).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "" } });

  fireEvent.click(screen.getByText("+ Add New Defect Group"));

  // the real Defect Group modal
  expect(await screen.findByText("Add New Defect Group")).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Group Name"), { target: { value: "GROUP2" } });
  const codeInputs = screen.getAllByPlaceholderText("Code");
  fireEvent.change(codeInputs[codeInputs.length - 1], { target: { value: "G2" } });

  // two "Save & close" buttons are on screen (defect form + group form); the group modal is the last
  fireEvent.click(screen.getAllByText(/Save & close/i).pop());
  fireEvent.click(await screen.findByText("Yes, Save"));

  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({ name: "GROUP2", code: "G2", active: true });

  // group modal closed, dropdown now shows the new group as the selected value
  await waitFor(() => expect(screen.queryByText("Add New Defect Group")).toBeNull());
  await waitFor(() => expect(screen.getByText("GROUP2")).toBeTruthy());
});
