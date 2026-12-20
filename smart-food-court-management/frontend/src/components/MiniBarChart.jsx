import React from 'react';

export default function MiniBarChart({ data = [], labelKey = 'date', valueKey = 'revenue', title = 'Revenue Trend' }) {
  const maxVal = Math.max(...data.map((d) => Number(d[valueKey] || 0)), 1);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>{title}</h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>{data.length} records</span>
      </div>
      {data.length === 0 ? (
        <p style={{ color: 'var(--slate-500)', fontSize: '0.88rem', padding: '1.5rem 0', textAlign: 'center' }}>
          No data points available yet.
        </p>
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.6rem', height: 175, paddingTop: '1rem' }}>
          {data.slice(-10).map((item, idx) => {
            const val = Number(item[valueKey] || 0);
            const pct = Math.max(8, Math.round((val / maxVal) * 100));
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  height: '100%',
                  justifyContent: 'flex-end',
                  minWidth: 0,
                }}
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--navy-700)', marginBottom: 4 }}>
                  ₹{Math.round(val)}
                </span>
                <div
                  title={`${item[labelKey]}: ₹${val.toFixed(2)}`}
                  style={{
                    width: '100%',
                    maxWidth: 38,
                    height: `${pct}%`,
                    background: 'linear-gradient(180deg, var(--orange-500), var(--orange-600))',
                    borderRadius: '6px 6px 2px 2px',
                    transition: 'height 0.25s ease',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--slate-500)',
                    marginTop: 6,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {String(item[labelKey]).slice(-5)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
