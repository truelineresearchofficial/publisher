import { Container, Reveal, SectionHead } from '../lib/ui'
import { Seo } from '../lib/seo'

const POINTS: { title: string; body: string }[] = [
  {
    title: 'Orders & Registration',
    body:
      'Customers may need to register with accurate details to verify their identity and authenticate orders.',
  },
  {
    title: 'Pricing & Payment',
    body:
      'Prices are displayed on the website. Available payment methods, including supported online payment gateways, will be shown during checkout.',
  },
  {
    title: 'Delivery & Deadlines',
    body:
      "Estimated delivery dates and charges will be communicated during order confirmation. Delivery timelines may vary due to location, courier delays or unforeseen circumstances.",
  },
  {
    title: 'International Delivery',
    body:
      'Orders outside India may be subject to additional shipping charges, customs duties, taxes and longer delivery times.',
  },
  {
    title: 'Cancellation, Returns & Refunds',
    body:
      "Cancellation, return and refund requests are subject to our applicable policy and the order's status. Eligible refunds will be processed through the original payment method or another agreed method.",
  },
  {
    title: 'Damaged or Incorrect Products',
    body:
      'Please contact us with order details and photographs of any damaged, defective or incorrect item as soon as possible so our team can review and assist.',
  },
]

export default function TermsAndConditions() {
  return (
    <>
      <Seo
        title="Terms & Conditions"
        description="The terms below apply to every order placed through the Trueline Publisher bookstore."
        path="/terms"
      />
      <section className="bg-canvas pb-20 pt-[112px] sm:pb-24">
      <Container>
        <SectionHead
          as="h1"
          eyebrow="Legal"
          title="Terms & Conditions"
          intro="The terms below apply to every order placed through the Trueline Publisher bookstore."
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
    </>
  )
}
