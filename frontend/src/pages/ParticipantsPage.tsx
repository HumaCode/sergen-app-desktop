import { useCallback, useEffect, useMemo, useState } from "react";
import { FileDown } from "lucide-react";
import { ArrowRight, Check, FileSpreadsheet, Pencil, Plus, RefreshCw, Search, Trash2, Upload, UserPlus, Users, X } from "lucide-react";
import { api, Category, Event, Participant, Sheet, useFileDrop } from "../api";
import type { Ctx } from "../App";
import RegenModal from "../components/RegenModal";
import { dialog } from "../components/Dialog";

type Props = Ctx & { event: Event };

const CAT_COLORS = ["#4f6bff", "#f0835a", "#20b48a", "#a35cf0", "#e8556d", "#2fa7d6", "#d8a332"];

function guess(headers: string[], words: string[]): number {
  const h = headers.map((x) => x.toLowerCase());
  for (const w of words) { const i = h.findIndex((x) => x === w); if (i >= 0) return i; }
  for (const w of words) { const i = h.findIndex((x) => x.includes(w)); if (i >= 0) return i; }
  return -1;
}
const initials = (s: string) =>
  s.replace(/(Prof|Dr|Ir|Eng|Drs|Hj?)\.\s*/gi, "").split(/[\s,]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function ParticipantsPage({ event, notify, fail, changed, go }: Props) {
  const [cats, setCats] = useState<Category[]>([]);
  const [catFilter, setCatFilter] = useState(0);
  const [list, setList] = useState<Participant[]>([]);
  const [q, setQ] = useState("");
  const [newCat, setNewCat] = useState("");
  const [imp, setImp] = useState<null | {
    path: string; sheet: Sheet; nameCol: number; emailCol: number; categoryCol: number;
    numberCol: number; defaultCategoryId: number; skipDuplicates: boolean;
  }>(null);
  const [adding, setAdding] = useState({ name: "", email: "", categoryId: 0 });
  const [showAdd, setShowAdd] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(0);
  const [regen, setRegen] = useState<Participant | null>(null);
  // peserta yang diedit setelah sertifikatnya pernah dibuat
  const [stale, setStale] = useState<Set<number>>(new Set());

  const startEdit = async (p: Participant) => {
    if (editing && editing.id !== p.id && !(await dialog.confirm({
      title: "Buang perubahan?",
      tone: "warning",
      message: <>Baris <b>{editing.name || "(tanpa nama)"}</b> sedang diedit dan belum disimpan.</>,
      confirmText: "Buang & edit baris lain",
      cancelText: "Kembali mengedit",
    }))) return;
    setEditing({ ...p, extra: { ...(p.extra || {}) } });
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.name.trim()) { notify("Nama tidak boleh kosong", true); return; }
    setSaving(true);
    try {
      const saved = await api.updateParticipant(editing);
      const movedOut = catFilter !== 0 && saved.categoryId !== catFilter;
      setList((l) => movedOut ? l.filter((x) => x.id !== saved.id) : l.map((x) => (x.id === saved.id ? saved : x)));
      setEditing(null);
      setFlash(saved.id);
      setTimeout(() => setFlash(0), 1200);
      api.listCategories(event.id).then(setCats);
      changed();
      if (saved.number) {
        setStale((s) => new Set(s).add(saved.id));
        notify("Disimpan. Klik ⟳ di baris itu untuk generate ulang sertifikatnya.");
      } else {
        notify(movedOut ? `${saved.name} dipindah ke ${saved.categoryName}` : "Perubahan disimpan");
      }
    } catch (e) { fail(e); }
    setSaving(false);
  };

  const reload = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([api.listCategories(event.id), api.listParticipants(event.id, catFilter)]);
      setCats(c);
      setList(p);
    } catch (e) { fail(e); }
  }, [event.id, catFilter, fail]);

  useEffect(() => { reload(); }, [reload]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? list.filter((p) => p.name.toLowerCase().includes(s) || p.email.toLowerCase().includes(s)) : list;
  }, [list, q]);

  const openSheet = async (path: string) => {
    try {
      const sheet = await api.readExcel(path);
      setImp({
        path, sheet,
        nameCol: Math.max(0, guess(sheet.headers, ["nama", "nama lengkap", "name", "nama peserta"])),
        emailCol: guess(sheet.headers, ["email", "e-mail", "surel"]),
        categoryCol: guess(sheet.headers, ["kategori", "peran", "role", "jabatan", "sebagai"]),
        numberCol: -1,
        defaultCategoryId: catFilter || cats[0]?.id || 0,
        skipDuplicates: true,
      });
    } catch (e) { fail(e); }
  };

  const dragging = useFileDrop([".xlsx", ".xlsm", ".csv"], openSheet);

  const downloadTemplate = async () => {
    try {
      const path = await api.saveImportTemplate(event.id);
      if (!path) return;
      const open = await dialog.confirm({
        title: "Template tersimpan",
        tone: "info",
        icon: <FileSpreadsheet size={24} />,
        message: <>Isi data peserta di file ini, simpan, lalu seret ke halaman ini atau klik <b>Import Excel</b>.</>,
        details: [
          { label: "File", value: path.split(/[\\/]/).pop() },
          { label: "Kolom wajib", value: "Nama Lengkap" },
          { label: "Baris contoh", value: "otomatis dilewati saat import" },
        ],
        confirmText: "Buka di Excel",
        cancelText: "Nanti saja",
      });
      if (open) api.openFile(path);
    } catch (e) { fail(e); }
  };

  const startImport = async () => {
    try { const path = await api.pickExcelFile(); if (path) openSheet(path); } catch (e) { fail(e); }
  };

  const doImport = async () => {
    if (!imp) return;
    setImporting(true);
    try {
      const r = await api.importExcel({ ...imp, eventId: event.id });
      setImp(null);
      await reload();
      changed();
      notify(`${r.imported} peserta berhasil diimport` + (r.skipped ? ` · ${r.skipped} dilewati` : ""));
    } catch (e) { fail(e); }
    setImporting(false);
  };

  const addCat = async () => {
    if (!newCat.trim()) return;
    try { await api.addCategory(event.id, newCat); setNewCat(""); reload(); changed(); } catch (e) { fail(e); }
  };
  const delCat = async (c: Category) => {
    if (!(await dialog.confirm({
      title: `Hapus kategori "${c.name}"?`,
      tone: "danger",
      message: c.count > 0
        ? <><b>{c.count} peserta</b> di dalam kategori ini ikut terhapus.</>
        : "Kategori ini kosong.",
      confirmText: "Hapus kategori",
    }))) return;
    try { await api.deleteCategory(c.id); if (catFilter === c.id) setCatFilter(0); reload(); changed(); } catch (e) { fail(e); }
  };
  const renameCat = async (c: Category) => {
    const n = await dialog.prompt({
      title: "Ganti nama kategori",
      label: "Nama kategori",
      defaultValue: c.name,
      placeholder: "mis. Pembicara",
      validate: (v) => !v ? "Nama tidak boleh kosong"
        : cats.some((x) => x.id !== c.id && x.name.toLowerCase() === v.toLowerCase()) ? "Kategori dengan nama ini sudah ada" : null,
    });
    if (!n || n === c.name) return;
    try { await api.renameCategory(c.id, n); reload(); } catch (e) { fail(e); }
  };
  const addOne = async () => {
    const categoryId = adding.categoryId || catFilter || cats[0]?.id;
    if (!adding.name.trim() || !categoryId) return;
    try {
      await api.addParticipant({ eventId: event.id, categoryId, name: adding.name.trim(), email: adding.email.trim(), extra: {} });
      setAdding({ ...adding, name: "", email: "" });
      reload(); changed();
      notify(`${adding.name.trim()} ditambahkan`);
    } catch (e) { fail(e); }
  };
  const del = async (p: Participant) => {
    try { await api.deleteParticipant(p.id); setList((l) => l.filter((x) => x.id !== p.id)); reload(); changed(); } catch (e) { fail(e); }
  };
  const delAll = async () => {
    if (!(await dialog.confirm({
      title: "Hapus semua peserta?",
      tone: "danger",
      message: <>Semua <b>{total} peserta</b> di event <b>{event.name}</b> akan dihapus permanen, termasuk nomor & kode verifikasinya.</>,
      typeToConfirm: "HAPUS",
      confirmText: "Hapus semua",
    }))) return;
    try { await api.deleteAllParticipants(event.id); reload(); changed(); notify("Semua peserta dihapus"); } catch (e) { fail(e); }
  };

  const extraCols = useMemo(() => {
    const s = new Set<string>();
    list.forEach((p) => Object.keys(p.extra || {}).forEach((k) => s.add(k)));
    ["nama", "nama_lengkap", "email", "kategori", "nomor", "no", "name"].forEach((k) => s.delete(k));
    return Array.from(s).slice(0, 2);
  }, [list]);

  const catColor = (id: number) => CAT_COLORS[cats.findIndex((c) => c.id === id) % CAT_COLORS.length] ?? "#888";
  const total = cats.reduce((n, c) => n + c.count, 0);

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-text">
          <span className="eyebrow"><Users size={14} /> Langkah 2</span>
          <h1>Peserta</h1>
          <p><b>{total}</b> peserta di {event.name}. Seret file Excel ke jendela ini atau klik Import.</p>
        </div>
        <div className="actions">
          {total > 0 && <button className="danger ghost" onClick={delAll}><Trash2 size={15} /> Hapus semua</button>}
          <button onClick={downloadTemplate} title="Download contoh format Excel untuk import"><FileDown size={15} /> Template Excel</button>
          <button onClick={() => setShowAdd((v) => !v)}><UserPlus size={15} /> Tambah manual</button>
          <button className="primary" onClick={startImport}><FileSpreadsheet size={16} /> Import Excel</button>
        </div>
      </header>

      <div className="split narrow-left">
        <div className="card cat-card">
          <div className="list-head">Kategori</div>
          <button className={"cat-item" + (catFilter === 0 ? " active" : "")} onClick={() => setCatFilter(0)}>
            <span className="dot" style={{ background: "#9aa3b5" }} /> <b>Semua</b><span className="badge">{total}</span>
          </button>
          {cats.map((c) => (
            <div key={c.id} className={"cat-item" + (catFilter === c.id ? " active" : "")} onClick={() => setCatFilter(c.id)}>
              <span className="dot" style={{ background: catColor(c.id) }} />
              <b>{c.name}</b>
              <span className="badge">{c.count}</span>
              <span className="mini">
                <button title="Ganti nama" onClick={(e) => { e.stopPropagation(); renameCat(c); }}><Pencil size={13} /></button>
                <button title="Hapus" onClick={(e) => { e.stopPropagation(); delCat(c); }}><X size={14} /></button>
              </span>
            </div>
          ))}
          <div className="cat-add">
            <input placeholder="Kategori baru…" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCat()} />
            <button className="icon-btn" onClick={addCat} title="Tambah kategori"><Plus size={16} /></button>
          </div>
          {total > 0 && (
            <button className="next-btn" onClick={() => go("templates")}>Lanjut ke desain <ArrowRight size={15} /></button>
          )}
        </div>

        <div className="card table-card">
          <div className="table-tools">
            <div className="search">
              <Search size={15} />
              <input placeholder={`Cari di ${list.length} peserta…`} value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button className="icon" onClick={() => setQ("")}><X size={14} /></button>}
            </div>
            {list.length > 0 && <span className="table-tip"><Pencil size={12} /> klik dua kali baris untuk edit</span>}
          </div>
          {showAdd && (
            <div className="add-row slide-down">
              <input autoFocus placeholder="Nama lengkap peserta" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addOne()} />
              <input placeholder="Email (opsional)" value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addOne()} />
              <select value={adding.categoryId || catFilter || cats[0]?.id || 0} onChange={(e) => setAdding({ ...adding, categoryId: Number(e.target.value) })}>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button className="primary" onClick={addOne}><Plus size={15} /> Tambah</button>
            </div>
          )}

          {list.length === 0 ? (
            <>
              <button className="dropzone" onClick={startImport}>
                <span className="dz-icon"><Upload size={28} /></span>
                <b>Seret file Excel ke sini</b>
                <span>atau klik untuk memilih file .xlsx / .csv</span>
                <small>Baris pertama harus berisi judul kolom, mis. <code>Nama</code>, <code>Email</code>, <code>Kategori</code></small>
              </button>
              <div className="tpl-hint">
                <FileDown size={18} />
                <span>Belum punya file? <b>Download template Excel</b> yang sudah berisi format kolom &amp; contoh pengisian.</span>
                <button className="small primary" onClick={downloadTemplate}>Download template</button>
              </div>
            </>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>#</th><th>Nama</th><th>Kategori</th><th>Email</th>
                    {extraCols.map((k) => <th key={k}>{k.replace(/_/g, " ")}</th>)}
                    <th>No. Sertifikat</th><th style={{ width: 104 }} />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p, i) => editing?.id === p.id ? (
                    <EditRow key={p.id} index={i} draft={editing} cats={cats} extraCols={extraCols} saving={saving}
                      numberTaken={!!editing.number.trim() && list.some((x) => x.id !== p.id && x.number === editing.number.trim())}
                      onChange={setEditing} onSave={saveEdit} onCancel={() => setEditing(null)} />
                  ) : (
                    <tr key={p.id} className={"view-row" + (flash === p.id ? " flash" : "")}
                      style={{ animationDelay: `${Math.min(i, 20) * 15}ms` }}
                      onDoubleClick={() => startEdit(p)} title="Klik dua kali untuk mengedit">
                      <td className="muted">{i + 1}</td>
                      <td>
                        <div className="person">
                          <span className="avatar sm" style={{ background: catColor(p.categoryId) }}>{initials(p.name)}</span>
                          <b>{p.name}</b>
                          {stale.has(p.id) && <button className="stale-tag" onClick={() => setRegen(p)} title="Data berubah setelah sertifikat dibuat">perlu generate ulang</button>}
                        </div>
                      </td>
                      <td><span className="pill" style={{ ["--c" as any]: catColor(p.categoryId) }}>{p.categoryName}</span></td>
                      <td className="muted">{p.email}</td>
                      {extraCols.map((k) => <td key={k} className="muted">{p.extra?.[k]}</td>)}
                      <td className="mono">
                        {p.number || <span className="muted soft">otomatis</span>}
                        {p.verifyCode && <small className="vcode" title="Kode verifikasi">{p.verifyCode}</small>}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="icon" onClick={() => startEdit(p)} title="Edit"><Pencil size={14} /></button>
                          <button className="icon regen-btn" onClick={() => setRegen(p)} title="Generate ulang sertifikat orang ini"><RefreshCw size={14} /></button>
                          <button className="icon del" onClick={() => del(p)} title="Hapus"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length === 0 && <div className="empty small">Tidak ada yang cocok dengan “{q}”</div>}
            </div>
          )}
        </div>
      </div>

      {regen && (
        <RegenModal participant={regen} notify={notify} onClose={() => setRegen(null)}
          onDone={(done, number) => {
            setList((l) => l.map((x) => (x.id === done.id ? { ...x, number } : x)));
            setStale((s) => { const n = new Set(s); n.delete(done.id); return n; });
            changed();
          }} />
      )}

      {dragging && (
        <div className="drop-overlay">
          <div><FileSpreadsheet size={48} /><b>Lepaskan untuk import</b><span>.xlsx · .csv</span></div>
        </div>
      )}

      {imp && (
        <div className="modal-bg" onClick={() => setImp(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span className="modal-icon"><FileSpreadsheet size={20} /></span>
              <div>
                <h2>Import peserta</h2>
                <p className="muted">{imp.path.split(/[\\/]/).pop()} · <b>{imp.sheet.rows.length}</b> baris data</p>
              </div>
              <button className="icon" onClick={() => setImp(null)}><X size={18} /></button>
            </div>
            <div className="grid4">
              <ColSel label="Kolom nama *" headers={imp.sheet.headers} value={imp.nameCol} onChange={(v) => setImp({ ...imp, nameCol: v })} />
              <ColSel label="Kolom email" headers={imp.sheet.headers} value={imp.emailCol} none onChange={(v) => setImp({ ...imp, emailCol: v })} />
              <ColSel label="Kolom kategori" headers={imp.sheet.headers} value={imp.categoryCol} none onChange={(v) => setImp({ ...imp, categoryCol: v })} />
              <ColSel label="Kolom no. sertifikat" headers={imp.sheet.headers} value={imp.numberCol} none noneLabel="— buat otomatis —" onChange={(v) => setImp({ ...imp, numberCol: v })} />
            </div>
            <div className="row">
              <label>{imp.categoryCol >= 0 ? "Kategori jika kolom kosong" : "Masukkan ke kategori"}
                <select value={imp.defaultCategoryId} onChange={(e) => setImp({ ...imp, defaultCategoryId: Number(e.target.value) })}>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={imp.skipDuplicates} onChange={(e) => setImp({ ...imp, skipDuplicates: e.target.checked })} />
                Lewati nama yang sudah ada
              </label>
            </div>
            <div className="info-box">
              {imp.categoryCol >= 0 && <>Kategori baru di Excel (mis. “Pembicara”) dibuat otomatis. </>}
              Kolom lain tetap disimpan dan bisa dipakai di desain, mis. <code>{"{{asal_instansi}}"}</code>.
            </div>
            <div className="table-wrap small">
              <table>
                <thead><tr>{imp.sheet.headers.map((h, i) => (
                  <th key={i} className={colClass(imp, i)}>{h}{colTag(imp, i)}</th>
                ))}</tr></thead>
                <tbody>
                  {imp.sheet.rows.slice(0, 8).map((r, i) => (
                    <tr key={i}>{r.map((c, j) => <td key={j} className={colClass(imp, j)}>{c}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="actions">
              <span className="grow" />
              <button className="ghost" onClick={() => setImp(null)}>Batal</button>
              <button className="primary" onClick={doImport} disabled={importing}>
                {importing ? <span className="spinner" /> : <Upload size={15} />} Import {imp.sheet.rows.length} peserta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type Imp = { nameCol: number; emailCol: number; categoryCol: number; numberCol: number };
function colClass(m: Imp, i: number) {
  return i === m.nameCol ? "hl" : i === m.emailCol || i === m.categoryCol || i === m.numberCol ? "hl2" : "";
}
function colTag(m: Imp, i: number) {
  const t = i === m.nameCol ? "nama" : i === m.emailCol ? "email" : i === m.categoryCol ? "kategori" : i === m.numberCol ? "nomor" : "";
  return t ? <span className="col-tag">{t}</span> : null;
}

function ColSel(p: { label: string; headers: string[]; value: number; none?: boolean; noneLabel?: string; onChange: (v: number) => void }) {
  return (
    <label>{p.label}
      <select value={p.value} onChange={(e) => p.onChange(Number(e.target.value))}>
        {p.none && <option value={-1}>{p.noneLabel ?? "— tidak ada —"}</option>}
        {p.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>
  );
}

// Baris tabel dalam mode edit: Enter = simpan, Esc = batal.
function EditRow(p: {
  index: number; draft: Participant; cats: Category[]; extraCols: string[]; saving: boolean; numberTaken: boolean;
  onChange: (d: Participant) => void; onSave: () => void; onCancel: () => void;
}) {
  const d = p.draft;
  const set = (patch: Partial<Participant>) => p.onChange({ ...d, ...patch });
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); p.onSave(); }
    if (e.key === "Escape") { e.preventDefault(); p.onCancel(); }
  };
  return (
    <tr className="edit-row" onKeyDown={key}>
      <td className="muted">{p.index + 1}</td>
      <td><input autoFocus className={!d.name.trim() ? "invalid" : ""} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Nama lengkap" onFocus={(e) => e.target.select()} /></td>
      <td>
        <select value={d.categoryId} onChange={(e) => set({ categoryId: Number(e.target.value) })}>
          {p.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </td>
      <td><input value={d.email} onChange={(e) => set({ email: e.target.value })} placeholder="email@contoh.com" /></td>
      {p.extraCols.map((k) => (
        <td key={k}><input value={d.extra?.[k] ?? ""} onChange={(e) => set({ extra: { ...d.extra, [k]: e.target.value } })} /></td>
      ))}
      <td>
        <input className={"mono" + (p.numberTaken ? " invalid" : "")} value={d.number} onChange={(e) => set({ number: e.target.value })}
          placeholder="otomatis" title={p.numberTaken ? "Nomor ini sudah dipakai peserta lain" : "Kosongkan agar dibuat otomatis"} />
        {p.numberTaken && <small className="field-warn">nomor sudah dipakai</small>}
      </td>
      <td>
        <div className="row-actions show">
          <button className="icon ok" onClick={p.onSave} disabled={p.saving} title="Simpan (Enter)">
            {p.saving ? <span className="spinner dark" /> : <Check size={16} />}
          </button>
          <button className="icon" onClick={p.onCancel} title="Batal (Esc)"><X size={16} /></button>
        </div>
      </td>
    </tr>
  );
}