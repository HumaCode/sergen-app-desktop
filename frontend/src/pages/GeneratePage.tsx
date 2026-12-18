import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, FileArchive, FileImage, FileStack, FileText, FolderOpen, RefreshCw, Sparkles } from "lucide-react";
import { api, Category, Event, GenerateResult, Progress, Template } from "../api";
import type { Ctx } from "../App";

type Props = Ctx & { event: Event };

const FORMATS = [
  { k: "pdf", icon: FileText, title: "PDF per peserta", desc: "Satu file PDF untuk tiap orang, siap dikirim" },
  { k: "png", icon: FileImage, title: "PNG per peserta", desc: "Gambar resolusi tinggi, cocok untuk WhatsApp" },
  { k: "mergedPdf", icon: FileStack, title: "PDF gabungan", desc: "Semua sertifikat dalam 1 file untuk dicetak" },
  { k: "zip", icon: FileArchive, title: "File ZIP", desc: "Semua hasil dikemas jadi satu arsip" },
] as const;

type Opt = { png: boolean; pdf: boolean; mergedPdf: boolean; zip: boolean };

export default function GeneratePage({ event, notify, fail, changed, go }: Props) {
  const [cats, setCats] = useState<Category[]>([]);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [opt, setOpt] = useState<Opt>(() => {
    try { return { png: false, pdf: true, mergedPdf: true, zip: false, ...JSON.parse(localStorage.getItem("genOpt") ?? "{}") }; }
    catch { return { png: false, pdf: true, mergedPdf: true, zip: false }; }
  });
  const [dir, setDir] = useState(localStorage.getItem("outputDir") ?? "");
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [result, setResult] = useState<GenerateResult | null>(null);

  useEffect(() => {
    Promise.all([api.listCategories(event.id), api.listTemplates(event.id)])
      .then(([c, t]) => { setCats(c); setTpls(t); setPicked(c.filter((x) => x.count > 0).map((x) => x.id)); })
      .catch(fail);
    return api.onProgress(setProg);
  }, [event.id]);

  useEffect(() => { localStorage.setItem("genOpt", JSON.stringify(opt)); }, [opt]);

  const hasTpl = (catId: number) => tpls.some((t) => t.categoryId === catId || t.categoryId === 0);
  const total = cats.filter((c) => picked.includes(c.id)).reduce((n, c) => n + c.count, 0);
  const missingTpl = cats.filter((c) => picked.includes(c.id) && !hasTpl(c.id));
  const noFormat = !opt.pdf && !opt.png && !opt.mergedPdf;

  const pickDir = async () => {
    const d = await api.pickOutputDir();
    if (d) { setDir(d); localStorage.setItem("outputDir", d); }
    return d;
  };

  const run = async () => {
    let out = dir;
    if (!out) { out = await pickDir(); if (!out) return; }
    setRunning(true); setResult(null); setProg({ done: 0, total, name: "" });
    try {
      const r = await api.generate({ eventId: event.id, categoryIds: picked, ...opt, outputDir: out });
      setResult(r);
      changed();
      notify(`${r.count} sertifikat selesai dibuat 🎉`);
    } catch (e) { fail(e); }
    setRunning(false);
  };

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pct = prog && prog.total ? prog.done / prog.total : 0;

  if (tpls.length === 0 || cats.every((c) => c.count === 0)) {
    return (
      <div className="page">
        <Header event={event} />
        <div className="card empty big">
          <AlertTriangle size={36} color="#e0a000" />
          <b>Belum siap untuk generate</b>
          <p className="muted">{cats.every((c) => c.count === 0) ? "Event ini belum punya peserta." : "Event ini belum punya desain sertifikat."}</p>
          <button className="primary" onClick={() => go(cats.every((c) => c.count === 0) ? "participants" : "templates")}>
            {cats.every((c) => c.count === 0) ? "Import peserta" : "Upload desain"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <Header event={event} />

      <div className="gen-layout">
        <div className="gen-left">
          <section className="card">
            <h3><span className="num">1</span> Kategori peserta</h3>
            <div className="cat-tiles">
              {cats.map((c) => (
                <button key={c.id} disabled={c.count === 0}
                  className={"tile" + (picked.includes(c.id) ? " on" : "") + (!hasTpl(c.id) ? " warn" : "")}
                  onClick={() => toggle(c.id)}>
                  <span className="tick">{picked.includes(c.id) && <Check size={13} strokeWidth={3} />}</span>
                  <b>{c.name}</b>
                  <span className="tile-count">{c.count} orang</span>
                  {!hasTpl(c.id) && <small><AlertTriangle size={12} /> tanpa desain</small>}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h3><span className="num">2</span> Format hasil</h3>
            <div className="fmt-tiles">
              {FORMATS.map((f) => {
                const Icon = f.icon;
                const on = opt[f.k];
                return (
                  <button key={f.k} className={"fmt" + (on ? " on" : "")} onClick={() => setOpt({ ...opt, [f.k]: !on })}>
                    <span className="fmt-icon"><Icon size={22} /></span>
                    <span className="fmt-text"><b>{f.title}</b><small>{f.desc}</small></span>
                    <span className={"switch" + (on ? " on" : "")}><i /></span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h3><span className="num">3</span> Folder penyimpanan</h3>
            <button className="folder-pick" onClick={pickDir}>
              <FolderOpen size={20} />
              <span className="grow">{dir || "Klik untuk memilih folder…"}</span>
              <span className="link">Ganti</span>
            </button>
            <p className="hint">Hasil disimpan di subfolder baru: <code>{(event.code || event.name)}_tanggal_jam</code></p>
          </section>
        </div>

        <div className="card gen-run">
          <Ring pct={result ? 1 : pct} running={running} done={!!result && result.errors.length === 0}
            label={running ? `${prog?.done ?? 0}/${prog?.total ?? total}` : result ? `${result.count}` : `${total}`}
            sub={running ? "sedang dibuat" : result ? "selesai" : "sertifikat"} />

          {running && prog?.name && <div className="now-name">✍️ {prog.name}</div>}

          {!running && !result && (
            <>
              <button className="primary big shine" disabled={total === 0 || noFormat || missingTpl.length > 0} onClick={run}>
                <Sparkles size={18} /> Generate {total} sertifikat
              </button>
              {missingTpl.length > 0 && <p className="warn-line">Kategori {missingTpl.map((c) => c.name).join(", ")} belum punya desain.</p>}
              {noFormat && <p className="warn-line">Pilih minimal satu format PDF atau PNG.</p>}
            </>
          )}

          {result && (
            <div className="result">
              {result.errors.length === 0 && <Confetti />}
              <p><b>{result.count}</b> sertifikat selesai dalam <b>{result.seconds.toFixed(1)}</b> detik</p>
              {result.errors.length > 0 && (
                <div className="errors">
                  <b>{result.errors.length} gagal:</b>
                  <ul>{result.errors.slice(0, 10).map((e, i) => <li key={i}>{e}</li>)}</ul>
                </div>
              )}
              <div className="actions">
                <button className="primary" onClick={() => api.openFolder(result.outputDir)}><FolderOpen size={16} /> Buka folder hasil</button>
                <button onClick={() => { setResult(null); setProg(null); }}><RefreshCw size={15} /> Generate lagi</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ event }: { event: Event }) {
  return (
    <header className="hero">
      <div className="hero-text">
        <span className="eyebrow"><Sparkles size={14} /> Langkah 4</span>
        <h1>Generate sertifikat</h1>
        <p>{event.name}: pilih kategori dan format, lalu klik generate.</p>
      </div>
    </header>
  );
}

export function Ring({ pct, label, sub, running, done, icon }: { pct: number; label: string; sub: string; running: boolean; done: boolean; icon?: React.ReactNode }) {
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className={"ring" + (running ? " running" : "") + (done ? " done" : "")}>
      {running && <span className="ring-halo" />}
      {done && <><span className="ring-burst" /><span className="ring-burst b2" /></>}
      <svg className="ring-svg" width="180" height="180" viewBox="0 0 180 180">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4f6bff" />
            <stop offset="100%" stopColor="#b07bff" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r={r} className="ring-bg" />
        <circle cx="90" cy="90" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      {running && (
        <svg className="ring-spin" width="180" height="180" viewBox="0 0 180 180">
          <circle cx="90" cy="90" r={84} strokeDasharray={`60 ${2 * Math.PI * 84}`} />
        </svg>
      )}
      <div className="ring-label">
        {done ? (
          <svg className="check-draw" width="64" height="64" viewBox="0 0 24 24">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : running ? (
          <>
            <span className="doc-stack">{icon ?? <FileText size={26} />}</span>
            <b>{Math.round(pct * 100)}%</b>
            <span>{label}</span>
          </>
        ) : (
          <><b>{label}</b><span>{sub}</span></>
        )}
        {done && <span className="done-text">{sub}</span>}
      </div>
    </div>
  );
}

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 70 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.6,
    dur: 1.8 + Math.random() * 1.4,
    color: ["#4f6bff", "#f0835a", "#20b48a", "#f5c542", "#e8556d", "#a35cf0"][i % 6],
    rot: Math.random() * 360,
    w: 6 + Math.random() * 6,
  })), []);
  return (
    <div className="confetti">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, background: p.color, width: p.w, height: p.w * 0.45,
          animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)` }} />
      ))}
    </div>
  );
}
