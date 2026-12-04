import { Container, Reveal, SectionHead } from '../lib/ui'
import { Seo } from '../lib/seo'

const POINTS: { title: string; body: string }[] = [
  {
    title: 'Information Collected',
    body:
      'We collect your name, email address, phone number, billing and delivery address, and account details when you register or place an order.',
  },
  {
    title: 'Purpose of Collection',
    body:
      'Information is used for account authentication, order processing, payment verification, delivery and customer support.',
  },
  {
    title: 'Payment Security',
    body:
      'Online payments, where available, are handled through authorised third-party payment gateways. We do not store your full card or banking credentials.',
  },
  {
    title: 'Data Sharing',
    body:
      'We do not sell or rent your personal information. Necessary details may be shared with trusted payment, delivery and service providers to fulfil your requests.',
  },
  {
    title: 'Data Protection & Retention',
    body:
      'We take reasonable steps to protect your information and retain it only as required for business, legal and record-keeping purposes.',
  },
  {
    title: 'Contact & Privacy Requests',
    body:
      'For questions, corrections or requests concerning your personal information, please contact Trueline Publisher through our Contact Us page.',
  },
]

export default function PrivacyPolicy() {
  return (
    <section className="bg-canvas pb-20 pt-[112px] sm:pb-24">
      <Seo
        title="Privacy Policy"
        description="How Trueline Publisher collects, uses and protects your personal information."
        path="/privacy"
      />
      <Container>
        <SectionHead
          as="h1"
          eyebrow="Legal"
          title="Privacy Policy"
          intro="How Trueline Publisher collects, uses and protects your personal information."
        />

        <ol className="mt-10 max-w-3xl space-y-6">
          {POINTS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.03} as="li">
              <div className="card p-5 sm:p-6">
                <h2 className="font-display text-[15.5px] font-semibold text-ink">
                  {i + 1}. {p.title}
                </h2>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-soft">{p.body}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </Container>
    </section>
  )
}
