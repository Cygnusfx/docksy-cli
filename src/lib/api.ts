import { getConfig } from "./config";

const BASE_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

// wrapper around fetch that:
// 1. prepends the base URL
// 2. attaches the JWT automatically
// 3. sets Content-Type to JSON
// 4. throws on non-2xx responses so every command can use try/catch
export async function apiFetch(
  path: string,
  options: RequestInit = {},
  overrideToken?: string,
): Promise<Response> {
  const config = getConfig();
  const tokenToUse = overrideToken ?? config.token;

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(body.error ?? `Request failed with status ${res.status}`);
  }

  return res;
}

// convenience wrappers so commands stay readable
export async function apiGet<T = unknown>(
  path: string,
  overrideToken?: string,
): Promise<T> {
  const res = await apiFetch(path, {}, overrideToken);
  return res.json() as Promise<T>;
}

export async function apiPost<T = unknown>(
  path: string,
  body?: unknown,
  overrideToken?: string,
): Promise<T> {
  const res = await apiFetch(
    path,
    {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    },
    overrideToken,
  );
  return res.json() as Promise<T>;
}
