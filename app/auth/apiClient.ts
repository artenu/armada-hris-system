export type AuthRole = { role: string; function_code?: string | null; company_id?: string | null };
export type AuthUser = {
  id: string; full_name: string; email: string; status: string;
  employee_id: string | null; must_change_password: boolean;
  mfa_required: boolean; roles: AuthRole[];
};
export type StandaloneProfile = {
  account: { user_id: string; email: string; status: string; roles: AuthRole[] };
  employee: null | {
    employee_id: string; employee_no: string | null; full_name: string | null;
    company: string | null; department: string | null; division: string | null;
    position: string | null; work_location: string | null;
    work_email: string | null; phone: string | null;
    employment_status: string | null;
  };
  addresses: Array<{
    address_type: string; street_address: string | null;
    village: string | null; district: string | null; city: string | null;
    province: string | null; postal_code: string | null;
  }>;
};

export class AuthApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export class AuthConfigurationError extends Error {
  readonly code = "API_CONFIG_ERROR";
  constructor() { super("API_CONFIG_ERROR"); }
}

export class AuthNetworkError extends Error {
  readonly code = "NETWORK_FAILURE";
  constructor() { super("NETWORK_FAILURE"); }
}

type Fetch = typeof fetch;

export class StandaloneAuthClient {
  private accessToken: string | null = null;
  private refreshPending: Promise<void> | null = null;
  private readonly baseUrl: string;
  private readonly fetcher: Fetch;

  constructor(baseUrl: string, fetcher: Fetch = globalThis.fetch.bind(globalThis)) {
    this.baseUrl = baseUrl;
    this.fetcher = fetcher;
  }

  get hasAccessToken() { return this.accessToken !== null; }
  clearAccessToken() { this.accessToken = null; }

  get apiOrigin(): string | null {
    try {
      const url = new URL(this.baseUrl);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password ||
          url.pathname !== "/" || url.search || url.hash) return null;
      return url.origin;
    } catch { return null; }
  }

  private async request<T>(path: string, init: RequestInit = {}, protectedRequest = false, retry = true): Promise<T> {
    const origin = this.apiOrigin;
    if (!origin) throw new AuthConfigurationError();
    const headers = new Headers(init.headers);
    if (init.body) headers.set("Content-Type", "application/json");
    if (protectedRequest && this.accessToken) headers.set("Authorization", `Bearer ${this.accessToken}`);
    const url = `${origin}${path}`;
    if (import.meta.env?.DEV) console.info("[standalone auth] fetch", init.method || "GET", url);
    let response: Response;
    try {
      response = await this.fetcher(url, { ...init, headers, credentials: "include" });
    } catch {
      throw new AuthNetworkError();
    }
    if (response.status === 401 && protectedRequest && retry) {
      await this.refresh();
      return this.request<T>(path, init, true, false);
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string };
      throw new AuthApiError(body.error || "REQUEST_FAILED", response.status);
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>;
  }

  async login(identifier: string, password: string): Promise<AuthUser> {
    const result = await this.request<{ access_token: string; user: AuthUser }>("/api/auth/login", {
      method: "POST", body: JSON.stringify({ identifier, password }),
    });
    this.accessToken = result.access_token;
    return result.user;
  }

  async refresh(): Promise<void> {
    if (!this.refreshPending) {
      this.refreshPending = this.request<{ access_token: string }>("/api/auth/refresh", { method: "POST" })
        .then((result) => { this.accessToken = result.access_token; })
        .catch((error) => { this.clearAccessToken(); throw error; })
        .finally(() => { this.refreshPending = null; });
    }
    return this.refreshPending;
  }

  async getMe(): Promise<AuthUser> {
    const result = await this.request<{ user: AuthUser }>("/api/auth/me", {}, true);
    return result.user;
  }

  async getProfile(): Promise<StandaloneProfile> {
    return this.request<StandaloneProfile>("/api/me/profile", {}, true);
  }

  async restore(): Promise<AuthUser> {
    try {
      await this.refresh();
      return await this.getMe();
    } catch (error) {
      this.clearAccessToken();
      throw error;
    }
  }

  async logout(): Promise<void> {
    this.clearAccessToken();
    await this.request<void>("/api/auth/logout", { method: "POST" });
  }

  async changeRequiredPassword(newPassword: string): Promise<void> {
    await this.request<{ login_required: true }>("/api/auth/change-required-password", {
      method: "POST", body: JSON.stringify({ new_password: newPassword }),
    }, true);
    this.clearAccessToken();
  }
}

export const standaloneAuthClient = new StandaloneAuthClient(
  import.meta.env?.VITE_API_BASE_URL || "",
);
