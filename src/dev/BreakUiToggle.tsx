import type { BreakUiMode } from './breakUiFixtures';

const OPTIONS: Array<{ id: BreakUiMode; label: string }> = [
  { id: 'demo', label: 'Demo data' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' },
  { id: 'huge', label: '1,000 rows' },
];

export function BreakUiToggle({
  mode,
  onChange,
}: {
  mode: BreakUiMode;
  onChange: (next: BreakUiMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Break UI dataset toggle"
      style={{
        position: 'fixed',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'inline-flex',
        gap: 2,
        padding: 3,
        borderRadius: 999,
        background: '#e5e5e5',
        border: '1px solid #c4c4c4',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 12,
        boxShadow: '0 4px 12px rgba(0,0,0,0.14)',
      }}
    >
      {OPTIONS.map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              border: 'none',
              cursor: 'pointer',
              background: active ? '#ffffff' : 'transparent',
              color: active ? '#111111' : '#525252',
              fontWeight: active ? 600 : 500,
              whiteSpace: 'nowrap',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
