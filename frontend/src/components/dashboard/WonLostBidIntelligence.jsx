import { useState } from 'react';
import { MOCK_BID_HISTORY } from '../../data/mockBidHistory.js';
import { bidPriceDelta, fmtAvail, toCr } from '../../lib/executiveMetrics.js';
import { Badge } from '../ui.jsx';
import { useNavigate } from '../../router.jsx';

function MoneyCell({ block }) {
  if (!block) return <span className="mono s13">—</span>;
  if (block.available === false) return <span className="mono s13">—</span>;
  return <span className="mono s13">{fmtAvail(block)}</span>;
}

function BidDetailDrawer({ bid, onClose }) {
  if (!bid) return null;
  const delta = bidPriceDelta(bid.npstBid, bid.competitorWin);

  return (
    <div className="cxo-drawer-backdrop" role="presentation" onClick={onClose}>
      <div
        className="panel cxo-drawer"
        role="dialog"
        aria-label="Bid detail"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between gap10">
          <h2 className="h2">{bid.tenderName}</h2>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        <p className="s13 muted">{bid.customer} · {(bid.products || []).join(', ')}</p>
        <Badge tone={bid.outcome === 'won' ? 'green' : bid.outcome === 'pending' ? 'blue' : 'red'}>
          {bid.outcomeStatus || bid.outcome}
        </Badge>
        <div className="kv" style={{ marginTop: 12 }}>
          <p><span className="k">Tender reference</span><span className="v mono">{bid.tenderRef || '—'}</span></p>
          <p><span className="k">Submission date</span><span className="v mono">{bid.submissionDate || '—'}</span></p>
          <p><span className="k">Opportunity owner</span><span className="v">{bid.opportunityOwner || '—'}</span></p>
          <p><span className="k">Customer authority</span><span className="v">{bid.customerAuthority || '—'}</span></p>
          <p><span className="k">Tender estimate</span><span className="v"><MoneyCell block={bid.tenderEstimate} /></span></p>
          <p><span className="k">NPST submitted bid</span><span className="v"><MoneyCell block={bid.npstBid} /></span></p>
          <p><span className="k">Competitor winning bid</span><span className="v"><MoneyCell block={bid.competitorWin} /></span></p>
          <p><span className="k">Awarded contract value</span><span className="v"><MoneyCell block={bid.awarded} /></span></p>
          <p><span className="k">Winning competitor</span><span className="v">{bid.winningCompany || '—'}</span></p>
          <p><span className="k">Outcome date</span><span className="v mono">{bid.outcomeDate || '—'}</span></p>
          {delta.percent != null && (
            <p><span className="k">NPST vs winner (price)</span><span className="v mono">{delta.percent.toFixed(1)}% ({delta.absolute >= 0 ? '+' : ''}₹{toCr(Math.abs(delta.absolute))} Cr)</span></p>
          )}
        </div>
        {bid.npstDetails && <NpstBidBlock details={bid.npstDetails} />}
        {bid.competitorDetails && <CompetitorBlock details={bid.competitorDetails} />}
        {bid.outcomeReasons?.length > 0 && <OutcomeReasons reasons={bid.outcomeReasons} />}
        {bid.customerFeedback && (
          <p className="s13" style={{ gridColumn: '1 / -1' }}><span className="w500">Customer feedback:</span> {bid.customerFeedback}</p>
        )}
        {bid.lossReason && <p className="s13"><span className="w500">Recorded loss reason (summary):</span> {bid.lossReason}</p>}
        <p className="banner s13">Bid values are distinct fields — unavailable data is shown as —, not zero.</p>
      </div>
    </div>
  );
}

export default function WonLostBidIntelligence({ filterOutcome = 'all', bids = MOCK_BID_HISTORY }) {
  const nav = useNavigate();
  const [detail, setDetail] = useState(null);
  const list = bids.filter((b) => filterOutcome === 'all' || b.outcome === filterOutcome);
  const won = list.filter((b) => b.outcome === 'won' && !b.outcomePending);
  const lost = list.filter((b) => b.outcome === 'lost');
  const pending = list.filter((b) => b.outcome === 'pending' || b.outcomePending);

  return (
    <>
      <section className="panel col gap12">
        <div>
          <h2 className="h2">Won &amp; lost bid intelligence</h2>
          <p className="s13 muted" style={{ margin: '4px 0 0' }}>Historical tender outcomes · sample records</p>
        </div>
        {won.length > 0 && (
          <>
            <h3 className="s14 w600">Won</h3>
            <BidTable rows={won} onOpen={setDetail} onOpp={(id) => nav(`/executive/opportunities/${encodeURIComponent(id)}`)} />
          </>
        )}
        {lost.length > 0 && (
          <>
            <h3 className="s14 w600">Lost</h3>
            <BidTable rows={lost} onOpen={setDetail} onOpp={(id) => nav(`/executive/opportunities/${encodeURIComponent(id)}`)} lost />
          </>
        )}
        {pending.length > 0 && (
          <>
            <h3 className="s14 w600">Pending</h3>
            <BidTable rows={pending} onOpen={setDetail} onOpp={(id) => nav(`/executive/opportunities/${encodeURIComponent(id)}`)} />
          </>
        )}
      </section>
      <BidDetailDrawer bid={detail} onClose={() => setDetail(null)} />
    </>
  );
}

function NpstBidBlock({ details }) {
  return (
    <SubPanel title="NPST bid details">
      <p className="s13">{details.technicalProposal} · {details.commercialTerms}</p>
      <p className="s12 muted">Features: {(details.featuresOffered || []).join(', ') || '—'}</p>
      <p className="s12 muted">Met: {(details.requirementsMet || []).join(', ')} · Partial: {(details.requirementsPartial || []).join(', ')} · Missing: {(details.requirementsMissing || []).join(', ')}</p>
      <p className="s12 muted">Implementation offered: {details.implementationTimelineMonths} months</p>
    </SubPanel>
  );
}

function CompetitorBlock({ details }) {
  return (
    <SubPanel title="Competitor details">
      <p className="s13">{details.name} · {details.product}</p>
      <p className="s12 muted">{details.capabilities}</p>
      <p className="s12 muted">Technical: {details.technicalStrengths || '—'}</p>
      <p className="s12 muted">Commercial: {details.commercialTerms || '—'}</p>
    </SubPanel>
  );
}

function OutcomeReasons({ reasons }) {
  return (
    <div className="col gap8">
      <h3 className="s14 w600">Why NPST won or lost</h3>
      {reasons.map((r, i) => (
        <p key={i} className="s13">
          <Badge tone="blue">{r.category}</Badge>{' '}
          {r.explanation}
          <span className="s12 muted block">Evidence: {r.evidence} · {r.verification}{r.confidence ? ` · ${r.confidence} confidence` : ''}</span>
        </p>
      ))}
    </div>
  );
}

function SubPanel({ title, children }) {
  return (
    <div className="col gap6" style={{ marginTop: 12 }}>
      <h3 className="s14 w600">{title}</h3>
      {children}
    </div>
  );
}

function BidTable({ rows, onOpen, onOpp, lost }) {
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>Customer / tender</th>
            <th>Product</th>
            <th>NPST bid</th>
            <th>{lost ? 'Winning competitor' : 'Winner'}</th>
            <th>{lost ? 'Competitor bid' : 'Winning bid'}</th>
            <th>Awarded value</th>
            <th>Outcome</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => {
            const delta = lost ? bidPriceDelta(b.npstBid, b.competitorWin) : { absolute: null };
            return (
              <tr key={b.id} className="click">
                <td onClick={() => onOpen(b)}>
                  <span className="w500">{b.customer}</span>
                  <span className="s12 muted block">{b.tenderName}</span>
                </td>
                <td>{(b.products || []).join(', ')}</td>
                <td className="mono"><MoneyCell block={b.npstBid} /></td>
                <td>{b.winningCompany || '—'}</td>
                <td className="mono"><MoneyCell block={b.competitorWin} /></td>
                <td className="mono"><MoneyCell block={b.awarded} /></td>
                <td>
                  <button type="button" className="link-btn" onClick={() => onOpp(b.opportunityId)}>{b.outcomeDate || b.outcomeStatus || '—'}</button>
                  {delta.absolute != null && lost && (
                    <span className="s12 muted block">Δ ₹{toCr(Math.abs(delta.absolute))} Cr</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}