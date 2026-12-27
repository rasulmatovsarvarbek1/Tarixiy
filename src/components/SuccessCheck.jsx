import { createPortal } from 'react-dom';

export default function SuccessCheck({ onClose }) {
  return createPortal((
    <div className="sc-overlay" role="status">
      <style>{`
        .sc-overlay{position:fixed;inset:0;z-index:100;display:flex;
          align-items:center;justify-content:center;background:rgba(15,23,42,.45)}
        .sc-card{background:#fff;border-radius:24px;padding:28px;width:280px;
          text-align:center;animation:sc-pop .3s ease-out both}
        .sc-ring,.sc-tick{fill:none;stroke:#16A34A;stroke-linecap:round;
          stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1}
        .sc-ring{stroke-width:6;animation:sc-draw .7s ease-in-out .15s forwards}
        .sc-tick{stroke-width:8;animation:sc-draw .45s ease-out .8s forwards}
        .sc-fill{fill:#DCFCE7;transform-origin:50px 50px;
          transform:scale(0);animation:sc-fill .35s ease-out .7s forwards}
        @keyframes sc-draw{to{stroke-dashoffset:0}}
        @keyframes sc-fill{to{transform:scale(1)}}
        @keyframes sc-pop{from{opacity:0;transform:scale(.85)}}
        @media (prefers-reduced-motion:reduce){
          .sc-card,.sc-ring,.sc-tick,.sc-fill{animation-duration:.01s;animation-delay:0s}}
      `}</style>
      <div className="sc-card">
        <svg viewBox="0 0 100 100" width="120" height="120" aria-hidden="true">
          <circle className="sc-fill" cx="50" cy="50" r="42" />
          <circle className="sc-ring" cx="50" cy="50" r="45" pathLength="1"
            transform="rotate(90 50 50)" />
          <path className="sc-tick" d="M30 52 L44 66 L72 36" pathLength="1" />
        </svg>
        <h3 style={{ fontSize: 20, fontWeight: 700, margin: "12px 0 6px" }}>
          Chek yuborildi
        </h3>
        <p style={{ color: "#64748B", marginBottom: 16 }}>Tekshirilmoqda</p>
        <button onClick={onClose} style={{ width: "100%", padding: 12,
          borderRadius: 14, background: "#16A34A", color: "#fff", fontWeight: 600 }}>
          Tushunarli
        </button>
      </div>
    </div>
  ), document.body);
}
