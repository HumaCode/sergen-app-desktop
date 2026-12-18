import { useCallback, useEffect, useState } from "react";
import { Award, CalendarDays, Check, CircleAlert, CircleCheck, LayoutTemplate, Sparkles, Users } from "lucide-react";
import { api, Event, EventStats, errMsg } from "./api";
import EventsPage from "./pages/EventsPage";
import ParticipantsPage from "./pages/ParticipantsPage";
import TemplatesPage from "./pages/TemplatesPage";
import GeneratePage from "./pages/GeneratePage";
import Splash from "./components/Splash";
import VerifyPage from "./pages/VerifyPage";
import { DialogHost } from "./components/Dialog";
import { DatabaseBackup, Mail, ShieldCheck } from "lucide-react";
import BackupModal from "./components/BackupModal";
import EmailPage from "./pages/EmailPage";

export type Page = "events" | "participants" | "templates" | "generate" | "email" | "verify";

const NAV = [
  { id: "events" as Page, label: "Event", desc: "Info & penomoran", icon: CalendarDays },
  { id: "participants" as Page, label: "Peserta", desc: "Import dari Excel", icon: Users },
  { id: "templates" as Page, label: "Desain", desc: "Atur posisi teks", icon: LayoutTemplate },
  { id: "generate" as Page, label: "Generate", desc: "PDF & PNG", icon: Sparkles },
  { id: "email" as Page, label: "Email", desc: "Kirim ke peserta", icon: Mail },
];

export type Ctx = {
  notify: (m: string, err?: boolean) => void;
  fail: (e: unknown) => void;
  changed: () => void; // panggil setelah data berubah agar statistik ikut diperbarui
  go: (p: Page) => void;
};

export default function App() {
  const [splash, setSplash] = useState(true);
  const [backup, setBackup] = useState(false);
  const [page, setPage] = useState<Page>("events");
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState<number>(0);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; err?: boolean }[]>([]);

  const notify = useCallback((msg: string, err = false) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, err }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), err ? 6000 : 3200);
  }, []);
  const fail = useCallback((e: unknown) => notify(errMsg(e), true), [notify]);

  const reloadEvents = useCallback(async () => {
    try {
      const list = await api.listEvents();
      setEvents(list);
      setEventId((cur) => (cur === 0 || list.some((e) => e.id === cur) ? (cur || list[0]?.id || 0) : list[0]?.id ?? 0));
    } catch (e) { fail(e); }
  }, [fail]);

  const refreshStats = useCallback(() => {
    if (!eventId) { setStats(null); return; }
    api.stats(eventId).then(setStats).catch(() => setStats(null));
  }, [eventId]);

  useEffect(() => { reloadEvents(); }, [reloadEvents]);
  useEffect(() => { refreshStats(); }, [refreshStats, page]);

  const event = events.find((e) => e.id === eventId);
  const ctx: Ctx = { notify, fail, changed: refreshStats, go: setPage };

  const done: Record<string, boolean> = {
    events: !!event,
    participants: (stats?.participants ?? 0) > 0,
    templates: (stats?.templates ?? 0) > 0,
    generate: (stats?.numbered ?? 0) > 0,
    email: (stats?.emailed ?? 0) > 0,
  };
  const progress = Object.values(done).filter(Boolean).length;

  return (
    <>
    {splash && <Splash onDone={() => setSplash(false)} />}
    <DialogHost />
    {backup && <BackupModal notify={notify} onClose={() => setBackup(false)} />}
    <div className={"app" + (splash ? " behind-splash" : " app-enter")}>
      <aside className="sidebar">
        <div className="brand">
          <div className="logo"><Award size={22} /></div>
          <div>
            <b>Sertifikat</b>
            <small>Generator</small>
          </div>
        </div>

        <div className="ev-card">
          <span className="ev-label">Event aktif</span>
          <select value={eventId} onChange={(e) => setEventId(Number(e.target.value))}>
            {events.length === 0 && <option value={0}>Belum ada event</option>}
            {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          {event && stats && (
            <div className="ev-stats">
              <div><b>{stats.participants}</b><span>peserta</span></div>
              <div><b>{stats.categories}</b><span>kategori</span></div>
              <div><b>{stats.templates}</b><span>desain</span></div>
            </div>
          )}
          <div className="ev-progress">
            <div className="ev-bar"><div style={{ width: `${(progress / NAV.length) * 100}%` }} /></div>
            <small>{progress}/{NAV.length} langkah selesai</small>
          </div>
        </div>

        <nav>
          {NAV.map((n, i) => {
            const Icon = n.icon;
            const locked = n.id !== "events" && !event;
            return (
              <button key={n.id} className={(page === n.id ? "active " : "") + (done[n.id] ? "done" : "")}
                disabled={locked} onClick={() => setPage(n.id)}>
                <span className="step">{done[n.id] ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                <span className="nav-text"><b>{n.label}</b><small>{n.desc}</small></span>
                <Icon size={17} className="nav-icon" />
              </button>
            );
          })}
        </nav>

        <button className={"verify-nav" + (page === "verify" ? " active" : "")} onClick={() => setPage("verify")}>
          <ShieldCheck size={18} />
          <span className="nav-text"><b>Verifikasi</b><small>Cek keaslian sertifikat</small></span>
        </button>

        <button className="backup-nav" onClick={() => setBackup(true)}>
          <DatabaseBackup size={16} /> <span>Backup & restore</span>
        </button>
        <div className="side-foot">Data tersimpan lokal di komputer ini</div>
      </aside>

      <main className="content">
        <div key={page + eventId} className="page-anim">
          {page === "events" && (
            <EventsPage {...ctx} events={events} stats={stats} selectedId={eventId} onSelect={setEventId} reload={reloadEvents} />
          )}
          {page === "participants" && event && <ParticipantsPage {...ctx} event={event} />}
          {page === "templates" && event && <TemplatesPage {...ctx} event={event} />}
          {page === "generate" && event && <GeneratePage {...ctx} event={event} />}
          {page === "email" && event && <EmailPage {...ctx} event={event} />}
          {page === "verify" && <VerifyPage {...ctx} />}
        </div>
      </main>

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={"toast" + (t.err ? " err" : "")}>
            {t.err ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
