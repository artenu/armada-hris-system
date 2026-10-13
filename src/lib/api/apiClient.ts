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
    personal_email?: string | null; birth_place?: string | null;
    birth_date?: string | null; gender?: string | null;
    marital_status?: string | null; emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null; join_date?: string | null;
    grade?: string | null; employment_type?: string | null;
  };
  addresses: Array<{
    address_type: string; street_address: string | null;
    village: string | null; district: string | null; city: string | null;
    province: string | null; postal_code: string | null;
  }>;
};
export type DirectoryQuery = {
  search?: string; company_id?: string; department_id?: string;
  division_id?: string; position_id?: string; work_location_id?: string;
  employment_type_id?: string; status?: "active" | "inactive" | "on_leave";
  page: number; page_size: number;
};
export type DirectoryEmployee = {
  id: string; employee_no: string; full_name: string;
  status: "active" | "inactive" | "on_leave";
  company_id: string; company: string; department_id: string; department: string;
  division_id: string; division: string; position_id: string; position: string;
  work_location_id: string | null; work_location: string | null;
  employment_type_id: string | null; employment_type: string | null;
};
export type DirectoryPage = { items: DirectoryEmployee[]; total: number; page: number; page_size: number };
export type ReferenceKind = "companies" | "departments" | "divisions" | "positions" | "work-locations" | "employment-types";
export type ReferenceOption = { id: string; name: string; company_id?: string; department_id?: string; division_id?: string };
export type AttendanceToday = { date: string; timezone: string; first_in: string | null;
  last_out: string | null; status: string | null; shift_name: string | null };
export type AttendanceItem = { attendance_date: string; first_in: string | null; last_out: string | null;
  status: string; shift_name: string | null; work_location: string | null;
  late_minutes: number; early_leave_minutes: number; worked_minutes: number;
  calculation_note: string | null; is_corrected: boolean };
export type AttendanceLocation = { latitude: number; longitude: number; accuracy_m: number; device_class: "desktop" | "mobile" };

export class AuthApiError extends Error {
  readonly code: string;
  readonly status: number;
  /** User-facing business-rule message from the API (never raw SQL). */
  readonly detail: string | null;
  constructor(code: string, status: number, detail: string | null = null) {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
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
      const baseUrl = this.baseUrl.trim() === "" && typeof window !== "undefined"
        ? window.location.origin
        : this.baseUrl;
      const url = new URL(baseUrl);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password ||
          url.pathname !== "/" || url.search || url.hash) return null;
      return url.origin;
    } catch { return null; }
  }

  private async request<T>(path: string, init: RequestInit = {}, protectedRequest = false, retry = true): Promise<T> {
    const origin = this.apiOrigin;
    if (!origin) throw new AuthConfigurationError();
    const headers = new Headers(init.headers);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (protectedRequest && this.accessToken) headers.set("Authorization", `Bearer ${this.accessToken}`);
    const url = `${origin}${path}`;
    if (import.meta.env?.DEV) console.info("[standalone auth] fetch", init.method || "GET", url);
    let response: Response;
    try {
      response = await this.fetcher(url, { credentials: "include", ...init, headers });
    } catch {
      throw new AuthNetworkError();
    }
    if (response.status === 401 && protectedRequest && retry) {
      await this.refresh();
      return this.request<T>(path, init, true, false);
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string; message?: string };
      throw new AuthApiError(body.error || "REQUEST_FAILED", response.status, typeof body.message === "string" ? body.message : null);
    }
    if (response.status === 204) return undefined as T;
    const body = await response.text();
    return body ? JSON.parse(body) as T : undefined as T;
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

  async getAttendanceToday(): Promise<AttendanceToday> {
    return this.request<AttendanceToday>("/api/me/attendance/today", {}, true);
  }

  async requestOperation<T>(path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
    return this.request<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, true);
  }

  /** Raw binary upload to a purpose-built Node route (no direct storage access). */
  async uploadOperation<T>(path: string, file: Blob, fileName: string): Promise<T> {
    return this.request<T>(path, { method: "POST", body: file, headers: {
      "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(fileName),
      ...(file.type ? { "X-File-Type": file.type } : {}),
    } }, true);
  }

  /** Anonymous, token-scoped candidate endpoints: no bearer token or cookies. */
  async requestPublic<T>(path: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<T> {
    return this.request<T>(path, { method, credentials: "omit", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  }

  async getAttendanceHistory(start: string, end: string): Promise<{ items: AttendanceItem[] }> {
    return this.request<{ items: AttendanceItem[] }>(`/api/me/attendance/history?${new URLSearchParams({ start, end })}`, {}, true);
  }

  async punchAttendance(action: "check-in" | "check-out", location: AttendanceLocation): Promise<{ saved: boolean; time: string }> {
    return this.request<{ saved: boolean; time: string }>(`/api/me/attendance/${action}`, {
      method: "POST", body: JSON.stringify(location),
    }, true);
  }

  async getDirectory(query: DirectoryQuery): Promise<DirectoryPage> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    return this.request<DirectoryPage>(`/api/employees?${params}`, {}, true);
  }

  async getReference(kind: ReferenceKind): Promise<ReferenceOption[]> {
    const result = await this.request<{ items: ReferenceOption[] }>(`/api/reference/${kind}`, {}, true);
    return result.items;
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
  (import.meta.env && import.meta.env.VITE_API_BASE_URL) || "",
);
