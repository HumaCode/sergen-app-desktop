import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, Check, CircleCheck, CircleX, Clock, Mail, MailX, RefreshCw, RotateCcw, Save, Search, Send,
  Settings2, Square,
} from "lucide-react";
import {
  api, Category, EmailProgress, EmailTemplate, Event, Participant, SendEmailResult, SMTPSettings, Template,
} from "../api";
import type { Ctx } from "../App";
import SmtpModal from "../components/SmtpModal";
import SmtpGuide from "../components/SmtpGuide";
import { BookOpen } from "lucide-react";
import { dialog } from "../components/Dialog";
import { Ring } from "./GeneratePage";

type Props = Ctx & { event: Event };
type Filter = "all" | "pending" | "sent" | "failed" | "noemail";

export default function EmailPage({ event, notify, fail, changed, go }: Props) {
  const [smtp, setSmtp] = useState<SMTPSettings | null>(null);
  const [showSmtp, setShowSmtp] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [cats, setCats] = useState<Category[]>([]);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [ps, setPs] = useState<Participant[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [skipSent, setSkipSent] = useState(true);
  const [tpl, setTpl] = useState<EmailTemplate>({ subject: "", body: "" });
  const [savedTpl, setSavedTpl] = useState<EmailTemplate>({ subject: "", body: "" });
  const [vars, setVars] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ to: string; subject: string; body: string; attachment: string; html: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState<EmailProgress | null>(null);
  const [result, setResult] = useState<SendEmailResult | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [rowBusy, setRowBusy] = useState(0);
  const focused = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const load = async () => {
    const [c, t, p] = await Promise.all([api.listCategories(event.id), api.listTemplates(event.id), api.listParticipants(event.id)]);
    setCats(c); setTpls(t); setPs(p);
    return c;
  };

  useEffect(() => {
    load().then((c) => setPicked(c.filter((x) => x.count > 0).map((x) => x.id))).catch(fail);
    api.getSMTP().then(setSmtp).catch(fail);
    api.getEmailTemplate(event.id).then((t) => { setTpl(t); setSavedTpl(t); }).catch(fail);
    api.variables(event.id).then(setVars).catch(() => {});
    return api.onEmailProgress((p) => {
      setProg(p);
      setPs((list) => list.map((x) => x.id === p.id
        ? { ...x, emailStatus: p.ok ? "sent" : "failed", emailSentAt: p.ok ? p.sentAt : "", emailError: p.error }
        : x));
    });
  }, [event.id]);

  // preview email otomatis (debounce)
  useEffect(() => {
    const t = setTimeout(() => {
      const first = ps.find((p) => p.email && picked.includes(p.categoryId)) ?? ps[0];
      api.previewEmail(event.id, first?.id ?? 0, tpl).then(setPreview).catch(() => setPreview(null));
    }, 300);
    return () => clearTimeout(t);
  }, [tpl, ps.length, picked.join(",")]);

  const smtpReady = !!smtp?.host && (!!smtp.username ? smtp.hasPassword : true);
  const dirty = tpl.subject !== savedTpl.subject || tpl.body !== savedTpl.body;
  const hasTpl = (catId: number) => tpls.some((t) => t.categoryId === catId || t.categoryId === 0);

  const inCats = ps.filter((p) => picked.includes(p.categoryId));
  const withEmail = inCats.filter((p) => p.email.trim());
  const toSend = withEmail.filter((p) => !(skipSent && p.emailStatus === "sent"));
  const failedCount = ps.filter((p) => p.emailStatus === "failed").length;
  const missingTpl = cats.filter((c) => picked.includes(c.id) && c.count > 0 && !hasTpl(c.id));

  const counts = useMemo(() => ({
    all: ps.length,
    pending: ps.filter((p) => p.email && !p.emailStatus).length,
    sent: ps.filter((p) => p.emailStatus === "sent").length,
    failed: failedCount,
    noemail: ps.filter((p) => !p.email.trim()).length,
  }), [ps]);

  const rows = ps.filter((p) => {
    if (filter === "pending" && (!p.email || p.emailStatus)) return false;
    if (filter === "sent" && p.emailStatus !== "sent") return false;
    if (filter === "failed" && p.emailStatus !== "failed") return false;
    if (filter === "noemail" && p.email.trim()) return false;
    const s = q.trim().toLowerCase();
    return !s || p.name.toLowerCase().includes(s) || p.email.toLowerCase().includes(s);
  });

  const insertVar = (v: string) => {
    const el = focused.current;
    const token = `{{${v}}}`;
    const key: keyof EmailTemplate = el?.tagName === "INPUT" ? "subject" : "body";
    const cur = tpl[key];
    const s = el?.selectionStart ?? cur.length, e = el?.selectionEnd ?? cur.length;
    setTpl({ ...tpl, [key]: cur.slice(0, s) + token + cur.slice(e) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + token.length, s + token.length); });
  };

  const saveTpl = async (silent = false) => {
    try { await api.saveEmailTemplate(event.id, tpl); setSavedTpl(tpl); if (!silent) notify("Template email disimpan"); return true; }
    catch (e) { fail(e); return false; }
  };

  const send = async (o: { participantIds?: number[]; onlyFailed?: boolean }, count: number) => {
    if (!smtpReady) { setShowSmtp(true); return; }
    if (!(await dialog.confirm({
      title: o.onlyFailed ? "Kirim ulang email yang gagal?" : `Kirim ${count} email sertifikat?`,
      message: "Setiap peserta menerima email berisi sertifikat PDF miliknya.",
      details: [
        { label: "Dari", value: `${smtp?.fromName ? smtp.fromName + " · " : ""}${smtp?.fromAddr || smtp?.username}` },
        { label: "Subjek", value: preview?.subject ?? tpl.subject },
        { label: "Penerima", value: `${count} orang` },
      ],
      confirmText: "Kirim sekarang", tone: "info",
    }))) return;
    if (dirty && !(await saveTpl(true))) return;
    setRunning(true); setResult(null); setProg({ done: 0, total: count, id: 0, name: "", ok: true, error: "", sentAt: "" });
    try {
      const r = await api.sendEmails({ eventId: event.id, categoryIds: picked, participantIds: o.participantIds ?? [],
        skipSent, onlyFailed: !!o.onlyFailed });
      setResult(r);
      changed();
      if (r.cancelled) notify(`Dihentikan — ${r.sent} terkirim`);
      else if (r.failed) notify(`${r.sent} terkirim, ${r.failed} gagal`, true);
      else notify(`${r.sent} email terkirim 🎉`);
    } catch (e) { fail(e); }
    setRunning(false);
    load().catch(() => {});
  };

  const sendRow = async (p: Participant) => {
    if (!smtpReady) { setShowSmtp(true); return; }
    if (dirty && !(await saveTpl(true))) return;
    setRowBusy(p.id);
    try {
      const r = await api.sendEmails({ eventId: event.id, categoryIds: [], participantIds: [p.id], skipSent: false, onlyFailed: false });
      r.sent ? notify(`Email terkirim ke ${p.name}`) : notify(`Gagal mengirim ke ${p.name}`, true);
      changed();
    } catch (e) { fail(e); }
    setRowBusy(0);
    load().catch(() => {});
  };

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pct = prog && prog.total ? prog.done / prog.total : 0;

  if (ps.length === 0) {
    return (
      <div className="page">
        <Header event={event} />
        <div className="card empty big">
          <AlertTriangle size={36} color="#e0a000" />
          <b>Belum ada peserta</b>
          <p className="muted">Import peserta beserta kolom email terlebih dahulu.</p>
          <button className="primary" onClick={() => go("participants")}>Import peserta</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <Header event={event}>
        <div className="hero-actions">
        <button className="guide-btn" onClick={() => setShowGuide(true)}><BookOpen size={15} /> Cara konfigurasi</button>
        <button className={"smtp-status" + (smtpReady ? " ok" : "")} onClick={() => setShowSmtp(true)}>
          <span className="dot" />
          <span>{smtpReady ? <>Dikirim dari <b>{smtp?.fromAddr || smtp?.username}</b></> : "Email belum diatur"}</span>
          <Settings2 size={15} />
        </button>
        </div>
      </Header>

      {!smtpReady && (
        <div className="card smtp-cta">
          <span className="modal-icon violet"><Mail size={20} /></span>
          <div className="grow"><b>Hubungkan akun email dulu</b><p className="muted">Gmail, Outlook, atau SMTP lain — cukup sekali untuk semua event.</p></div>
          <button className="primary" onClick={() => setShowSmtp(true)}><Settings2 size={15} /> Atur sekarang</button>
        </div>
      )}

      <div className="gen-layout">
        <div className="gen-left">
          <section className="card">
            <h3><span className="num">1</span> Penerima</h3>
            <div className="cat-tiles">
              {cats.map((c) => {
                const list = ps.filter((p) => p.categoryId === c.id);
                const em = list.filter((p) => p.email.trim()).length;
                const sent = list.filter((p) => p.emailStatus === "sent").length;
                return (
                  <button key={c.id} disabled={c.count === 0}
                    className={"tile" + (picked.includes(c.id) ? " on" : "") + (!hasTpl(c.id) ? " warn" : "")}
                    onClick={() => toggle(c.id)}>
                    <span className="tick">{picked.includes(c.id) && <Check size={13} strokeWidth={3} />}</span>
                    <b>{c.name}</b>
                    <span className="tile-count">{em}/{c.count} punya email</span>
                    <span className="tile-bar" title={`${sent} terkirim, ${em} punya email, dari ${c.count}`}>
                      <i className="em" style={{ width: `${c.count ? (em / c.count) * 100 : 0}%` }} />
                      <i className="sent" style={{ width: `${c.count ? (sent / c.count) * 100 : 0}%` }} />
                    </span>
                    {sent > 0 && <small className="ok-text"><CircleCheck size={12} /> {sent} terkirim</small>}
                    {!hasTpl(c.id) && <small><AlertTriangle size={12} /> tanpa desain</small>}
                  </button>
                );
              })}
            </div>
            <button className={"opt-row" + (skipSent ? " on" : "")} onClick={() => setSkipSent(!skipSent)}>
              <span className="opt-ico"><CircleCheck size={17} /></span>
              <span className="grow">
                <b>Lewati yang sudah terkirim</b>
                <small>{skipSent ? "Peserta yang sudah menerima email tidak dikirimi lagi" : "Semua peserta terpilih akan dikirimi, termasuk yang sudah pernah"}</small>
              </span>
              <span className={"switch" + (skipSent ? " on" : "")}><i /></span>
            </button>
          </section>

          <section className="card">
            <div className="form-head">
              <h3><span className="num">2</span> Isi email</h3>
              <div className="actions">
                <button className="ghost" title="Kembalikan ke template bawaan" onClick={() =>
                  api.saveEmailTemplate(event.id, { subject: "", body: "" }).then(() => api.getEmailTemplate(event.id))
                    .then((t) => { setTpl(t); setSavedTpl(t); notify("Template dikembalikan ke bawaan"); }).catch(fail)}>
                  <RotateCcw size={14} /> Bawaan
                </button>
                <button disabled={!dirty} onClick={() => saveTpl()}><Save size={14} /> {dirty ? "Simpan" : "Tersimpan"}</button>
              </div>
            </div>
            <div className="email-editor">
              <div className="email-form">
                <label>Subjek
                  <input value={tpl.subject} onFocus={(e) => (focused.current = e.target)}
                    onChange={(e) => setTpl({ ...tpl, subject: e.target.value })} />
                </label>
                <label>Isi pesan
                  <textarea rows={11} value={tpl.body} onFocus={(e) => (focused.current = e.target)}
                    onChange={(e) => setTpl({ ...tpl, body: e.target.value })} />
                </label>
                <div className="var-chips">
                  <small className="muted">Sisipkan:</small>
                  {vars.map((v) => (
                    <button key={v} className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insertVar(v)}>{`{{${v}}}`}</button>
                  ))}
                </div>
              </div>
              <div className="mail-preview">
                <div className="mail-head">
                  <span className="avatar">{(smtp?.fromName || smtp?.fromAddr || "P").charAt(0).toUpperCase()}</span>
                  <div>
                    <b>{smtp?.fromName || smtp?.fromAddr || "Pengirim"}</b>
                    <small>kepada {preview?.to || "peserta@email.com"}</small>
                  </div>
                </div>
                <div className="mail-subject">{preview?.subject || "—"}</div>
                {preview?.html
                  ? <iframe className="mail-frame" title="Preview email" sandbox="" srcDoc={preview.html} />
                  : <div className="mail-body">{preview?.body}</div>}
              </div>
            </div>
          </section>
        </div>

        <div className="card gen-run">
          <Ring pct={result ? 1 : pct} running={running} done={!!result && result.failed === 0 && !result.cancelled}
            label={running ? `${prog?.done ?? 0}/${prog?.total ?? toSend.length}` : result ? `${result.sent}` : `${toSend.length}`}
            sub={running ? "sedang dikirim" : result ? "terkirim" : "email"} icon={<Mail size={26} />} />

          {running && prog?.name && <div className="now-name">✉️ {prog.name}</div>}
          {running && (
            <button className="danger-soft" onClick={() => api.cancelSendEmails()}><Square size={14} /> Hentikan</button>
          )}

          {!running && !result && (
            <>
              <button className="primary big shine" disabled={toSend.length === 0 || missingTpl.length > 0}
                onClick={() => send({}, toSend.length)}>
                <Send size={18} /> Kirim {toSend.length} email
              </button>
              {withEmail.length < inCats.length && (
                <p className="hint">{inCats.length - withEmail.length} peserta tidak punya email dan akan dilewati.</p>
              )}
              {skipSent && withEmail.length > toSend.length && (
                <p className="hint">{withEmail.length - toSend.length} sudah pernah dikirim (dilewati).</p>
              )}
              {missingTpl.length > 0 && <p className="warn-line">Kategori {missingTpl.map((c) => c.name).join(", ")} belum punya desain.</p>}
              {failedCount > 0 && (
                <button onClick={() => send({ onlyFailed: true }, failedCount)}><RefreshCw size={15} /> Kirim ulang {failedCount} yang gagal</button>
              )}
            </>
          )}

          {result && (
            <div className="result">
              <div className="mail-summary">
                <div className="ok"><b>{result.sent}</b><span>terkirim</span></div>
                <div className="bad"><b>{result.failed}</b><span>gagal</span></div>
                <div><b>{result.skipped}</b><span>dilewati</span></div>
              </div>
              {result.cancelled && <p className="warn-line">Pengiriman dihentikan sebelum selesai.</p>}
              <div className="actions">
                {result.failed > 0 && <button className="primary" onClick={() => { setResult(null); setFilter("failed"); }}><CircleX size={15} /> Lihat yang gagal</button>}
                <button onClick={() => { setResult(null); setProg(null); }}><RefreshCw size={15} /> Selesai</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="card table-card">
        <div className="table-tools">
          <div className="tabs">
            {([["all", "Semua"], ["pending", "Belum dikirim"], ["sent", "Terkirim"], ["failed", "Gagal"], ["noemail", "Tanpa email"]] as [Filter, string][])
              .map(([k, l]) => (
                <button key={k} className={filter === k ? "active" : ""} onClick={() => setFilter(k)}>{l} <small>{counts[k]}</small></button>
              ))}
          </div>
          <div className="search grow">
            <Search size={15} />
            <input placeholder="Cari nama atau email…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Nama</th><th>Email</th><th>Kategori</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b></td>
                  <td>{p.email || <span className="muted">—</span>}</td>
                  <td><span className="badge">{p.categoryName}</span></td>
                  <td><Status p={p} /></td>
                  <td className="row-actions">
                    <button className="icon" disabled={!p.email.trim() || running || rowBusy !== 0}
                      title={p.emailStatus === "sent" ? "Kirim ulang" : "Kirim email"} onClick={() => sendRow(p)}>
                      {rowBusy === p.id ? <span className="spinner" /> : <Send size={15} />}
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="muted center">Tidak ada data</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {showSmtp && <SmtpModal notify={notify} onClose={() => setShowSmtp(false)} onSaved={setSmtp}
        onGuide={() => { setShowSmtp(false); setShowGuide(true); }} />}
      {showGuide && <SmtpGuide onClose={() => setShowGuide(false)} onConfigure={() => setShowSmtp(true)} />}
    </div>
  );
}

function Status({ p }: { p: Participant }) {
  if (!p.email.trim()) return <span className="mail-tag none"><MailX size={13} /> tanpa email</span>;
  if (p.emailStatus === "sent") return <span className="mail-tag sent"><CircleCheck size={13} /> terkirim · {p.emailSentAt}</span>;
  if (p.emailStatus === "failed") return <span className="mail-tag failed" title={p.emailError}><CircleX size={13} /> gagal: {p.emailError}</span>;
  return <span className="mail-tag pending"><Clock size={13} /> belum</span>;
}

function Header({ event, children }: { event: Event; children?: React.ReactNode }) {
  return (
    <header className="hero">
      <div className="hero-text">
        <span className="eyebrow"><Mail size={14} /> Langkah 5</span>
        <h1>Kirim lewat email</h1>
        <p>{event.name}: sertifikat PDF dikirim otomatis ke email masing-masing peserta.</p>
      </div>
      {children}
    </header>
  );
}
