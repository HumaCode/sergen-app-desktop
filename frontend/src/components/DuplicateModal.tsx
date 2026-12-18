import { useState } from "react";
import { CalendarDays, Copy, LayoutTemplate, Mail, MapPin, Tag, Users, X } from "lucide-react";
import { api, errMsg, Event, EventStats } from "../api";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Tebak nama event berikutnya: "Ngobar Januari" -> "Ngobar Februari", "Batch 3" -> "Batch 4".
export function nextName(name: string): string {
  for (let i = 0; i < 12; i++) {
    const re = new RegExp(`\\b${MONTHS[i]}\\b`, "i");
    if (re.test(name)) return name.replace(re, MONTHS[(i + 1) % 12]);
  }
  const m = name.match(/^(.*?)(\d+)(\D*)$/);
  if (m && Number(m[2]) < 1900) return m[1] + String(Number(m[2]) + 1).padStart(m[2].length, "0") + m[3];
  return name + " (salinan)";
}

type Props = {
  source: Event; stats: EventStats | null;
  onClose: () => void; onDone: (e: Event) => void; notify: (m: string, err?: boolean) => void;
};

export default function DuplicateModal({ source, stats, onClose, onDone, notify }: Props) {
  const [f, setF] = useState({ name: nextName(source.name), code: source.code, date: "", location: source.location });
  const [opt, setOpt] = useState({ templates: true, email: true, participants: false });
  const [busy, setBusy] = useState(false);

  const OPTS = [
    { k: "templates" as const, icon: LayoutTemplate, title: "Desain sertifikat", desc: `${stats?.templates ?? 0} desain beserta posisi teks & QR` },
    { k: "email" as const, icon: Mail, title: "Template email", desc: "Subjek & isi pesan email" },
    { k: "participants" as const, icon: Users, title: "Daftar peserta", desc: `${stats?.participants ?? 0} orang — nomor & status email dikosongkan` },
  ];

  const run = async () => {
    setBusy(true);
    try {
      const r = await api.duplicateEvent({ sourceId: source.id, ...f, ...opt });
      notify(`Event "${r.event.name}" dibuat dari "${source.name}"`);
      onDone(r.event);
      onClose();
    } catch (e) { notify(errMsg(e), true); }
    setBusy(false);
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal dup" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon violet"><Copy size={20} /></span>
          <div>
            <h2>Duplikat event</h2>
            <p className="muted">Salin pengaturan dari <b>{source.name}</b> ke event baru.</p>
          </div>
          <button className="icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="smtp-grid">
          <label className="span2">Nama event baru
            <input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}
              onFocus={(e) => e.target.select()} />
          </label>
          <label><span className="lbl"><Tag size={13} /> Kode event</span>
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
          </label>
          <label><span className="lbl"><CalendarDays size={13} /> Tanggal</span>
            <input value={f.date} placeholder={source.date ? `sebelumnya: ${source.date}` : "cth. 11 Desember 2026"}
              onChange={(e) => setF({ ...f, date: e.target.value })} />
          </label>
          <label className="span2"><span className="lbl"><MapPin size={13} /> Lokasi</span>
            <input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
          </label>
        </div>

        <div className="dup-opts">
          <span className="regen-label">Ikut disalin</span>
          <div className="dup-fixed"><Tag size={14} /> Kategori & format nomor <small>(selalu, nomor mulai lagi dari 1)</small></div>
          {OPTS.map((o) => {
            const Icon = o.icon; const on = opt[o.k];
            return (
              <button key={o.k} className={"opt-row" + (on ? " on" : "")} onClick={() => setOpt({ ...opt, [o.k]: !on })}>
                <span className="opt-ico"><Icon size={17} /></span>
                <span className="grow"><b>{o.title}</b><small>{o.desc}</small></span>
                <span className={"switch" + (on ? " on" : "")}><i /></span>
              </button>
            );
          })}
        </div>

        <div className="actions end">
          <button onClick={onClose}>Batal</button>
          <button className="primary" disabled={busy || !f.name.trim()} onClick={run}>
            {busy ? <span className="spinner" /> : <Copy size={15} />} Buat event
          </button>
        </div>
      </div>
    </div>
  );
}
