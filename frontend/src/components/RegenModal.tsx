import { useEffect, useState } from "react";
import { Check, FileImage, FileText, FolderOpen, RefreshCw, Replace, X } from "lucide-react";
import { api, errMsg, Participant } from "../api";

type Props = {
  participant: Participant;
  onClose: () => void;
  onDone: (p: Participant, number: string) => void;
  notify: (m: string, err?: boolean) => void;
};

type Result = { dir: string; files: string[]; removed: string[]; number: string };

// Generate ulang sertifikat satu peserta (mis. setelah nama diperbaiki).
export default function RegenModal({ participant: p, onClose, onDone, notify }: Props) {
  const [img, setImg] = useState("");
  const [imgErr, setImgErr] = useState("");
  const [last, setLast] = useState("");
  const [fmt, setFmt] = useState<{ pdf: boolean; png: boolean }>(() => {
    try { return { pdf: true, png: false, ...JSON.parse(localStorage.getItem("regenFmt") ?? "{}") }; }
    catch { return { pdf: true, png: false }; }
  });
  const [mode, setMode] = useState<"last" | "other">("last");
  const [dir, setDir] = useState(localStorage.getItem("regenDir") ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    api.previewParticipant(p.id).then(setImg).catch((e) => setImgErr(errMsg(e)));
    api.lastOutput(p.eventId).then((d) => { setLast(d); if (!d) setMode("other"); });
  }, [p.id]);

  useEffect(() => { localStorage.setItem("regenFmt", JSON.stringify(fmt)); }, [fmt]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const pickDir = async () => {
    const d = await api.pickOutputDir();
    if (d) { setDir(d); localStorage.setItem("regenDir", d); setMode("other"); }
  };

  const run = async () => {
    if (mode === "other" && !dir) { await pickDir(); return; }
    setBusy(true);
    try {
      const r = await api.generateOne({ participantId: p.id, ...fmt, replaceLast: mode === "last", outputDir: dir });
      setResult(r);
      onDone(p, r.number);
      notify(`Sertifikat ${p.name} berhasil dibuat ulang`);
    } catch (e) { notify(errMsg(e), true); }
    setBusy(false);
  };

  const fileName = (f: string) => f.split(/[\\/]/).pop();

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal regen" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon violet"><RefreshCw size={20} /></span>
          <div>
            <h2>Generate ulang sertifikat</h2>
            <p className="muted">{p.name} · {p.categoryName}{p.number ? ` · ${p.number}` : " · nomor dibuat otomatis"}</p>
          </div>
          <button className="icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="regen-body">
          <div className={"preview-img regen-preview" + (!img && !imgErr ? " loading" : "")}>
            {img && <img src={img} />}
            {imgErr && <span className="warn-line">{imgErr}</span>}
            {!img && !imgErr && <span className="spinner big" />}
          </div>

          {!result ? (
            <div className="regen-side">
              <div className="regen-group">
                <span className="regen-label">Format</span>
                <div className="regen-fmts">
                  <button className={"fmt mini" + (fmt.pdf ? " on" : "")} onClick={() => setFmt({ ...fmt, pdf: !fmt.pdf })}>
                    <span className="fmt-icon"><FileText size={18} /></span><b>PDF</b>
                    <span className={"switch" + (fmt.pdf ? " on" : "")}><i /></span>
                  </button>
                  <button className={"fmt mini" + (fmt.png ? " on" : "")} onClick={() => setFmt({ ...fmt, png: !fmt.png })}>
                    <span className="fmt-icon"><FileImage size={18} /></span><b>PNG</b>
                    <span className={"switch" + (fmt.png ? " on" : "")}><i /></span>
                  </button>
                </div>
              </div>

              <div className="regen-group">
                <span className="regen-label">Simpan ke</span>
                <button className={"radio-card" + (mode === "last" ? " on" : "")} disabled={!last} onClick={() => setMode("last")}>
                  <span className="radio" />
                  <span className="radio-text">
                    <b><Replace size={14} /> Ganti di hasil generate terakhir</b>
                    <small>{last ? last : "Belum ada hasil generate massal untuk event ini"}</small>
                  </span>
                </button>
                <button className={"radio-card" + (mode === "other" ? " on" : "")} onClick={() => (dir ? setMode("other") : pickDir())}>
                  <span className="radio" />
                  <span className="radio-text">
                    <b><FolderOpen size={14} /> Folder lain</b>
                    <small>{dir || "Klik untuk memilih folder…"}</small>
                  </span>
                  {dir && <span className="link" onClick={(e) => { e.stopPropagation(); pickDir(); }}>Ganti</span>}
                </button>
                {mode === "last" && last && (
                  <p className="hint">File lama orang ini akan dihapus dan diganti. PDF gabungan & ZIP tidak ikut diperbarui.</p>
                )}
              </div>

              <button className="primary big" disabled={busy || (!fmt.pdf && !fmt.png) || !!imgErr} onClick={run}>
                {busy ? <span className="spinner" /> : <RefreshCw size={17} />} Generate ulang
              </button>
            </div>
          ) : (
            <div className="regen-side regen-done">
              <div className="done-badge"><Check size={30} strokeWidth={3} /></div>
              <b>Selesai!</b>
              <div className="file-list">
                {result.files.map((f) => (
                  <button key={f} className="file-item" onClick={() => api.showFile(f)} title="Tampilkan di folder">
                    {f.endsWith(".pdf") ? <FileText size={16} /> : <FileImage size={16} />}
                    <span>{fileName(f)}</span>
                  </button>
                ))}
              </div>
              {result.removed.length > 0 && (
                <p className="hint">File lama dihapus: {result.removed.join(", ")}</p>
              )}
              <div className="actions">
                <button className="primary" onClick={() => api.showFile(result.files[0])}><FolderOpen size={15} /> Tampilkan di folder</button>
                <button onClick={onClose}>Tutup</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
