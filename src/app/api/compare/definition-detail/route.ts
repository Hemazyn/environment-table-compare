import { createConnector } from "@/server/config";
import { getDefinitionDetail } from "@/server/compare/engine";
import { jsonError, parseDefinitionDetailRequest, readJsonBody } from "@/server/http";

// export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseDefinitionDetailRequest(await readJsonBody(request));
  if (!parsed.ok) {
    return jsonError(parsed.error);
  }
  const { source, target, kind, name } = parsed.value;
  const detail = await getDefinitionDetail(
    createConnector(source),
    createConnector(target),
    kind,
    name,
  );
  if (!detail) {
    return jsonError("The definition was not found in either environment.", 404);
  }
  return Response.json(detail);
}
