/**
 * Disabled Conway adapter for DigiCoda local-only mode.
 *
 * This adapter deliberately performs no network requests and no financial
 * actions. Any accidental attempt to use a Conway capability fails closed.
 */
import type { ConwayClient } from "../types.js";

const disabledError = (method: string): Error =>
  new Error(
    `Conway capability "${method}" is disabled in local-only mode. Switch to remote mode and explicitly configure credentials before using it.`,
  );

export function createDisabledConwayClient(): ConwayClient {
  return new Proxy(Object.create(null) as ConwayClient, {
    get(_target, property: string | symbol) {
      if (typeof property === "symbol") return undefined;
      if (property === "createScopedClient") {
        return () => createDisabledConwayClient();
      }
      return async () => {
        throw disabledError(property);
      };
    },
  });
}
