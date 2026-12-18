import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { QrCode } from "lucide-react";
import QRProps, { QR_PRESETS } from "../components/QRProps";
import { AlignCenter, AlignLeft, AlignRight, ArrowRight, Eye, ImagePlus, LayoutTemplate, Move, Plus, Save, Trash2, Type, Upload, X } from "lucide-react";
import { api, Category, cssFontFamily, Event, Field, FontInfo, Participant, Template, useFileDrop } from "../api";
import type { Ctx } from "../App";
import FontPicker from "../components/FontPicker";
import { dialog } from "../components/Dialog";

type Props = Ctx & { event: Event };

export default function TemplatesPage({ event, notify, fail, changed, go }: Props) {
  const [tpls, setTpls] = useState<Template[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [cur, setCur] = useState<Template | null>(null);
  const [dirty, setDirty] = useState(false);
  const [img, setImg] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [fonts, setFonts] = useState<FontInfo[]>([]);
  const [families, setFamilies] = useState<Record<string, string>>({});
  const [vars, setVars] = useState<string[]>([]);
  const [preview, setPreview] = useState<null | { url: string; pid: number; people: Participant[]; loading: boolean }>(null);

  const reload = useCallback(async (selectId?: number) => {
    try {
      const [t, c] = await Promise.all([api.listTemplates(event.id), api.listCategories(event.id)]);
      setTpls(t);
      setCats(c);
      const pick = t.find((x) => x.id === selectId) ?? t[0] ?? null;
      setCur((old) => (selectId !== undefined || !old ? pick : old));
    } catch (e) { fail(e); }
  }, [event.id, fail]);

  useEffect(() => {
    reload();
    api.listFonts().then(setFonts).catch(fail);
    api.variables(event.id).then(setVars).catch(fail);
  }, [reload, event.id, fail]);

  useEffect(() => {
    setImg("");
    setSel(null);
    setDirty(false);
    if (cur) api.imageDataURL(cur.imagePath).then(setImg).catch(fail);
  }, [cur?.id]);

  // muat font yang dipakai field agar tampilan editor akurat
  useEffect(() => {
    cur?.fields.forEach((f) => {
      if (f.font && !families[f.font]) {
        cssFontFamily(f.font).then((fam) => setFamilies((m) => ({ ...m, [f.font]: fam })));
      }
    });
  }, [cur?.fields.map((f) => f.font).join("|")]);

  const update = (t: Template) => { setCur(t); setDirty(true); };
  const field = cur?.fields.find((f) => f.id === sel) ?? null;
  const setField = (patch: Partial<Field>) => {
    if (!cur || !field) return;
    update({ ...cur, fields: cur.fields.map((f) => (f.id === field.id ? { ...f, ...patch } : f)) });
  };

  const upload = async () => {
    try {
      const t = await api.uploadTemplate(event.id, 0);
      if (t) { await reload(t.id); changed(); notify("Desain ditambahkan. Geser teks ke posisi yang diinginkan."); }
    } catch (e) { fail(e); }
  };

  const dragging = useFileDrop([".png", ".jpg", ".jpeg"], async (path) => {
    try {
      const t = await api.uploadTemplateFromPath(event.id, 0, path);
      if (t) { await reload(t.id); changed(); notify("Desain ditambahkan"); }
    } catch (e) { fail(e); }
  });

  const save = async () => {
    if (!cur) return;
    try {
      await api.saveTemplate(cur);
      setDirty(false);
      setTpls((ts) => ts.map((t) => (t.id === cur.id ? cur : t)));
      notify("Template disimpan");
    } catch (e) { fail(e); }
  };

  const del = async () => {
    if (!cur || !(await dialog.confirm({
      title: "Hapus desain ini?",
      tone: "danger",
      message: <>Desain <b>{cur.name}</b> beserta posisi teks & QR-nya akan dihapus.</>,
      confirmText: "Hapus desain",
    }))) return;
    try { await api.deleteTemplate(cur.id); await reload(-1); changed(); } catch (e) { fail(e); }
  };

  const switchTo = async (t: Template) => {
    if (t.id === cur?.id) return;
    if (dirty && !(await dialog.confirm({
      title: "Perubahan belum disimpan",
      tone: "warning",
      message: <>Perubahan pada desain <b>{cur?.name}</b> akan hilang jika pindah sekarang.</>,
      confirmText: "Buang & pindah",
      cancelText: "Tetap di sini",
    }))) return;
    setCur(t);
  };

  const addField = (text = "Teks baru") => {
    if (!cur) return;
    const base = field ?? cur.fields[0];
    const f: Field = {
      id: "f" + Date.now().toString(36), text,
      x: cur.width / 2, y: cur.height * 0.62, fontSize: Math.round(cur.height * 0.03),
      font: base?.font ?? "", color: base?.color ?? "#222222", align: "center", maxWidth: 0, type: "", bg: "",
    };
    update({ ...cur, fields: [...cur.fields, f] });
    setSel(f.id);
  };

  const addQR = () => {
    if (!cur) return;
    const size = Math.round(Math.min(cur.width, cur.height) * 0.13);
    const f: Field = {
      id: "qr" + Date.now().toString(36), text: QR_PRESETS[0].text, type: "qr", bg: "",
      x: cur.width - size * 0.9, y: cur.height - size * 0.9, fontSize: size,
      font: "", color: "#1b1f45", align: "center", maxWidth: 0,
    };
    update({ ...cur, fields: [...cur.fields, f] });
    setSel(f.id);
  };

  const removeField = () => {
    if (!cur || !field) return;
    update({ ...cur, fields: cur.fields.filter((f) => f.id !== field.id) });
    setSel(null);
  };

  const openPreview = async (pid = 0) => {
    if (!cur) return;
    setPreview((p) => ({ url: p?.url ?? "", pid, people: p?.people ?? [], loading: true }));
    try {
      const [url, people] = await Promise.all([
        api.preview(cur, pid),
        preview?.people.length ? Promise.resolve(preview.people) : api.listParticipants(event.id, cur.categoryId),
      ]);
      setPreview({ url, pid, people, loading: false });
    } catch (e) { fail(e); setPreview(null); }
  };

  const addFont = async () => {
    try {
      const f = await api.addFont();
      if (f) {
        setFonts(await api.listFonts());
        setField({ font: f.path });
        notify(`Font ${f.name} ditambahkan`);
      }
    } catch (e) { fail(e); }
  };

  const catName = (id: number) => (id === 0 ? "Semua kategori" : cats.find((c) => c.id === id)?.name ?? "?");

  return (
    <div className="page editor-page">
      <header className="hero">
        <div className="hero-text">
          <span className="eyebrow"><LayoutTemplate size={14} /> Langkah 3</span>
          <h1>Desain & Template</h1>
          <p>Upload desain dari Canva (tanpa teks nama), lalu geser teks ke posisinya.</p>
        </div>
        <div className="actions">
          {cur && <button onClick={() => go("generate")}>Lanjut generate <ArrowRight size={15} /></button>}
          <button className="primary" onClick={upload}><ImagePlus size={16} /> Upload desain</button>
        </div>
      </header>

      {tpls.length > 0 && (
        <div className="tabs">
          {tpls.map((t) => (
            <button key={t.id} className={cur?.id === t.id ? "active" : ""} onClick={() => switchTo(t)}>
              <LayoutTemplate size={14} /> {t.name} <small>{catName(t.categoryId)}</small>
            </button>
          ))}
        </div>
      )}

      {!cur && (
        <button className="dropzone big" onClick={upload}>
          <span className="dz-icon"><Upload size={30} /></span>
          <b>Seret desain sertifikat ke sini</b>
          <span>atau klik untuk memilih file PNG / JPG</span>
          <small>Tips Canva: hapus teks nama contoh, lalu <b>Share → Download → PNG</b> (ukuran ×2 agar tajam)</small>
        </button>
      )}

      {cur && (
        <div className="editor">
          <div className="stage-wrap card">
            <Stage tpl={cur} img={img} sel={sel} setSel={setSel} families={families}
              onMove={(id, x, y) => update({ ...cur, fields: cur.fields.map((f) => (f.id === id ? { ...f, x, y } : f)) })} />
            <div className="stage-foot">
              <span className="pill-muted">{cur.width} × {cur.height} px</span>
              <span><Move size={13} /> geser teks dengan mouse</span>
              <span><kbd>←↑↓→</kbd> geser halus · <kbd>Shift</kbd> 10px</span>
              <span>garis bantu muncul saat teks di tengah</span>
            </div>
          </div>

          <div className="panel card">
            <div className="actions">
              <button className={"primary grow" + (dirty ? " pulse" : "")} onClick={save} disabled={!dirty}><Save size={15} /> {dirty ? "Simpan" : "Tersimpan"}</button>
              <button onClick={() => openPreview(0)}><Eye size={15} /> Preview</button>
            </div>

            <label>Nama template
              <input value={cur.name} onChange={(e) => update({ ...cur, name: e.target.value })} />
            </label>
            <label>Dipakai untuk kategori
              <select value={cur.categoryId} onChange={(e) => update({ ...cur, categoryId: Number(e.target.value) })}>
                <option value={0}>Semua kategori (default)</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <div className="sep" />
            <div className="row tight between">
              <h3>Teks</h3>
              <div className="row tight">
                <button className="small" onClick={() => addField()}><Plus size={14} /> Teks</button>
                <button className="small" onClick={addQR} title="Tambah QR code verifikasi"><QrCode size={14} /> QR</button>
              </div>
            </div>
            <div className="field-list">
              {cur.fields.map((f) => (
                <button key={f.id} className={"chip" + (f.id === sel ? " active" : "")} onClick={() => setSel(f.id)}>{f.type === "qr" ? <><QrCode size={12} /> QR code</> : <><Type size={12} /> {f.text || "(kosong)"}</>}</button>
              ))}
            </div>

            {field && field.type === "qr" ? (
              <QRProps field={field} vars={vars} setField={setField} onRemove={removeField} />
            ) : field ? (
              <div className="field-props">
                <label>Isi teks
                  <textarea rows={2} value={field.text} onChange={(e) => setField({ text: e.target.value })} />
                </label>
                <div className="vars">
                  {vars.map((v) => (
                    <button key={v} className="var" onClick={() => setField({ text: field.text + `{{${v}}}` })}>{`{{${v}}}`}</button>
                  ))}
                </div>
                <label>Font
                  <FontPicker fonts={fonts} value={field.font} onChange={(font) => setField({ font })} onAddFont={addFont} />
                </label>
                <div className="row tight">
                  <label>Ukuran (px)
                    <input type="number" min={6} value={Math.round(field.fontSize)} onChange={(e) => setField({ fontSize: Number(e.target.value) })} />
                  </label>
                  <label>Warna
                    <input type="color" value={field.color} onChange={(e) => setField({ color: e.target.value })} />
                  </label>
                </div>
                <label>Rata
                  <div className="seg">
                    {(["left", "center", "right"] as const).map((a) => (
                      <button key={a} className={field.align === a ? "active" : ""} onClick={() => setField({ align: a })}>
                        {a === "left" ? <AlignLeft size={15} /> : a === "center" ? <AlignCenter size={15} /> : <AlignRight size={15} />}
                      </button>
                    ))}
                  </div>
                </label>
                <label>Lebar maksimum (px), 0 = bebas
                  <input type="number" min={0} value={Math.round(field.maxWidth)} onChange={(e) => setField({ maxWidth: Number(e.target.value) })} />
                  <small className="muted">Teks yang lebih panjang akan mengecil otomatis. Cocok untuk nama panjang.</small>
                </label>
                <div className="row tight">
                  <label>X <input type="number" value={Math.round(field.x)} onChange={(e) => setField({ x: Number(e.target.value) })} /></label>
                  <label>Y <input type="number" value={Math.round(field.y)} onChange={(e) => setField({ y: Number(e.target.value) })} /></label>
                </div>
                <div className="actions">
                  <button className="small" onClick={() => setField({ x: cur.width / 2, align: "center" })}><AlignCenter size={13} /> Tengahkan</button>
                  <span className="grow" />
                  <button className="small danger ghost" onClick={removeField}><Trash2 size={13} /> Hapus teks</button>
                </div>
              </div>
            ) : (
              <div className="hint-box"><Type size={18} /> Klik salah satu teks di desain untuk mengatur font, ukuran, dan warna.</div>
            )}

            <div className="sep" />
            <button className="danger ghost small" onClick={del}><Trash2 size={14} /> Hapus template ini</button>
          </div>
        </div>
      )}

      {dragging && (
        <div className="drop-overlay">
          <div><ImagePlus size={48} /><b>Lepaskan untuk menambah desain</b><span>.png · .jpg</span></div>
        </div>
      )}

      {preview && (
        <div className="modal-bg" onClick={() => setPreview(null)}>
          <div className="modal preview" onClick={(e) => e.stopPropagation()}>
            <div className="row tight between">
              <h2><Eye size={18} /> Preview</h2>
              <div className="row tight">
                <select value={preview.pid} onChange={(e) => openPreview(Number(e.target.value))}>
                  <option value={0}>Nama terpanjang (uji muat)</option>
                  {preview.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="icon" onClick={() => setPreview(null)}><X size={18} /></button>
              </div>
            </div>
            <div className={"preview-img" + (preview.loading ? " loading" : "")}>
              {preview.url && <img src={preview.url} />}
            </div>
            <p className="muted">Ini hasil render asli, sama persis dengan file yang akan di-generate.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Kanvas editor ----------------

function Stage(p: {
  tpl: Template; img: string; sel: string | null; setSel: (id: string | null) => void;
  families: Record<string, string>; onMove: (id: string, x: number, y: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const drag = useRef<null | { id: string; sx: number; sy: number; fx: number; fy: number }>(null);
  const [guide, setGuide] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      setScale(Math.min(w / p.tpl.width, h / p.tpl.height));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [p.tpl.width, p.tpl.height]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      let x = d.fx + (e.clientX - d.sx) / scale;
      let y = d.fy + (e.clientY - d.sy) / scale;
      // snap ke garis tengah
      const tol = 8 / scale;
      const v = Math.abs(x - p.tpl.width / 2) < tol;
      const h = Math.abs(y - p.tpl.height / 2) < tol;
      if (v) x = p.tpl.width / 2;
      if (h) y = p.tpl.height / 2;
      setGuide({ v, h });
      p.onMove(d.id, x, y);
    };
    const up = () => { drag.current = null; setGuide({ v: false, h: false }); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [scale, p.onMove]);

  // geser halus dengan tombol panah
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!p.sel || (e.target as HTMLElement).closest("input,textarea,select")) return;
      const f = p.tpl.fields.find((x) => x.id === p.sel);
      if (!f) return;
      const step = e.shiftKey ? 10 : 1;
      const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (d[e.key]) { e.preventDefault(); p.onMove(f.id, f.x + d[e.key][0], f.y + d[e.key][1]); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [p.sel, p.tpl.fields, p.onMove]);

  const W = p.tpl.width * scale, H = p.tpl.height * scale;

  return (
    <div className="stage" ref={box} onPointerDown={() => p.setSel(null)}>
      <div className={"canvas" + (p.img ? " ready" : "")} style={{ width: W, height: H, backgroundImage: p.img ? `url(${p.img})` : undefined }}>
        {guide.v && <div className="guide v" />}
        {guide.h && <div className="guide h" />}
        {p.tpl.fields.map((f) => {
          const size = f.fontSize * scale;
          if (f.type === "qr") {
            return (
              <div key={f.id} className={"txt qr-box" + (f.id === p.sel ? " sel" : "") + (f.bg === "none" ? " clear" : "")}
                style={{ left: f.x * scale, top: f.y * scale, width: size, height: size, color: f.color, transform: "translate(-50%, -50%)" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  p.setSel(f.id);
                  drag.current = { id: f.id, sx: e.clientX, sy: e.clientY, fx: f.x, fy: f.y };
                }}>
                <QrCode size={size * 0.86} strokeWidth={1.6} />
              </div>
            );
          }
          const tx = f.align === "left" ? "0" : f.align === "right" ? "-100%" : "-50%";
          const sample = f.text.replace(/\{\{\s*nama\s*\}\}/gi, "Nama Peserta").replace(/\{\{\s*nomor\s*\}\}/gi, "001/XXX/2026");
          const boxLeft = f.align === "left" ? f.x : f.align === "right" ? f.x - f.maxWidth : f.x - f.maxWidth / 2;
          return (
            <div key={f.id}>
              {f.id === p.sel && f.maxWidth > 0 && (
                <div className="maxw" style={{ left: boxLeft * scale, top: (f.y - f.fontSize * 0.6) * scale, width: f.maxWidth * scale, height: f.fontSize * 1.2 * scale }} />
              )}
              <div
                className={"txt" + (f.id === p.sel ? " sel" : "")}
                style={{
                  left: f.x * scale, top: f.y * scale, fontSize: size, color: f.color,
                  fontFamily: p.families[f.font] ?? "Arial", transform: `translate(${tx}, -50%)`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  p.setSel(f.id);
                  drag.current = { id: f.id, sx: e.clientX, sy: e.clientY, fx: f.x, fy: f.y };
                }}
              >
                {sample || "(kosong)"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
