import { useEffect, useState } from "react";
import {
  AlertTriangle, ArchiveRestore, CalendarDays, DatabaseBackup, Download, FolderOpen, History, LayoutTemplate, Monitor,
  ShieldCheck, Upload, Users, X,
} from "lucide-react";
import { api, BackupInfo, errMsg } from "../api";
import { dialog } from "./Dialog";

const size = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const label = (b: BackupInfo) => {
  const f = b.path.split(/[\\/]/).pop() ?? "";
  return f.startsWith("sebelum-restore") ? "Sebelum restore" : f.startsWith("otomatis") ? "Otomatis harian" : "Manual";
};

type Props = { onClose: () => void; notify: (m: string, err?: boolean) => void };

export default function BackupModal({ onClose, notify }: Props) {
  const [list, setList] = useState<BackupInfo[]>([]);
  const [busy, setBusy] = useState<"" | "backup" | "restore">("");
  const [made, setMade] = useState<BackupInfo | null>(null);

  const load = () => api.listBackups().then(setList).catch(() => {});
  useEffect(() => { load(); }, []);

  const backup = async () => {
    setBusy("backup");
    try {
      const b = await api.createBackup();
      if (b) { setMade(b); notify("Backup berhasil disimpan"); }
    } catch (e) { notify(errMsg(e), true); }
    setBusy("");
  };

  const restore = async (b: BackupInfo | null) => {
    try {
      if (!b) { b = await api.pickBackup(); if (!b) return; }
      const ok = await dialog.confirm({
        title: "Pulihkan data dari backup?",
        message: "Seluruh data saat ini (event, peserta, desain) akan DIGANTI dengan isi backup. Data sekarang dicadangkan otomatis terlebih dahulu, jadi masih bisa dikembalikan.",
        details: [
          { label: "Dibuat", value: `${b.createdAt}${b.computer ? " · " + b.computer : ""}` },
          { label: "Isi", value: `${b.events} event · ${b.participants} peserta · ${b.templates} desain` },
          ...(b.names?.length ? [{ label: "Event", value: b.names.join(", ") + (b.events > b.names.length ? ", …" : "") }] : []),
        ],
        confirmText: "Pulihkan", tone: "warning",
      });
      if (!ok) return;
      setBusy("restore");
      const r = await api.restoreBackup(b.path);
      await dialog.confirm({
        title: "Data berhasil dipulihkan",
        message: r.smtpReset
          ? "Backup berasal dari komputer lain, jadi password email perlu diisi ulang di halaman Email. Aplikasi akan dimuat ulang."
          : "Aplikasi akan dimuat ulang untuk menampilkan data hasil restore.",
        confirmText: "Oke, muat ulang", cancelText: "Tutup", tone: "info",
      });
      window.location.reload();
    } catch (e) { notify(errMsg(e), true); setBusy(""); }
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal backup" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon violet"><DatabaseBackup size={20} /></span>
          <div>
            <h2>Backup & restore</h2>
            <p className="muted">Amankan semua event, peserta, desain, dan font dalam satu file.</p>
          </div>
          <button className="icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="bk-cards">
          <div className="bk-card">
            <span className="bk-ico blue"><Download size={22} /></span>
            <b>Buat backup</b>
            <p>Simpan file <code>.zip</code> ke flashdisk, Google Drive, atau folder lain.</p>
            <button className="primary" disabled={!!busy} onClick={backup}>
              {busy === "backup" ? <span className="spinner" /> : <Download size={15} />} Simpan backup
            </button>
          </div>
          <div className="bk-card">
            <span className="bk-ico orange"><Upload size={22} /></span>
            <b>Pulihkan dari file</b>
            <p>Pakai backup dari komputer ini atau laptop panitia lain.</p>
            <button disabled={!!busy} onClick={() => restore(null)}>
              {busy === "restore" ? <span className="spinner" /> : <ArchiveRestore size={15} />} Pilih file backup
            </button>
          </div>
        </div>

        {made && (
          <div className="bk-done">
            <ShieldCheck size={18} />
            <span className="grow">Tersimpan: <b>{made.path.split(/[\\/]/).pop()}</b> ({size(made.size)}) — {made.events} event, {made.participants} peserta</span>
            <button className="small" onClick={() => api.showFile(made.path)}><FolderOpen size={13} /> Lihat</button>
          </div>
        )}

        <div className="bk-list">
          <div className="bk-list-head">
            <span className="regen-label"><History size={13} /> Backup otomatis</span>
            <button className="link-btn" onClick={() => api.openBackupFolder()}><FolderOpen size={13} /> Buka folder</button>
          </div>
          <p className="hint">Dibuat otomatis sekali sehari saat aplikasi dibuka (7 hari terakhir disimpan).</p>
          {list.length === 0 && <div className="empty small">Belum ada backup otomatis</div>}
          {list.map((b) => (
            <div key={b.path} className="bk-item">
              <span className={"bk-tag " + (label(b) === "Sebelum restore" ? "warn" : "")}>{label(b)}</span>
              <span className="grow">
                <b><CalendarDays size={12} /> {b.createdAt}</b>
                <small>
                  <span><CalendarDays size={11} /> {b.events} event</span>
                  <span><Users size={11} /> {b.participants} peserta</span>
                  <span><LayoutTemplate size={11} /> {b.templates} desain</span>
                  {b.computer && <span><Monitor size={11} /> {b.computer}</span>}
                  <span>{size(b.size)}</span>
                </small>
              </span>
              <button className="small" disabled={!!busy} onClick={() => restore(b)}><ArchiveRestore size={13} /> Pulihkan</button>
            </div>
          ))}
        </div>

        <p className="hint"><AlertTriangle size={12} /> Password email tidak bisa dipindah ke komputer lain (terenkripsi Windows); isi ulang setelah restore.</p>
      </div>
    </div>
  );
}
