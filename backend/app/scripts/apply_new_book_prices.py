"""Apply the approved prices from the "Pricing Proposal — 58 New Books"
reconciliation to the 58 books imported by `import_isbn_reports.py`.

Only ever touches `price` (and clears `regular_price` to NULL — no
compare-at/discount price, per the approved proposal). Everything else on
each record — title, author, isbn, cover, description, stock, visibility,
is_published — is left untouched.

Goes through `services.books_admin.update_book`, the same path the admin
API uses, so validation and audit logging happen exactly once, the normal
way, with no bypass.

Safety: before writing anything, every one of the 58 target rows is
re-verified against the live database — must exist, must be in the
admin-create source_id namespace (>=100000, i.e. one of the imported 58,
never one of the original 54 or the six pre-existing titles), and the
proposed price must be a positive number. Any row that fails a check is
skipped and reported; it does not abort the rest of the batch.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.apply_new_book_prices
    python -m app.scripts.apply_new_book_prices --dry-run
"""
from __future__ import annotations

import argparse
import asyncio
from decimal import Decimal

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Admin, Book
from app.schemas.admin_books import AdminBookUpdateRequest
from app.services.books_admin import update_book

# slug -> approved price (INR, whole rupees), exactly as shown in the
# "Pricing Proposal — 58 New Books" artifact.
APPROVED_PRICES: dict[str, int] = {
    'beyond-labels-an-academic-guide-for-special-educators-vocations-pathways-to-purpose-skill-development-work-readiness-and-meaningful-careers': 229,
    'beyond-labels-an-academic-guide-for-special-educators-yoga-for-good-health-balance-from-within-mind-body-harmony-for-emotional-and-physical-regulation': 229,
    'beyond-labels-an-academic-guide-for-special-educators-physical-fitness-move-play-thrive-a-fitness-guide': 229,
    'beyond-labels-an-academic-guide-for-special-educators-soft-skills-skills-for-success-social-emotional-and-workplace-readiness': 229,
    'beyond-labels-an-academic-guide-for-special-educators-financial-literacy-money-matters-earning-saving-and-making-responsible-choices': 229,
    'beyond-labels-an-academic-guide-for-special-educators-safety-staying-safe-staying-aware-personal-social-and-environmental-safety-skills': 229,
    'beyond-labels-an-academic-guide-for-special-educators-self-advocacy-speaking-for-oneself-rights-choices-and-empowered-decision-making': 229,
    'beyond-labels-an-academic-guide-for-special-educators-sex-education-understanding-self-and-relationships-body-awareness-boundaries-and-emotional-safety': 229,
    'beyond-labels-an-academic-guide-for-special-educators-personality-development-shaping-identity-confidence-socio-emotional-competencies-and-self-presentation': 229,
    'beyond-labels-an-academic-guide-for-special-educators-activities-of-daily-living-adl-living-independently-foundations-of-self-care-routine-and-daily-responsibility': 229,
    'beyond-labels-an-academic-guide-for-special-educators-computer-skills-technical-literacy-technology-as-a-tool-for-independence-and-opportunity': 229,
    'beyond-labels-an-academic-guide-for-special-educators-functional-academics-learning-for-life-applying-academic-skills-in-real-world-contexts': 229,
    'beyond-labels-an-academic-guide-for-special-educators-mathematics-skills-numbers-in-life-developing-functional-and-logical-thinking-for-everyday-living': 229,
    'beyond-labels-an-academic-guide-for-special-educators-communication-skills-paths-to-connect-building-expression-understanding-and-meaningful-interaction': 229,
    '5th-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology': 349,
    'one-day-international-conference-on-commerce-confluence-2026-smart-commerce-ai-driven-innovation-for-business-growth-bridging-technology-and-business-organised-by-department-of-commerce-sona-college-of-arts-and-science-salem': 299,
    'one-day-national-seminar-on-sustainable-development-goals-for-inclusive-growth-infrastructure-industry-innovation-and-entrepreneurship-organised-by-department-of-commerce-sona-college-of-arts-and-science-salem': 299,
    '6th-international-conference-on-advances-in-steel-power-and-construction-technology-icaspct-2025-organized-by-op-jindal-university': 349,
    'national-conference-on-recent-innovations-in-engineering-and-science-ncories-2k24': 349,
    'international-conference-on-engineering-science-and-technology-icest-2k25': 349,
    'national-conference-on-smart-technologies-artificial-intelligence-robotics-cybernetics-and-emerging-technologies-ncsarcet-2026-organised-by-dhanalakshmi-srinivasan-college-of-engineering-autonomous-coimbatore': 349,
    'national-conference-on-innovation-in-engineering-and-technology-nciet-2025': 349,
    '4th-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology': 349,
    'international-conference-on-next-gen-ai-transforming-scientific-and-mathematical-research-organised-by-srm-institute-of-science-and-technology-deemed-to-be-university-tiruchirappalli': 349,
    'second-international-conference-on-commerce-confluence-2025-innovation-and-digitalization-in-commerce-and-management-organised-by-sona-college-of-arts-and-science-salem-5': 349,
    '3rd-international-conference-on-building-a-sustainable-future-with-recent-trends-in-science-and-technology-2024-icost-2024-organized-by-annapoorana-engineering-college-autonomous-salem-636308-tamil-nadu-india': 349,
    'first-national-conference-on-emerging-trends-in-engineering-and-technology-etet-2024-organized-by-department-of-mechanical-engineering-national-institute-of-technology-nitpy-puducherry': 349,
    'second-international-conference-on-recent-trends-in-computer-science-and-data-analytics-2024-icrtcsda-24-organized-by-school-of-computing-science-department-of-computer-science-with-data-analytics-kpr-college-of-arts-science-and-research-coimbatore-on-february-02-2024': 349,
    'international-conference-on-humanities-social-science-business-management-ichsbm-2k23-organized-by-department-of-commerce-ca-department-of-commerce-pa-avs-college-of-arts-science-autonomous-ramalingapuram-attur-main-road-salem-636-106': 349,
    'international-conference-on-advances-in-sensors-controls-and-safety-networks-ascsn-2023-book-of-abstract-organized-by-national-institute-of-technology-puducherry-karaikal-india': 299,
    'built-not-born-from-potential-to-performance-the-re-search-framework-for-industry-ready-talent': 349,
    'copy-customize-innovate-how-to-enter-a-market-before-anyone-else-and-stay': 349,
    'the-constitution-engine-how-a-company-wrote-its-limits-first-and-grew-faster-because-of-them': 349,
    'reach-read-run-how-to-set-goals-bigger-than-your-headcount': 299,
    'milk-mountain-moonshot-how-to-build-the-impossible-without-going-broke': 349,
    'joyspan': 299,
    'fundable-founder': 349,
    'the-ai-flywheel': 349,
    'red-the-elite-gymnastics-protocol': 299,
    'international-times-of-world-record': 299,
    'execution-excellence-with-okrs': 349,
    'unreasonable-progress': 299,
    'born-twice': 299,
    'wings-from-wounds': 299,
    'rebooting-of-commerce-and-management': 349,
    'fundraising-playbook': 299,
    'startup-to-market-leader-the-cci-blueprint': 349,
    'foundations-of-data-science-using-python': 449,
    'intelligent-business-analytics-for-decision-making-in-digital-enterprises': 449,
    'programming-in-c': 399,
    'computer-organization-and-architecture': 449,
    'fundamentals-of-computer-science-and-programming-concepts': 399,
    'data-driven-e-commerce-management': 399,
    'the-future-of-networking-ipv6-and-multimedia-innovations': 449,
    'fundamental-of-machine-learning-its-applications': 449,
    'data-structures-and-algorithms': 399,
    'artificial-organs-and-biomedical-devices': 599,
    'quantum-computing-principles-algorithms-and-hands-on-implementation': 649,
}

assert len(APPROVED_PRICES) == 58, f"expected 58 approved prices, found {len(APPROVED_PRICES)}"
assert all(p > 0 for p in APPROVED_PRICES.values()), "every approved price must be a positive number"

NEW_BOOK_SOURCE_ID_FLOOR = 100_000


async def run(dry_run: bool) -> None:
    async with SessionLocal() as db:
        admin = (await db.execute(select(Admin).limit(1))).scalars().first()
        if admin is None:
            raise SystemExit(
                "No admin account found — create one first with "
                "`python -m app.scripts.create_admin` (needed for audit logging)."
            )

        updated: list[dict] = []
        skipped: list[dict] = []

        for slug, price in APPROVED_PRICES.items():
            book = (await db.execute(select(Book).where(Book.slug == slug))).scalar_one_or_none()

            if book is None:
                skipped.append({"slug": slug, "reason": "no book with this slug in the database"})
                continue
            if book.source_id < NEW_BOOK_SOURCE_ID_FLOOR:
                # Guards against ever touching one of the original 54 or the
                # six pre-existing titles, even if a slug were to collide.
                skipped.append({"slug": slug, "reason": f"source_id {book.source_id} is not one of the 58 imported books"})
                continue

            new_price = Decimal(price)
            if new_price <= 0:
                skipped.append({"slug": slug, "reason": f"proposed price {price} is not positive"})
                continue

            before = {"title": book.title, "price": book.price, "regular_price": book.regular_price}

            if dry_run:
                updated.append({"slug": slug, "title": book.title, "before": before, "after_price": new_price})
                continue

            payload = AdminBookUpdateRequest(price=new_price, regular_price=None)
            updated_book = await update_book(db, book.id, payload, admin.id)
            updated.append({
                "slug": slug,
                "title": updated_book.title,
                "before": before,
                "after_price": updated_book.price,
                "after_regular_price": updated_book.regular_price,
            })
            print(f"  [{slug}] price {before['price']} -> {updated_book.price} (regular_price -> {updated_book.regular_price})")

        print()
        print("=" * 72)
        print(f"{'DRY RUN — ' if dry_run else ''}Price update summary")
        print("=" * 72)
        print(f"Approved rows considered : {len(APPROVED_PRICES)}")
        print(f"Updated                   : {len(updated)}")
        print(f"Skipped                   : {len(skipped)}")

        if skipped:
            print("\nSkipped rows (not written):")
            for s in skipped:
                print(f"  - [{s['slug']}] -> {s['reason']}")

        if dry_run:
            print("\nDry run only — no rows were written. Re-run without --dry-run to commit.")
            return

        # ---- post-write verification ----
        mismatches: list[dict] = []
        for slug, price in APPROVED_PRICES.items():
            book = (await db.execute(select(Book).where(Book.slug == slug))).scalar_one_or_none()
            if book is None:
                mismatches.append({"slug": slug, "issue": "book no longer found"})
                continue
            if book.price != Decimal(price):
                mismatches.append({"slug": slug, "issue": f"price is {book.price}, expected {price}"})
            if book.regular_price is not None:
                mismatches.append({"slug": slug, "issue": f"regular_price is {book.regular_price}, expected NULL"})

        print()
        print("Post-write verification (re-read from the database):")
        if mismatches:
            print(f"  {len(mismatches)} MISMATCH(ES):")
            for m in mismatches:
                print(f"    - [{m['slug']}] {m['issue']}")
        else:
            print("  All 58 prices match the approved proposal exactly; regular_price is NULL on all 58.")


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run", action="store_true", help="Validate and report without writing to the database."
    )
    return parser.parse_args(argv)


def main(argv=None) -> None:
    args = parse_args(argv)
    asyncio.run(run(args.dry_run))


if __name__ == "__main__":
    main()
