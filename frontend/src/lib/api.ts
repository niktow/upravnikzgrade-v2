const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

function resolveApiBaseUrl(rawValue: unknown): string {
  if (typeof rawValue === "string" && rawValue.trim() !== "") {
    return rawValue.replace(/\/$/, "");
  }

  // Fallback for local setups where .env is not present.
  return "/api/v1";
}

export function getApiOrigin(): string {
  return new URL(API_BASE_URL, window.location.origin).origin;
}

function readCookie(name: string): string | null {
  const parts = document.cookie.split(";").map((item) => item.trim());
  const match = parts.find((item) => item.startsWith(`${name}=`));
  if (!match) {
    return null;
  }

  return decodeURIComponent(match.split("=")[1]);
}

export async function fetchCsrfCookie(): Promise<void> {
  await fetch(`${getApiOrigin()}/sanctum/csrf-cookie`, {
    credentials: "include",
    headers: {
      Accept: "application/json"
    }
  });
}

async function request<T>(path: string, method: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json"
  };

  const isFormData = body instanceof FormData;

  if (method !== "GET") {
    if (!isFormData) {
      headers["Content-Type"] = "application/json";
    }

    const xsrfToken = readCookie("XSRF-TOKEN");
    if (xsrfToken) {
      headers["X-XSRF-TOKEN"] = xsrfToken;
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: "include",
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body)
  });

  if (!response.ok) {
    const responseBody = await response.text();
    try {
      const parsed = JSON.parse(responseBody) as { message?: string };
      throw new Error(parsed.message || `API request failed: ${response.status}`);
    } catch {
      throw new Error(responseBody || `API request failed: ${response.status}`);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, "GET");
}

export function apiPost<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, "POST", payload);
}

export function apiPut<T>(path: string, payload: unknown): Promise<T> {
  return request<T>(path, "PUT", payload);
}

export function apiPostForm<T>(path: string, payload: FormData): Promise<T> {
  return request<T>(path, "POST", payload);
}

export function apiPutForm<T>(path: string, payload: FormData): Promise<T> {
  return request<T>(path, "PUT", payload);
}
