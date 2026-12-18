import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CalendarDays, Hash, KeyRound, MapPin, Search, ShieldAlert, ShieldCheck, Tag, User } from "lucide-react";
import { api, errMsg } from "../api";
import type { Ctx } from "../App";
import OnlineVerify from "../components/OnlineVerify";

type Result = Awaited<ReturnType<typeof api.verify>>;

export default function VerifyPage({ fail, notify }: Ctx) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [checked, setChecked] = useState("");
  const [history, setHistory] = useState<{ q: string; ok: boolean; name: string }[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { input.current?.focus(); }, []);

  const check = async (value = q) => {
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    try {
      const r = await api.verify(v);
      setRes(r);
      setChecked(v);
      setHistory((h) => [{ q: v.length > 40 ? v.slice(0, 40) + "…" : v, ok: r.found, name: r.found ? r.participant.name : "" }, ...h].slice(0, 6));
    } catch (e) { fail(errMsg(e)); }
    setBusy(false);
  };

  const p = res?.participant;
  const ev = res?.event;

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-text">
          <span className="eyebrow"><ShieldCheck size={14} /> Verifikasi</span>
          <h1>Cek keaslian sertifikat</h1>
          <p>Masukkan kode verifikasi (mis. <code>K7QX-M2PA</code>), nomor sertifikat, atau tempel seluruh teks hasil scan QR.</p>
        </div>
      </header>

      <div className="verify-box card">
        <div className="verify-input">
          <KeyRound size={22} />
          <textarea ref={input} rows={1} value={q} placeholder="Ketik / tempel kode di sini lalu tekan Enter"
            onChange={(e) => setQ(e.target.value)}
            onPaste={(e) => { const t = e.clipboardData.getData("text"); if (t) { e.preventDefault(); setQ(t); check(t); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); check(); } }} />
          <button className="primary" disabled={busy || !q.trim()} onClick={() => check()}>
            {busy ? <span className="spinner" /> : <Search size={16} />} Cek
          </button>
        </div>
        <p className="hint">Tips: scan QR di sertifikat dengan kamera HP → salin teksnya → tempel di sini. Pengecekan otomatis saat ditempel.</p>
      </div>

      {res && (
        <div key={checked} className={"verify-result card " + (res.found ? "ok" : "bad")}>
          {res.found && p && ev ? (
            <>
              <div className="vr-head">
                <span className="vr-icon"><BadgeCheck size={34} /></span>
                <div>
                  <h2>Sertifikat SAH</h2>
                  <p>Terdaftar di aplikasi ini dan diterbitkan untuk:</p>
                </div>
              </div>
              <div className="vr-body">
                <div className="vr-info">
                  <Info icon={User} label="Nama" value={p.name} big />
                  <Info icon={Hash} label="No. sertifikat" value={p.number || "—"} mono />
                  <Info icon={KeyRound} label="Kode verifikasi" value={p.verifyCode} mono />
                  <Info icon={Tag} label="Kategori" value={p.categoryName} />
                  <Info icon={CalendarDays} label="Event" value={[ev.name, ev.date].filter(Boolean).join(" · ")} />
                  {ev.location && <Info icon={MapPin} label="Lokasi" value={ev.location} />}
                </div>
                {res.image && <img className="vr-img" src={res.image} />}
              </div>
            </>
          ) : (
            <div className="vr-head">
              <span className="vr-icon"><ShieldAlert size={34} /></span>
              <div>
                <h2>Tidak ditemukan</h2>
                <p>Kode <code>{checked.length > 60 ? checked.slice(0, 60) + "…" : checked}</code> tidak terdaftar persis.</p>
              </div>
            </div>
          )}
          {!res.found && res.suggestions.length > 0 && (
            <div className="vr-suggest">
              <b>Mungkin maksud Anda:</b>
              {res.suggestions.map((s) => (
                <button key={s.participantId} className="vr-sug" onClick={() => { const v = s.number || s.verifyCode; setQ(v); check(v); }}>
                  <code>{s.number || s.verifyCode}</code>
                  <span>{s.name}</span>
                  <small className="muted">{s.eventName}</small>
                </button>
              ))}
              <p className="hint">Perhatikan huruf yang mirip: <b>I</b> (huruf i) vs <b>1</b> (angka satu), <b>O</b> vs <b>0</b>. XII = 12 dalam angka Romawi.</p>
            </div>
          )}
          {!res.found && res.suggestions.length === 0 && (
            <ul className="vr-reasons">
              <li>Kode/nomor salah ketik, coba periksa lagi tiap hurufnya.</li>
              <li>Sertifikat baru dilihat lewat <b>Preview</b>; nomor &amp; kode resmi baru dibuat saat <b>Generate</b>.</li>
              <li>Sertifikat bukan diterbitkan dari aplikasi ini (kemungkinan palsu).</li>
            </ul>
          )}
        </div>
      )}

      {history.length > 1 && (
        <div className="card verify-history">
          <h3>Pengecekan terakhir</h3>
          {history.slice(1).map((h, i) => (
            <button key={i} className="vh-item" onClick={() => { setQ(h.q); check(h.q); }}>
              {h.ok ? <ShieldCheck size={15} className="ok" /> : <ShieldAlert size={15} className="bad" />}
              <code>{h.q}</code>
              <span className="muted">{h.ok ? h.name : "tidak ditemukan"}</span>
            </button>
          ))}
        </div>
      )}

      <OnlineVerify notify={notify} />
    </div>
  );
}

function Info({ icon: Icon, label, value, big, mono }: { icon: any; label: string; value: string; big?: boolean; mono?: boolean }) {
  return (
    <div className="vr-row">
      <Icon size={16} />
      <span className="vr-label">{label}</span>
      <span className={"vr-value" + (big ? " big" : "") + (mono ? " mono" : "")}>{value}</span>
    </div>
  );
}
