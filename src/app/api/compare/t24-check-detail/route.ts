import { createConnector } from "@/server/config";
import { getMigrationCheckDetail } from "@/server/compare/checks";
import { jsonError, parseRoutineDetailRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseRoutineDetailRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { source, target, name } = parsed.value;
  const detail = await getMigrationCheckDetail(
    createConnector(source),
    createConnector(target),
    name,
  );
  if (!detail) {
    return jsonError("The T24 migration record was not found in either environment.", 404);
  }
  return Response.json(detail);
}
