import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { SparklinePoint } from '../types/github';

export function Sparkline({
  data,
  ready,
  idSuffix,
}: {
  data: SparklinePoint[];
  ready: boolean;
  idSuffix: string;
}) {
  if (!ready || data.length === 0) {
    return (
      <div className="flex h-8 w-28 items-center justify-center font-mono text-[11px] text-[#525252] dark:text-[#A3A3A3]">
        Computing…
      </div>
    );
  }

  const gradId = `spark-${idSuffix.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const hasActivity = data.some((d) => d.commits > 0);

  return (
    <div className="h-8 w-28 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={hasActivity ? '#2563EB' : '#737373'} stopOpacity={0.35} />
              <stop offset="100%" stopColor={hasActivity ? '#2563EB' : '#737373'} stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <Tooltip
            cursor={{ stroke: '#111111', strokeWidth: 1.5 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const pt = payload[0].payload as SparklinePoint;
              const dateLabel = new Date(pt.week).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              });
              return (
                <div className="nb-tooltip px-2 py-1 text-[11px] font-bold">
                  <span className="font-mono tabular-nums">{pt.commits}</span>{' '}
                  <span className="font-normal opacity-75">· {dateLabel}</span>
                </div>
              );
            }}
          />
          <Area
            type="linear"
            dataKey="commits"
            stroke={hasActivity ? '#2563EB' : '#737373'}
            strokeWidth={2}
            fill={`url(#${gradId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
