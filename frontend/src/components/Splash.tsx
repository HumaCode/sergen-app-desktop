import { useEffect, useMemo, useRef, useState } from "react";

const STEPS = ["Menyiapkan database…", "Memuat font…", "Menyiapkan mesin render…", "Siap!"];
const DURATION = 3000; // ms sebelum otomatis masuk

// Splash screen pembuka: logo sertifikat tergambar, judul muncul per huruf,
// partikel jaringan bergerak mengikuti mouse, lalu memudar ke aplikasi.
export default function Splash({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mouse = useRef({ x: -999, y: -999 });
  const finished = useRef(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setLeaving(true);
    setTimeout(onDone, 650);
  };

  // progress & auto selesai
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / DURATION);
      setPct(1 - Math.pow(1 - k, 2.2));
      if (k < 1) raf = requestAnimationFrame(tick);
      else setTimeout(finish, 250);
    };
    raf = requestAnimationFrame(tick);
    const skip = () => finish();
    window.addEventListener("keydown", skip);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", skip); };
  }, []);

  // latar partikel jaringan (interaktif mengikuti mouse)
  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    let w = 0, h = 0, raf = 0;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const pts = Array.from({ length: 70 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35,
      r: 1 + Math.random() * 1.8,
    }));
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const m = mouse.current;
      for (const p of pts) {
        // tertarik pelan ke arah mouse
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
        if (d < 180) { p.vx += dx / d * .02; p.vy += dy / d * .02; }
        p.vx *= .99; p.vy *= .99;
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            ctx.strokeStyle = `rgba(120,150,255,${(1 - d / 130) * .35})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        const md = Math.hypot(pts[i].x - m.x, pts[i].y - m.y);
        if (md < 180) {
          ctx.strokeStyle = `rgba(34,227,245,${(1 - md / 180) * .55})`;
          ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(m.x, m.y); ctx.stroke();
        }
      }
      for (const p of pts) {
        ctx.fillStyle = "rgba(170,190,255,.85)";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  const title = "Sertifikat Generator";
  const letters = useMemo(() => title.split(""), []);
  const step = STEPS[Math.min(STEPS.length - 1, Math.floor(pct * STEPS.length))];

  return (
    <div className={"splash" + (leaving ? " leave" : "")} onClick={finish}
      onMouseMove={(e) => { mouse.current = { x: e.clientX, y: e.clientY }; }}
      onMouseLeave={() => { mouse.current = { x: -999, y: -999 }; }}>
      <canvas ref={canvas} className="splash-canvas" />
      <div className="splash-glow g1" />
      <div className="splash-glow g2" />

      <div className="splash-center">
        <div className="splash-logo">
          <svg viewBox="0 0 120 120" width="120" height="120">
            <defs>
              <linearGradient id="spg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4f6bff" />
                <stop offset="1" stopColor="#b07bff" />
              </linearGradient>
            </defs>
            <rect className="sp-card" x="14" y="24" width="92" height="64" rx="8" />
            <line className="sp-line l1" x1="30" y1="42" x2="90" y2="42" />
            <line className="sp-line l2" x1="38" y1="54" x2="82" y2="54" />
            <line className="sp-line l3" x1="44" y1="64" x2="76" y2="64" />
            <g className="sp-medal">
              <path d="M52 86 L48 104 L60 97 L72 104 L68 86" fill="#22e3f5" />
              <circle cx="60" cy="82" r="13" fill="url(#spg)" stroke="#fff" strokeWidth="3" />
              <path className="sp-check" d="M54 82 l4 4 l8 -8" />
            </g>
          </svg>
          <span className="splash-ring" />
          <span className="splash-ring r2" />
        </div>

        <h1 className="splash-title">
          {letters.map((ch, i) => (
            <span key={i} style={{ animationDelay: `${0.55 + i * 0.035}s` }}>{ch === " " ? "\u00a0" : ch}</span>
          ))}
        </h1>
        <p className="splash-sub">Buat ratusan sertifikat dalam hitungan detik</p>

        <div className="splash-progress">
          <div className="splash-bar"><div style={{ width: `${pct * 100}%` }} /></div>
          <div className="splash-status">
            <span key={step} className="splash-step">{step}</span>
            <span>{Math.round(pct * 100)}%</span>
          </div>
        </div>
      </div>

      <div className="splash-foot">klik di mana saja untuk lanjut</div>
    </div>
  );
}
