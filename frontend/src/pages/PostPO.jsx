import { Link } from '../router.jsx';
import { useAuth } from '../store/Auth.jsx';
import { useStore, toCr, fmtDate } from '../store/Store.jsx';
import { useBusinessData } from '../store/BusinessData.jsx';
import { LoadingPanel, ErrorPanel } from '../components/AsyncState.jsx';
import { ReadOnlyNote, Badge } from '../components/ui.jsx';

/** Scope 1 end state: PO receipt recorded on the opportunity (read-only register). */
export default function PostPO() {
  const { readOnly } = useAuth();
  const { state } = useStore();
  const { oppsLoading, oppsError, reloadOpportunities } = useBusinessData();
  // Closed Won is coupled with PO receipt: closing as Won records the PO date and value.
  const received = state.opportunities.filter((o) => o.poReceived === 'Yes');
  // only PO values actually recorded — never pipeline deal value
  const totalPo = received.reduce((s, o) => s + (Number(o.poValue) || 0), 0);

  if (oppsLoading && !state.opportunities.length) {
    return <LoadingPanel label="Loading PO register…" />;
  }
  if (oppsError && !state.opportunities.length) {
    return (
      <ErrorPanel
        title="Opportunities unavailable"
        message={oppsError.message}
        onRetry={reloadOpportunities}
      />
    );
  }

  return (
    <>
      <div>
        <h1 className="h1">PO receipt register</h1>
        <p className="sub">
          Closed Won and PO receipt go together: closing a deal as Won records its PO date and value. Post-PO delivery work is not integrated in this build.
        </p>
      </div>
      {readOnly && <ReadOnlyNote />}
      <section className="kpis">
        <div className="panel kpi"><span className="muted s13">PO received</span><span className="mono kpi-v">{received.length}</span></div>
        <div className="panel kpi"><span className="muted s13">Recorded PO value</span><span className="mono kpi-v">₹{toCr(totalPo)} Cr</span></div>
      </section>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Opportunity</th>
              <th>PO number</th>
              <th>PO date</th>
              <th>PO value</th>
              <th>Stage</th>
            </tr>
          </thead>
          <tbody>
            {received.length === 0 && (
              <tr>
                <td colSpan={5} className="muted s14">No PO receipts recorded yet.</td>
              </tr>
            )}
            {received.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link to={`/opportunities/${o.id}`} className="w500">{o.name}</Link>
                  <span className="s12 muted block">{o.account} · {o.id}</span>
                </td>
                <td className="mono">{o.poNumber || '—'}</td>
                <td className="mono">{o.poDate ? fmtDate(o.poDate) : '—'}</td>
                <td className="mono">{o.poValue ? `₹${toCr(Number(o.poValue))} Cr` : '—'}</td>
                <td><Badge tone="green">{o.stage}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}