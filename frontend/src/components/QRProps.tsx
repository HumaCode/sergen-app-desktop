import { Globe, ShieldCheck, Trash2 } from "lucide-react";
import type { Field } from "../api";

export const QR_PRESETS = [
  {
    id: "text",
    icon: ShieldCheck,
    title: "Info sertifikat (offline)",
    desc: "Terbaca kamera HP tanpa internet",
    text: "SERTIFIKAT SAH\n{{event}}\nNama: {{nama}}\nNo: {{nomor}}\nKode verifikasi: {{kode_verifikasi}}",
  },
  {
    id: "url",
    icon: Globe,
    title: "Link verifikasi online",
    desc: "Dibuka langsung di HP (atur di halaman Verifikasi)",
    text: "{{link_verifikasi}}",
  },
];

type Props = { field: Field; vars: string[]; setField: (p: Partial<Field>) => void; onRemove: () => void };

// Panel pengaturan elemen QR code di editor desain.
export default function QRProps({ field, vars, setField, onRemove }: Props) {
  const mode = /^(http|\{\{link_verifikasi\}\})/.test(field.text.trim()) ? "url" : "text";
  const tooLong = field.text.length > 600;

  return (
    <div className="field-props">
      <div className="qr-modes">
        {QR_PRESETS.map((p) => {
          const Icon = p.icon;
          return (
            <button key={p.id} className={"qr-mode" + (mode === p.id ? " on" : "")}
              onClick={() => mode !== p.id && setField({ text: p.text })}>
              <Icon size={18} />
              <span><b>{p.title}</b><small>{p.desc}</small></span>
            </button>
          );
        })}
      </div>

      <label>Isi QR code
        <textarea rows={mode === "url" ? 2 : 5} className="mono" value={field.text} onChange={(e) => setField({ text: e.target.value })} />
      </label>
      <div className="vars">
        {vars.map((v) => (
          <button key={v} className={"var" + (v === "kode_verifikasi" ? " key" : "")} onClick={() => setField({ text: field.text + `{{${v}}}` })}>{`{{${v}}}`}</button>
        ))}
      </div>
      {mode === "url" && field.text.includes("domain-anda.com") && (
        <p className="warn-line">Ganti <code>domain-anda.com</code> dengan alamat website verifikasi Anda.</p>
      )}
      {tooLong && <p className="warn-line">Isi QR terlalu panjang; QR akan sangat rapat dan sulit dipindai.</p>}
      {!field.text.includes("{{kode_verifikasi}}") && (
        <p className="hint">Tips: sertakan <code>{"{{kode_verifikasi}}"}</code> agar sertifikat bisa dicek di menu Verifikasi.</p>
      )}

      <div className="row tight">
        <label>Ukuran (px)
          <input type="number" min={60} value={Math.round(field.fontSize)} onChange={(e) => setField({ fontSize: Number(e.target.value) })} />
        </label>
        <label>Warna
          <input type="color" value={field.color} onChange={(e) => setField({ color: e.target.value })} />
        </label>
      </div>
      <label>Latar
        <div className="seg">
          <button className={field.bg !== "none" ? "active" : ""} onClick={() => setField({ bg: "" })}>Putih (disarankan)</button>
          <button className={field.bg === "none" ? "active" : ""} onClick={() => setField({ bg: "none" })}>Transparan</button>
        </div>
      </label>
      {field.bg === "none" && <p className="hint">QR transparan hanya terbaca jika desain di belakangnya terang & warna QR gelap.</p>}
      <div className="row tight">
        <label>X <input type="number" value={Math.round(field.x)} onChange={(e) => setField({ x: Number(e.target.value) })} /></label>
        <label>Y <input type="number" value={Math.round(field.y)} onChange={(e) => setField({ y: Number(e.target.value) })} /></label>
      </div>
      <div className="actions">
        <span className="grow" />
        <button className="small danger ghost" onClick={onRemove}><Trash2 size={13} /> Hapus QR</button>
      </div>
    </div>
  );
}
