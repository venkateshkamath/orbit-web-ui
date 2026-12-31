import { Flag, Clock, Zap, Users, Repeat, TrendingUp } from 'lucide-react';
import { Skeleton } from './ReportsParts';

const TILES = [
  { key: 'total', label: 'Latest reports', icon: Flag, color: '#FF6B6B' },
  { key: 'pending', label: 'Pending', icon: Clock, color: '#FFB347' },
  { key: 'last24h', label: 'Last 24h', icon: Zap, color: '#C4B5FD' },
  { key: 'uniqueReporters', label: 'Unique reporters', icon: Users, color: '#5EEAD4' },
  { key: 'repeatTargets', label: 'Repeat targets', icon: Repeat, color: '#818CF8' },
  { key: 'avgPerDay', label: 'Avg / day (30d)', icon: TrendingUp, color: '#9CA3B0' },
];

export default function ReportsKpis({ kpis, loading }) {
  return (
    <section className="rp-kpis" aria-label="Key metrics">
      {TILES.map(({ key, label, icon, color }) => {
        const Icon = icon;
        return (
        <div className="rp-kpi" key={key} style={{ '--rp-accent': color }}>
          <span className="rp-kpi-icon" aria-hidden="true"><Icon size={18} /></span>
          <div>
            <span className="rp-kpi-label">{label}</span>
            {kpis ? (
              <strong className="rp-kpi-value">{kpis[key].toLocaleString()}</strong>
            ) : loading ? (
              <Skeleton height={28} width={56} />
            ) : (
              <strong className="rp-kpi-value">—</strong>
            )}
          </div>
        </div>
        );
      })}
    </section>
  );
}
