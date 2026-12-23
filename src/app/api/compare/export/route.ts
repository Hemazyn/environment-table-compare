import { buildExport } from "@/server/compare/report";
import { jsonError, parseExportRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseExportRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { type, scope, selectedKeys, options } = parsed;
  return Response.json(await buildExport(type, options, scope, selectedKeys));
}
