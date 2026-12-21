import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './Auth.jsx';
import { leadService } from '../services/leadService.js';
import { listAllOpportunities } from '../services/opportunityService.js';
import { rfpService } from '../services/rfpService.js';
import { approvalService } from '../services/approvalService.js';
import { loadCompliance, loadDecisions, loadEvaluations, loadHandoffsForDashboard, loadSynopses } from '../services/workflowService.js';
import { apiLeadToUi } from '../mappers/leadMapper.js';
import { normalizeOpportunityList } from '../mappers/opportunityMapper.js';
import { useStore } from './Store.jsx';

const Ctx = createContext(null);
/** A refresh this soon after the last load is skipped (e.g. right after signing in). */
const REFRESH_GAP_MS = 2000;
const always = () => true;

export function BusinessDataProvider({ children }) {
  const { vertical, userName } = useAuth();
  const { dispatch } = useStore();
  const [leadsError, setLeadsError] = useState(null);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [oppsError, setOppsError] = useState(null);
  const [oppsLoading, setOppsLoading] = useState(false);
  const [rfpsError, setRfpsError] = useState(null);
  const [rfpsLoading, setRfpsLoading] = useState(false);
  const [approvalsError, setApprovalsError] = useState(null);
  const [approvalsLoading, setApprovalsLoading] = useState(false);


  /** `mayReplace` is set for a background refresh: it says whether the list may still be replaced when the answer arrives. */
  const reloadLeads = useCallback(async (mayReplace) => {
    if (!vertical) return;
    const refresh = typeof mayReplace === 'function';
    const wanted = refresh ? mayReplace : always;
    setLeadsLoading(true);
    setLeadsError(null);
    try {
      const rows = await leadService.list();
      const list = Array.isArray(rows) ? rows.map((r) => apiLeadToUi(r, userName)) : [];
      if (wanted()) dispatch({ type: 'SET_LEADS', leads: list });
    } catch (e) {
      if (!refresh) dispatch({ type: 'SET_LEADS', leads: [] });
      setLeadsError(e);
    } finally {
      setLeadsLoading(false);
    }
  }, [vertical, dispatch, userName]);

  const reloadOpportunities = useCallback(async (mayReplace) => {
    if (!vertical) return;
    const refresh = typeof mayReplace === 'function';
    const wanted = refresh ? mayReplace : always;
    setOppsLoading(true);
    setOppsError(null);
    try {
      const list = normalizeOpportunityList(await listAllOpportunities(), userName);
      if (wanted()) dispatch({ type: 'SET_OPPORTUNITIES', opportunities: list });
    } catch (e) {
      if (!refresh) dispatch({ type: 'SET_OPPORTUNITIES', opportunities: [] });
      setOppsError(e);
    } finally {
      setOppsLoading(false);
    }
  }, [vertical, dispatch, userName]);

  const reloadRfps = useCallback(async (mayReplace) => {
    if (!vertical) return;
    setRfpsLoading(true);
    setRfpsError(null);
    try {
      const list = await rfpService.list();
      dispatch({ type: 'SET_RFPS', rfps: list });
    } catch (e) {
      if (typeof mayReplace !== 'function') dispatch({ type: 'SET_RFPS', rfps: [] });
      setRfpsError(e);
    } finally {
      setRfpsLoading(false);
    }
  }, [vertical, dispatch]);

  const reloadApprovals = useCallback(async (mayReplace) => {
    if (!vertical) return;
    setApprovalsLoading(true);
    setApprovalsError(null);
    try {
      const list = await approvalService.list();
      dispatch({ type: 'SET_API_APPROVALS', apiApprovals: Array.isArray(list) ? list : [] });
    } catch (e) {
      if (typeof mayReplace !== 'function') dispatch({ type: 'SET_API_APPROVALS', apiApprovals: [] });
      setApprovalsError(e);
    } finally {
      setApprovalsLoading(false);
    }
  }, [vertical, dispatch]);

  const [workflowError, setWorkflowError] = useState(null);
  /** P&L decisions, Pre-PO evaluations, RFP synopses and compliance matrices (each list loads on its own). */
  const reloadWorkflow = useCallback(async () => {
    if (!vertical) return;
    // A list that fails to load keeps its last data and is named in the warning: an empty queue must mean "nothing to do".
    const failed = [];
    const part = (label, p, toState) => p.then(toState).catch(() => { failed.push(label); return {}; });
    const parts = await Promise.all([
      part('P&L decisions', loadDecisions(userName), (decisions) => ({ decisions })),
      part('Pre-PO evaluations', loadEvaluations(), (evaluations) => ({ evaluations })),
      part('RFP synopses', loadSynopses(userName), (synopses) => ({ synopses })),
      part('compliance', loadCompliance(userName), (c) => ({ compliance: c.rows, complianceMeta: c.meta })),
      part('Pre-Sales handoffs', loadHandoffsForDashboard(), (h) => ({ presalesHandoffs: h.presalesHandoffs, returnedHandoffs: h.returnedHandoffs })),
    ]);
    dispatch({ type: 'SET_WORKFLOW', data: Object.assign({}, ...parts) });
    setWorkflowError(failed.length ? new Error(`Could not load ${failed.join(', ')}.`) : null);
  }, [vertical, dispatch, userName]);

  const lastLoad = useRef(0);
  const reloadAll = useCallback(async () => {
    lastLoad.current = Date.now();
    await Promise.all([reloadLeads(), reloadOpportunities(), reloadRfps(), reloadApprovals(), reloadWorkflow()]);
  }, [reloadLeads, reloadOpportunities, reloadRfps, reloadApprovals, reloadWorkflow]);

  /** Picks up colleagues' changes. Keeps what is on screen if a list cannot be loaded. */
  const refreshAll = useCallback(async (mayReplace) => {
    if (!lastLoad.current || Date.now() - lastLoad.current < REFRESH_GAP_MS) return; // the first load is reloadAll's
    lastLoad.current = Date.now();
    await Promise.all([reloadLeads(mayReplace), reloadOpportunities(mayReplace), reloadRfps(mayReplace), reloadApprovals(mayReplace), reloadWorkflow()]);
  }, [reloadLeads, reloadOpportunities, reloadRfps, reloadApprovals, reloadWorkflow]);

  useEffect(() => {
    if (!vertical) return;
    reloadAll();
  }, [vertical, reloadAll]);

  const value = useMemo(
    () => ({
      leadsLoading,
      leadsError,
      oppsLoading,
      oppsError,
      rfpsLoading,
      rfpsError,
      approvalsLoading,
      approvalsError,
      workflowError,
      reloadLeads,
      reloadOpportunities,
      reloadRfps,
      reloadApprovals,
      reloadWorkflow,
      reloadAll,
      refreshAll,
    }),
    [
      leadsLoading,
      leadsError,
      oppsLoading,
      oppsError,
      rfpsLoading,
      rfpsError,
      approvalsLoading,
      approvalsError,
      workflowError,
      reloadLeads,
      reloadOpportunities,
      reloadRfps,
      reloadApprovals,
      reloadWorkflow,
      reloadAll,
      refreshAll,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useBusinessData = () => useContext(Ctx);