import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { SparklinePoint } from '../types/github';
import { formatNumber } from '../lib/format';

export function Sparkline({
  data,
  ready,
}: {
  data: SparklinePoint[];
  ready: boolean;
  idSuffix?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  if (!ready || data.length === 0) {
    return (
      <div className="flex h-8 w-28 items-center justify-center font-mono text-[11px] text-[#525252]">
        Computing…
      </div>
    );
  }

  const gradId = `spark-${uid}`;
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
              const dateLabel = new Intl.DateTimeFormat(undefined, {
                month: 'short',
                day: 'numeric',
              }).format(new Date(pt.week));
              return (
                <div className="nb-tooltip px-2 py-1 text-[11px] font-bold">
                  <span className="font-mono tabular-nums">{formatNumber(pt.commits)}</span>{' '}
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
