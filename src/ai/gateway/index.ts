export {
  GatewayError,
  type GatewayErrorKind,
  type ConnectionTestResult,
  describeGatewayError,
  isValidGatewayOrigin,
  normalizeGatewayOrigin,
  SessionTokenStore,
  type ProviderGatewayClient,
  type HttpGatewayOptions,
  HttpProviderGatewayClient,
  createProviderGatewayClient,
} from "./gatewayClient";
export type { ModelHost } from "./gatewayModels";
/**
 * `oauthState.ts` is retained as pure, unit-tested validation scaffolding for a
 * future Phase 6 OAuth wiring. It is deliberately not re-exported here because
 * no production surface currently consumes it.
 */
export {
  normalizeModelCatalog,
  normalizeOpenRouterModel,
  normalizeOpenAiModel,
  normalizeAnthropicModel,
  resolveCatalogStatus,
  isCatalogForConnection,
  invalidateCatalogOnProviderChange,
  type NormalizeCatalogOptions,
} from "./modelCatalog";
