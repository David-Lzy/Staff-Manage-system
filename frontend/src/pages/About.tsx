import {
  ArrowUpRight,
  Braces,
  Code2,
  Database,
  GitFork as Github,
  GitBranch,
  Globe2,
  Heart,
  Layers3,
  Sparkles,
  Terminal,
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { PageTitle } from '../components/common'
export default function About() {
  return (
    <>
      <PageTitle
        eyebrow="OLD CODE. NEW POSSIBILITIES."
        title="一些代码，值得长大一次"
        description="一个大学时代的 C++ 练习，在 AI 时代重新出发。"
      />
      <section className="story-hero">
        <div>
          <span className="story-year">2015 → NOW</span>
          <h2>
            第一次写下的热爱，
            <br />
            也可以有新的模样。
          </h2>
          <p>
            那时，用结构体保存员工，用命令行完成交互。
            <br />
            今天，保留 C++ 的底色，让这份练习拥有网页、数据库、
            <br className="desktop-only" />
            可以追溯的 AI 回答，以及一间大家共同维护的数字办公室。
          </p>
          <Button asChild variant="outline">
            <a
              href="https://github.com/David-Lzy/Staff-Manage-system"
              target="_blank"
              rel="noreferrer"
            >
              <Github size={17} />在 GitHub 上看看
              <ArrowUpRight size={15} />
            </a>
          </Button>
        </div>
        <div className="code-window">
          <div>
            <i />
            <i />
            <i />
            <span>职工管理系统.cpp</span>
          </div>
          <pre>
            <span className="code-muted">// 一切，从这里开始。</span>
            {'\n\n'}
            <span className="code-teal">struct</span>
            {
              ' workers_and_staff_members\n{\n    unsigned long number;\n    char name[20];\n    // ...\n};\n\n'
            }
            <span className="code-teal">welcome_to_use</span>
            {'();'}
          </pre>
          <span className="code-signature">David-Lzy · the original chapter</span>
        </div>
      </section>
      <div className="story-section-heading">
        <span>THE EVOLUTION</span>
        <h2>改变的是体验，不变的是好奇心。</h2>
      </div>
      <div className="evolution-grid">
        {[
          {
            icon: Terminal,
            step: '01',
            title: '第一份练习',
            text: '命令行、结构体、文件读写。原版源码原样归档，保留那个开始探索的自己。',
            label: 'C++ · 2015',
          },
          {
            icon: Layers3,
            step: '02',
            title: '一个完整的产品',
            text: '独立业务层、PostgreSQL、现代网页、并发校验和自动化测试，让作品有可靠的骨架。',
            label: 'ENGINEERING · TODAY',
          },
          {
            icon: Sparkles,
            step: '03',
            title: '新的交互可能',
            text: '用自然语言理解数据。每份 AI 解读都附上查询条件、时间和来源快照。',
            label: 'AI · WITH EVIDENCE',
          },
        ].map(({ icon: Icon, step, title, text, label }) => (
          <article key={step}>
            <div>
              <Icon size={24} />
              <span>{step}</span>
            </div>
            <h3>{title}</h3>
            <p>{text}</p>
            <small>{label}</small>
          </article>
        ))}
      </div>
      <section className="panel architecture-panel">
        <div className="panel-heading">
          <div>
            <h2>简单、清晰、可追溯</h2>
            <p>界面、业务与数据各司其职，让每一个改变都可以验证。</p>
          </div>
          <GitBranch size={22} />
        </div>
        <div className="architecture-flow">
          {[
            { icon: Globe2, title: '交互体验', stack: 'React · TypeScript' },
            { icon: Braces, title: '业务核心', stack: 'C++20 · Drogon' },
            { icon: Database, title: '共享数据', stack: 'PostgreSQL' },
            { icon: Sparkles, title: '数据解读', stack: '受限工具 · 模型 API' },
          ].map(({ icon: Icon, title, stack }) => (
            <div key={title}>
              <Icon size={24} />
              <strong>{title}</strong>
              <small>{stack}</small>
            </div>
          ))}
        </div>
      </section>
      <div className="story-footer">
        <Heart size={18} />
        <p>这是一个持续生长的作品。感谢你留下的每一次好奇、体验与修改。</p>
        <a
          href="https://github.com/David-Lzy/Staff-Manage-system/tree/2face2f8ef856d8999b1c386f477fb70f7e4f9f6"
          target="_blank"
          rel="noreferrer"
        >
          <Code2 size={15} />
          回到最初的代码
          <ArrowUpRight size={14} />
        </a>
      </div>
    </>
  )
}
