import type { EnvironmentId, EnvironmentOption } from "@/lib/types";
import { MockConnector } from "./connectors/mock";
import { RealT24Connector } from "./connectors/real-t24";
import type { EnvironmentConnector } from "./connectors/types";

export const ENVIRONMENT_IDS: readonly EnvironmentId[] = ["development", "sit", "uat"];

export const ENVIRONMENT_LABELS: Record<EnvironmentId, string> = {
  development: "Development",
  sit: "System Integration Testing (SIT)",
  uat: "User Acceptance Testing (UAT)",
};

const ENVIRONMENT_ENV_PREFIX: Record<EnvironmentId, string> = {
  development: "DEV",
  sit: "SIT",
  uat: "UAT",
};

export function isEnvironmentId(value: unknown): value is EnvironmentId {
  return typeof value === "string" && (ENVIRONMENT_IDS as readonly string[]).includes(value);
}

export interface ConnectorSettings {
  connector: "mock" | "real";
  baseUrl: string;
  username: string;
  password: string;
}

/**
 * Reads connection settings from server environment variables. Values are
 * used on the server only and are never sent to the browser.
 */
export function getConnectorSettings(environmentId: EnvironmentId): ConnectorSettings {
  const prefix = ENVIRONMENT_ENV_PREFIX[environmentId];
  const configured = (
    process.env[`T24_${prefix}_CONNECTOR`] ??
    process.env.T24_CONNECTOR ??
    "mock"
  ).toLowerCase();
  return {
    connector: configured === "real" ? "real" : "mock",
    baseUrl: process.env[`T24_${prefix}_BASE_URL`] ?? "",
    username: process.env[`T24_${prefix}_USERNAME`] ?? "",
    password: process.env[`T24_${prefix}_PASSWORD`] ?? "",
  };
}

/** Creates a connector for one request. No connector state is shared. */
export function createConnector(environmentId: EnvironmentId): EnvironmentConnector {
  const settings = getConnectorSettings(environmentId);
  if (settings.connector === "real") {
    return new RealT24Connector({
      environmentId,
      environmentLabel: ENVIRONMENT_LABELS[environmentId],
      baseUrl: settings.baseUrl,
      username: settings.username,
      password: settings.password,
    });
  }
  return new MockConnector(environmentId, ENVIRONMENT_LABELS[environmentId]);
}

/** Public environment list for the two dropdowns. No settings are included. */
export function getEnvironmentOptions(): EnvironmentOption[] {
  return ENVIRONMENT_IDS.map((id) => ({
    id,
    label: ENVIRONMENT_LABELS[id],
    demo: getConnectorSettings(id).connector === "mock",
  }));
}
