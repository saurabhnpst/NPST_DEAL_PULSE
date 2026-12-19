import { useState } from 'react';
import { useAuth } from '../store/Auth.jsx';
import { isPresalesSolutionAssignee } from '../lib/assignmentRoles.js';
import { opportunityService } from '../services/opportunityService.js';
import { Modal } from './ui.jsx';

interface Person { id: string | number; name: string; roles?: string[] }
interface Deal { presales: string; presalesUserId?: string | number | null }
type Act = (change: (id: string) => Promise<unknown>, message: string) => Promise<boolean>;

/** Sales chooses who from Pre-Sales works on an RFP deal. */
export default function ChangePresales({ opp, act }: { opp: Deal; act: Act }) {
  const { users } = useAuth() as { users: Person[] };
  const [chosen, setChosen] = useState<string | null>(null); // null = dialog closed
  const people = users.filter((u) => isPresalesSolutionAssignee(u));
  const current = String(opp.presalesUserId || '');
  const save = async () => {
    const name = people.find((u) => String(u.id) === chosen)?.name ?? '';
    if (await act((id) => opportunityService.tagPresales(id, chosen), `Pre-Sales person: ${name}`)) setChosen(null);
  };
  return (
    <>
      <button type="button" className="btn" style={{ marginLeft: 8, minHeight: 28, padding: "2px 10px" }} onClick={() => setChosen(current)}>Change Pre-Sales person</button>
      {chosen !== null && (
        <Modal title="Change Pre-Sales person" onClose={() => setChosen(null)} footer={<>
          <button type="button" className="btn-p" disabled={!chosen || chosen === current} onClick={save}>Save</button>
          <button type="button" className="btn" onClick={() => setChosen(null)}>Cancel</button>
        </>}>
          <label className="fl">Pre-Sales person *
            <select className="in" value={chosen} onChange={(e) => setChosen(e.target.value)}>
              <option value="">Choose…</option>
              {people.map((u) => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
            <span className="note">{people.length ? 'The change is recorded in History.' : 'No Pre-Sales people in the user directory.'}</span>
          </label>
        </Modal>
      )}
    </>
  );
}
