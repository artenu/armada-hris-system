"use client";
// V17.37 "Chat Armada" widget (employee portal). V17 delivered messages and
// online presence through Supabase Realtime; standalone polls the same V17
// functions while the panel is open, and presence comes from the heartbeat
// (last_seen_at, online within 2 minutes).
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import { essApi, servedByApi, type ChatCoworker, type ChatMessage } from "../../lib/api/ess.ts";
import { presenceLabel } from "../../hooks/usePresenceHeartbeat.ts";

const api = essApi();
export type EmployeeChatHandle = { open: () => void };

export const EmployeeChat = forwardRef<EmployeeChatHandle, { myEmployeeId: string }>(function EmployeeChat({ myEmployeeId }, ref) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatCoworkers, setChatCoworkers] = useState<ChatCoworker[]>([]);
  const [chatPeer, setChatPeer] = useState<ChatCoworker | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatBody, setChatBody] = useState("");
  const [chatPosition, setChatPosition] = useState<{ x: number; y: number } | null>(null);
  const chatDragRef = useRef<{ dx: number; dy: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  async function loadChatCoworkers() { const { data } = await api.chatCoworkers(); setChatCoworkers(data ?? []);
    setChatPeer(current => current ? (data ?? []).find(person => person.employee_id === current.employee_id) ?? current : current); }
  async function loadChatMessages(peerId: string) { const { data } = await api.chatMessages(peerId); setChatMessages(data ?? []); void loadChatCoworkers(); }
  async function sendChat(event: FormEvent) {
    event.preventDefault(); if (!chatPeer || !chatBody.trim()) return;
    const { error } = await api.sendChat(chatPeer.employee_id, chatBody.trim());
    if (!error) { setChatBody(""); await loadChatMessages(chatPeer.employee_id); }
  }
  useImperativeHandle(ref, () => ({ open: () => { setChatOpen(true); void loadChatCoworkers(); } }));
  useEffect(() => {
    void loadChatCoworkers();
    try { const saved = window.localStorage.getItem("armada-chat-position"); if (saved) setChatPosition(JSON.parse(saved)); } catch { /* per-viewer convenience only */ }
    const timer = window.setInterval(() => void loadChatCoworkers(), 60000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!chatOpen || !chatPeer) return;
    const timer = window.setInterval(() => void loadChatMessages(chatPeer.employee_id), 10000);
    return () => window.clearInterval(timer);
  }, [chatOpen, chatPeer?.employee_id]);
  useEffect(() => {
    const close = (event: PointerEvent) => { if (chatOpen && rootRef.current && !rootRef.current.contains(event.target as Node)) setChatOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [chatOpen]);
  const unread = chatCoworkers.reduce((n, x) => n + Number(x.unread_count || 0), 0);
  const initials = (name: string) => name.split(" ").slice(0, 2).map(x => x[0]).join("");

  return <div ref={rootRef} className={`employee-chat ${chatOpen ? "open" : ""}`} style={chatPosition ? { left: chatPosition.x, top: chatPosition.y, right: "auto", bottom: "auto" } : undefined}>
    <button type="button" className="chat-drag-handle" aria-label="Pindahkan chat" title="Geser posisi chat"
      onPointerDown={event => { const rect = event.currentTarget.parentElement?.getBoundingClientRect(); if (!rect) return; chatDragRef.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (!chatDragRef.current) return; setChatPosition({ x: Math.max(8, Math.min(window.innerWidth - 175, event.clientX - chatDragRef.current.dx)), y: Math.max(70, Math.min(window.innerHeight - 58, event.clientY - chatDragRef.current.dy)) }); }}
      onPointerUp={event => { chatDragRef.current = null; event.currentTarget.releasePointerCapture(event.pointerId); try { if (chatPosition) window.localStorage.setItem("armada-chat-position", JSON.stringify(chatPosition)); } catch { /* ignore */ } }}>⋮⋮</button>
    <button className="chat-launcher" onClick={() => { setChatOpen(!chatOpen); if (!chatOpen) void loadChatCoworkers(); }}><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-12 7L4 20l1.5-3.5a8 8 0 1 1 14.5-5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></svg></span>
      <b>Chat Armada</b>{unread > 0 && <em>{unread}</em>}</button>
    {chatOpen && <div className="chat-panel" role="dialog" aria-label="Chat Armada"><header><button onClick={() => { if (chatPeer) setChatPeer(null); else setChatOpen(false); }} aria-label={chatPeer ? "Kembali" : "Tutup"}>{chatPeer ? "←" : "⌄"}</button>
      <div><b>{chatPeer?.full_name || "Chat Karyawan"}</b><small>{chatPeer ? presenceLabel(chatPeer.last_seen_at, chatPeer.online) : "Percakapan internal Armada"}</small></div></header>
      {chatPeer ? <><div className="chat-messages">{chatMessages.length ? chatMessages.map(msg => <article key={msg.id} className={msg.sender_id === myEmployeeId ? "mine" : "theirs"}><p>{msg.body}</p><small>{new Date(msg.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</small></article>)
        : <div className="chat-empty">Mulai percakapan dengan {chatPeer.full_name}.</div>}</div>
        <form onSubmit={sendChat}><input aria-label="Pesan" value={chatBody} onChange={e => setChatBody(e.target.value)} placeholder="Tulis pesan" maxLength={2000} /><button>Kirim</button></form></>
        : <div className="chat-contacts">{chatCoworkers.map(person => <button key={person.employee_id} onClick={() => { setChatPeer(person); void loadChatMessages(person.employee_id); }}>
          <span className="contact-avatar">{servedByApi(person.avatar_url) ? <img src={person.avatar_url!} alt="" /> : initials(person.full_name)}{person.online && <i aria-label="Online" />}</span>
          <div><b>{person.full_name}</b><small>{person.position} · {presenceLabel(person.last_seen_at, person.online)}</small></div>{person.unread_count > 0 && <em>{person.unread_count}</em>}</button>)}</div>}
    </div>}
  </div>;
});
