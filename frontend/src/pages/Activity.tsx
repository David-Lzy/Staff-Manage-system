import { useQuery } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { api, type ActivityList } from '../lib/api'
import { ActivityFeed, Failure, Loading, PageTitle } from '../components/common'
export default function Activity() {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['activity'],
    queryFn: () => api<ActivityList>('/activity'),
  })
  return (
    <>
      <PageTitle
        eyebrow="SMALL CHANGES. SHARED STORIES."
        title="一起留下协作的痕迹"
        description="新增、编辑、删除与恢复。每一次真实操作，都记录在这里。"
      />
      <section className="panel activity-page">
        <div className="panel-heading">
          <div>
            <h2>最近动态</h2>
            <p>展示最近 40 次操作，每 10 秒自动同步</p>
          </div>
          <span className="table-live">
            <Radio size={14} />
            LIVE
          </span>
        </div>
        {isPending ? (
          <Loading compact />
        ) : !data ? (
          <Failure error={error} retry={() => void refetch()} />
        ) : (
          <ActivityFeed items={data.items} full />
        )}
      </section>
    </>
  )
}
