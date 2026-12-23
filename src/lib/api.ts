import type {
  CompareRequest,
  CompareStreamEvent,
  CompareSummary,
  ComponentListItem,
  ComponentListRequest,
  ComponentListResponse,
  ComponentType,
  ConfigRecordDetailRequest,
  DefinitionDetailRequest,
  EnvironmentOption,
  ExportRequest,
  ExportResponse,
  MigrationCheckDetailRequest,
  MigrationCheckDetailResponse,
  ProgressStep,
  RecordDetailResponse,
  RoutineDetailRequest,
  RoutineDetailResponse,
  TableDetailRequest,
  TableDetailResponse,
} from "@/lib/types";

export class ApiError extends Error {}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim() !== "") {
      return data.error;
    }
  } catch {
    // Fall back to the generic message below.
  }
  return "The request failed. Please try again.";
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response));
  }
  return (await response.json()) as T;
}

export async function fetchEnvironments(): Promise<EnvironmentOption[]> {
  const response = await fetch("/api/environments", { cache: "no-store" });
  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response));
  }
  const data = (await response.json()) as { environments?: EnvironmentOption[] };
  return data.environments ?? [];
}

/**
 * Calls the streaming compare route. Progress events update as newline-delimited
 * JSON arrives. If the runtime has no stream body, the full text is parsed.
 */
export async function compareEnvironments(
  source: CompareRequest["source"],
  target: CompareRequest["target"],
  onProgress: (step: ProgressStep) => void,
): Promise<CompareSummary> {
  const response = await fetch("/api/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, target }),
  });
  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response));
  }

  let summary: CompareSummary | null = null;
  let streamError: string | null = null;

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (trimmed === "") {
      return;
    }
    let event: CompareStreamEvent;
    try {
      event = JSON.parse(trimmed) as CompareStreamEvent;
    } catch {
      return;
    }
    if (event.type === "progress") {
      onProgress(event.step);
    } else if (event.type === "result") {
      summary = event.summary;
    } else if (event.type === "error") {
      streamError = event.message;
    }
  };

  if (!response.body) {
    const text = await response.text();
    text.split("\n").forEach(handleLine);
  } else {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(handleLine);
    }
    if (buffer !== "") {
      handleLine(buffer);
    }
  }

  if (streamError !== null) {
    throw new ApiError(streamError);
  }
  if (summary === null) {
    throw new ApiError("The comparison ended before a result was returned.");
  }
  return summary;
}

export function fetchComponentList<T extends ComponentListItem>(
  type: ComponentType,
  request: ComponentListRequest,
): Promise<ComponentListResponse<T>> {
  return postJson<ComponentListResponse<T>>(`/api/compare/${type}`, request);
}

export function fetchRoutineDetail(request: RoutineDetailRequest): Promise<RoutineDetailResponse> {
  return postJson<RoutineDetailResponse>("/api/compare/routine-detail", request);
}

export function fetchDefinitionDetail(
  request: DefinitionDetailRequest,
): Promise<RecordDetailResponse> {
  return postJson<RecordDetailResponse>("/api/compare/definition-detail", request);
}

export function fetchConfigRecordDetail(
  request: ConfigRecordDetailRequest,
): Promise<RecordDetailResponse> {
  return postJson<RecordDetailResponse>("/api/compare/config-record-detail", request);
}

export function fetchMigrationCheckDetail(
  request: MigrationCheckDetailRequest,
): Promise<MigrationCheckDetailResponse> {
  return postJson<MigrationCheckDetailResponse>("/api/compare/t24-check-detail", request);
}

export function fetchTableDetail(request: TableDetailRequest): Promise<TableDetailResponse> {
  return postJson<TableDetailResponse>("/api/compare/table-detail", request);
}

export function fetchExport(request: ExportRequest): Promise<ExportResponse> {
  return postJson<ExportResponse>("/api/compare/export", request);
}
