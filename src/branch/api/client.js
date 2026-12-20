// WEB-004: single shared API client — see src/shared/api/client.js.
// This path is kept so existing imports keep working unchanged; it
// re-exports every name the shared client exports (api, qs, tokenStore,
// ApiError, imageUrl, API_BASE, clearApiCache).
export * from '../../shared/api/client';
