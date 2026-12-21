import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CXO_DEMO_ROLES } from '../config/mock/mockRoles.js';
import { MOCK_OPPORTUNITIES, MOCK_PRODUCTS } from '../data/cxoMockData.js';
import { mockPermissionProvider } from '../permissions/mockPermissionProvider.js';
import { filterByDateRange, filterOpportunitiesForRole, productsForRole } from '../lib/cxoMetrics.js';

const Ctx = createContext(null);

const DATE_RANGES = [
  { value: 'fy', label: 'FY 26–27' },
  { value: 'q1', label: 'Last quarter' },
  { value: '90d', label: 'Last 90 days' },
];

export function CxoDemoProvider({ children }) {
  const [role, setRole] = useState(() => {
    const saved = sessionStorage.getItem('dealpulse-cxo-role');
    if (saved && ['CTO', 'CBO', 'CPO'].includes(saved)) return saved;
    return 'CTO';
  });
  const [dateRange, setDateRange] = useState('fy');
  const [tableFilter, setTableFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [opportunities, setOpportunities] = useState(MOCK_OPPORTUNITIES);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!CXO_DEMO_ROLES.includes(role)) {
      setRole('CTO');
      sessionStorage.setItem('dealpulse-cxo-role', 'CTO');
    }
  }, [role]);

  const pickRole = (r) => {
    if (!CXO_DEMO_ROLES.includes(r)) return;
    setRole(r);
    sessionStorage.setItem('dealpulse-cxo-role', r);
    setTableFilter('all');
  };

  const visible = useMemo(() => {
    const scoped = filterOpportunitiesForRole(role, opportunities);
    return filterByDateRange(scoped, dateRange);
  }, [role, opportunities, dateRange]);

  const assignedProducts = useMemo(() => {
    const names = new Set(productsForRole(role));
    return MOCK_PRODUCTS.filter((p) => names.has(p.name));
  }, [role]);

  const permissions = mockPermissionProvider.forRole(role);

  const patchOpportunity = (id, patch) => {
    setOpportunities((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    setToast('Changes saved (prototype)');
    setTimeout(() => setToast(''), 2500);
  };

  return (
    <Ctx.Provider
      value={{
        role,
        pickRole,
        dateRange,
        setDateRange,
        dateRangeOptions: DATE_RANGES,
        tableFilter,
        setTableFilter,
        search,
        setSearch,
        opportunities: visible,
        allOpportunities: opportunities,
        products: assignedProducts,
        permissions,
        patchOpportunity,
        toast,
        clearToast: () => setToast(''),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useCxoDemo = () => useContext(Ctx);