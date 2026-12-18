import { useEffect, useState } from "react";
import { BrowserOpenURL } from "../../wailsjs/runtime/runtime";
import { CheckCircle2, ChevronDown, CloudUpload, ExternalLink, FolderOpen, Globe, QrCode, RefreshCw, Save } from "lucide-react";
import { api, errMsg, VerifySettings } from "../api";

const HOSTS = [
  {
    id: "netlify", name: "Netlify Drop", tag: "Paling mudah · gratis",
    steps: [
      <>Buka <a onClick={() => BrowserOpenURL("https://app.netlify.com/drop")}>app.netlify.com/drop</a> lalu login (bisa pakai akun Google).</>,
      <>Seret <b>folder hasil export</b> ke halaman itu. Tunggu beberapa detik.</>,
      <>Salin alamat situs, mis. <code>https://nama-acak.netlify.app</code>, dan tempel di kolom <b>Alamat website</b> di atas. Nama situs bisa diganti di <i>Site settings → Change site name</i>.</>,
      <>Saat update: buka situsnya di Netlify → <b>Deploys</b> → seret ulang folder yang sama.</>,
    ],
  },
  {
    id: "github", name: "GitHub Pages", tag: "Gratis · butuh akun GitHub",
    steps: [
      <>Buat repository baru (public), mis. <code>verifikasi</code>.</>,
      <>Klik <b>Add file → Upload files</b>, unggah semua isi folder hasil export, lalu <b>Commit</b>.</>,
      <>Buka <b>Settings → Pages</b>, pilih branch <code>main</code> → <b>Save</b>.</>,
      <>Alamatnya: <code>https://username.github.io/verifikasi</code>.</>,
    ],
  },
  {
    id: "cpanel", name: "Hosting / cPanel", tag: "Pakai domain kampus/organisasi",
    steps: [
      <>Buka <b>File Manager</b>, masuk ke <code>public_html</code>, buat folder mis. <code>verifikasi</code>.</>,
      <>Unggah semua isi folder hasil export ke folder itu (boleh di-zip lalu <i>Extract</i>).</>,
      <>Alamatnya: <code>https://domainanda.ac.id/verifikasi</code>. Pastikan sudah memakai <b>https</b>.</>,
    ],
  },
];

type Props = { notify: (m: string, err?: boolean) => void };

export default function OnlineVerify({ notify }: Props) {
  const [s, setS] = useState<VerifySettings | null>(null);
  const [saved, setSaved] = useState<VerifySettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState("netlify");
  const [open, setOpen] = useState(false);

  useEffect(() => { api.getVerifySettings().then((x) => { setS(x); setSaved(x); setOpen(!x.baseUrl); }).catch(() => {}); }, []);
  if (!s) return null;

  const dirty = saved && (s.baseUrl !== saved.baseUrl || s.title !== saved.title || s.org !== saved.org);
  const save = async () => {
    try {
      await api.saveVerifySettings(s);
      const x = await api.getVerifySettings();
      setS(x); setSaved(x);
      notify("Pengaturan verifikasi online disimpan");
    } catch (e) { notify(errMsg(e), true); }
  };
  const exportSite = async (pick: boolean) => {
    if (dirty) await save();
    setBusy(true);
    try {
      const x = await api.exportVerifySite(pick);
      setS(x); setSaved(x);
      if (x.exported) notify(`Website berisi ${x.count} sertifikat siap diunggah`);
    } catch (e) { notify(errMsg(e), true); }
    setBusy(false);
  };
  const sample = (s.baseUrl ? s.baseUrl.replace(/\/?$/, "/") : "https://alamat-website/") + "?c=K7QX-M2PA";
  const h = HOSTS.find((x) => x.id === host)!;

  return (
    <section className="card ov">
      <div className="ov-head">
        <span className="bk-ico blue"><Globe size={22} /></span>
        <div className="grow">
          <h3>Verifikasi online</h3>
          <p className="muted">Siapa pun bisa scan QR di sertifikat dengan HP dan langsung melihat keasliannya, tanpa aplikasi ini.</p>
        </div>
        {s.baseUrl
          ? <span className="ov-status on"><span className="dot" /> Aktif</span>
          : <span className="ov-status"><span className="dot" /> Belum diatur</span>}
      </div>

      <div className="ov-flow">
        <div className={"ov-step" + (s.exported ? " done" : "")}><b>1</b><span>Export website</span></div>
        <i />
        <div className={"ov-step" + (s.baseUrl ? " done" : "")}><b>2</b><span>Unggah & isi alamat</span></div>
        <i />
        <div className="ov-step"><b>3</b><span>Pakai QR "Link verifikasi" di desain</span></div>
      </div>

      <div className="ov-grid">
        <div className="ov-form">
          <label>Alamat website
            <input value={s.baseUrl} placeholder="https://sertifikat-kampus.netlify.app" onChange={(e) => setS({ ...s, baseUrl: e.target.value })} />
          </label>
          <div className="ov-row">
            <label>Judul halaman<input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} /></label>
            <label>Penyelenggara<input value={s.org} placeholder="cth. BEM Universitas X" onChange={(e) => setS({ ...s, org: e.target.value })} /></label>
          </div>
          <div className="ov-link"><QrCode size={15} /> Isi QR: <code>{sample}</code></div>
          <div className="actions">
            <button disabled={!dirty} onClick={save}><Save size={14} /> {dirty ? "Simpan" : "Tersimpan"}</button>
            {s.baseUrl && <button className="ghost" onClick={() => BrowserOpenURL(sample)}><ExternalLink size={14} /> Coba buka</button>}
          </div>
        </div>

        <div className="ov-export">
          <CloudUpload size={28} />
          {s.exported ? (
            <>
              <b>{s.count} sertifikat</b>
              <small>export terakhir {s.exported}</small>
              {s.pending > 0 && <span className="ov-pending">{s.pending} sertifikat baru belum ter-export</span>}
              <button className="primary" disabled={busy} onClick={() => exportSite(false)}>
                {busy ? <span className="spinner" /> : <RefreshCw size={15} />} Perbarui website
              </button>
              <div className="ov-mini">
                <button className="link-btn" onClick={() => api.openFolder(s.exportDir)}><FolderOpen size={13} /> Buka folder</button>
                <button className="link-btn" onClick={() => exportSite(true)}>Folder lain…</button>
              </div>
            </>
          ) : (
            <>
              <b>Buat website verifikasi</b>
              <small>Berisi semua sertifikat yang sudah bernomor dari seluruh event.</small>
              <button className="primary" disabled={busy} onClick={() => exportSite(true)}>
                {busy ? <span className="spinner" /> : <CloudUpload size={15} />} Export website
              </button>
            </>
          )}
        </div>
      </div>

      <button className={"ov-guide-toggle" + (open ? " open" : "")} onClick={() => setOpen(!open)}>
        Cara mengunggah website (gratis) <ChevronDown size={16} />
      </button>
      {open && (
        <div className="ov-guide">
          <div className="seg">
            {HOSTS.map((x) => <button key={x.id} className={host === x.id ? "active" : ""} onClick={() => setHost(x.id)}>{x.name}</button>)}
          </div>
          <small className="muted">{h.tag}</small>
          <ol key={host}>
            {h.steps.map((st, i) => <li key={i} style={{ animationDelay: `${i * 60}ms` }}><span>{i + 1}</span><p>{st}</p></li>)}
          </ol>
          <p className="hint"><CheckCircle2 size={12} /> Data yang diunggah hanya nama, nomor, event, kategori, tanggal & lokasi (tanpa email). Tiap data hanya bisa dibuka dengan kode verifikasinya.</p>
        </div>
      )}
    </section>
  );
}
