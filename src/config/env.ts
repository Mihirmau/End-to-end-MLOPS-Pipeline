const DEFAULT_BASE_URL = 'http://127.0.0.1:8000/api/v1'
const DEFAULT_TIMEOUT_MS = 8000

function normaliseBaseUrl(value: string | undefined) {
  const trimmed = value?.trim()
  if (!trimmed) return DEFAULT_BASE_URL
  return trimmed.replace(/\/+$/, '')
}

function parseTimeout(value: string | undefined) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS
}

/**
 * All runtime configuration is derived from Vite environment variables so the
 * same build can point at localhost, Docker Compose or a deployed FastAPI host.
 */
export const API_CONFIG = {
  baseUrl: normaliseBaseUrl(import.meta.env.VITE_API_BASE_URL),
  timeoutMs: parseTimeout(import.meta.env.VITE_API_TIMEOUT_MS),
} as const
