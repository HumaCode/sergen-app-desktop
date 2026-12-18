import { ReactNode, useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, Copy, ExternalLink, KeyRound, Lock, Mail, MousePointer2, Search, Server,
  Settings2, ShieldCheck, X,
} from "lucide-react";
import { BrowserOpenURL } from "../../wailsjs/runtime/runtime";

/* Panduan interaktif konfigurasi email, dengan ilustrasi layar beranimasi per langkah. */

type Step = { title: string; desc: ReactNode; screen: ReactNode; url?: string; urlLabel?: string };
type Provider = "gmail" | "outlook" | "other";

// ---------- potongan ilustrasi ----------
function Browser({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="g-browser">
      <div className="g-bar"><i /><i /><i /><span className="g-url"><Lock size={10} /> {url}</span></div>
      <div className="g-page">{children}</div>
    </div>
  );
}
const Cursor = () => <span className="g-cursor"><MousePointer2 size={20} fill="#fff" /></span>;
function Hl({ children, click = true }: { children: ReactNode; click?: boolean }) {
  return <div className="g-hl">{children}{click && <Cursor />}</div>;
}
function Row({ icon, title, sub, right }: { icon: ReactNode; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="g-row">
      <span className="g-ico">{icon}</span>
      <span className="grow"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {right}
    </div>
  );
}
const Toggle = ({ on }: { on?: boolean }) => <span className={"g-toggle" + (on ? " on" : "")}><i /></span>;
const Typing = ({ text }: { text: string }) => <span className="g-typing" style={{ ["--n" as any]: text.length }}>{text}</span>;

function AppForm({ host, port, user, pass }: { host: string; port: string; user: string; pass?: boolean }) {
  return (
    <div className="g-app">
      <div className="g-app-head"><Mail size={14} /> Pengaturan email (SMTP)</div>
      <div className="g-form">
        <label className="span2">Host SMTP<span className="g-in filled">{host}</span></label>
        <label>Port<span className="g-in filled">{port}</span></label>
        <label>Keamanan<span className="g-in filled">STARTTLS</span></label>
        <label>Username<span className="g-in filled">{user}</span></label>
        <label>Password
          {pass ? <Hl><span className="g-in"><Typing text="••••••••••••••••" /></span></Hl> : <span className="g-in filled">••••••••</span>}
        </label>
      </div>
      <div className="g-app-foot"><span className="g-btn ghost">Kirim email uji</span><span className="g-btn">Simpan</span></div>
    </div>
  );
}

const GMAIL: Step[] = [
  {
    title: "Aktifkan Verifikasi 2 Langkah",
    desc: <>Buka <b>Akun Google → Keamanan</b>, lalu nyalakan <b>Verifikasi 2 Langkah</b>. Ini syarat agar bisa membuat App Password.</>,
    url: "https://myaccount.google.com/signinoptions/two-step-verification", urlLabel: "Buka Verifikasi 2 Langkah",
    screen: (
      <Browser url="myaccount.google.com/security">
        <h4 className="g-h">Keamanan</h4>
        <div className="g-card">
          <Row icon={<KeyRound size={15} />} title="Sandi" sub="Terakhir diubah 3 bln lalu" />
          <Hl><Row icon={<ShieldCheck size={15} />} title="Verifikasi 2 Langkah" sub="Nonaktif → aktifkan" right={<Toggle on />} /></Hl>
          <Row icon={<Mail size={15} />} title="Email pemulihan" sub="tersimpan" />
        </div>
      </Browser>
    ),
  },
  {
    title: "Buka halaman Sandi Aplikasi",
    desc: <>Di kolom pencarian Akun Google ketik <b>"Sandi aplikasi"</b> (App passwords), atau klik tombol di bawah.</>,
    url: "https://myaccount.google.com/apppasswords", urlLabel: "Buka Sandi Aplikasi",
    screen: (
      <Browser url="myaccount.google.com">
        <Hl click={false}><div className="g-search"><Search size={14} /><Typing text="sandi aplikasi" /></div></Hl>
        <div className="g-card g-drop">
          <Row icon={<KeyRound size={15} />} title="Sandi aplikasi" sub="Keamanan" right={<Cursor />} />
          <Row icon={<Lock size={15} />} title="Sandi" sub="Keamanan" />
        </div>
      </Browser>
    ),
  },
  {
    title: "Buat sandi untuk aplikasi ini",
    desc: <>Isi nama aplikasi, misalnya <b>Sertifikat Generator</b>, lalu klik <b>Buat</b>.</>,
    screen: (
      <Browser url="myaccount.google.com/apppasswords">
        <h4 className="g-h">Sandi aplikasi</h4>
        <p className="g-p">Nama aplikasi</p>
        <div className="g-in big"><Typing text="Sertifikat Generator" /></div>
        <div className="g-right"><Hl><span className="g-btn">Buat</span></Hl></div>
      </Browser>
    ),
  },
  {
    title: "Salin 16 karakter sandinya",
    desc: <>Google menampilkan sandi 16 huruf (contoh di bawah). <b>Salin</b> sekarang, karena sandi ini hanya ditampilkan sekali.</>,
    screen: (
      <Browser url="myaccount.google.com/apppasswords">
        <h4 className="g-h">Sandi aplikasi yang dibuat</h4>
        <Hl><div className="g-secret">abcd efgh ijkl mnop <Copy size={15} /></div></Hl>
        <p className="g-p">Jangan bagikan sandi ini ke siapa pun.</p>
      </Browser>
    ),
  },
  {
    title: "Tempel di aplikasi",
    desc: <>Pilih preset <b>Gmail</b>, isi username dengan alamat Gmail Anda, tempel App Password ke kolom Password, lalu klik <b>Kirim email uji</b>.</>,
    screen: <AppForm host="smtp.gmail.com" port="587" user="panitia@gmail.com" pass />,
  },
];

const OUTLOOK: Step[] = [
  {
    title: "Pastikan SMTP diizinkan",
    desc: <>Akun Outlook pribadi biasanya langsung bisa. Untuk akun <b>kantor/kampus (Microsoft 365)</b>, admin harus mengaktifkan <b>Authenticated SMTP</b>.</>,
    screen: (
      <Browser url="admin.microsoft.com">
        <h4 className="g-h">Aplikasi email</h4>
        <div className="g-card">
          <Row icon={<Mail size={15} />} title="Outlook di web" right={<Toggle on />} />
          <Hl><Row icon={<Server size={15} />} title="Authenticated SMTP" sub="wajib aktif" right={<Toggle on />} /></Hl>
          <Row icon={<Mail size={15} />} title="IMAP" right={<Toggle on />} />
        </div>
      </Browser>
    ),
  },
  {
    title: "Buat sandi aplikasi (jika 2FA aktif)",
    desc: <>Jika akun memakai verifikasi 2 langkah, buka <b>Keamanan → Opsi keamanan lanjutan → Sandi aplikasi</b> lalu buat sandi baru.</>,
    url: "https://account.microsoft.com/security", urlLabel: "Buka keamanan Microsoft",
    screen: (
      <Browser url="account.live.com/proofs/manage">
        <h4 className="g-h">Opsi keamanan lanjutan</h4>
        <div className="g-card">
          <Row icon={<ShieldCheck size={15} />} title="Verifikasi dua langkah" sub="Aktif" />
          <Hl><Row icon={<KeyRound size={15} />} title="Sandi aplikasi" sub="Buat sandi aplikasi baru" /></Hl>
        </div>
      </Browser>
    ),
  },
  {
    title: "Isi di aplikasi",
    desc: <>Pilih preset <b>Outlook</b> (smtp.office365.com, port 587, STARTTLS). Password diisi password akun, atau sandi aplikasi jika 2FA aktif.</>,
    screen: <AppForm host="smtp.office365.com" port="587" user="panitia@outlook.com" pass />,
  },
];

const OTHER: Step[] = [
  {
    title: "Cari info SMTP di hosting",
    desc: <>Untuk email domain sendiri (cPanel dsb.), buka <b>Email Accounts → Connect Devices</b>. Catat <b>Outgoing Server</b> dan <b>port</b>-nya.</>,
    screen: (
      <Browser url="cpanel.domainanda.id/email">
        <h4 className="g-h">Mail Client Manual Settings</h4>
        <div className="g-card g-kv">
          <div><span>Username</span><b>panitia@kampus.ac.id</b></div>
          <div><span>Incoming</span><b>mail.kampus.ac.id · 993</b></div>
          <Hl click={false}><div><span>Outgoing (SMTP)</span><b>mail.kampus.ac.id · 465</b></div></Hl>
        </div>
      </Browser>
    ),
  },
  {
    title: "Isi di aplikasi",
    desc: <>Pilih <b>Lainnya</b>, isi host & port. Port <b>465 → SSL/TLS</b>, port <b>587 → STARTTLS</b>. Username biasanya alamat email lengkap.</>,
    screen: <AppForm host="mail.kampus.ac.id" port="465" user="panitia@kampus.ac.id" pass />,
  },
];

const SETS: Record<Provider, { label: string; steps: Step[] }> = {
  gmail: { label: "Gmail", steps: GMAIL },
  outlook: { label: "Outlook / 365", steps: OUTLOOK },
  other: { label: "Email domain / lainnya", steps: OTHER },
};

export default function SmtpGuide({ onClose, onConfigure }: { onClose: () => void; onConfigure: () => void }) {
  const [prov, setProv] = useState<Provider>("gmail");
  const [i, setI] = useState(0);
  const steps = SETS[prov].steps;
  const s = steps[i];
  const last = i === steps.length - 1;

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [steps.length]);

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal smtp-guide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon violet"><BookOpen size={20} /></span>
          <div>
            <h2>Cara mengatur email pengirim</h2>
            <p className="muted">Ikuti langkahnya, sekitar 3 menit.</p>
          </div>
          <button className="icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="seg">
          {(Object.keys(SETS) as Provider[]).map((p) => (
            <button key={p} className={prov === p ? "active" : ""} onClick={() => { setProv(p); setI(0); }}>{SETS[p].label}</button>
          ))}
        </div>

        <div className="guide-body">
          <ol className="guide-steps">
            {steps.map((x, n) => (
              <li key={n} className={(n === i ? "on " : "") + (n < i ? "done" : "")} onClick={() => setI(n)}>
                <span className="gs-num">{n < i ? <Check size={12} strokeWidth={3} /> : n + 1}</span>
                <span>{x.title}</span>
              </li>
            ))}
          </ol>

          <div className="guide-main">
            <div key={prov + i} className="guide-screen">{s.screen}</div>
            <div key={"t" + prov + i} className="guide-text">
              <span className="eyebrow">Langkah {i + 1} dari {steps.length}</span>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
              {s.url && (
                <button className="link-btn" onClick={() => BrowserOpenURL(s.url!)}>
                  <ExternalLink size={14} /> {s.urlLabel}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="guide-foot">
          <div className="guide-dots">{steps.map((_, n) => <i key={n} className={n === i ? "on" : ""} onClick={() => setI(n)} />)}</div>
          <button disabled={i === 0} onClick={() => setI(i - 1)}><ArrowLeft size={15} /> Kembali</button>
          {last ? (
            <button className="primary" onClick={() => { onClose(); onConfigure(); }}><Settings2 size={15} /> Atur SMTP sekarang</button>
          ) : (
            <button className="primary" onClick={() => setI(i + 1)}>Lanjut <ArrowRight size={15} /></button>
          )}
        </div>
      </div>
    </div>
  );
}
