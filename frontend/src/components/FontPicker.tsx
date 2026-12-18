import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { cssFontFamily, FontInfo } from "../api";

type Props = {
  fonts: FontInfo[];
  value: string; // path font, "" = Arial default
  onChange: (path: string) => void;
  onAddFont: () => void;
};

const DEFAULT: FontInfo = { name: "Arial (default)", path: "", file: "" };

// Dropdown font yang bisa dicari, dengan contoh tampilan font yang sedang disorot.
export default function FontPicker({ fonts, value, onChange, onAddFont }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [family, setFamily] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const all = useMemo(() => [DEFAULT, ...fonts], [fonts]);
  const current = all.find((f) => f.path === value) ?? { name: value.split(/[\\/]/).pop() ?? value, path: value, file: "" };

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return all;
    return all.filter((f) => {
      const hay = (f.name + " " + f.file).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [all, q]);

  // buka: fokus ke kolom cari & sorot font yang sedang dipakai
  useEffect(() => {
    if (!open) return;
    setQ("");
    setHi(Math.max(0, all.findIndex((f) => f.path === value)));
    requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  useEffect(() => { if (q) setHi(0); }, [q]);

  // klik di luar = tutup
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  // jaga item yang disorot tetap terlihat
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi, open]);

  // muat font yang disorot untuk contoh tampilan
  const hiFont = shown[hi];
  useEffect(() => {
    if (!open || !hiFont || family[hiFont.path] !== undefined) return;
    const t = setTimeout(() => {
      cssFontFamily(hiFont.path).then((f) => setFamily((m) => ({ ...m, [hiFont.path]: f })));
    }, 80);
    return () => clearTimeout(t);
  }, [hiFont?.path, open]);

  // contoh untuk font yang sedang dipakai (di tombol)
  useEffect(() => {
    if (family[value] === undefined) cssFontFamily(value).then((f) => setFamily((m) => ({ ...m, [value]: f })));
  }, [value]);

  const pick = (f: FontInfo) => { onChange(f.path); setOpen(false); };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "PageDown") { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 8)); }
    else if (e.key === "PageUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 8)); }
    else if (e.key === "Enter") { e.preventDefault(); if (shown[hi]) pick(shown[hi]); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
  };

  return (
    <div className={"fp" + (open ? " open" : "")} ref={box}>
      <button type="button" className="fp-btn" onClick={() => setOpen((o) => !o)}>
        <span className="fp-current" style={{ fontFamily: family[value] }}>{current.name}</span>
        <ChevronDown size={16} className="fp-chev" />
      </button>

      {open && (
        <div className="fp-pop" onKeyDown={onKey}>
          <div className="fp-search">
            <Search size={15} />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Cari di ${all.length} font…`} />
            {q && <button type="button" className="icon" onClick={() => { setQ(""); input.current?.focus(); }}><X size={14} /></button>}
          </div>

          <div className="fp-list" ref={list}>
            {shown.length === 0 && <div className="fp-empty">Font “{q}” tidak ditemukan</div>}
            {shown.map((f, i) => (
              <div key={f.path || "default"} data-i={i}
                className={"fp-item" + (i === hi ? " hi" : "") + (f.path === value ? " sel" : "")}
                onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(f); }}>
                <span className="fp-name"><Highlight text={f.name} q={q} /></span>
                {f.file && <small>{f.file}</small>}
                {f.path === value && <Check size={15} className="fp-check" />}
              </div>
            ))}
          </div>

          {hiFont && (
            <div className="fp-preview" style={{ fontFamily: family[hiFont.path] ?? "inherit" }}>
              Nama Peserta Sertifikat 2026
            </div>
          )}

          <button type="button" className="fp-add" onMouseDown={(e) => { e.preventDefault(); setOpen(false); onAddFont(); }}>
            <Plus size={15} /> Tambah font dari file .ttf
          </button>
        </div>
      )}
    </div>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const w = q.trim().split(/\s+/)[0];
  if (!w) return <>{text}</>;
  const i = text.toLowerCase().indexOf(w.toLowerCase());
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + w.length)}</mark>{text.slice(i + w.length)}</>;
}
