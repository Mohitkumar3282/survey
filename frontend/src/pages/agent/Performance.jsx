import { useFetch } from '../../hooks';
import { Async, PageHeader } from '../../components/common/ui';
import PerformancePanel from '../../components/common/PerformancePanel';

export default function Performance() {
  const state = useFetch('/agents/me/performance');
  return (
    <>
      <PageHeader title="My Performance" />
      <Async state={state}>{(data) => <PerformancePanel data={data} />}</Async>
    </>
  );
}
