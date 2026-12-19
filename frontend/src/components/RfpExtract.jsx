import { useRef, useState } from 'react';
import { rfpService } from '../services/rfpService.js';
import { mapExtractedFieldsToUi } from '../mappers/rfpExtractionMapper.js';
import { HttpError } from '../api/apiClient.js';

const STEPS = ['Upload received', 'Linking RFP', 'Registering version', 'Reading PDF', 'Extracting fields'];

function countTags(tags) {
  if (!tags) return { filled: 0, missing: 0 };
  const entries = Object.values(tags);
  return {
    filled: entries.filter((t) => t && t !== 'missing').length,
    missing: entries.filter((t) => t === 'missing').length,
  };
}

/**
 * Upload an RFP and run server-side PDF + information extraction.
 * `session` is owned by the parent so document/RFP ids survive re-renders.
 */
export default function RfpExtract({
  part,
  onApply,
  done,
  fileName: initialFile,
  session,
  onSessionUpdate,
  formValues,
  leadId,
  ownerId,
  title,
  issuerName,
}) {
  const ref = useRef(null);
  const runLock = useRef(false);
  const [file, setFile] = useState(null);
  const [step, setStep] = useState(-1);
  const [err, setErr] = useState('');
  const [confirmMsg, setConfirmMsg] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const busy = step >= 0;
  const name = file?.name || session?.fileName || initialFile;
  const canConfirm = session?.rfpId && session?.versionId && session?.fields?.length && !busy;

  const run = async () => {
    if (!file || busy || runLock.current) return;
    runLock.current = true;
    setErr('');
    setConfirmMsg('');
    setStep(0);
    try {
      const result = await rfpService.runExtractionWorkflow({
        file,
        part,
        existing: {
          rfpId: session?.rfpId,
          documentId: session?.documentId,
        },
        leadId,
        ownerId,
        title,
        issuerName,
        onStep: setStep,
      });
      onSessionUpdate?.({
        rfpId: result.rfpId,
        documentId: result.documentId,
        versionId: result.versionId,
        fileName: result.fileName,
        fields: result.fields,
      });
      const mapped = mapExtractedFieldsToUi(result.fields, part);
      setStep(-1);
      onApply?.(mapped.values, mapped.tags, {
        fileName: result.fileName,
        rfpId: result.rfpId,
        documentId: result.documentId,
        versionId: result.versionId,
        fields: result.fields,
      });
    } catch (e) {
      setStep(-1);
      const msg =
        e instanceof HttpError
          ? e.message || `RFP extraction failed (${e.status})`
          : e?.message || 'RFP extraction failed.';
      setErr(msg);
    } finally {
      runLock.current = false;
    }
  };

  const confirm = async () => {
    if (!canConfirm || confirmBusy) return;
    setConfirmBusy(true);
    setErr('');
    setConfirmMsg('');
    try {
      const res = await rfpService.confirmExtractedFields(session, formValues, part);
      let n = res?.confirmedFieldCount;
      if (n == null) {
        const confirmed = await rfpService.listConfirmedFields(session.rfpId);
        const confirmedList = Array.isArray(confirmed) ? confirmed : confirmed?.data ?? [];
        n = confirmedList.length;
      }
      setConfirmMsg(`Confirmed ${n} extracted field(s) on the server.`);
    } catch (e) {
      const msg =
        e instanceof HttpError
          ? e.message || `Confirmation failed (${e.status})`
          : e?.message || 'Confirmation failed.';
      setErr(msg);
    } finally {
      setConfirmBusy(false);
    }
  };

  const c = countTags(done);
  return (
    <section className="rfpx">
      <div className="row wrap between gap8">
        <div>
          <div className="w600 s14">Auto-fill from RFP</div>
          <div className="s12 muted">
            Upload a PDF to store it in Document Service and read its text. Fields are suggested by AI when it is configured (rules otherwise), each with its source page. Check and edit them before confirming.
          </div>
        </div>
        <div className="row gap8 wrap">
          <input
            ref={ref}
            type="file"
            accept=".pdf"
            hidden
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => ref.current?.click()}>
            {name ? 'Change file' : 'Upload RFP'}
          </button>
          <button type="button" className="btn-p" disabled={!file || busy} onClick={run}>
            {busy ? 'Extracting…' : 'Extract from RFP'}
          </button>
          {canConfirm && (
            <button type="button" className="btn" disabled={confirmBusy} onClick={confirm}>
              {confirmBusy ? 'Confirming…' : 'Confirm extracted values'}
            </button>
          )}
        </div>
      </div>
      {name && (
        <div className="s13">
          📄 <b>{name}</b>
          {session?.documentId ? (
            <span className="muted"> · document {session.documentId.slice(0, 8)}…</span>
          ) : null}
        </div>
      )}
      {err && (
        <p className="err s13" role="alert">
          {err}
        </p>
      )}
      {confirmMsg && (
        <p className="ok s13" role="status">
          {confirmMsg}
        </p>
      )}
      {busy && (
        <ol className="rfpx-steps" aria-live="polite">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'cur' : ''}>
              {i < step ? '✓' : i === step ? '◌' : '·'} {s}
            </li>
          ))}
        </ol>
      )}
      {!busy && done && (
        <p className="rfpx-res" role="status">
          <b>{c.filled} fields filled from RFP</b>
          {c.missing ? (
            <>
              {' '}
              · <span className="rfpx-miss">{c.missing} need your input</span>
            </>
          ) : (
            ''
          )}
        </p>
      )}
    </section>
  );
}

export { countTags };