import { Database } from 'lucide-react'
import { Container, Reveal, SectionHead } from '../lib/ui'
import { INDEXING_STATUS } from '../lib/content'
import { Seo } from '../lib/seo'

const STATE_BADGE_CLASS: Record<string, string> = {
  'Built-in': 'border-brand-200 bg-brand-50 text-brand-700',
  'In progress': 'border-gold/30 bg-gold/10 text-ink-soft',
  Planned: 'text-ink-faint',
  Roadmap: 'text-ink-faint',
}

export default function Indexing() {
  return (
    <>
      <Seo
        title="Indexing & Abstracting"
        description="Helping authors and institutions improve research discoverability through trusted indexing guidance, metadata standards, DOI integration, Crossref registration, ORCID support, and international visibility."
        path="/indexing"
      />
      <section className="bg-paper pt-[112px] pb-20 sm:pb-24">
        <Container>
          <SectionHead
            as="h1"
            eyebrow="Indexing & Abstracting"
            title="Indexing & Abstracting"
            intro="Helping authors and institutions improve research discoverability through trusted indexing guidance, metadata standards, DOI integration, Crossref registration, ORCID support, and international visibility."
          />
          <div className="mt-12 grid gap-10 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <SectionHead
                eyebrow="Where we stand today"
                title="Current status and the labelled roadmap."
                intro="We never imply indexing that does not yet exist. Each entry shows its true state."
              />
              <div className="mt-7 rounded-3xl border border-line bg-canvas p-6">
                <Database className="h-6 w-6 text-brand-500" />
                <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
                  Discoverability is built in: structured article metadata, Crossref DOIs, ORCID, and Google Scholar
                  inclusion guidelines — the foundation indexing bodies require before they evaluate a journal.
                </p>
              </div>
            </Reveal>

            <div className="lg:col-span-8">
              <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
                <div className="grid grid-cols-[1fr,auto] gap-4 border-b border-line bg-mist px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint sm:grid-cols-[1fr,2fr,auto]">
                  <div>Category</div>
                  <div className="hidden sm:block">Note</div>
                  <div>Status</div>
                </div>
                {INDEXING_STATUS.map((entry, i) => (
                  <Reveal key={entry.name} delay={i * 0.04}>
                    <div
                      className={`grid grid-cols-[1fr,auto] items-center gap-4 px-6 py-4 text-[14px] sm:grid-cols-[1fr,2fr,auto] ${
                        i ? 'border-t border-line' : ''
                      }`}
                    >
                      <div className="font-display text-[15px] font-semibold text-ink">{entry.name}</div>
                      <div className="hidden text-ink-soft sm:block">{entry.note}</div>
                      <span className={`badge justify-self-end ${STATE_BADGE_CLASS[entry.state] ?? 'text-ink-faint'}`}>
                        {entry.state}
                      </span>
                    </div>
                  </Reveal>
                ))}
              </div>
              <Reveal>
                <p className="mt-5 text-[13px] leading-relaxed text-ink-faint">
                  Statuses are updated as applications progress. We will never list a database under "indexed in" until
                  the journal is genuinely accepted there — overclaiming is the fastest way to be flagged as predatory,
                  and it would put the entire indexing roadmap at risk.
                </p>
              </Reveal>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
