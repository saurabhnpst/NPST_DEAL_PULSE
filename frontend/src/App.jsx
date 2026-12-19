import { useEffect, useRef } from 'react';
import { HashRouter, ParamsProvider, match, useLocation, useNavigate } from './router.jsx';
import { AuthProvider, useAuth } from './store/Auth.jsx';
import { StoreProvider } from './store/Store.jsx';
import { BusinessDataProvider, useBusinessData } from './store/BusinessData.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Leads from './pages/Leads.jsx';
import LeadDetail from './pages/LeadDetail.jsx';
import RfpSynopsis from './pages/RfpSynopsis.jsx';
import Pipeline from './pages/Pipeline.jsx';
import Opportunity from './pages/Opportunity.jsx';
import Compliance from './pages/Compliance.jsx';
import PrePO from './pages/PrePO.jsx';
import Decisions from './pages/Decisions.jsx';
import PostPO from './pages/PostPO.jsx';
import ProductCatalogue from './pages/ProductCatalogue.jsx';
import { CxoDemoProvider } from './store/CxoDemo.jsx';
import ExecutiveLayout from './components/cxo/ExecutiveLayout.jsx';
import ExecutiveHome from './pages/ExecutiveHome.jsx';
import CxoProductList from './pages/CxoProductList.jsx';
import CxoProductDetails from './pages/CxoProductDetails.jsx';
import CxoOpportunityDetails from './pages/CxoOpportunityDetails.jsx';

const ROUTES = [
  ['/', Dashboard],
  ['/leads', Leads],
  ['/leads/:id', LeadDetail],
  ['/rfp', RfpSynopsis],
  ['/opportunities', Pipeline],
  ['/opportunities/:id', Opportunity],
  ['/compliance', Compliance],
  ['/pre-po', PrePO],
  ['/decisions', Decisions],
  ['/post-po', PostPO],
  ['/catalogue', ProductCatalogue]
];

const EXECUTIVE_ENABLED = import.meta.env.VITE_ENABLE_EXECUTIVE_DASHBOARD === 'true';

const EXECUTIVE_ROUTES = [
  ['/executive', ExecutiveHome],
  ['/executive/products', CxoProductList],
  ['/executive/products/:id', CxoProductDetails],
  ['/executive/opportunities/:id', CxoOpportunityDetails],
];

/** One lead or one opportunity: loads its own record and may be open for editing, so it is never refreshed from here. */
const isRecordPage = (path) => /^\/(leads|opportunities)\/./.test(path);
/** Nothing is edited on these, so they also refresh when the user comes back to the browser tab. */
const READ_ONLY_LISTS = ['/', '/leads', '/opportunities', '/post-po'];

/** Reloads the lists when a list page is opened, so a colleague's changes show without a page refresh. */
function useFreshLists(pathname) {
  const { refreshAll } = useBusinessData();
  const path = useRef(pathname);
  path.current = pathname;
  useEffect(() => {
    const refresh = () => refreshAll(() => !isRecordPage(path.current));
    if (!isRecordPage(pathname)) refresh();
    if (!READ_ONLY_LISTS.includes(pathname)) return undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [pathname, refreshAll]);
}

function Routed() {
  const { vertical, booting } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useFreshLists(pathname);
  const executivePath = pathname === '/executive' || pathname.startsWith('/executive/');
  useEffect(() => {
    if (!EXECUTIVE_ENABLED && executivePath) navigate('/', { replace: true });
  }, [executivePath, navigate]);

  if (booting) return null;

  const isExecutive = EXECUTIVE_ENABLED && executivePath;
  if (isExecutive) {
    let Page = ExecutiveHome;
    let params = {};
    for (const [p, C] of EXECUTIVE_ROUTES) {
      const m = match(p, pathname);
      if (m) { Page = C; params = m; break; }
    }
    return (
      <CxoDemoProvider>
        <ExecutiveLayout>
          <ParamsProvider params={params}>
            <Page key={pathname} />
          </ParamsProvider>
        </ExecutiveLayout>
      </CxoDemoProvider>
    );
  }

  if (!vertical) return <Login />;
  let Page = Dashboard;
  let params = {};
  for (const [p, C] of ROUTES) {
    const m = match(p, pathname);
    if (m) { Page = C; params = m; break; }
  }
  return (
    <Layout>
      <ParamsProvider params={params}>
        <Page key={pathname} />
      </ParamsProvider>
    </Layout>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AuthProvider>
        <BusinessDataProvider>
          <HashRouter>
            <Routed />
          </HashRouter>
        </BusinessDataProvider>
      </AuthProvider>
    </StoreProvider>
  );
}
