export function BowlMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path pathLength="1" d="M3 12h18c-.7 5-3.5 7.5-9 7.5S3.7 17 3 12Z" />
      <path pathLength="1" d="M8 21h8" />
      <path pathLength="1" d="M7.5 3C5 5.5 10 6 7.5 9" />
      <path pathLength="1" d="M12 2c-2.5 2.5 2.5 3 0 6" />
      <path pathLength="1" d="M16.5 3c-2.5 2.5 2.5 3 0 6" />
    </svg>
  );
}

export function MealTrend({ counts }: { counts: { label: string; count: number }[] }) {
  const max = Math.max(1, ...counts.map((day) => day.count));
  return (
    <svg
      viewBox={`0 0 ${counts.length * 24} 70`}
      role="img"
      aria-label={`最近两周用餐：${counts.map((day) => `${day.label} ${day.count}顿`).join('，')}`}
      className="h-24 w-full overflow-visible"
    >
      <path d={`M0 62H${counts.length * 24}`} stroke="var(--border)" />
      {counts.map((day, i) => (
        <rect
          key={day.label}
          x={i * 24 + 4}
          y={62 - Math.max(3, (day.count / max) * 54)}
          width="14"
          height={Math.max(3, (day.count / max) * 54)}
          rx="4"
          fill={day.count ? 'var(--chart-bar)' : 'var(--chart-empty)'}
          className="history-bar"
          style={{ animationDelay: `${i * 25}ms` }}
        >
          <title>
            {day.label}：{day.count} 顿
          </title>
        </rect>
      ))}
    </svg>
  );
}
