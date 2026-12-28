import { useDebounce, useFetch, useFilters, useSocketEvent } from '../../hooks';
import { Filter } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/ui';
import SurveyFilters from '../../components/admin/SurveyFilters';
import SurveyTable from '../../components/admin/SurveyTable';

export default function Surveys({ verification }) {
  const [filters, setFilter] = useFilters({ search: '', status: verification ? 'pending_verification' : '', suspicious: '', sort: '-submittedAt' });
  const state = useFetch('/surveys', { ...filters, search: useDebounce(filters.search) });
  useSocketEvent('survey:submitted', state.reload);
  useSocketEvent('survey:verified', state.reload);

  return (
    <>
      <PageHeader title={verification ? 'Survey Verification' : 'All Surveys'}
        subtitle={verification ? 'Review submitted surveys. Risk flags support your judgement; they do not prove fraud.' : 'Every survey submitted by agents'} />
      <SurveyFilters filters={filters} setFilter={setFilter}>
        <Filter label="Risk" value={filters.riskLevel} onChange={(v) => setFilter('riskLevel', v)} options={[['', 'Any'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
        <Filter label="Review queue" value={filters.suspicious} onChange={(v) => setFilter('suspicious', v)} options={[['', 'Everything'], ['true', 'Suspicious only']]} />
      </SurveyFilters>
      <SurveyTable state={state} filters={filters} setFilter={setFilter} />
    </>
  );
}
