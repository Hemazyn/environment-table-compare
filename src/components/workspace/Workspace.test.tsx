import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace } from "@/components/workspace";
import { compareTables, summariseDifferences } from "@/lib/comparison";
import { createSampleEnvironments } from "@/lib/sample-data";

async function loadSampleWorkspace(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  render(<Workspace />);
  const sampleButtons = screen.getAllByRole("button", {
    name: /load sample data/i,
  });
  const landingButton = sampleButtons[sampleButtons.length - 1];
  if (!landingButton) {
    throw new Error("Load sample button not found.");
  }
  await user.click(landingButton);
  await screen.findByText("Showing 1 to 20 of 500");
}

function getRecordsPanel(): HTMLElement {
  const panel = document.getElementById("records-panel");
  if (!panel) {
    throw new Error("Records panel not found.");
  }
  return panel;
}

function getDifferencesPanel(): HTMLElement {
  const panel = document.getElementById("differences-panel");
  if (!panel) {
    throw new Error("Differences panel not found.");
  }
  return panel;
}

describe("Workspace deletion, undo and selection", () => {
  it("confirms a row deletion, leaves no empty page, and restores the row on Undo", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const recordsPanel = getRecordsPanel();
    const search = within(recordsPanel).getByLabelText("Search rows");
    await user.type(search, "EMP-0001");
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();

    const rowDeleteButton = within(recordsPanel).getByRole("button", {
      name: "Delete row EMP-0001",
    });
    await user.click(rowDeleteButton);

    let dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Delete row?")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("EMP-0001");
    expect(dialog).toHaveTextContent("The original file is not changed. You can undo this action.");
    const cancelButton = within(dialog).getByRole("button", {
      name: "Cancel",
    });
    expect(cancelButton).toHaveFocus();

    // Cancel keeps the row and returns focus to the row action.
    await user.click(cancelButton);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      within(recordsPanel).getByRole("button", {
        name: "Delete row EMP-0001",
      }),
    ).toHaveFocus();
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();

    // Confirm deletes the row only in this session and shows Undo.
    await user.click(
      within(recordsPanel).getByRole("button", {
        name: "Delete row EMP-0001",
      }),
    );
    dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete row" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      within(recordsPanel).queryByRole("button", {
        name: "Delete row EMP-0001",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(recordsPanel).getByText("No rows match your search and filters"),
    ).toBeInTheDocument();
    expect(within(recordsPanel).getByText("Showing 0 to 0 of 0")).toBeInTheDocument();
    const toastMessage = screen.getByText("Deleted 1 row from Development.");
    const toast = toastMessage.closest('[role="status"]');
    expect(toast).not.toBeNull();

    await user.click(within(toast as HTMLElement).getByRole("button", { name: "Undo" }));

    expect(screen.queryByText("Deleted 1 row from Development.")).not.toBeInTheDocument();
    expect(
      within(recordsPanel).getByRole("button", {
        name: "Delete row EMP-0001",
      }),
    ).toBeInTheDocument();
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();
  });

  it("selects the current page, keeps selection across pages and can select all matching rows", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);
    const recordsPanel = getRecordsPanel();

    const headerCheckbox = within(recordsPanel).getByRole("checkbox", {
      name: "Select all rows on this page",
    });
    await user.click(headerCheckbox);

    expect(headerCheckbox).toBeChecked();
    expect(within(recordsPanel).getByText(/^20 selected/)).toBeInTheDocument();
    expect(
      within(recordsPanel).getByRole("checkbox", {
        name: "Select row EMP-0001",
      }),
    ).toBeChecked();

    await user.click(within(recordsPanel).getByRole("button", { name: "Next page" }));
    expect(within(recordsPanel).getByText("Showing 21 to 40 of 500")).toBeInTheDocument();
    expect(headerCheckbox).not.toBeChecked();
    expect(
      within(recordsPanel).getByRole("checkbox", {
        name: "Select row EMP-0021",
      }),
    ).not.toBeChecked();
    expect(within(recordsPanel).getByText(/^20 selected/)).toBeInTheDocument();

    await user.click(within(recordsPanel).getByRole("button", { name: "Previous page" }));
    expect(within(recordsPanel).getByText("Showing 1 to 20 of 500")).toBeInTheDocument();
    expect(headerCheckbox).toBeChecked();
    expect(
      within(recordsPanel).getByRole("checkbox", {
        name: "Select row EMP-0001",
      }),
    ).toBeChecked();

    await user.click(
      within(recordsPanel).getByRole("button", {
        name: "Select all matching rows (500)",
      }),
    );
    expect(within(recordsPanel).getByText(/^500 selected/)).toBeInTheDocument();
    expect(
      within(recordsPanel).getByRole("button", {
        name: "All matching rows selected",
      }),
    ).toBeDisabled();

    await user.click(within(recordsPanel).getByRole("button", { name: "Clear selection" }));
    expect(within(recordsPanel).getByText(/^0 selected/)).toBeInTheDocument();
    expect(headerCheckbox).not.toBeChecked();
  });

  it("updates the Differences view when a row is deleted in Records", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const sample = createSampleEnvironments();
    const development = sample.find((environment) => environment.id === "development");
    const sit = sample.find((environment) => environment.id === "sit");
    if (!development || !sit) {
      throw new Error("Sample environments are missing.");
    }
    const before = summariseDifferences(
      compareTables({
        baselineColumns: development.columns,
        baselineRows: development.rows,
        environmentColumns: sit.columns,
        environmentRows: sit.rows,
        identifierColumn: "record_id",
      }),
    );
    expect(before["extra-row"]).toBe(12);

    const sitButton = screen.getByRole("button", {
      name: /System Integration Testing \(SIT\) 500 rows/,
    });
    await user.click(sitButton);
    expect(sitButton).toHaveAttribute("aria-pressed", "true");

    const recordsPanel = getRecordsPanel();
    await user.type(within(recordsPanel).getByLabelText("Search rows"), "EMP-9001");
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();

    await user.click(
      within(recordsPanel).getByRole("button", {
        name: "Delete row EMP-9001",
      }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Delete row?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete row" }));

    expect(
      screen.getByText("Deleted 1 row from System Integration Testing (SIT)."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Differences/ }));
    const differencesPanel = getDifferencesPanel();
    expect(differencesPanel).not.toHaveAttribute("hidden");

    const extraRowsLabel = within(differencesPanel).getByText("Extra rows");
    const extraRowsCard = extraRowsLabel.parentElement;
    expect(extraRowsCard).not.toBeNull();
    expect(within(extraRowsCard as HTMLElement).getByText("11")).toBeInTheDocument();

    await user.type(within(differencesPanel).getByLabelText("Search differences"), "EMP-9001");
    expect(
      within(differencesPanel).getByText("No differences match your search and filters"),
    ).toBeInTheDocument();
    expect(within(differencesPanel).queryByText("EMP-9001")).not.toBeInTheDocument();
  });
});

describe("Workspace panel, import target and row editing", () => {
  it("collapses and reopens the environments panel", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const panel = document.getElementById("environments-panel");
    expect(panel).not.toBeNull();
    expect(panel).not.toHaveAttribute("hidden");
    const headerToggle = screen.getByRole("button", { name: "Hide environments panel" });
    expect(headerToggle).toHaveAttribute("aria-expanded", "true");

    await user.click(
      within(panel as HTMLElement).getByRole("button", {
        name: "Collapse environments panel",
      }),
    );

    expect(panel).toHaveAttribute("hidden");
    expect(screen.getByRole("button", { name: "Show environments panel" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: "Show environments" })).toBeInTheDocument();
    expect(within(getRecordsPanel()).getByText("Showing 1 to 20 of 500")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Show environments panel" })).toHaveFocus();
    });

    await user.click(screen.getByRole("button", { name: "Show environments panel" }));
    expect(panel).not.toHaveAttribute("hidden");
    expect(screen.getByRole("button", { name: "Hide environments panel" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("edits a row with identifier validation and updates the Differences view", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const sample = createSampleEnvironments();
    const development = sample.find((environment) => environment.id === "development");
    const sit = sample.find((environment) => environment.id === "sit");
    if (!development || !sit) {
      throw new Error("Sample environments are missing.");
    }
    const sitDifferences = compareTables({
      baselineColumns: development.columns,
      baselineRows: development.rows,
      environmentColumns: sit.columns,
      environmentRows: sit.rows,
      identifierColumn: "record_id",
    });
    const changed = sitDifferences.find(
      (item) => item.type === "changed-value" && item.identifier !== null && item.column !== null,
    );
    if (!changed || changed.identifier === null || changed.column === null) {
      throw new Error("The SIT sample has no changed value to edit.");
    }
    const changedBefore = sitDifferences.filter((item) => item.type === "changed-value").length;

    await user.click(
      screen.getByRole("button", {
        name: /System Integration Testing \(SIT\) 500 rows/,
      }),
    );
    const recordsPanel = getRecordsPanel();
    await user.type(within(recordsPanel).getByLabelText("Search rows"), changed.identifier);
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();

    const editButton = within(recordsPanel).getByRole("button", {
      name: `Edit row ${changed.identifier}`,
    });
    await user.click(editButton);

    let dialog = screen.getByRole("dialog", { name: "Edit row" });
    expect(within(dialog).getByLabelText(/^record_id/)).toHaveFocus();
    expect(within(dialog).getByText(/the original file is not changed/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(changed.column)).toHaveValue(
      changed.environmentValue ?? "",
    );

    // Cancel closes the editor without saving and returns focus to the action.
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(editButton).toHaveFocus();
    expect(
      within(recordsPanel).getByRole("button", { name: `Edit row ${changed.identifier}` }),
    ).toBeInTheDocument();

    await user.click(editButton);
    dialog = screen.getByRole("dialog", { name: "Edit row" });
    const identifierInput = within(dialog).getByLabelText(/^record_id/);
    const conflictIdentifier = changed.identifier === "EMP-0001" ? "EMP-0500" : "EMP-0001";

    // A repeated identifier is rejected inside the dialog.
    await user.clear(identifierInput);
    await user.type(identifierInput, conflictIdentifier);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/already used by another row/i);
    expect(screen.getByRole("dialog", { name: "Edit row" })).toBeInTheDocument();

    // A blank identifier is also rejected.
    await user.clear(identifierInput);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/identifier value is required/i);

    // Restore the identifier, set the changed cell back to the baseline value.
    await user.type(identifierInput, changed.identifier);
    const changedField = within(dialog).getByLabelText(changed.column);
    await user.clear(changedField);
    await user.type(changedField, changed.baselineValue ?? "");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Differences/ }));
    const differencesPanel = getDifferencesPanel();
    const changedLabel = within(differencesPanel).getByText("Changed values");
    const changedCard = changedLabel.parentElement;
    expect(changedCard).not.toBeNull();
    expect(
      within(changedCard as HTMLElement).getByText(String(changedBefore - 1)),
    ).toBeInTheDocument();
  });

  it("imports a file into the selected environment when Import as is set to replace", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const environmentsPanel = document.getElementById("environments-panel");
    if (!environmentsPanel) {
      throw new Error("Environments panel not found.");
    }

    const importAs = within(environmentsPanel).getByRole("combobox", { name: "Import as" });
    expect(importAs).toHaveTextContent("New environment");
    await user.click(importAs);
    await user.click(screen.getByRole("option", { name: "Replace selected: Development" }));
    expect(importAs).toHaveTextContent("Replace selected: Development");
    expect(
      within(environmentsPanel).getByText("Drop one file to replace the selected environment"),
    ).toBeInTheDocument();

    const csv =
      "record_id,full_name,status\nEMP-0001,Ada Fresh,Active\nEMP-0002,Bola Fresh,On leave\n";
    const file = new File([csv], "development-fresh.csv", { type: "text/csv" });
    // jsdom does not implement Blob.text(), so provide it for the CSV reader.
    Object.defineProperty(file, "text", { value: () => Promise.resolve(csv) });
    await user.upload(screen.getByLabelText("Choose table files"), file);

    await screen.findByText("Ada Fresh");
    expect(screen.getByText("Bola Fresh")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 to 2 of 2")).toBeInTheDocument();
    expect(within(environmentsPanel).getByText(/development-fresh\.csv/)).toBeInTheDocument();
    expect(
      within(environmentsPanel).getByRole("button", {
        name: /Development.*2 rows.*development-fresh\.csv/,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(environmentsPanel).getAllByRole("button", { name: /^Remove / })).toHaveLength(3);
    expect(
      within(environmentsPanel).getByRole("combobox", { name: "Import as" }),
    ).toHaveTextContent("New environment");
  });

  it("adds rows to the selected environment and restores a deleted row by identifier", async () => {
    const user = userEvent.setup();
    await loadSampleWorkspace(user);

    const recordsPanel = getRecordsPanel();
    await user.click(within(recordsPanel).getByRole("button", { name: "Delete row EMP-0001" }));
    const deleteDialog = screen.getByRole("alertdialog");
    await user.click(within(deleteDialog).getByRole("button", { name: "Delete row" }));
    expect(within(recordsPanel).getByText("Showing 1 to 20 of 499")).toBeInTheDocument();

    const environmentsPanel = document.getElementById("environments-panel");
    if (!environmentsPanel) {
      throw new Error("Environments panel not found.");
    }

    const importAs = within(environmentsPanel).getByRole("combobox", { name: "Import as" });
    await user.click(importAs);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "New environment",
      "Replace selected: Development",
      "Add to selected: Development",
    ]);
    await user.click(screen.getByRole("option", { name: "Add to selected: Development" }));
    expect(importAs).toHaveTextContent("Add to selected: Development");
    expect(
      within(environmentsPanel).getByText(
        "Drop files to add or update rows in the selected environment",
      ),
    ).toBeInTheDocument();

    const sample = createSampleEnvironments();
    const development = sample.find((environment) => environment.id === "development");
    if (!development) {
      throw new Error("Development sample environment is missing.");
    }
    const addedId = "EMP-8001";
    const makeValues = (recordId: string, email: string, fill: string) =>
      development.columns.map((column) => {
        if (column === "record_id") {
          return recordId;
        }
        if (column === "email") {
          return email;
        }
        return fill;
      });
    const csv = `${development.columns.join(",")}\n${makeValues(
      "EMP-0001",
      "restored.person@example.test",
      "Restored",
    ).join(",")}\n${makeValues(addedId, "added.person@example.test", "Added").join(",")}\n`;
    const file = new File([csv], "development-added.csv", { type: "text/csv" });
    // jsdom does not implement Blob.text(), so provide it for the CSV reader.
    Object.defineProperty(file, "text", { value: () => Promise.resolve(csv) });
    await user.upload(screen.getByLabelText("Choose table files"), file);

    await within(environmentsPanel).findByText(/501 rows · Sample data \+ development-added\.csv/);
    expect(within(environmentsPanel).getAllByRole("button", { name: /^Remove / })).toHaveLength(3);
    expect(
      within(environmentsPanel).getByRole("button", {
        name: /Development.*501 rows.*Sample data \+ development-added\.csv/,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(environmentsPanel).getByRole("combobox", { name: "Import as" }),
    ).toHaveTextContent("Add to selected: Development");

    const search = within(recordsPanel).getByLabelText("Search rows");
    await user.type(search, "EMP-0001");
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();
    expect(within(recordsPanel).getByText("restored.person@example.test")).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, addedId);
    expect(within(recordsPanel).getByText("Showing 1 to 1 of 1")).toBeInTheDocument();
    expect(within(recordsPanel).getByText("added.person@example.test")).toBeInTheDocument();
    expect(
      within(recordsPanel).getByRole("button", { name: `Delete row ${addedId}` }),
    ).toBeInTheDocument();
  });
});
