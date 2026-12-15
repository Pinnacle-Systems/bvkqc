import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { ConfirmDialogHost, confirmAction, confirmDelete, confirmSave } from "./ConfirmDialog";

const open = (fn) => {
  let promise;
  act(() => {
    promise = fn();
  });
  return promise;
};

describe("ConfirmDialog", () => {
  beforeEach(() => {
    render(<ConfirmDialogHost />);
  });

  test("save shows the add wording and resolves true on Yes, Save", async () => {
    const p = open(() => confirmSave(false));
    expect(await screen.findByText("Are you sure you want to save the details?")).toBeTruthy();
    fireEvent.click(screen.getByText("Yes, Save"));
    expect(await p).toBe(true);
  });

  test("update shows the update wording", async () => {
    const p = open(() => confirmSave(true));
    expect(await screen.findByText("Are you sure you want to update the details?")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancel"));
    expect(await p).toBe(false);
  });

  test("delete shows the delete wording; Cancel resolves false", async () => {
    const p = open(() => confirmDelete());
    expect(await screen.findByText("Are you sure you want to delete this record?")).toBeTruthy();
    expect(screen.getByText("Yes, Delete")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancel"));
    expect(await p).toBe(false);
    await waitFor(() => expect(screen.queryByText("Yes, Delete")).toBeNull());
  });

  test("Escape cancels", async () => {
    const p = open(() => confirmDelete());
    await screen.findByText("Yes, Delete");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await p).toBe(false);
  });

  test("onConfirm runs once even if the button is clicked twice", async () => {
    let calls = 0;
    let release;
    const gate = new Promise((r) => (release = r));
    const p = open(() =>
      confirmAction({
        type: "delete",
        onConfirm: async () => {
          calls += 1;
          await gate;
          return "done";
        },
      })
    );
    const button = await screen.findByText("Yes, Delete");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(calls).toBe(1);
    release();
    expect(await p).toBe("done");
  });
});
