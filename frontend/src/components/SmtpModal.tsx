import { useEffect, useState } from "react";
import { Eye, EyeOff, Info, Lock, Mail, Save, Send, X } from "lucide-react";
import { api, errMsg, SMTPSettings } from "../api";

const PRESETS = [
  { id: "gmail", label: "Gmail", host: "smtp.gmail.com", port: 587, security: "starttls" as const },
  { id: "outlook", label: "Outlook / Office 365", host: "smtp.office365.com", port: 587, security: "starttls" as const },
  { id: "mailtrap", label: "Mailtrap (tes)", host: "sandbox.smtp.mailtrap.io", port: 2525, security: "starttls" as const },
  { id: "custom", label: "Lainnya", host: "", port: 587, security: "starttls" as const },
];

type Props = { onGuide?: () => void; onClose: () => void; onSaved: (s: SMTPSettings) => void; notify: (m: string, err?: boolean) => void };

export default function SmtpModal({ onClose, onSaved, notify, onGuide }: Props) {
  const [s, setS] = useState<SMTPSettings | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const [testTo, setTestTo] = useState("");

  useEffect(() => { api.getSMTP().then(setS).catch((e) => notify(errMsg(e), true)); }, []);
  if (!s) return null;

  const set = (p: Partial<SMTPSettings>) => setS({ ...s, ...p });
  const preset = PRESETS.find((p) => p.host && p.host === s.host)?.id ?? "custom";
  const isGmail = s.host.includes("gmail");
  const isEmail = (x: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim());
  const fromBad = !isEmail(s.fromAddr || s.username);

  const save = async () => {
    setBusy("save");
    try { await api.saveSMTP(s); notify("Pengaturan email disimpan"); onSaved({ ...s, password: "", hasPassword: s.hasPassword || !!s.password }); onClose(); }
    catch (e) { notify(errMsg(e), true); }
    setBusy("");
  };
  const test = async () => {
    setBusy("test");
    try { await api.testSMTP(s, testTo); notify(`Email uji terkirim ke ${testTo || s.fromAddr || s.username} ✔`); }
    catch (e) { notify(errMsg(e), true); }
    setBusy("");
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal smtp" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon violet"><Mail size={20} /></span>
          <div>
            <h2>Pengaturan email (SMTP)</h2>
            <p className="muted">Akun yang dipakai untuk mengirim sertifikat.
              {onGuide && <> <button className="link-btn inline" onClick={onGuide}>Lihat panduan →</button></>}</p>
          </div>
          <button className="icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="seg">
          {PRESETS.map((p) => (
            <button key={p.id} className={preset === p.id ? "active" : ""}
              onClick={() => set(p.id === "custom" ? { host: preset === "custom" ? s.host : "" } : { host: p.host, port: p.port, security: p.security })}>
              {p.label}
            </button>
          ))}
        </div>

        {s.host.includes("mailtrap") && (
          <div className="smtp-note">
            <Info size={16} />
            <span><b>Mode tes:</b> email tidak sampai ke peserta, semuanya masuk ke inbox Mailtrap Anda. Ambil <b>Username</b> &amp; <b>Password</b> di
              Mailtrap → Sandboxes → inbox → <b>SMTP Settings</b>. Akun gratis dibatasi jumlah email per bulan dan kecepatan kirim, jadi pakai jeda ≥ 1 detik.</span>
          </div>
        )}
        {isGmail && (
          <div className="smtp-note">
            <Info size={16} />
            <span>Gmail wajib memakai <b>App Password</b> (bukan password biasa). Aktifkan verifikasi 2 langkah, lalu buat di
              <b> Akun Google → Keamanan → Sandi aplikasi</b>. Batas kirim Gmail ±500 email/hari.</span>
          </div>
        )}

        <div className="smtp-grid">
          <label className="span2">Host SMTP
            <input value={s.host} placeholder="smtp.domain.com" onChange={(e) => set({ host: e.target.value })} />
          </label>
          <label>Port
            <input type="number" value={s.port || ""} onChange={(e) => set({ port: Number(e.target.value) })} />
          </label>
          <label>Keamanan
            <select value={s.security} onChange={(e) => {
              const v = e.target.value as SMTPSettings["security"];
              set({ security: v, port: v === "ssl" ? 465 : v === "starttls" ? 587 : 25 });
            }}>
              <option value="starttls">STARTTLS (587)</option>
              <option value="ssl">SSL/TLS (465)</option>
              <option value="none">Tanpa enkripsi</option>
            </select>
          </label>
          <label>Username / email
            <input value={s.username} placeholder="panitia@gmail.com" onChange={(e) => set({ username: e.target.value })} />
          </label>
          <label>Password {isGmail && <small className="muted">(App Password)</small>}
            <span className="pw">
              <input type={show ? "text" : "password"} value={s.password}
                placeholder={s.hasPassword ? "•••••••• (tersimpan, kosongkan jika tidak diubah)" : "Password"}
                onChange={(e) => set({ password: e.target.value })} />
              <button className="icon" type="button" onClick={() => setShow(!show)}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </span>
          </label>
          <label>Nama pengirim
            <input value={s.fromName} placeholder="Panitia Seminar" onChange={(e) => set({ fromName: e.target.value })} />
          </label>
          <label>Email pengirim
            <input value={s.fromAddr} className={fromBad ? "invalid" : ""}
              placeholder={isEmail(s.username) ? s.username : "panitia@contoh.com"} onChange={(e) => set({ fromAddr: e.target.value })} />
            {fromBad && <span className="field-warn">Wajib alamat email{s.username && !isEmail(s.username) ? " (username ini bukan email)" : ""}</span>}
          </label>
          <label className="span2">Jeda antar email
            <select value={s.delayMs} onChange={(e) => set({ delayMs: Number(e.target.value) })}>
              <option value={0}>Tanpa jeda</option>
              <option value={500}>0,5 detik</option>
              <option value={1000}>1 detik (disarankan)</option>
              <option value={3000}>3 detik</option>
              <option value={5000}>5 detik</option>
            </select>
          </label>
        </div>

        <p className="hint"><Lock size={12} /> Password disimpan terenkripsi oleh Windows dan hanya bisa dibuka oleh akun Windows ini.</p>

        <div className="smtp-test">
          <input value={testTo} placeholder={`Kirim email uji ke… (default: ${s.fromAddr || (isEmail(s.username) ? s.username : "email pengirim")})`}
            onChange={(e) => setTestTo(e.target.value)} />
          <button disabled={!!busy || !s.host || fromBad} onClick={test}>
            {busy === "test" ? <span className="spinner" /> : <Send size={15} />} Kirim email uji
          </button>
        </div>

        <div className="actions end">
          <button onClick={onClose}>Batal</button>
          <button className="primary" disabled={!!busy || !s.host || fromBad} onClick={save}>
            {busy === "save" ? <span className="spinner" /> : <Save size={15} />} Simpan
          </button>
        </div>
      </div>
    </div>
  );
}
