import type { CompareStreamEvent } from "@/lib/types";
import { createConnector } from "@/server/config";
import {
  compareConfigRecords,
  compareDefinitions,
  compareRoutines,
  compareTables,
  type ComparisonReport,
} from "@/server/compare/engine";
import { compareMigrationRecords } from "@/server/compare/checks";
import { summariseReport } from "@/server/compare/report";
import { jsonError, parseSourceTarget, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

/**
 * Streams comparison progress as newline-delimited JSON. The request is
 * stateless: every result comes from reading both environments again, so it
 * works on Vercel serverless functions.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = parseSourceTarget(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }

  const source = createConnector(parsed.source);
  const target = createConnector(parsed.target);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: CompareStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        send({ type: "progress", step: "connecting" });
        await Promise.all([source.testConnection(), target.testConnection()]);

        const report: ComparisonReport = {
          routines: [],
          definitions: [],
          tables: [],
          configRecords: [],
          migrationChecks: [],
        };

        send({ type: "progress", step: "extracting-routines" });
        report.routines = await compareRoutines(source, target);

        send({ type: "progress", step: "extracting-definitions" });
        report.definitions = await compareDefinitions(source, target);

        send({ type: "progress", step: "extracting-tables" });
        report.tables = await compareTables(source, target);

        send({ type: "progress", step: "extracting-config-records" });
        report.configRecords = await compareConfigRecords(source, target);

        send({ type: "progress", step: "extracting-t24-checks" });
        report.migrationChecks = await compareMigrationRecords(source, target);

        send({ type: "progress", step: "comparing" });
        const summary = summariseReport(report, new Set());

        send({ type: "result", summary });
        send({ type: "done" });
      } catch (error) {
        send({
          type: "error",
          message: error instanceof Error ? error.message : "The comparison failed.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
