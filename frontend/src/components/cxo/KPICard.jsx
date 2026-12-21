import { Kpi } from '../ui.jsx';

export default function KPICard({ label, value, sub, onClick, active }) {
  return (
    <Kpi
      label={label}
      value={value}
      sub={sub}
      onClick={onClick}
      color={active ? 'var(--idb-bright)' : undefined}
    />
  );
}