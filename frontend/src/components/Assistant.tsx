import { useRef, useState, useEffect, type FormEvent } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  CircleHelp,
  Clock3,
  Database,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api, send, type Answer } from '../lib/api'
import { useWorkspace } from '../lib/context'
import { DialogPrimitive } from './ui/dialog'
import { Button } from './ui/button'
import { AiMark } from './common'
import { EvidenceSnapshot } from './EvidenceSnapshot'
const suggestions = [
  '未来 30 天有哪些员工合同到期？',
  '各个部门分别有多少位在职员工？',
  '研发部有哪些在职员工？',
]
type Exchange = { question: string; answer?: Answer; error?: string }
export function Assistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useWorkspace()
  const [question, setQuestion] = useState('')
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [pending, setPending] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' })
  }, [exchanges, pending])
  async function ask(text: string) {
    if (pending || !text.trim()) return
    setQuestion('')
    setPending(true)
    setExchanges((previous) => [...previous.slice(-4), { question: text }])
    try {
      const answer = await api<Answer>('/assistant/query', send('POST', { question: text }))
      setExchanges((previous) =>
        previous.map((item, i) => (i === previous.length - 1 ? { ...item, answer } : item)),
      )
    } catch (error) {
      setExchanges((previous) =>
        previous.map((item, i) =>
          i === previous.length - 1 ? { ...item, error: (error as Error).message } : item,
        ),
      )
    } finally {
      setPending(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void ask(question)
  }
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="assistant-overlay" />
        <DialogPrimitive.Content
          className="assistant-panel"
          aria-describedby="assistant-description"
        >
          <div className="assistant-heading">
            <AiMark small />
            <div>
              <DialogPrimitive.Title>Staff AI</DialogPrimitive.Title>
              <DialogPrimitive.Description id="assistant-description">
                你的数据探索伙伴
              </DialogPrimitive.Description>
            </div>
            <span className="beta-badge">BETA</span>
            <DialogPrimitive.Close aria-label="关闭 AI 助手" className="icon-button">
              <X size={19} />
            </DialogPrimitive.Close>
          </div>
          <div className="assistant-scroll">
            <div className="assistant-intro">
              <AiMark />
              <h2>换一种方式，了解团队。</h2>
              <p>
                直接提问，我会查询共享数据，
                <br />
                并为每一份解读附上依据。
              </p>
            </div>
            {!session.ai_available && (
              <div className="notice warning">
                <CircleHelp size={18} />
                <span>真实模型尚未连接。配置模型密钥后即可提问；搜索和统计功能现在就能使用。</span>
              </div>
            )}
            <div className="suggestions">
              {suggestions.map((text) => (
                <button key={text} onClick={() => void ask(text)} disabled={pending}>
                  <Sparkles size={14} />
                  <span>{text}</span>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
            <div className="conversation" aria-live="polite">
              {exchanges.map((exchange, index) => (
                <div className="exchange" key={index}>
                  <div className="user-question">{exchange.question}</div>
                  {exchange.error && (
                    <div className="assistant-error" role="alert">
                      {exchange.error}
                      <button onClick={() => void ask(exchange.question)} disabled={pending}>
                        重试这次提问
                      </button>
                    </div>
                  )}
                  {exchange.answer && (
                    <div className="assistant-answer">
                      <div className="answer-label">
                        <Sparkles size={14} />
                        STAFF AI
                      </div>
                      <p>{exchange.answer.answer}</p>
                      {!!exchange.answer.evidence.length && (
                        <div className="sources">
                          <div className="source-heading">
                            <Database size={13} />
                            数据来源 · {exchange.answer.evidence.length} 项
                          </div>
                          {exchange.answer.evidence.map((source) => (
                            <details key={source.id} className="source-card">
                              <summary>
                                <span>{source.title}</span>
                                <span className="source-id">{source.id}</span>
                              </summary>
                              <EvidenceSnapshot snapshot={source.snapshot} />
                              <button
                                onClick={() => {
                                  navigate(source.url)
                                  onClose()
                                }}
                              >
                                查看当前数据
                                <ArrowUpRight size={13} />
                              </button>
                            </details>
                          ))}
                        </div>
                      )}
                      <span className="answer-time">
                        <Clock3 size={11} />
                        查询于{' '}
                        {new Date(exchange.answer.queried_at).toLocaleTimeString('zh-CN', {
                          timeZone: session.timezone,
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · 来源保留当时的快照
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {pending && (
                <div className="assistant-thinking">
                  <Loader2 size={16} className="spin" />
                  正在查询数据并核对来源…
                </div>
              )}
              <div ref={bottom} />
            </div>
          </div>
          <form className="assistant-compose" onSubmit={submit}>
            <div>
              <textarea
                aria-label="向 AI 提问"
                placeholder="想了解团队的哪些事情？"
                maxLength={500}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void ask(question)
                  }
                }}
                rows={2}
              />
              <Button
                size="icon"
                type="submit"
                aria-label="发送问题"
                disabled={pending || !question.trim()}
              >
                {pending ? <Loader2 size={17} className="spin" /> : <ArrowUp size={18} />}
              </Button>
            </div>
            <p>
              <Database size={11} />
              只读查询 · 有据可查 · AI 解读请结合来源核对
            </p>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
