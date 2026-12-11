import { useEffect, useState } from "react";
import { api, Event } from "../api";
import type { Ctx } from "../App";

const EMPTY: Event = {
  id: 0, name: "", code: "", date: "", location: "",
  numberFormat: "{seq:3}/{code}/{roman_month}/{year}", nextSeq: 1,
};

type Props = Ctx & {
  events: Event[]; selectedId: number; onSelect: (id: number) => void;
  reload: () => Promise<void>; onNext: () => void;
};

export default function EventsPage({ events, selectedId, onSelect, reload, onNext, notify, fail }: Props) {
  const [form, setForm] = useState<Event>(EMPTY);
  const [sample, setSample] = useState("");

  useEffect(() => {
    const ev = events.find((e) => e.id === selectedId);
    setForm(ev ? { ...ev } : EMPTY);
  }, [selectedId, events]);

  useEffect(() => {
    api.previewNumber(form).then(setSample).catch(() => setSample(""));
  }, [form.numberFormat, form.code, form.nextSeq]);

  const set = (k: keyof Event, v: string | number) => setForm({ ...form, [k]: v });

  const save = async () => {
    try {
      const saved = await api.saveEvent(form);
      await reload();
      onSelect(saved.id);
      notify(form.id ? "Event diperbarui" : "Event dibuat");
    } catch (e) { fail(e); }
  };

  const del = async () => {
    if (!form.id || !confirm(`Hapus event "${form.name}" beserta semua peserta & template?`)) return;
    try {
      await api.deleteEvent(form.id);
      await reload();
      notify("Event dihapus");
    } catch (e) { fail(e); }
  };

  const reset = async () => {
    if (!form.id || !confirm("Reset semua nomor sertifikat event ini dan mulai lagi dari 1?")) return;
    try {
      await api.resetNumbers(form.id);
      await reload();
      notify("Nomor sertifikat direset");
    } catch (e) { fail(e); }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Event</h1>
          <p>Buat event seperti seminar, workshop, atau lomba, lalu atur format nomor sertifikatnya.</p>
        </div>
        <button onClick={() => onSelect(0)}>+ Event baru</button>
      </header>

      <div className="split">
        <div className="card list">
          {events.length === 0 && <div className="empty">Belum ada event. Isi form di samping untuk membuat event pertama.</div>}
          {events.map((e) => (
            <button key={e.id} className={"list-item" + (e.id === selectedId ? " active" : "")} onClick={() => onSelect(e.id)}>
              <b>{e.name}</b>
              <small>{[e.code, e.date, e.location].filter(Boolean).join(" · ")}</small>
            </button>
          ))}
        </div>

        <div className="card form">
          <h2>{form.id ? "Edit event" : "Event baru"}</h2>
          <label>Nama event *
            <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Seminar Nasional Teknologi 2026" />
          </label>
          <div className="row">
            <label>Kode event
              <input value={form.code} onChange={(e) => set("code", e.target.value)} placeholder="SEMNAS" />
            </label>
            <label>Tanggal (teks di sertifikat)
              <input value={form.date} onChange={(e) => set("date", e.target.value)} placeholder="11 Desember 2026" />
            </label>
          </div>
          <label>Lokasi
            <input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Aula Universitas ..." />
          </label>
          <div className="row">
            <label className="grow">Format nomor sertifikat
              <input value={form.numberFormat} onChange={(e) => set("numberFormat", e.target.value)} />
            </label>
            <label style={{ maxWidth: 140 }}>Nomor berikutnya
              <input type="number" min={1} value={form.nextSeq} onChange={(e) => set("nextSeq", Number(e.target.value))} />
            </label>
          </div>
          <div className="hint">
            Contoh: <code>{sample || "-"}</code>
            <br />
            Kode yang tersedia: <code>{"{seq}"}</code> <code>{"{seq:3}"}</code> (001) <code>{"{code}"}</code>{" "}
            <code>{"{year}"}</code> <code>{"{month}"}</code> <code>{"{roman_month}"}</code> (XII)
          </div>
          <div className="actions">
            {form.id !== 0 && <button className="danger ghost" onClick={del}>Hapus</button>}
            {form.id !== 0 && <button className="ghost" onClick={reset}>Reset nomor</button>}
            <span className="grow" />
            <button className="primary" onClick={save}>Simpan</button>
            {form.id !== 0 && <button onClick={onNext}>Lanjut ke peserta →</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
