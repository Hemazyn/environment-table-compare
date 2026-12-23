import { createConnector } from "@/server/config";
import { getTableDetail } from "@/server/compare/engine";
import { jsonError, parseTableDetailRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseTableDetailRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { source, target, name } = parsed.value;
  const detail = await getTableDetail(createConnector(source), createConnector(target), name);
  if (!detail) {
    return jsonError("The table was not found in either environment.", 404);
  }
  return Response.json(detail);
}
