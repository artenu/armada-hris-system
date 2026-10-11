import { standaloneAuthClient, type StandaloneAuthClient } from "../../../lib/api/client.ts";
import { endpoint } from "../../../lib/api/ops.ts";
import { toResult, enc } from "../../../lib/api/result.ts";

// V17 "Pengumuman". Publishing is HCGA/Super Admin in SQL; attachments are
// uploaded to Node storage first and referenced only by the returned token.
export type AnnouncementRow = { id: string; title: string; content: string; announcement_type?: string; document_no?: string | null;
  attachment_path?: string | null; attachment_name?: string | null; attachment_mime?: string | null; target_type: "all" | "company" | "department";
  target_id: string | null; is_important: boolean; status: string; published_at: string; expires_at: string | null; author_name: string;
  is_read: boolean; read_at: string | null };

export function announcementsApi(client: StandaloneAuthClient = standaloneAuthClient) {
  return {
    list: endpoint<AnnouncementRow[]>(client, "GET", "/api/me/announcements"),
    nextNumber: endpoint<string>(client, "GET", "/api/announcements/next-number"),
    markRead: endpoint(client, "POST", "/api/me/announcements/:p_id/read"),
    create: endpoint<{ id: string; document_no: string }>(client, "POST", "/api/announcements"),
    uploadAttachment: (file: File) => toResult(client.uploadOperation<{ attachment_token: string; file_name: string }>("/api/announcements/attachments", file, file.name)),
    attachmentLink: (id: string) => toResult(client.requestOperation<{ url: string; expires_in: number }>(`/api/me/announcements/${enc(id)}/attachment-link`)),
  };
}
