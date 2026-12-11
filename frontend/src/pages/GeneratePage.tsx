import { useEffect, useState } from "react";
import { api, Category, Event, GenerateResult, Progress, Template } from "../api";
import type { Ctx } from "../App";

type Props = Ctx & { event: Event };

export default function GeneratePage({ event, notify, fail }: Props) {
  const [cats, setCats] = useState<Category[]>([]);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [opt, setOpt] = useState({ png: false, pdf: true, mergedPdf: true, zip: false });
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

  const hasTpl = (catId: number) => tpls.some((t) => t.categoryId === catId || t.categoryId === 0);
  const total = cats.filter((c) => picked.includes(c.id)).reduce((n, c) => n + c.count, 0);

  const pickDir = async () => {
    const d = await api.pickOutputDir();
    if (d) { setDir(d); localStorage.setItem("outputDir", d); }
  };

  const run = async () => {
    if (!dir) { await pickDir(); return; }
    setRunning(true); setResult(null); setProg({ done: 0, total, name: "" });
    try {
      const r = await api.generate({ eventId: event.id, categoryIds: picked, ...opt, outputDir: dir });
      setResult(r);
      notify(`${r.count} sertifikat selesai dibuat`);
    } catch (e) { fail(e); }
    setRunning(false);
  };

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pct = prog && prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Generate sertifikat</h1>
          <p>{event.name}: pilih kategori dan format output.</p>
        </div>
      </header>

      <div className="gen-grid">
        <div className="card">
          <h3>1. Kategori peserta</h3>
          {cats.map((c) => (
            <label key={c.id} className={"check row-check" + (!hasTpl(c.id) ? " warn" : "")}>
              <input type="checkbox" checked={picked.includes(c.id)} disabled={c.count === 0} onChange={() => toggle(c.id)} />
              <span className="grow">{c.name}</span>
              <span className="badge">{c.count}</span>
              {!hasTpl(c.id) && <small>belum ada template</small>}
            </label>
          ))}
        </div>

        <div className="card">
          <h3>2. Format</h3>
          <label className="check"><input type="checkbox" checked={opt.pdf} onChange={(e) => setOpt({ ...opt, pdf: e.target.checked })} /> PDF per peserta</label>
          <label className="check"><input type="checkbox" checked={opt.png} onChange={(e) => setOpt({ ...opt, png: e.target.checked })} /> PNG per peserta</label>
          <label className="check"><input type="checkbox" checked={opt.mergedPdf} onChange={(e) => setOpt({ ...opt, mergedPdf: e.target.checked })} /> 1 PDF gabungan (untuk dicetak)</label>
          <label className="check"><input type="checkbox" checked={opt.zip} onChange={(e) => setOpt({ ...opt, zip: e.target.checked })} /> Buat juga file ZIP</label>
        </div>

        <div className="card">
          <h3>3. Folder hasil</h3>
          <div className="row tight">
            <input readOnly value={dir} placeholder="Belum dipilih" onClick={pickDir} />
            <button onClick={pickDir}>Pilih…</button>
          </div>
          <p className="hint">Hasil disimpan di subfolder baru: <code>{(event.code || event.name)}_tanggal_jam</code></p>
        </div>
      </div>

      <div className="card gen-run">
        <button className="primary big" disabled={running || total === 0 || (!opt.pdf && !opt.png && !opt.mergedPdf)} onClick={run}>
          {running ? "Sedang membuat…" : `Generate ${total} sertifikat`}
        </button>
        {prog && (running || result) && (
          <div className="progress">
            <div className="bar"><div style={{ width: pct + "%" }} /></div>
            <small className="muted">{prog.done} / {prog.total} {running && prog.name ? `· ${prog.name}` : ""}</small>
          </div>
        )}
        {result && (
          <div className="result">
            <p>✅ <b>{result.count}</b> sertifikat selesai dalam {result.seconds.toFixed(1)} detik.</p>
            {result.errors.length > 0 && (
              <div className="errors">
                <b>{result.errors.length} gagal:</b>
                <ul>{result.errors.slice(0, 20).map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
            <button onClick={() => api.openFolder(result.outputDir)}>Buka folder hasil</button>
          </div>
        )}
      </div>
    </div>
  );
}
