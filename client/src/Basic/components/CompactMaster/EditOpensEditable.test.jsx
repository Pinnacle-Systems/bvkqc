import React from "react";
import { Provider } from "react-redux";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import store from "../../../redux/store";
import { push } from "../../../redux/features/opentabs";
import { ConfirmDialogHost } from "../../../ReusableComponents/ConfirmDialog";
import CityMaster from "../CityMaster";
import ColorMaster from "../ColorMaster";
import CountryMaster from "../CountryMaster";
import CurrencyMaster from "../CurrencyMaster";
import StateMaster from "../StateMaster";
import DepartmentMaster from "../DepartmentMaster";
import DefectGroupMaster from "../DefectGroupMaster";
import DefectMaster from "../DefectMaster";
import DefectCorrectionmaster from "../DefectCorrectionmaster";
import EmployeeCategoryMaster from "../EmployeeCategoryMaster";
import EmployeeCategory from "../EmployeeCategory";
import BranchTypeMaster from "../BranchTypeMaster";
import EmployeeMaster from "../EmployeeMaster";
import StyleMaster from "../StyleMaster";
import LineMaster from "../LineMaster";
import MachineMaster from "../MachineMaster";
import ProcessMaster from "../ProcessMaster";
import PartyMaster from "../PartyMaster";
import FinYearMaster from "../FinYearMaster";
import LocationMaster from "../LocationMaster";
import PartyCategoryMaster from "../PartyCategoryMaster";
import PayTermMaster from "../PayTermMaster";

jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => {
      if (String(key).endsWith("currentFinYearActive")) return true;
      if (String(key).endsWith("defaultAdmin")) return "true";
      if (/partial/i.test(key)) return null; // no saved drafts
      return "1";
    },
    setItem: () => {},
    removeItem: () => {},
  },
}));

// The index file pulls in every screen of the app (and axios, which Jest cannot load as published);
// react-hot-toast is installed outside client/, where Jest cannot find its React.
jest.mock("../index", () => ({ Loader: () => null }));
jest.mock("react-hot-toast", () => ({ __esModule: true, default: { success: () => {}, error: () => {} } }));

const json = (body) =>
  Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    clone() { return this; },
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  });

// One record that has the fields of every master.
const RECORD = {
  id: 1, name: "RECORD ONE", code: "R1", styleNo: "RECORD ONE", lineNo: "RECORD ONE", lineName: "RECORD ONE", storeName: "RECORD ONE",
  hex: "#FFFFFF", days: "10", from: "2026-04-01T00:00:00.000Z", to: "2027-03-31T00:00:00.000Z", active: true, childRecord: 0,
  state: { id: 1, name: "STATE", country: { id: 1, name: "COUNTRY" } }, country: { id: 1, name: "COUNTRY" },
};

let singleLoaded;
beforeEach(() => {
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  singleLoaded = 0;
  store.dispatch(push({ id: 1, name: "BUYER MASTER" })); // Party Master reads the open tab's name
  global.fetch = jest.fn((input) => {
    const path = new URL(typeof input === "string" ? input : input.url).pathname;
    if (/\/1$/.test(path)) {
      // the record arrives after the form has opened, as on a real network
      return new Promise((resolve) => setTimeout(resolve, 30)).then(() => {
        singleLoaded += 1;
        return json({ statusCode: 0, data: RECORD });
      });
    }
    return json({ statusCode: 0, data: [RECORD] });
  });
});

const MASTERS = {
  CityMaster, ColorMaster, CountryMaster, CurrencyMaster, StateMaster, DepartmentMaster, DefectGroupMaster, DefectMaster,
  DefectCorrectionmaster, EmployeeCategoryMaster, EmployeeCategory, BranchTypeMaster, EmployeeMaster, StyleMaster, LineMaster,
  MachineMaster, ProcessMaster, PartyMaster, FinYearMaster, LocationMaster, PartyCategoryMaster, PayTermMaster,
};

// Row icons: the compact table titles them, the older table only colours them.
const rowIcon = (kind) =>
  document.querySelector(`button[title="${kind}"]`) ||
  document.querySelector(`tbody td button.${kind === "Edit" ? "text-green-800" : "text-blue-800"}`);
const saveButtons = () => screen.queryAllByRole("button", { hidden: true }).filter((b) => /save|update/i.test(b.textContent));

const open = async (Master, kind) => {
  render(
    <Provider store={store}>
      <Master />
      <ConfirmDialogHost />
    </Provider>
  );
  await waitFor(() => expect(rowIcon(kind)).toBeTruthy());
  const before = saveButtons().length;
  fireEvent.click(rowIcon(kind));
  // past the moment the record has loaded, which is when the form used to lock itself
  await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
  expect(singleLoaded).toBeGreaterThan(0);
  return saveButtons().length - before;
};

describe.each(Object.entries(MASTERS))("%s", (_name, Master) => {
  beforeEach(() => {
    // no record cached by an earlier test
    Object.keys(store.getState()).forEach((reducer) => store.dispatch({ type: `${reducer}/resetApiState` }));
  });

  test("Edit icon opens the form ready to type in", async () => {
    expect(await open(Master, "Edit")).toBeGreaterThan(0);
  });

  test("View icon still opens it read-only", async () => {
    expect(await open(Master, "View")).toBe(0);
  });
});
