import OpportunityTable from '../cxo/OpportunityTable.jsx';

/** Summarized opportunity intelligence with executive columns. */
export default function ExecutiveOpportunitySummary(props) {
  return (
    <div id="executive-opp-table">
      <OpportunityTable {...props} executive />
    </div>
  );
}