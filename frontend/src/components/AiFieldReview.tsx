import { useState } from 'react';
import { ExtractedField, isAiFilled, needsReview } from '../lib/aiReview.ts';
import { clearedFormValues, formValueFor, reviewDecision } from '../mappers/rfpExtractionMapper.js';
import { rfpService } from '../services/rfpService.js';
import { Badge } from './ui.jsx';

type FormValues = Record<string, unknown>;
interface Props {
  rfpId: string;
  versionId: string;
  /** AI-filled fields this form must review. */
  fields: ExtractedField[];
  part: 'lead' | 'synopsis';
  formValues: FormValues;
  onReviewed: (field: ExtractedField) => void;
  onClear: (values: FormValues) => void;
}

const DONE: Record<string, { text: string; tone: string }> = {
  accepted: { text: 'Accepted', tone: 'green' },
  confirmed: { text: 'Accepted', tone: 'green' },
  corrected: { text: 'Accepted with your change', tone: 'green' },
  rejected: { text: 'Cleared', tone: 'gray' },
};

/** Every value AI filled in, with its source text. Sales accepts or clears each one. */
export default function AiFieldReview({ rfpId, versionId, fields, part, formValues, onReviewed, onClear }: Props) {
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const aiFields = fields.filter(isAiFilled);
  if (aiFields.length === 0) return null;
  const waiting = aiFields.filter(needsReview).length;

  const decide = async (field: ExtractedField, clear: boolean) => {
    setBusyId(field.id);
    setError('');
    try {
      const body = clear ? { action: 'rejected' } : reviewDecision(field, part, formValues);
      const saved = await rfpService.reviewField(rfpId, versionId, field.id, body);
      onReviewed({ ...field, reviewStatus: saved?.reviewStatus ?? body.action, correctedValue: saved?.correctedValue ?? field.correctedValue });
      if (clear) onClear(clearedFormValues(field, part, formValues));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'The review could not be saved');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="col gap8" role="group" aria-label="Review AI-filled fields">
      <div className="s13 w600">
        Filled by AI: {waiting > 0 ? `accept or clear ${waiting} field${waiting > 1 ? 's' : ''}` : 'all reviewed'}
      </div>
      {error && <p className="err s13" role="alert">{error}</p>}
      {aiFields.map((field) => {
        const state = DONE[field.reviewStatus ?? ''];
        const value = formValueFor(field, part, formValues);
        return (
          <div key={field.id} className="row wrap between gap8 s13" data-ai-field={field.fieldKey}>
            <div style={{ flex: '1 1 320px' }}>
              <b>{field.displayName}</b>: {value || <span className="muted">empty on the form</span>}
              <div className="s12 muted">Page {field.pageNumber ?? '—'}: “{field.sourceExcerpt}”</div>
            </div>
            {state ? <Badge tone={state.tone}>{state.text}</Badge> : (
              <div className="row gap6">
                <button type="button" className="btn-ok sm" disabled={busyId !== '' || !value} onClick={() => decide(field, false)}>Accept</button>
                <button type="button" className="btn-d sm" disabled={busyId !== ''} onClick={() => decide(field, true)}>Clear</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
