import { LegalPage, type LegalSection } from '../components/LegalPage'

const SECTIONS: LegalSection[] = [
  {
    number: 1,
    heading: 'Introduction',
    paragraphs: [
      'Trueline Publisher respects your privacy and is committed to handling personal information responsibly. This Privacy Policy explains what information we may collect when you visit our website, create an account, place an order, contact us, or use our services, and how that information may be used, shared, and protected.',
    ],
  },
  {
    number: 2,
    heading: 'Information We Collect',
    paragraphs: ['Depending on how you use our website, we may collect the following categories of information:'],
    bullets: [
      'Contact and account information, such as your name, email address, phone number, login details, and account preferences.',
      'Order and delivery information, such as books purchased, order history, billing details, delivery address, and contact details needed for fulfilment.',
      'Payment-related information, such as transaction references, payment status, and limited payment metadata provided by the payment service provider. Full card or banking credentials are generally handled by the payment provider.',
      'Communication information, such as enquiries, support requests, feedback, and correspondence with us.',
      'Technical and usage information, such as IP address, browser type, device information, pages visited, and basic website activity, where collected through server logs, cookies, or similar technologies.',
    ],
  },
  {
    number: 3,
    heading: 'How We Use Your Information',
    paragraphs: ['We may use personal information for purposes including:'],
    bullets: [
      'Creating and managing customer accounts.',
      'Processing orders, payments, shipping, delivery, returns, and refunds.',
      'Responding to enquiries and providing customer support.',
      'Maintaining website security, preventing fraud, and troubleshooting technical issues.',
      'Improving our products, website, and customer experience.',
      'Sending service-related updates and, where permitted and with any required consent, promotional communications.',
      'Complying with legal obligations and resolving disputes.',
    ],
  },
  {
    number: 4,
    heading: 'Payment Security',
    paragraphs: [
      'Payments made through the website may be processed by third-party payment service providers. Your payment information is handled in accordance with the provider’s security practices and privacy policy. We may receive transaction status and reference information to confirm and manage your order. We do not intend to store complete card or banking credentials on our systems.',
    ],
  },
  {
    number: 5,
    heading: 'Sharing of Information',
    paragraphs: [
      'We do not sell your personal information. We may share relevant information with service providers who help us operate the website and fulfil orders, such as hosting providers, payment processors, courier and delivery partners, email or communication providers, and technical support providers. We may also disclose information where required by law, to protect rights and safety, to prevent fraud, or in connection with a business reorganization, subject to applicable law.',
    ],
  },
  {
    number: 6,
    heading: 'Cookies and Similar Technologies',
    paragraphs: [
      'Our website may use cookies or similar technologies to support essential website functions, remember preferences, maintain sessions, understand website usage, and improve performance. You can manage cookies through your browser settings. Disabling certain cookies may affect some website features.',
    ],
  },
  {
    number: 7,
    heading: 'Data Security',
    paragraphs: [
      'We use reasonable technical and organizational measures designed to protect personal information against unauthorized access, loss, misuse, alteration, or disclosure. However, no website, internet transmission, or storage system can be guaranteed to be completely secure.',
    ],
  },
  {
    number: 8,
    heading: 'Data Retention',
    paragraphs: [
      'We retain personal information for as long as reasonably necessary for the purposes described in this Policy, including order fulfilment, customer support, accounting, legal compliance, dispute resolution, and security. Retention periods may vary depending on the type of information and applicable legal requirements.',
    ],
  },
  {
    number: 9,
    heading: 'Your Choices and Requests',
    paragraphs: [
      'Subject to applicable law, you may contact us to request access to, correction of, or deletion of personal information, or to raise a privacy concern. We may need to verify your identity before acting on a request, and certain information may need to be retained where required by law or for legitimate business purposes.',
    ],
  },
  {
    number: 10,
    heading: 'Children’s Privacy',
    paragraphs: [
      'Our website is not intended to knowingly collect personal information directly from children without appropriate consent where required by law. If you believe a child has provided personal information to us inappropriately, please contact us so that we can review the matter.',
    ],
  },
  {
    number: 11,
    heading: 'Third-Party Websites',
    paragraphs: [
      'Our website may link to third-party websites or services. This Privacy Policy does not apply to those third parties. Please review their privacy policies before providing them with personal information.',
    ],
  },
  {
    number: 12,
    heading: 'Changes to This Privacy Policy',
    paragraphs: [
      'We may update this Privacy Policy from time to time. Any revised version will be posted on this page with an updated date. We encourage you to review this Policy periodically.',
    ],
  },
  {
    number: 13,
    heading: 'Contact and Privacy Requests',
    paragraphs: [
      'For questions, access or correction requests, or concerns about this Privacy Policy, please contact Trueline Publisher using the contact details published on our website.',
    ],
  },
]

export default function PrivacyPolicy() {
  return (
    <LegalPage
      title="Privacy Policy"
      description="How Trueline Publisher collects, uses, shares, and protects your personal information across our website, account, and order services."
      path="/privacy"
      lastUpdated="9 December 2026"
      sections={SECTIONS}
    />
  )
}
