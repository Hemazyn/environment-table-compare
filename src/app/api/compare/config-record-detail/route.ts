import { createConnector } from "@/server/config";
import { getConfigRecordDetail } from "@/server/compare/engine";
import { jsonError, parseConfigRecordDetailRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseConfigRecordDetailRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { source, target, id } = parsed.value;
  const detail = await getConfigRecordDetail(createConnector(source), createConnector(target), id);
  if (!detail) {
    return jsonError("The configuration record was not found in either environment.", 404);
  }
  return Response.json(detail);
}
