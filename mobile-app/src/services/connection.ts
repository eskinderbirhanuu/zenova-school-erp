import { probeLocalEndpoint } from "./resolve"
import { classifyEndpoint, type EndpointKind } from "./connectionMode"

export type { EndpointKind }

export type ConnectionState = EndpointKind | "offline" | "checking"

/**
 * Is the endpoint the app is currently talking to actually reachable, and is it
 * the school's local server or the cloud? Display-only: this never decides
 * authorization, it just tells a teacher what the app is connected to.
 *
 * Reuses the same `/api/v1/health/live` probe that endpoint selection uses, so
 * a URL that "looks" reachable here is reachable for real requests too.
 */
export async function checkConnection(
  baseUrl: string,
  timeoutMs = 2500,
): Promise<ConnectionState> {
  const reachable = await probeLocalEndpoint(baseUrl, timeoutMs)
  if (!reachable) return "offline"
  return classifyEndpoint(reachable)
}
