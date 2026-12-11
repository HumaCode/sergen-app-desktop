import { useCallback, useEffect, useState } from "react";
import { api, Event, errMsg } from "./api";
import EventsPage from "./pages/EventsPage";
import ParticipantsPage from "./pages/ParticipantsPage";
import TemplatesPage from "./pages/TemplatesPage";
import GeneratePage from "./pages/GeneratePage";

type Page = "events" | "participants" | "templates" | "generate";

const NAV: { id: Page; label: string; step: string }[] = [
  { id: "events", label: "Event", step: "1" },
  { id: "participants", label: "Peserta", step: "2" },
  { id: "templates", label: "Desain & Template", step: "3" },
  { id: "generate", label: "Generate", step: "4" },
];

export default function App() {
  const [page, setPage] = useState<Page>("events");
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState<number>(0);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);

  const notify = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), err ? 6000 : 3000);
  }, []);
  const fail = useCallback((e: unknown) => notify(errMsg(e), true), [notify]);

  const reloadEvents = useCallback(async () => {
    try {
      const list = await api.listEvents();
      setEvents(list);
      setEventId((cur) => (list.some((e) => e.id === cur) ? cur : list[0]?.id ?? 0));
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    reloadEvents();
  }, [reloadEvents]);

  const event = events.find((e) => e.id === eventId);
  const ctx = { notify, fail };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">S</div>
          <div>
            <b>Sertifikat</b>
            <small>Generator</small>
          </div>
        </div>
        <label className="ev-select">
          <span>Event aktif</span>
          <select value={eventId} onChange={(e) => setEventId(Number(e.target.value))}>
            {events.length === 0 && <option value={0}>Belum ada event</option>}
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </label>
        <nav>
          {NAV.map((n) => (
            <button
              key={n.id}
              className={page === n.id ? "active" : ""}
              disabled={n.id !== "events" && !event}
              onClick={() => setPage(n.id)}
            >
              <span className="step">{n.step}</span>
              {n.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="content">
        {page === "events" && (
          <EventsPage {...ctx} events={events} selectedId={eventId} onSelect={setEventId} reload={reloadEvents}
            onNext={() => setPage("participants")} />
        )}
        {page === "participants" && event && <ParticipantsPage key={event.id} {...ctx} event={event} />}
        {page === "templates" && event && <TemplatesPage key={event.id} {...ctx} event={event} />}
        {page === "generate" && event && <GeneratePage key={event.id} {...ctx} event={event} />}
      </main>
      {toast && <div className={"toast" + (toast.err ? " err" : "")}>{toast.msg}</div>}
    </div>
  );
}

export type Ctx = { notify: (m: string, err?: boolean) => void; fail: (e: unknown) => void };
