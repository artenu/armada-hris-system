import { standaloneAuthClient, type StandaloneAuthClient } from "./client.ts";
import { endpoint } from "./ops.ts";
import { toResult, enc } from "./result.ts";

// V17 ESS portal remainder: notifications, preferences, greeting, birthdays,
// own photo, chat and voluntary password change. All scoped to the caller.
export type ArmadaNotification = { id: number; category: string; title: string; body: string; target_tab: string | null; entity_id: string | null; created_at: string };
export type PortalPreferences = { theme: "armada" | "ocean" | "forest" | "graphite"; avatar_url: string | null; compact_mode: boolean; avatar_position_y?: number | null };
export type PortalSettings = { preferences: PortalPreferences | null; preferred_name: string | null };
export type BirthdayToday = { employee_id: string; full_name: string; employee_no: string; is_me: boolean };
export type ChatCoworker = { employee_id: string; employee_no: string; full_name: string; position: string; avatar_url: string | null; unread_count: number;
  last_seen_at?: string | null; online?: boolean };
export type ChatMessage = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null };
export type FileLink = { url: string; expires_in: number };

export function essApi(client: StandaloneAuthClient = standaloneAuthClient) {
  return {
    notifications: endpoint<ArmadaNotification[]>(client, "GET", "/api/me/notifications"),
    markNotificationsRead: endpoint<number>(client, "POST", "/api/me/notifications/read"),
    markRequestNotificationsRead: endpoint(client, "POST", "/api/me/notifications/read-requests"),
    portalSettings: endpoint<PortalSettings>(client, "GET", "/api/me/portal-settings"),
    savePreferences: endpoint<PortalPreferences>(client, "PUT", "/api/me/portal-preferences"),
    setPreferredName: endpoint<string>(client, "PUT", "/api/me/preferred-name"),
    birthdaysToday: endpoint<BirthdayToday[]>(client, "GET", "/api/me/birthdays-today"),
    profilePhotoLink: () => toResult(client.requestOperation<{ url: string | null }>("/api/me/profile-photo-link")),
    uploadProfilePhoto: (file: File) => toResult(client.uploadOperation<{ path: string }>("/api/me/profile-photo", file, file.name)),
    chatCoworkers: endpoint<ChatCoworker[]>(client, "GET", "/api/me/chat/coworkers"),
    chatMessages: (peerId: string) => toResult(client.requestOperation<{ result: ChatMessage[] }>(`/api/me/chat/${enc(peerId)}/messages`).then(body => body.result)),
    sendChat: (peerId: string, body: string) => toResult(client.requestOperation(`/api/me/chat/${enc(peerId)}/messages`, "POST", { body })),
    changePassword: (newPassword: string) => toResult(client.requestOperation<{ changed: boolean }>("/api/auth/change-password", "POST", { new_password: newPassword })),
  };
}

// Avatar URLs may still hold historical storage links; only render links served by this API.
export const servedByApi = (url: string | null | undefined) =>
  Boolean(url && standaloneAuthClient.apiOrigin && url.startsWith(`${standaloneAuthClient.apiOrigin}/api/files/`));
