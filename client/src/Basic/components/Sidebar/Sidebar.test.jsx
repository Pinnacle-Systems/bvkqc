import React from "react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import store from "../../../redux/store";
import MenuApi from "../../../redux/services/MenuServices";
import Sidebar from "./index";

// Sidebar menus all come from GET /menu/:type (Masters, Transactions, Reports) through the same query.
jest.mock("react-secure-storage", () => ({
  __esModule: true,
  default: {
    getItem: (key) => (String(key).endsWith("defaultAdmin") ? "true" : null),
    setItem: () => {},
    removeItem: () => {},
  },
}));

const MENUS = {
  Masters: [{ id: 20, name: "LOCATION & GEOGRAPHY", pages: [{ id: 1, name: "COUNTRY MASTER", link: "COUNTRYMASTER", type: "Masters", pageGroupId: 20 }] }],
  Transactions: [{ id: 9, name: "PROCESS", pages: [{ id: 100, name: "ORDER IMPORT", link: "ORDERIMPORT", type: "Transactions", pageGroupId: 9 }] }],
  Reports: [], // overridden per test
};
let menus;
let requested;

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
  store.dispatch(MenuApi.util.resetApiState()); // each test starts with an empty menu cache
  process.env.REACT_APP_SERVER_URL = "http://test.local/";
  menus = { ...MENUS };
  requested = [];
  global.fetch = jest.fn((input) => {
    const url = typeof input === "string" ? input : input.url;
    const match = url.match(/\/menu\/(\w+)/);
    requested.push(url);
    return json({ statusCode: 0, data: match ? menus[match[1]] || [] : [] });
  });
});

const renderSidebar = () => {
  const props = { isOpen: true, setIsOpen: jest.fn(), isMainDropdownOpen: true, setIsMainDropdownOpen: jest.fn() };
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Sidebar {...props} />
      </MemoryRouter>
    </Provider>
  );
};

test("fetches all three menus with the same GET /menu/:type call", async () => {
  menus.Reports = [{ id: 7, name: "REGISTERS", pages: [{ id: 37, name: "PURCHASE REGISTER", link: "PURCHASE REGISTER", type: "Reports", pageGroupId: 7 }] }];
  renderSidebar();
  await waitFor(() => expect(requested.filter((u) => /\/menu\//.test(u))).toHaveLength(3));
  ["Masters", "Transactions", "Reports"].forEach((type) =>
    expect(requested.some((u) => u.includes(`/menu/${type}`) && u.includes("isAdmin=true"))).toBe(true)
  );
});

test("Reports shows its groups and pages from the API, and search filters them", async () => {
  menus.Reports = [
    { id: 7, name: "REGISTERS", pages: [
      { id: 37, name: "PURCHASE REGISTER", link: "PURCHASE REGISTER", type: "Reports", pageGroupId: 7 },
      { id: 78, name: "PROCESS REGISTER", link: "PROCESS REGISTER", type: "Reports", pageGroupId: 7 },
    ] },
    { id: 14, name: "ACCOUNTS", pages: [{ id: 91, name: "SALES LEDGER", link: "SALES LEDGER", type: "Reports", pageGroupId: 14 }] },
  ];
  renderSidebar();
  await waitFor(() => expect(requested.filter((u) => /\/menu\//.test(u))).toHaveLength(3));
  fireEvent.click(screen.getByText("Reports"));

  expect(await screen.findByText("REGISTERS")).toBeTruthy();
  expect(screen.getByText("ACCOUNTS")).toBeTruthy();
  expect(screen.getByText("Purchase Register")).toBeTruthy();
  expect(screen.getByText("Process Register")).toBeTruthy();
  expect(screen.getByText("Sales Ledger")).toBeTruthy();

  fireEvent.change(screen.getByPlaceholderText("Global Search..."), { target: { value: "ledger" } });
  expect(screen.getByText("Sales Ledger")).toBeTruthy();
  expect(screen.queryByText("Purchase Register")).toBeNull();

  fireEvent.change(screen.getByPlaceholderText("Global Search..."), { target: { value: "zzz" } });
  expect(screen.getByText("No matching items")).toBeTruthy();
});

test("an empty Reports response shows the empty state without breaking", async () => {
  renderSidebar();
  await waitFor(() => expect(requested.filter((u) => /\/menu\//.test(u))).toHaveLength(3));
  fireEvent.click(screen.getByText("Reports"));
  expect(await screen.findByText("No menu items available")).toBeTruthy();
});

test("Masters and Transactions still render from the same component", async () => {
  renderSidebar();
  await waitFor(() => expect(requested.filter((u) => /\/menu\//.test(u))).toHaveLength(3));
  fireEvent.click(screen.getByText("Masters"));
  expect(await screen.findByText("Country")).toBeTruthy();
  fireEvent.click(screen.getByText("Transactions"));
  expect(await screen.findByText("Order Import")).toBeTruthy();
});
