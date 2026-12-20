import type { Overview } from "@/lib/queries";

function dayLabel(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

export function TrafficChart({ series }: { series: Overview["series"] }) {
  const width = 760;
  const height = 230;
  const pad = { left: 8, right: 8, top: 16, bottom: 28 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...series.map((point) => point.pageviews));
  const x = (index: number) => pad.left + (series.length <= 1 ? innerW / 2 : (index / (series.length - 1)) * innerW);
  const y = (value: number) => pad.top + innerH - (value / max) * innerH;
  const linePath = series.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(point.pageviews).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${x(series.length - 1).toFixed(1)} ${pad.top + innerH} L ${x(0).toFixed(1)} ${pad.top + innerH} Z`;
  const gridValues = [0, 0.5, 1];
  const labelEvery = Math.max(1, Math.ceil(series.length / 5));

  return (
    <figure>
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-[2px] bg-brand" />
          Pageviews
        </span>
        <span>peak {max}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Pageviews per day over the last ${series.length} days`}
        className="mt-2 w-full min-w-[520px]"
        preserveAspectRatio="none"
      >
        {gridValues.map((value) => (
          <line
            key={value}
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + innerH - value * innerH}
            y2={pad.top + innerH - value * innerH}
            stroke="var(--border)"
            strokeWidth="1"
            strokeDasharray={value === 0 ? undefined : "3 5"}
          />
        ))}
        <path d={areaPath} fill="color-mix(in oklab, var(--brand) 15%, transparent)" />
        <path d={linePath} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {series.map((point, index) =>
          point.pageviews > 0 ? (
            <circle key={point.day} cx={x(index)} cy={y(point.pageviews)} r="3" fill="var(--background)" stroke="var(--brand)" strokeWidth="1.75">
              <title>
                {dayLabel(point.day)}: {point.pageviews} pageviews
              </title>
            </circle>
          ) : null
        )}
        {series.map((point, index) =>
          index % labelEvery === 0 || index === series.length - 1 ? (
            <text
              key={`label-${point.day}`}
              x={x(index)}
              y={height - 7}
              textAnchor={index === 0 ? "start" : index === series.length - 1 ? "end" : "middle"}
              fill="var(--muted-foreground)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {dayLabel(point.day)}
            </text>
          ) : null
        )}
      </svg>
      <table className="sr-only">
        <caption>Pageviews per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Pageviews</th>
            <th>People</th>
          </tr>
        </thead>
        <tbody>
          {series.map((point) => (
            <tr key={point.day}>
              <td>{point.day}</td>
              <td>{point.pageviews}</td>
              <td>{point.people}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
