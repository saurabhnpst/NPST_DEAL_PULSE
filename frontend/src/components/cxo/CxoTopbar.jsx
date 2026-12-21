import { CXO_ROLES, DEMO_USERS } from '../../config/roleConfig.js';
import { useCxoDemo } from '../../store/CxoDemo.jsx';

export default function CxoTopbar() {
  const { role, pickRole, dateRange, setDateRange, dateRangeOptions, search, setSearch } = useCxoDemo();
  const user = DEMO_USERS[role] || DEMO_USERS.CEO;

  return (
    <header className="topbar">
      <label className="search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <span className="sr">Search opportunities</span>
        <input
          type="search"
          placeholder="Search opportunities, clients, products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <RoleFilters role={role} pickRole={pickRole} dateRange={dateRange} setDateRange={setDateRange} dateRangeOptions={dateRangeOptions} />
      <div className="grow" />
      <div className="row gap10">
        <div className="avatar">{user.initials}</div>
        <div className="lh12"><div className="s14 w600">{user.name}</div><div className="s12 muted">{user.title}</div></div>
      </div>
    </header>
  );
}

function RoleFilters({ role, pickRole, dateRange, setDateRange, dateRangeOptions }) {
  return (
    <div className="row wrap gap8 cxo-filters">
      <select className="in sm" aria-label="Demo role" value={role} onChange={(e) => pickRole(e.target.value)}>
        {CXO_ROLES.map((r) => (
          <option key={r} value={r}>{r} view</option>
        ))}
      </select>
      <select className="in sm" aria-label="Date range" value={dateRange} onChange={(e) => setDateRange(e.target.value)}>
        {dateRangeOptions.map((d) => (
          <option key={d.value} value={d.value}>{d.label}</option>
        ))}
      </select>
    </div>
  );
}