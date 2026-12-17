'use client';

export function BarChart({ data, format = (n: number) => String(n), height = 200, label }: { data: { label: string; value: number }[]; format?: (n: number) => string; height?: number; label: string }) {
  const W = 640;
  const H = height;
  const pad = { l: 6, r: 6, t: 14, b: 28 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
  const step = Math.ceil(data.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cf-chart" role="img" aria-label={label}>
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <line key={g} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - g)} y2={pad.t + (H - pad.t - pad.b) * (1 - g)} stroke="#EFE7DA" />
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#D9CDBA" />
      {data.map((d, i) => {
        const h = ((H - pad.t - pad.b) * d.value) / max;
        const x = pad.l + i * bw + bw * 0.16;
        return (
          <g key={i}>
            <rect x={x} y={H - pad.b - h} width={bw * 0.68} height={Math.max(h, d.value > 0 ? 2 : 0)} rx={5} fill="#6F4E37">
              <title>{`${d.label}: ${format(d.value)}`}</title>
            </rect>
            {i % step === 0 && (
              <text x={x + bw * 0.34} y={H - 8} textAnchor="middle" fontSize="13" fill="#6F655C">{d.label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function HBars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="ad-hbars">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="ad-hbar-top"><span>{r.label}</span><strong>{r.text}</strong></div>
          <div className="ad-hbar-track"><div className="ad-hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
