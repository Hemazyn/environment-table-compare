import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Workspace } from "@/components/workspace";
import { PROGRESS_STEPS } from "@/lib/constants";
import type { ComponentType, ExportRequest } from "@/lib/types";
import {
  buildExport,
  buildReportForEnvironments,
  listComponents,
  summariseReport,
  type ListOptions,
} from "@/server/compare/report";
import {
  getConfigRecordDetail,
  getDefinitionDetail,
  getRoutineDetail,
  getTableDetail,
} from "@/server/compare/engine";
import { getMigrationCheckDetail } from "@/server/compare/checks";
import { createConnector } from "@/server/config";

jest.setTimeout(30000);

const ENVIRONMENTS = [
  { id: "development", label: "Development", demo: true },
  { id: "sit", label: "System Integration Testing (SIT)", demo: true },
  { id: "uat", label: "User Acceptance Testing (UAT)", demo: true },
];

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function ndjsonResponse(events: unknown[]): Response {
  const text = events.map((event) => JSON.stringify(event)).join("\n");
  return {
    ok: true,
    status: 200,
    body: null,
    text: async () => text,
    json: async () => ({}),
  } as unknown as Response;
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body) {
    return {};
  }
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

function toListOptions(body: Record<string, unknown>): ListOptions {
  return {
    source: body.source as ListOptions["source"],
    target: body.target as ListOptions["target"],
    query: typeof body.query === "string" ? body.query : "",
    status: (body.status as ListOptions["status"]) ?? "all",
    module: (body.module as ListOptions["module"]) ?? "all",
    sort: typeof body.sort === "string" ? body.sort : "name",
    direction: body.direction === "desc" ? "desc" : "asc",
    page: typeof body.page === "number" ? body.page : 1,
    dismissed: new Set(Array.isArray(body.dismissed) ? (body.dismissed as string[]) : []),
  };
}

const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url =
    typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (url === "/api/environments") {
    return jsonResponse({ environments: ENVIRONMENTS });
  }
  const body = parseBody(init);
  const source = body.source as Parameters<typeof createConnector>[0] | undefined;
  const target = body.target as Parameters<typeof createConnector>[0] | undefined;

  if (url === "/api/compare") {
    if (!source || !target) {
      return jsonResponse({ error: "Choose two environments." }, 400);
    }
    const report = await buildReportForEnvironments(source, target);
    const summary = summariseReport(report, new Set());
    return ndjsonResponse([
      ...PROGRESS_STEPS.map((step) => ({ type: "progress", step })),
      { type: "result", summary },
      { type: "done" },
    ]);
  }

  if (url === "/api/compare/export") {
    if (!source || !target) {
      return jsonResponse({ error: "Choose two environments." }, 400);
    }
    const result = await buildExport(
      body.component as ComponentType,
      toListOptions(body),
      body.scope === "selected" ? "selected" : "filtered",
      new Set(Array.isArray(body.selectedKeys) ? (body.selectedKeys as string[]) : []),
    );
    return jsonResponse(result);
  }

  if (url === "/api/compare/routine-detail" && source && target) {
    const detail = await getRoutineDetail(
      createConnector(source),
      createConnector(target),
      String(body.name),
    );
    return detail ? jsonResponse(detail) : jsonResponse({ error: "Not found." }, 404);
  }
  if (url === "/api/compare/definition-detail" && source && target) {
    const detail = await getDefinitionDetail(
      createConnector(source),
      createConnector(target),
      body.kind === "VERSION" ? "VERSION" : "ENQUIRY",
      String(body.name),
    );
    return detail ? jsonResponse(detail) : jsonResponse({ error: "Not found." }, 404);
  }
  if (url === "/api/compare/table-detail" && source && target) {
    const detail = await getTableDetail(
      createConnector(source),
      createConnector(target),
      String(body.name),
    );
    return detail ? jsonResponse(detail) : jsonResponse({ error: "Not found." }, 404);
  }
  if (url === "/api/compare/config-record-detail" && source && target) {
    const detail = await getConfigRecordDetail(
      createConnector(source),
      createConnector(target),
      String(body.id),
    );
    return detail ? jsonResponse(detail) : jsonResponse({ error: "Not found." }, 404);
  }
  if (url === "/api/compare/t24-check-detail" && source && target) {
    const detail = await getMigrationCheckDetail(
      createConnector(source),
      createConnector(target),
      String(body.name),
    );
    return detail ? jsonResponse(detail) : jsonResponse({ error: "Not found." }, 404);
  }

  const prefix = "/api/compare/";
  if (url.startsWith(prefix) && source && target) {
    const type = url.slice(prefix.length) as ComponentType;
    return jsonResponse(await listComponents(type, toListOptions(body)));
  }
  throw new Error(`Unexpected fetch call: ${url}`);
});

const originalFetch = global.fetch;
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeAll(() => {
  URL.createObjectURL = jest.fn(() => "blob:test");
  URL.revokeObjectURL = jest.fn();
});

afterAll(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

beforeEach(() => {
  fetchMock.mockClear();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

async function runCompare(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  render(<Workspace />);
  await screen.findByTestId("demo-badge");

  await user.click(screen.getByRole("combobox", { name: "Source environment" }));
  await user.click(screen.getByRole("option", { name: /Development/ }));
  await user.click(screen.getByRole("combobox", { name: "Target environment" }));
  await user.click(screen.getByRole("option", { name: /System Integration Testing/ }));
  await user.click(screen.getByRole("button", { name: "Compare" }));
  await screen.findByText(/Showing 1 to 20 of \d+/, {}, { timeout: 5000 });
}

describe("T24 Environment Compare screen", () => {
  it("shows two environment dropdowns, compare progress, summary and five tabs", async () => {
    const user = userEvent.setup();
    render(<Workspace />);

    expect(await screen.findByTestId("demo-badge")).toHaveTextContent("Demo data");
    expect(screen.getByText("T24 Environment Compare")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Source environment" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Target environment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
    expect(screen.queryByRole("combobox", { name: /baseline/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upload|choose files/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Source environment" }));
    await user.click(screen.getByRole("option", { name: /^Development/ }));
    await user.click(screen.getByRole("combobox", { name: "Target environment" }));

    // The source environment cannot be selected as the target.
    const developmentOption = screen.getByRole("option", { name: /^Development/ });
    expect(developmentOption).toHaveAttribute("aria-disabled", "true");

    await user.click(screen.getByRole("option", { name: /System Integration Testing/ }));
    await user.click(screen.getByRole("button", { name: "Compare" }));

    await screen.findByText(/Showing 1 to 20 of \d+/, {}, { timeout: 5000 });

    const progress = screen.getByRole("list", { name: "Comparison progress" });
    expect(within(progress).getAllByRole("listitem")).toHaveLength(PROGRESS_STEPS.length);
    expect(progress).toHaveTextContent("Connecting to environments");
    expect(progress).toHaveTextContent("Extracting routines");
    expect(progress).toHaveTextContent("Extracting VERSION and ENQUIRY definitions");
    expect(progress).toHaveTextContent("Extracting table structures");
    expect(progress).toHaveTextContent("Extracting configuration records");
    expect(progress).toHaveTextContent("Extracting T24 migration records");
    expect(progress).toHaveTextContent("Comparing results");

    const summary = screen.getByRole("region", { name: "Comparison summary" });
    expect(summary).toHaveTextContent("Matching");
    expect(summary).toHaveTextContent("Different");
    expect(summary).toHaveTextContent("Only in source");
    expect(summary).toHaveTextContent("Only in target");
    expect(summary).toHaveTextContent("Some items could not be extracted");

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Routines",
      "VERSION and ENQUIRY definitions",
      "Table structures",
      "Configuration records",
      "T24 migration checks",
    ]);

    const compareCall = fetchMock.mock.calls.find(([input]) => input === "/api/compare");
    expect(compareCall).toBeTruthy();
    expect(fetchMock.mock.calls.some(([input]) => input === "/api/compare/routines")).toBe(true);
  });

  it("filters on the server, opens routine detail with highlighted lines, and switches tabs", async () => {
    const user = userEvent.setup();
    await runCompare(user);

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Extraction failed" }));

    await screen.findByText("Showing 1 to 2 of 2", {}, { timeout: 5000 });
    expect(screen.getAllByText("Extraction failed").length).toBeGreaterThan(1);
    const failedCall = fetchMock.mock.calls.findLast(
      ([input]) => input === "/api/compare/routines",
    );
    expect(parseBody(failedCall?.[1] as RequestInit).status).toBe("extraction-failed");

    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Customer" }));
    await waitFor(() => {
      const moduleCall = fetchMock.mock.calls.findLast(
        ([input]) => input === "/api/compare/routines",
      );
      expect(parseBody(moduleCall?.[1] as RequestInit).module).toBe("Customer");
    });

    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "All modules" }));
    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Different" }));
    await screen.findByText(/Showing 1 to 20 of \d+/, {}, { timeout: 5000 });

    const viewButton = screen.getAllByRole("button", { name: /^View / })[0];
    if (!viewButton) {
      throw new Error("Expected a View action.");
    }
    await user.click(viewButton);

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(dialog.querySelectorAll('[data-changed="true"]').length).toBeGreaterThan(0);
    });
    expect(dialog).toHaveTextContent("Source: Development");
    expect(dialog).toHaveTextContent("Target: System Integration Testing (SIT)");
    await user.click(within(dialog).getByRole("button", { name: "Close detail" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Table structures" }));
    await waitFor(
      () => {
        expect(fetchMock.mock.calls.some(([input]) => input === "/api/compare/tables")).toBe(true);
      },
      { timeout: 5000 },
    );
    await waitFor(() => {
      expect(screen.queryByText("Loading results…")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("columnheader", { name: /Value structure/i })).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Different" }));
    await screen.findByText("Showing 1 to 14 of 14", {}, { timeout: 5000 });

    const tableViewButton = screen.getAllByRole("button", { name: /^View / })[0];
    if (tableViewButton) {
      await user.click(tableViewButton);
      const tableDialog = await screen.findByRole("dialog");
      await waitFor(() => {
        expect(tableDialog.querySelectorAll('[data-changed="true"]').length).toBeGreaterThan(0);
      });
      await user.click(within(tableDialog).getByRole("button", { name: "Close detail" }));
    }

    await user.click(screen.getByRole("tab", { name: "Configuration records" }));
    await waitFor(
      () => {
        expect(
          fetchMock.mock.calls.some(([input]) => input === "/api/compare/config-records"),
        ).toBe(true);
      },
      { timeout: 5000 },
    );
    await waitFor(() => {
      expect(screen.queryByText("Loading results…")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Different" }));
    await screen.findByText(/Showing 1 to 20 of \d+/, {}, { timeout: 5000 });
    const configViewButton = screen.getAllByRole("button", { name: /^View / })[0];
    if (configViewButton) {
      await user.click(configViewButton);
      const recordDialog = await screen.findByRole("dialog");
      await waitFor(() => {
        expect(recordDialog.querySelectorAll('[data-changed="true"]').length).toBeGreaterThan(0);
      });
      expect(recordDialog).toHaveTextContent(/MV \d+ · SV \d+/);
      await user.click(within(recordDialog).getByRole("button", { name: "Close detail" }));
    }

    await user.click(screen.getByRole("tab", { name: "T24 migration checks" }));
    await waitFor(
      () => {
        expect(fetchMock.mock.calls.some(([input]) => input === "/api/compare/t24-checks")).toBe(
          true,
        );
      },
      { timeout: 5000 },
    );
    await waitFor(() => {
      expect(screen.queryByText("Loading results…")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("columnheader", { name: "Component" })).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Extraction failed" }));
    await screen.findByText("Showing 1 to 1 of 1", {}, { timeout: 5000 });
    expect(screen.getAllByText("OFS.SOURCE.IRIS.IN").length).toBeGreaterThan(0);

    const checkViewButton = screen.getAllByRole("button", { name: /^View / })[0];
    if (!checkViewButton) {
      throw new Error("Expected a View action for a T24 check.");
    }
    await user.click(checkViewButton);
    const checkDialog = await screen.findByRole("dialog");
    expect(checkDialog).toHaveTextContent("Check findings");
    expect(checkDialog).toHaveTextContent(/Extraction failed/i);
    await user.click(within(checkDialog).getByRole("button", { name: "Close detail" }));
  });

  it("dismisses one or many results and restores them with Undo", async () => {
    const user = userEvent.setup();
    await runCompare(user);

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(screen.getByRole("option", { name: "Extraction failed" }));
    await screen.findByText("Showing 1 to 2 of 2", {}, { timeout: 5000 });

    const dismissButton = screen.getAllByRole("button", { name: /^Dismiss / })[0];
    if (!dismissButton) {
      throw new Error("Expected a Dismiss action.");
    }
    await user.click(dismissButton);
    await screen.findByText("Showing 1 to 1 of 1", {}, { timeout: 5000 });
    expect(
      screen.getByText("Dismissed 1 result from the report. The environments are not changed."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByText("Showing 1 to 2 of 2", {}, { timeout: 5000 });

    const checkboxes = screen.getAllByRole("checkbox");
    const selectAll = checkboxes[0];
    if (!selectAll) {
      throw new Error("Expected a select-all checkbox.");
    }
    await user.click(selectAll);
    await user.click(screen.getByRole("button", { name: "Dismiss 2 selected results" }));
    await screen.findByText("No results match your search and filters", {}, { timeout: 5000 });
    expect(
      screen.getByText("Dismissed 2 results from the report. The environments are not changed."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByText("Showing 1 to 2 of 2", {}, { timeout: 5000 });
  });

  it("keeps selection across pages and exports selected results", async () => {
    const user = userEvent.setup();
    const anchorClick = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    try {
      await runCompare(user);

      const checkboxes = screen.getAllByRole("checkbox");
      const firstRowCheckbox = checkboxes[1];
      if (!firstRowCheckbox) {
        throw new Error("Expected a row checkbox.");
      }
      await user.click(firstRowCheckbox);
      expect(screen.getByText("1 selected")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Next page" }));
      await screen.findByText(/Showing 21 to 40 of \d+/, {}, { timeout: 5000 });
      expect(screen.getByText("1 selected")).toBeInTheDocument();

      await user.click(screen.getByRole("combobox", { name: "Export scope" }));
      await user.click(screen.getByRole("option", { name: /Selected \(1\)/ }));
      await user.click(screen.getByRole("button", { name: "Export CSV" }));

      await waitFor(() => {
        const exportCall = fetchMock.mock.calls.find(([input]) => input === "/api/compare/export");
        expect(exportCall).toBeTruthy();
        const body = parseBody(exportCall?.[1] as RequestInit) as unknown as ExportRequest;
        expect(body.scope).toBe("selected");
        expect(body.selectedKeys).toHaveLength(1);
        expect(body.selectedKeys?.[0]).toMatch(/^routine:/);
        expect(body.component).toBe("routines");
      });
      await waitFor(() => {
        expect(anchorClick).toHaveBeenCalled();
      });
    } finally {
      anchorClick.mockRestore();
    }
  });

  it("shows a clear error when the comparison stream fails", async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : String(input);
      if (url === "/api/environments") {
        return jsonResponse({ environments: ENVIRONMENTS });
      }
      if (url === "/api/compare") {
        return ndjsonResponse([
          { type: "progress", step: "connecting" },
          { type: "error", message: "The real T24 connector is not implemented." },
        ]);
      }
      throw new Error(`Unexpected fetch call: ${url}`);
    }) as unknown as typeof fetch;

    render(<Workspace />);
    await screen.findByTestId("demo-badge");
    await user.click(screen.getByRole("combobox", { name: "Source environment" }));
    await user.click(screen.getByRole("option", { name: /^Development/ }));
    await user.click(screen.getByRole("combobox", { name: "Target environment" }));
    await user.click(screen.getByRole("option", { name: /System Integration Testing/ }));
    await user.click(screen.getByRole("button", { name: "Compare" }));

    expect(
      await screen.findByText("The real T24 connector is not implemented."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});
