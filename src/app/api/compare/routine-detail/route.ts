import { createConnector } from "@/server/config";
import { getRoutineDetail } from "@/server/compare/engine";
import { jsonError, parseRoutineDetailRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseRoutineDetailRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { source, target, name } = parsed.value;
  const detail = await getRoutineDetail(createConnector(source), createConnector(target), name);
  if (!detail) {
    return jsonError("The routine was not found in either environment.", 404);
  }
  return Response.json(detail);
}
