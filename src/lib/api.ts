let authToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  authToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return authToken;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 2 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const response = await fetch(path, {
      ...options,
      headers,
    });

    if (response.status === 204) {
      return {} as T;
    }

    const rawText = (await response.text()).trim();
    let parsed: (T & { error?: string }) | null = null;

    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as T & { error?: string };
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      if (attempt < maxAttempts - 1 && (response.status === 502 || response.status === 503)) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      throw new Error(parsed?.error || `Request failed with status ${response.status}`);
    }

    if (!parsed || typeof parsed !== 'object') {
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      throw new Error('Server returned an unexpected non-JSON response. Please try again.');
    }

    return parsed;
  }

  throw new Error('Request failed. Please try again.');
}
