import { ReactNode, useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle, Info, PencilLine, Trash2, X } from "lucide-react";

/*
  Dialog konfirmasi / input yang bisa dipakai di mana saja, pengganti confirm() & prompt():

    if (!(await dialog.confirm({ title: "Hapus event?", message: "...", tone: "danger" }))) return;
    const name = await dialog.prompt({ title: "Ganti nama", defaultValue: "Peserta" });

  Pasang <DialogHost /> sekali di App.
*/

export type Tone = "default" | "danger" | "warning" | "info";

export type ConfirmOptions = {
  title: string;
  message?: ReactNode;
  details?: { label: string; value: ReactNode }[]; // ringkasan baris "label: nilai"
  confirmText?: string;
  cancelText?: string;
  tone?: Tone;
  icon?: ReactNode;
  typeToConfirm?: string; // wajib ketik teks ini untuk aksi berbahaya
};

export type PromptOptions = {
  title: string;
  message?: ReactNode;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  validate?: (v: string) => string | null; // kembalikan pesan error, atau null jika valid
};

type Req =
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void };

let push: ((r: Req) => void) | null = null;

export const dialog = {
  confirm(opts: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
      if (!push) return resolve(window.confirm(opts.title));
      push({ kind: "confirm", opts, resolve });
    });
  },
  prompt(opts: PromptOptions): Promise<string | null> {
    return new Promise((resolve) => {
      if (!push) return resolve(window.prompt(opts.title, opts.defaultValue));
      push({ kind: "prompt", opts, resolve });
    });
  },
};

const TONE_ICON: Record<Tone, ReactNode> = {
  default: <HelpCircle size={24} />,
  danger: <Trash2 size={24} />,
  warning: <AlertTriangle size={24} />,
  info: <Info size={24} />,
};

export function DialogHost() {
  const [queue, setQueue] = useState<Req[]>([]);
  const [closing, setClosing] = useState(false);
  const [value, setValue] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    push = (r) => setQueue((q) => [...q, r]);
    return () => { push = null; };
  }, []);

  const cur = queue[0];

  // reset isian setiap dialog baru muncul
  useEffect(() => {
    if (!cur) return;
    setValue(cur.kind === "prompt" ? cur.opts.defaultValue ?? "" : "");
    setTyped("");
    setError(null);
    setClosing(false);
    requestAnimationFrame(() => {
      if (cur.kind === "prompt" || (cur.kind === "confirm" && cur.opts.typeToConfirm)) {
        inputRef.current?.focus();
        inputRef.current?.select();
      } else okRef.current?.focus();
    });
  }, [cur]);

  const close = (result: boolean) => {
    if (!cur || closing) return;
    if (cur.kind === "prompt" && result) {
      const err = cur.opts.validate?.(value.trim()) ?? (value.trim() ? null : "Tidak boleh kosong");
      if (err) { setError(err); inputRef.current?.focus(); return; }
    }
    setClosing(true);
    setTimeout(() => {
      if (cur.kind === "confirm") cur.resolve(result);
      else cur.resolve(result ? value.trim() : null);
      setQueue((q) => q.slice(1));
    }, 160);
  };

  useEffect(() => {
    if (!cur) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(false); }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  if (!cur) return null;

  const tone: Tone = cur.kind === "confirm" ? cur.opts.tone ?? "default" : "default";
  const icon = cur.kind === "confirm" ? cur.opts.icon ?? TONE_ICON[tone] : <PencilLine size={24} />;
  const needType = cur.kind === "confirm" ? cur.opts.typeToConfirm : undefined;
  const blocked = !!needType && typed.trim() !== needType;
  const okText = cur.opts.confirmText ?? (cur.kind === "prompt" ? "Simpan" : tone === "danger" ? "Hapus" : "Ya, lanjutkan");

  return (
    <div className={"dlg-bg" + (closing ? " out" : "")} onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div className={`dlg tone-${tone}`} role="dialog" aria-modal="true">
        <button className="icon dlg-x" onClick={() => close(false)} title="Tutup (Esc)"><X size={18} /></button>
        <div className="dlg-icon">{icon}</div>
        <h2 className="dlg-title">{cur.opts.title}</h2>
        {cur.opts.message && <div className="dlg-msg">{cur.opts.message}</div>}

        {cur.kind === "confirm" && cur.opts.details && (
          <div className="dlg-details">
            {cur.opts.details.map((d, i) => (
              <div key={i}><span>{d.label}</span><b>{d.value}</b></div>
            ))}
          </div>
        )}

        {cur.kind === "prompt" && (
          <label className="dlg-field">{cur.opts.label}
            <input ref={inputRef} value={value} placeholder={cur.opts.placeholder}
              className={error ? "invalid" : ""}
              onChange={(e) => { setValue(e.target.value); setError(null); }}
              onKeyDown={(e) => e.key === "Enter" && close(true)} />
            {error && <small className="field-warn">{error}</small>}
          </label>
        )}

        {needType && (
          <label className="dlg-field">Ketik <code>{needType}</code> untuk konfirmasi
            <input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !blocked && close(true)} />
          </label>
        )}

        <div className="dlg-actions">
          <button className="ghost" onClick={() => close(false)}>{cur.opts.cancelText ?? "Batal"}</button>
          <button ref={okRef} className={tone === "danger" ? "danger-solid" : "primary"} disabled={blocked} onClick={() => close(true)}>
            {okText}
          </button>
        </div>
        <div className="dlg-keys"><kbd>Enter</kbd> {okText.toLowerCase()} · <kbd>Esc</kbd> batal</div>
      </div>
    </div>
  );
}
