type Stats = Record<string, number> | Array<{ generation: number; count: number }> | null | undefined;

function entries(stats: Stats): Array<[number, number]> {
  if (!stats) return [];
  const list: Array<[number, number]> = Array.isArray(stats)
    ? stats.map(s => [Number(s.generation), Number(s.count)])
    : Object.entries(stats).map(([g, c]) => [Number(g), Number(c)]);
  return list.filter(([g, c]) => Number.isFinite(g) && Number.isFinite(c)).sort((a, b) => a[0] - b[0]);
}

export function StatsBar({ stats, total }: { stats: Stats; total: number }) {
  return (
    <footer className="stat">
      <span className="stat-total"><b>{total}</b> orang</span>
      <div className="stat-gen" aria-label="Jumlah per generasi">
        {entries(stats).map(([g, c]) => (
          <span key={g} className="stat-chip">G{g + 1} <b>{c}</b></span>
        ))}
      </div>
    </footer>
  );
}
