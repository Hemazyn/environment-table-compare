import { connection } from "next/server";
import { getEnvironmentOptions } from "@/server/config";
// // export const runtime = "nodejs";

/** Lists the two dropdown choices. It never returns connection settings. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json({ environments: getEnvironmentOptions() });
}
