import { LegalPage, type LegalSection } from '../components/LegalPage'

const SECTIONS: LegalSection[] = [
  {
    number: 1,
    heading: 'About Trueline Publisher',
    paragraphs: [
      'These Terms & Conditions govern your access to and use of the Trueline Publisher website, online bookstore, products, and related services. In these Terms, “Trueline Publisher”, “we”, “our”, or “us” refers to the operator of the website. “You” or “customer” refers to any person who visits the website, creates an account, places an order, or uses our services.',
      'By accessing our website or placing an order, you agree to these Terms & Conditions. If you do not agree, please do not use the website.',
    ],
  },
  {
    number: 2,
    heading: 'Eligibility and User Account',
    paragraphs: [
      'You must provide accurate, complete, and current information when creating an account or placing an order. You are responsible for maintaining the confidentiality of your login credentials and for activities carried out through your account. Please notify us promptly if you suspect unauthorized access or use of your account.',
    ],
  },
  {
    number: 3,
    heading: 'Products and Publishing Information',
    paragraphs: [
      'We make reasonable efforts to display book descriptions, authors, editions, images, prices, and availability accurately. Actual book covers, colours, formats, or print details may vary slightly from website images. Product availability is subject to change without notice.',
      'Where publishing-related services or information are offered, the specific scope, deliverables, fees, timelines, and responsibilities will be communicated separately and may be governed by additional written terms.',
    ],
  },
  {
    number: 4,
    heading: 'Pricing and Payment',
    paragraphs: [
      'All prices are displayed in the currency stated on the website and may be changed at any time before an order is placed. Applicable taxes, shipping charges, and other fees will be shown during checkout where relevant. An order is subject to successful payment authorization and our acceptance of the order.',
      'Payments are processed through the payment methods or payment service providers made available at checkout. We do not intend to store complete card or banking credentials on our systems. Payment processing may be subject to the terms and privacy policies of the relevant payment provider.',
    ],
  },
  {
    number: 5,
    heading: 'Orders and Delivery',
    paragraphs: [
      'After placing an order, you may receive an order confirmation by email, message, or through your account. An order confirmation acknowledges receipt of your order and does not necessarily mean that the order has been finally accepted or dispatched.',
      'Delivery estimates are indicative and may be affected by stock availability, address accuracy, courier operations, weather, public holidays, or other circumstances beyond our reasonable control. You are responsible for providing a complete and accurate delivery address and contact details.',
    ],
  },
  {
    number: 6,
    heading: 'Cancellation, Returns and Refunds',
    paragraphs: [
      'Cancellation requests must be submitted through the contact details provided on our website. Whether an order can be cancelled depends on its processing, printing, packing, or dispatch status. Products that have already been dispatched may not be eligible for cancellation.',
      'Return and refund requests will be reviewed in accordance with the applicable return and refund policy displayed on the website and any rights available under applicable law. Approved refunds will generally be made through the original payment method or another method communicated by us. Processing times may depend on the payment provider or bank.',
    ],
  },
  {
    number: 7,
    heading: 'Damaged, Defective or Incorrect Products',
    paragraphs: [
      'If you receive a damaged, defective, or incorrect product, please contact us within the time specified in the applicable return policy, providing your order details and clear photographs where possible. We will review the request and, where appropriate, arrange a replacement, return, or refund in accordance with applicable policy and law.',
    ],
  },
  {
    number: 8,
    heading: 'Intellectual Property',
    paragraphs: [
      'Unless otherwise stated, the website and its content, including text, graphics, logos, design, images, and software, are owned by or licensed to Trueline Publisher and are protected by applicable intellectual property laws. You may not copy, reproduce, distribute, modify, publish, or commercially exploit website content without prior written permission, except as permitted by law.',
    ],
  },
  {
    number: 9,
    heading: 'Acceptable Use',
    paragraphs: [
      'You must not misuse the website, interfere with its operation or security, attempt unauthorized access, submit false information, infringe another person’s rights, or use the website for any unlawful purpose.',
    ],
  },
  {
    number: 10,
    heading: 'Third-Party Services and Links',
    paragraphs: [
      'The website may contain links to or integrations with third-party websites, courier services, or payment providers. We are not responsible for the content, availability, terms, or privacy practices of third parties. Your use of those services may be governed by their own terms.',
    ],
  },
  {
    number: 11,
    heading: 'Limitation of Liability',
    paragraphs: [
      'To the extent permitted by applicable law, Trueline Publisher will not be liable for indirect, incidental, special, or consequential losses arising from your use of the website or products. Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited, including any rights or remedies available to consumers under applicable law.',
    ],
  },
  {
    number: 12,
    heading: 'Suspension or Termination',
    paragraphs: [
      'We may suspend or restrict access to the website or an account where we reasonably believe there has been a breach of these Terms, unlawful activity, fraud, or a security risk. This does not affect rights or obligations that accrued before suspension or termination.',
    ],
  },
  {
    number: 13,
    heading: 'Changes to These Terms',
    paragraphs: [
      'We may update these Terms from time to time. The revised version will be posted on this page with an updated date. Your continued use of the website after the revised Terms are posted indicates acceptance of the updated Terms, to the extent permitted by law.',
    ],
  },
  {
    number: 14,
    heading: 'Governing Law and Jurisdiction',
    paragraphs: [
      'These Terms are governed by the laws of India. Subject to applicable consumer protection laws and mandatory legal rights, courts having jurisdiction in the place of the website operator’s registered office will have jurisdiction over disputes arising from these Terms.',
    ],
  },
  {
    number: 15,
    heading: 'Contact Us',
    paragraphs: [
      'For questions, order support, or complaints relating to these Terms, please contact Trueline Publisher using the contact details published on our website.',
    ],
  },
]

export default function TermsAndConditions() {
  return (
    <LegalPage
      title="Terms & Conditions"
      description="Terms & Conditions governing your use of the Trueline Publisher website, online bookstore, products, and related services."
      path="/terms"
      lastUpdated="9 December 2026"
      sections={SECTIONS}
    />
  )
}
