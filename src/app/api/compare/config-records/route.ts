import { listComponents } from "@/server/compare/report";
import { jsonError, parseListRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseListRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  return Response.json(await listComponents("config-records", parsed.value));
}
