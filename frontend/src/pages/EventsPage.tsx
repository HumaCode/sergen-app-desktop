import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Hash, LayoutTemplate, MapPin, Plus, RotateCcw, Save, Sparkles, Tag, Trash2, Users } from "lucide-react";
import { api, Event, EventStats } from "../api";
import type { Ctx } from "../App";
import { dialog } from "../components/Dialog";
import DuplicateModal from "../components/DuplicateModal";
import { Copy } from "lucide-react";

const EMPTY: Event = {
  id: 0, name: "", code: "", date: "", location: "",
  numberFormat: "{seq:3}/{code}/{roman_month}/{year}", nextSeq: 1,
};

const PRESETS = [
  { label: "001/KODE/XII/2026", value: "{seq:3}/{code}/{roman_month}/{year}" },
  { label: "KODE-2026-0001", value: "{code}-{year}-{seq:4}" },
  { label: "001/KODE/2026", value: "{seq:3}/{code}/{year}" },
  { label: "No. 1", value: "{seq}" },
];

const TOKENS = [
  { t: "{seq:3}", d: "urut 001" }, { t: "{seq}", d: "urut 1" }, { t: "{code}", d: "kode event" },
  { t: "{year}", d: "tahun" }, { t: "{month}", d: "bulan 12" }, { t: "{roman_month}", d: "bulan XII" },
];

const COLORS = ["#4f6bff", "#f0835a", "#20b48a", "#a35cf0", "#e8556d", "#2fa7d6", "#d8a332"];
export const colorFor = (id: number) => COLORS[id % COLORS.length];
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

type Props = Ctx & {
  events: Event[]; stats: EventStats | null; selectedId: number;
  onSelect: (id: number) => void; reload: () => Promise<void>;
};

export default function EventsPage({ events, stats, selectedId, onSelect, reload, notify, fail, go, changed }: Props) {
  const [dup, setDup] = useState(false);
  const dupSource = events.find((x) => x.id === selectedId);
  const [form, setForm] = useState<Event>(EMPTY);
  const [sample, setSample] = useState("");
  const [dirty, setDirty] = useState(false);
  const fmtRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ev = events.find((e) => e.id === selectedId);
    setForm(ev ? { ...ev } : EMPTY);
    setDirty(false);
  }, [selectedId, events]);

  useEffect(() => {
    api.previewNumber(form).then(setSample).catch(() => setSample(""));
  }, [form.numberFormat, form.code, form.nextSeq]);

  const set = (k: keyof Event, v: string | number) => { setForm({ ...form, [k]: v }); setDirty(true); };

  const insertToken = (tok: string) => {
    const el = fmtRef.current;
    const s = el?.selectionStart ?? form.numberFormat.length;
    const e = el?.selectionEnd ?? s;
    set("numberFormat", form.numberFormat.slice(0, s) + tok + form.numberFormat.slice(e));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + tok.length, s + tok.length); });
  };

  const save = async () => {
    try {
      const isNew = !form.id;
      const old = events.find((e) => e.id === form.id);
      const formatChanged = !!old && (old.numberFormat !== form.numberFormat || old.code !== form.code);
      const saved = await api.saveEvent(form);
      let msg = isNew ? `Event "${saved.name}" dibuat 🎉` : "Perubahan disimpan";
      if (formatChanged && (stats?.numbered ?? 0) > 0 && await dialog.confirm({
        title: "Perbarui nomor yang sudah ada?",
        tone: "warning",
        icon: <Hash size={24} />,
        message: <><b>{stats!.numbered} peserta</b> sudah punya nomor dengan format lama. Tulis ulang semuanya ke format baru?</>,
        details: [
          { label: "Format baru", value: <code>{form.numberFormat}</code> },
          { label: "Contoh", value: <span className="mono">{sample}</span> },
          { label: "Kode verifikasi", value: "tidak berubah" },
        ],
        confirmText: "Perbarui semua",
        cancelText: "Biarkan nomor lama",
      })) {
        const n = await api.renumber(saved.id);
        msg = `${n} nomor sertifikat diperbarui. Silakan generate ulang.`;
      }
      await reload();
      onSelect(saved.id);
      setDirty(false);
      changed();
      notify(msg);
    } catch (e) { fail(e); }
  };

  const del = async () => {
    if (!form.id || !(await dialog.confirm({
      title: "Hapus event ini?",
      tone: "danger",
      message: <>Event <b>{form.name}</b> beserta <b>semua peserta, kategori, dan desainnya</b> akan dihapus permanen. File sertifikat yang sudah di-generate tidak ikut terhapus.</>,
      details: stats ? [
        { label: "Peserta", value: stats.participants },
        { label: "Desain", value: stats.templates },
      ] : undefined,
      typeToConfirm: stats && stats.participants > 0 ? "HAPUS" : undefined,
      confirmText: "Hapus event",
    }))) return;
    try { await api.deleteEvent(form.id); onSelect(0); await reload(); notify("Event dihapus"); } catch (e) { fail(e); }
  };

  const renumberAll = async () => {
    if (!form.id || !(await dialog.confirm({
      title: "Terapkan format ke semua nomor?",
      tone: "warning",
      icon: <Hash size={24} />,
      message: "Semua nomor sertifikat ditulis ulang dengan format saat ini, urut mulai dari 1. Setelah itu, generate ulang sertifikatnya.",
      details: [
        { label: "Format", value: <code>{form.numberFormat}</code> },
        { label: "Urutan", value: "mulai dari 1" },
        { label: "Jumlah", value: `${stats?.numbered ?? 0} peserta bernomor` },
        { label: "Kode verifikasi", value: "tidak berubah" },
      ],
      confirmText: "Tulis ulang nomor",
    }))) return;
    try {
      const n = await api.renumber(form.id);
      await reload();
      changed();
      notify(`${n} nomor sertifikat diperbarui. Silakan generate ulang.`);
    } catch (e) { fail(e); }
  };

  const reset = async () => {
    if (!form.id || !(await dialog.confirm({
      title: "Reset nomor sertifikat?",
      tone: "warning",
      icon: <RotateCcw size={24} />,
      message: "Semua nomor dikosongkan dan urutan mulai lagi dari 1. Nomor baru dibuat saat generate berikutnya.",
      confirmText: "Reset nomor",
    }))) return;
    try { await api.resetNumbers(form.id); await reload(); changed(); notify("Nomor sertifikat direset"); } catch (e) { fail(e); }
  };

  const codeMissing = form.numberFormat.includes("{code}") && !form.code.trim();
  const isNew = form.id === 0;

  return (
    <div className="page">
      {dup && dupSource && (
        <DuplicateModal source={dupSource} stats={stats} notify={notify}
          onClose={() => setDup(false)} onDone={async (e) => { await reload(); onSelect(e.id); changed(); }} />
      )}
      <header className="hero">
        <div className="hero-text">
          <span className="eyebrow"><CalendarDays size={14} /> Langkah 1</span>
          <h1>{isNew ? "Buat event baru" : form.name || "Event"}</h1>
          <p>{isNew ? "Mulai dengan mengisi info acara: seminar, workshop, atau lomba." :
            [form.date, form.location].filter(Boolean).join(" · ") || "Lengkapi info event di bawah."}</p>
        </div>
        <button className="primary" onClick={() => onSelect(0)}><Plus size={16} /> Event baru</button>
      </header>

      {!isNew && stats && (
        <div className="stat-grid">
          <StatCard icon={Users} color="#4f6bff" value={stats.participants} label="Peserta" hint="Kelola peserta" onClick={() => go("participants")} />
          <StatCard icon={Tag} color="#20b48a" value={stats.categories} label="Kategori" hint="Peserta, Pembicara…" onClick={() => go("participants")} />
          <StatCard icon={LayoutTemplate} color="#a35cf0" value={stats.templates} label="Desain" hint="Atur template" onClick={() => go("templates")} />
          <StatCard icon={Sparkles} color="#f0835a" value={stats.numbered} label="Sudah bernomor"
            hint={stats.participants ? `${Math.round((stats.numbered / stats.participants) * 100)}% dari peserta` : "Belum generate"} onClick={() => go("generate")} />
        </div>
      )}

      <div className="split">
        <div className="card list">
          <div className="list-head">Semua event <span className="badge">{events.length}</span></div>
          {events.length === 0 && <div className="empty small">Belum ada event</div>}
          {events.map((e) => (
            <button key={e.id} className={"ev-item" + (e.id === selectedId ? " active" : "")} onClick={() => onSelect(e.id)}>
              <span className="avatar" style={{ background: colorFor(e.id) }}>{initials(e.code || e.name)}</span>
              <span className="ev-item-text">
                <b>{e.name}</b>
                <small>{[e.code, e.date].filter(Boolean).join(" · ") || "—"}</small>
              </span>
              {e.id === selectedId && (
                <span className="ev-dup" title="Duplikat event ini" onClick={(x) => { x.stopPropagation(); setDup(true); }}><Copy size={14} /></span>
              )}
            </button>
          ))}
          <button className="ev-item add" onClick={() => onSelect(0)}>
            <span className="avatar ghost"><Plus size={16} /></span>
            <span className="ev-item-text"><b>Tambah event</b></span>
          </button>
        </div>

        <div className="card form">
          <div className="form-head">
            <h2>{isNew ? "Detail event" : "Edit event"}</h2>
            {dirty && <span className="unsaved">● belum disimpan</span>}
          </div>

          <label>Nama event <em>*</em>
            <input autoFocus={isNew} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="cth. Seminar Nasional Teknologi 2026" />
          </label>
          <div className="row">
            <label><span className="lbl"><Tag size={13} /> Kode event</span>
              <input value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="cth. SEMNAS" />
            </label>
            <label><span className="lbl"><CalendarDays size={13} /> Tanggal <small>(teks di sertifikat)</small></span>
              <input value={form.date} onChange={(e) => set("date", e.target.value)} placeholder="cth. 11 Desember 2026" />
            </label>
          </div>
          <label><span className="lbl"><MapPin size={13} /> Lokasi</span>
            <input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="cth. Aula Utama Universitas ..." />
          </label>

          <div className="number-box">
            <div className="number-head">
              <span className="lbl"><Hash size={13} /> Nomor sertifikat</span>
              <div className="presets">
                {PRESETS.map((p) => (
                  <button key={p.value} className={"chip" + (form.numberFormat === p.value ? " active" : "")} onClick={() => set("numberFormat", p.value)}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="row">
              <label className="grow">Format
                <input ref={fmtRef} className="mono" value={form.numberFormat} onChange={(e) => set("numberFormat", e.target.value)} />
              </label>
              <label style={{ maxWidth: 130 }}>Mulai dari
                <input type="number" min={1} value={form.nextSeq} onChange={(e) => set("nextSeq", Number(e.target.value))} />
              </label>
            </div>
            <div className="tokens">
              {TOKENS.map((t) => (
                <button key={t.t} className="token" onClick={() => insertToken(t.t)} title={`Sisipkan ${t.t}`}>
                  <code>{t.t}</code><span>{t.d}</span>
                </button>
              ))}
            </div>
            <div className="number-preview">
              <span>Contoh nomor</span>
              <b key={sample} className="pop">{sample || "—"}</b>
            </div>
            {codeMissing && <div className="warn-line">⚠ Format memakai <code>{"{code}"}</code> tapi kode event masih kosong.</div>}
            {!isNew && (stats?.numbered ?? 0) > 0 && (
              <div className="renum-box">
                <span>
                  <b>{stats!.numbered} peserta</b> sudah punya nomor. Perubahan format hanya berlaku untuk peserta baru,
                  kecuali Anda menerapkannya ke semua.
                </span>
                <button className="small" disabled={dirty} title={dirty ? "Simpan dulu perubahan" : ""} onClick={renumberAll}>
                  <RotateCcw size={13} /> Terapkan ke semua
                </button>
              </div>
            )}
          </div>

          <div className="actions">
            {!isNew && <button className="danger ghost" onClick={del}><Trash2 size={15} /> Hapus</button>}
            {!isNew && <button className="ghost" onClick={reset}><RotateCcw size={15} /> Reset nomor</button>}
            {!isNew && <button className="ghost" onClick={() => setDup(true)}><Copy size={15} /> Duplikat</button>}
            <span className="grow" />
            <button className="primary" onClick={save} disabled={!form.name.trim() || (!dirty && !isNew)}>
              <Save size={15} /> {isNew ? "Buat event" : "Simpan"}
            </button>
            {!isNew && <button onClick={() => go("participants")}>Lanjut ke peserta <ArrowRight size={15} /></button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard(p: { icon: any; color: string; value: number; label: string; hint: string; onClick: () => void }) {
  const Icon = p.icon;
  return (
    <button className="stat" onClick={p.onClick} style={{ ["--c" as any]: p.color }}>
      <span className="stat-icon"><Icon size={20} /></span>
      <span className="stat-body">
        <b><CountUp value={p.value} /></b>
        <span>{p.label}</span>
        <small>{p.hint}</small>
      </span>
      <ArrowRight size={16} className="stat-go" />
    </button>
  );
}

export function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const from = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      setN(Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n}</>;
}
