/**
 * Bookstore category filters.
 *
 * There is no `category` column on `books` — categories are a frontend-only
 * classification, assigned per slug after reading each title's actual text,
 * author line and description in the catalogue (see backend `books` table).
 * A book can carry more than one category. Titles not covered here fall
 * back to 'other' rather than disappearing from "All Books".
 */
export type CategoryKey =
  | 'conference'
  | 'engineering'
  | 'cs'
  | 'research'
  | 'medical'
  | 'other'

export const CATEGORIES: { key: 'all' | CategoryKey; label: string }[] = [
  { key: 'all', label: 'All Books' },
  { key: 'conference', label: 'Conference Proceedings' },
  { key: 'engineering', label: 'Engineering' },
  { key: 'cs', label: 'Computer Science' },
  { key: 'research', label: 'Research' },
  { key: 'medical', label: 'Medical & Healthcare' },
  { key: 'other', label: 'Other Books' },
]

/** slug -> category keys, one entry per published title in the catalogue. */
const BOOK_CATEGORIES: Record<string, CategoryKey[]> = {
  '100-prompt-icebreaking-activity-for-all-groups': ['other'],
  'a-complete-guide-for-mariadb': ['cs'],
  'activity-based-learning-methods-for-management-education': ['other'],
  'artificial-intelligence-algorithm-and-its-applications': ['cs'],
  'clinical-research-engineering': ['medical', 'engineering', 'research'],
  'data-structure-and-computer-algorithm': ['cs'],
  'digital-computer-fundamentals-architecture': ['cs'],
  'digital-vlsi-design-for-optimization-techniques': ['engineering'],
  'electron-devices': ['engineering'],
  'electronic-devices-circuits': ['engineering'],
  'emerging-innovative-research-in-science-and-technology': ['research'],
  'emerging-innovative-research-in-science-and-technology-second-edition-2024': ['research'],
  'fintech-shaping-the-future-of-digital-india': ['other'],
  'foundations-of-writing-a-therapeutic-tracing-guide': ['medical'],
  'human-resource-management-concepts-through-activity-based-learning': ['other'],
  'integrated-ergonomics-for-physiotherapists-healing-through-design': ['medical', 'engineering'],
  'international-conference-on-adaptive-technologies-for-sustainable': ['conference'],
  'international-conference-on-adaptive-technologies-for-sustainable-growth-icats-2023': ['conference'],
  'international-conference-on-integrating-recent-innovations-in-science-and-technology-shaping-the-future-icirist-2024':
    ['conference'],
  'international-conference-on-intelligent-computing-technologies-and-research-i-computer-2023':
    ['conference', 'cs', 'research'],
  'international-conference-on-intelligent-computing-and-technology-icict-22': ['conference', 'cs'],
  'international-conference-on-intelligent-computing-and-technology-icict-23': ['conference', 'cs'],
  'international-conference-on-recent-trends-in-research-methodology-rtrm-2k22': ['conference', 'research'],
  'international-conference-on-recent-trends-in-computer-science-and-data-analytics-icrtcsda':
    ['conference', 'cs', 'research'],
  'international-conference-on-recent-trends-in-computing-communication-and-information-technology-icrcci-2022':
    ['conference', 'cs'],
  'international-conference-on-recent-trends-in-it-technozer-2k23': ['conference', 'cs'],
  'international-conference-on-recent-trends-in-it-icrtcsit': ['conference', 'cs'],
  'international-conference-on-research-practices-of-cutting-edge-technologies-in-computing-icrpcetc':
    ['conference', 'cs', 'research'],
  'international-innovation-conference-on-science-technology-engineering-and-management-iicstem22':
    ['conference', 'engineering'],
  'java-programming': ['cs'],
  'msmes-and-covid-19-the-opportunities-challenges-and-recovery-measures': ['other'],
  'machine-learning-and-deep-learning-techniques': ['cs'],
  'mind-your-brain-mind-your-business': ['other'],
  'national-conference-on-innovation-in-engineering-and-technology-nciet24': ['conference', 'engineering'],
  'national-conference-on-innovation-in-engineering-and-technology-nciet-2023': ['conference', 'engineering'],
  'national-conference-on-machine-intelligence-and-smart-system-icmiss-2k23': ['conference', 'cs'],
  'national-conference-on-multidisciplinary-in-current-research-practices-ncmcrp-2022': ['conference', 'research'],
  'national-conference-on-recent-innovations-in-science-engineering-and-management-rise-2022':
    ['conference', 'engineering'],
  'one-day-international-conference-on-trends-innovations-in-computer-science-and-applied-mathematics-ticsam-2022':
    ['conference', 'cs'],
  'one-day-multi-disciplinary-international-conference-on-artificial-intelligence-in-e-commerce':
    ['conference', 'cs'],
  'problem-solving-and-python-programming': ['cs'],
  'problem-solving-and-python-programming-2': ['cs'],
  'python-unlocked-concepts-for-exams-code-for-interviews': ['cs'],
  'python-for-data-science': ['cs'],
  'rehabitate-regain-paradise': ['other'],
  'seasoning-of-souls': ['other'],
  'the-accelerated-organization-building-exponential-companies-using-12-ai-principles': ['other'],
  'two-day-national-conference-on-sustainable-infrastructure-with-responsible-consumption-and-production':
    ['conference', 'engineering'],
  // Tamil-titled works (Dept. of Tamil / Management Studies editors).
  '%e0%ae%85%e0%ae%b1%e0%af%81%e0%ae%aa%e0%ae%9f%e0%af%88%e0%ae%b5%e0%af%80%e0%ae%9f%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%ae%e0%af%81%e0%ae%b0%e0%af%81%e0%ae%95%e0%ae%a9%e0%af%8d-%e0%ae%85%e0%ae%b0%e0%af%81':
    ['other'],
  '%e0%ae%9a%e0%af%86%e0%ae%af%e0%af%8d%e0%ae%af%e0%af%81%e0%ae%b3%e0%af%8d-%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81':
    ['other'],
  '%e0%ae%a4%e0%ae%ae%e0%ae%bf%e0%ae%b4%e0%ae%bf%e0%ae%b2%e0%af%8d-%e0%ae%aa%e0%ae%be%e0%ae%9f%e0%ae%a4%e0%ae%bf%e0%ae%b0%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%af%81':
    ['other'],
  '%e0%ae%aa%e0%af%8b%e0%ae%9f%e0%af%8d%e0%ae%9f%e0%ae%bf%e0%ae%a4%e0%af%8d%e0%ae%a4%e0%af%87%e0%ae%b0%e0%af%8d%e0%ae%b5%e0%af%81-%e0%ae%a8%e0%af%8b%e0%ae%95%e0%af%8d%e0%ae%95%e0%ae%bf%e0%ae%b2%e0%af%8d':
    ['other'],
  '%e0%ae%ae%e0%ae%a9%e0%ae%bf%e0%ae%a4-%e0%ae%b5%e0%ae%b3%e0%ae%ae%e0%af%8d-%e0%ae%8e%e0%ae%a9%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%ae%e0%ae%b9%e0%ae%be%e0%ae%9a%e0%ae%95%e0%af%8d%e0%ae%a4%e0%ae%bf':
    ['other'],
  // "மருத்துவ சேவையும் தரமும்" — "Medical Service and Quality".
  '%e0%ae%ae%e0%ae%b0%e0%af%81%e0%ae%a4%e0%af%8d%e0%ae%a4%e0%af%81%e0%ae%b5-%e0%ae%9a%e0%af%87%e0%ae%b5%e0%af%88%e0%ae%af%e0%af%81%e0%ae%ae%e0%af%8d-%e0%ae%a4%e0%ae%b0%e0%ae%ae%e0%af%81%e0%ae%ae%e0%af%8d':
    ['medical'],

  // Added later than the entries above — every one of these previously fell
  // through to the 'other' default simply because it was never classified,
  // not because 'other' was actually correct for it.
  '3rd-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology-2024-icost-2024-organized-by-annapoorana-engineering-college-autonomous-salem-636308-tamil-nadu-india':
    ['conference', 'engineering'],
  '4th-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology':
    ['conference', 'engineering'],
  '5th-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology':
    ['conference', 'engineering'],
  '6th-international-conference-on-advances-in-steel-power-and-construction-technology-icaspct-2025-organized-by-op-jindal-university':
    ['conference', 'engineering'],
  'artificial-organs-and-biomedical-devices': ['medical', 'engineering'],
  // "Beyond Labels" — special-education/therapeutic-support guides (life
  // skills, communication, fitness, safety) for special educators; closest
  // fit is 'medical' (healthcare/therapy-adjacent), same bucket as the
  // existing therapeutic tracing guide above.
  'beyond-labels-an-academic-guide-for-special-educators-activities-of-daily-living-adl-living-independently-foundations-of-self-care-routine-and-daily-responsibility':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-communication-skills-paths-to-connect-building-expression-understanding-and-meaningful-interaction':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-computer-skills-technical-literacy-technology-as-a-tool-for-independence-and-opportunity':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-financial-literacy-money-matters-earning-saving-and-making-responsible-choices':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-functional-academics-learning-for-life-applying-academic-skills-in-real-world-contexts':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-mathematics-skills-numbers-in-life-developing-functional-and-logical-thinking-for-everyday-living':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-personality-development-shaping-identity-confidence-socio-emotional-competencies-and-self-presentation':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-physical-fitness-move-play-thrive-a-fitness-guide':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-safety-staying-safe-staying-aware-personal-social-and-environmental-safety-skills':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-self-advocacy-speaking-for-oneself-rights-choices-and-empowered-decision-making':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-sex-education-understanding-self-and-relationships-body-awareness-boundaries-and-emotional-safety':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-soft-skills-skills-for-success-social-emotional-and-workplace-readiness':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-vocations-pathways-to-purpose-skill-development-work-readiness-and-meaningful-careers':
    ['medical'],
  'beyond-labels-an-academic-guide-for-special-educators-yoga-for-good-health-balance-from-within-mind-body-harmony-for-emotional-and-physical-regulation':
    ['medical'],
  // Memoirs/inspirational and business/startup titles — none are
  // engineering, CS, medical, research or conference proceedings.
  'born-twice': ['other'],
  'built-not-born-from-potential-to-performance-the-re-search-framework-for-industry-ready-talent':
    ['other'],
  'computer-organization-and-architecture': ['cs'],
  'copy-customize-innovate-how-to-enter-a-market-before-anyone-else-and-stay': ['other'],
  'data-driven-e-commerce-management': ['other'],
  'data-structures-and-algorithms': ['cs'],
  'execution-excellence-with-okrs': ['other'],
  'first-national-conference-on-emerging-trends-in-engineering-and-technology-etet-2024-organized-by-department-of-mechanical-engineering-national-institute-of-technology-nitpy-puducherry':
    ['conference', 'engineering'],
  'foundations-of-data-science-using-python': ['cs'],
  'fundable-founder': ['other'],
  'fundamental-of-machine-learning-its-applications': ['cs'],
  'fundamentals-of-computer-science-and-programming-concepts': ['cs'],
  'fundraising-playbook': ['other'],
  'intelligent-business-analytics-for-decision-making-in-digital-enterprises': ['cs'],
  'international-conference-on-advances-in-sensors-controls-and-safety-networks-ascsn-2023-book-of-abstract-organized-by-national-institute-of-technology-puducherry-karaikal-india':
    ['conference', 'engineering'],
  'international-conference-on-engineering-science-and-technology-icest-2k25': ['conference', 'engineering'],
  // Commerce/humanities-department conferences — proceedings, but not
  // engineering/CS/medical/research subject matter, so 'conference' alone.
  'international-conference-on-humanities-social-science-business-management-ichsbm-2k23-organized-by-department-of-commerce-ca-department-of-commerce-pa-avs-college-of-arts-science-autonomous-ramalingapuram-attur-main-road-salem-636-106':
    ['conference'],
  'international-conference-on-next-gen-ai-transforming-scientific-and-mathematical-research-organised-by-srm-institute-of-science-and-technology-deemed-to-be-university-tiruchirappalli':
    ['conference', 'cs', 'research'],
  'international-times-of-world-record': ['other'],
  'joyspan': ['other'],
  'milk-mountain-moonshot-how-to-build-the-impossible-without-going-broke': ['other'],
  'national-conference-on-innovation-in-engineering-and-technology-nciet-2025': ['conference', 'engineering'],
  'national-conference-on-recent-innovations-in-engineering-and-science-ncories-2k24':
    ['conference', 'engineering'],
  'national-conference-on-smart-technologies-artificial-intelligence-robotics-cybernetics-and-emerging-technologies-ncsarcet-2026-organised-by-dhanalakshmi-srinivasan-college-of-engineering-autonomous-coimbatore':
    ['conference', 'cs', 'engineering'],
  'one-day-international-conference-on-commerce-confluence-2026-smart-commerce-ai-driven-innovation-for-business-growth-bridging-technology-and-business-organised-by-department-of-commerce-sona-college-of-arts-and-science-salem':
    ['conference'],
  'one-day-national-seminar-on-sustainable-development-goals-for-inclusive-growth-infrastructure-industry-innovation-and-entrepreneurship-organised-by-department-of-commerce-sona-college-of-arts-and-science-salem':
    ['conference'],
  'programming-in-c': ['cs'],
  'quantum-computing-principles-algorithms-and-hands-on-implementation': ['cs'],
  'reach-read-run-how-to-set-goals-bigger-than-your-headcount': ['other'],
  'rebooting-of-commerce-and-management': ['other'],
  'red-the-elite-gymnastics-protocol': ['other'],
  'second-international-conference-on-commerce-confluence-2025-innovation-and-digitalization-in-commerce-and-management-organised-by-sona-college-of-arts-and-science-salem-5':
    ['conference'],
  'second-international-conference-on-recent-trends-in-computer-science-and-data-analytics-2024-icrtcsda-24-organized-by-school-of-computing-science-department-of-computer-science-with-data-analytics-kpr-college-of-arts-science-and-research-coimbatore-on-february-02-2024':
    ['conference', 'cs', 'research'],
  'startup-to-market-leader-the-cci-blueprint': ['other'],
  'the-ai-flywheel': ['other'],
  'the-constitution-engine-how-a-company-wrote-its-limits-first-and-grew-faster-because-of-them': ['other'],
  'the-future-of-networking-ipv6-and-multimedia-innovations': ['cs'],
  'unreasonable-progress': ['other'],
  'wings-from-wounds': ['other'],
}

/** Categories for a book; titles not yet classified read as 'other' rather than vanishing. */
export function getBookCategories(slug: string): CategoryKey[] {
  return BOOK_CATEGORIES[slug] ?? ['other']
}

export function matchesCategory(slug: string, filter: 'all' | CategoryKey): boolean {
  return filter === 'all' || getBookCategories(slug).includes(filter)
}
