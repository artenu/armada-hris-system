import type { StandaloneAuthClient } from "./client.ts";
import { toResult, type ApiResult } from "./result.ts";

// Client side of the Phase 3 operation routes. Each exported method is bound to
// ONE fixed route; the server never receives a function name. Legacy argument
// objects keep their `p_` names here: path placeholders are filled from them and
// the remaining keys are sent without the prefix (query for GET, JSON otherwise).
// Responses are `{ result }`, unwrapped to keep the V17.37 `{ data, error }` use.
export type Args = Record<string, unknown>;
// Legacy modules consumed untyped supabase-js results; keep that contract here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Legacy = any;
type Method = "GET" | "POST" | "PUT" | "DELETE";

export function endpoint<T = Legacy>(client: StandaloneAuthClient, method: Method, template: string) {
  return (args: Args = {}): Promise<ApiResult<T>> => {
    const rest: Args = { ...args };
    const path = template.replace(/:(p_[a-z0-9_]+)/g, (_match, key: string) => {
      const value = rest[key];
      delete rest[key];
      return encodeURIComponent(String(value ?? ""));
    });
    const payload = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key.replace(/^p_/, ""), value]));
    if (method === "GET") {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(payload)) if (value !== null && value !== undefined && value !== "") query.set(key, String(value));
      const suffix = query.toString();
      return toResult(client.requestOperation<{ result: T }>(suffix ? `${path}?${suffix}` : path).then((body) => body.result));
    }
    return toResult(client.requestOperation<{ result: T }>(path, method, Object.keys(payload).length ? payload : undefined).then((body) => body.result));
  };
}

// Create (POST base) when the id is empty, otherwise update (PUT base/:id).
export function upsert<T = Legacy>(client: StandaloneAuthClient, base: string, key = "p_id") {
  const create = endpoint<T>(client, "POST", base);
  const update = endpoint<T>(client, "PUT", `${base}/:${key}`);
  return (args: Args = {}) => {
    if (args[key]) return update(args);
    const rest = { ...args };
    delete rest[key];
    return create(rest);
  };
}
