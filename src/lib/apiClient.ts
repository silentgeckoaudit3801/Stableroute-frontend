const API_BASE =
  process.env.NEXT_PUBLIC_STABLEROUTE_API_BASE ?? "http://localhost:3001";

export type ApiError = {
  error: string;
  message: string;
  requestId?: string;
};

type AuthErrorHandler = (status: 401 | 403) => void;
let _authErrorHandler: AuthErrorHandler | null = null;

/**
 * Registers the single global auth-error handler used by API helpers.
 *
 * Calling this replaces any previously registered handler. The returned
 * function unregisters this handler only if it is still the active slot,
 * which lets <ApiAuthGuard> clean up safely when it unmounts.
 */
export function registerAuthErrorHandler(handler: AuthErrorHandler): () => void {
  _authErrorHandler = handler;
  return () => {
    if (_authErrorHandler === handler) _authErrorHandler = null;
  };
}

/**
 * Sends a JSON request to the configured StableRoute API base URL.
 *
 * Successful JSON responses are parsed as T. A 204 response, or an empty
 * success body, resolves as undefined. Non-2xx responses throw an Error
 * carrying status plus any ApiError fields returned by the backend; 401 and
 * 403 responses also notify the registered auth-error handler.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    ...init,
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: T | ApiError | undefined;
  if (text) {
    try {
      body = JSON.parse(text) as T | ApiError;
    } catch {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      throw new Error("Invalid JSON response");
    }
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      _authErrorHandler?.(res.status as 401 | 403);
    }
    const msg = (body as ApiError | undefined)?.message ?? `HTTP ${res.status}`;
    const err = Object.assign(new Error(msg), { status: res.status }, body ?? {});
    throw err;
  }
  return body as T;
}

/** Performs a GET request and parses the JSON response as T. */
export const apiGet = <T>(path: string) => apiFetch<T>(path);
/** Performs a POST request with a JSON-encoded body. */
export const apiPost = <T>(path: string, body: unknown) =>
  apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
/** Performs a PATCH request with a JSON-encoded body. */
export const apiPatch = <T>(path: string, body: unknown) =>
  apiFetch<T>(path, { method: "PATCH", body: JSON.stringify(body) });
/** Performs a DELETE request and expects no response body. */
export const apiDelete = (path: string) =>
  apiFetch<void>(path, { method: "DELETE" });
