"""One-off import of the 58 new-book candidates approved from the four
"ISBN Report" workbooks (reconciled against the catalogue by hand, not by
this script — see the reconciliation report for the other 74 rows: 47
already existing, 22 needing manual review, 5 duplicates within the
submission). This script only ever inserts; it never updates or deletes an
existing row.

Goes through `services.books_admin.create_book` — the same path the admin
API uses — so creation validation and audit logging happen exactly once,
the normal way, with no bypass.

Idempotent by design, not by accident: before each insert, both the ISBN
and the title are re-checked against the *live* database (not a cached
reconciliation snapshot) and against every book already inserted earlier
in this same run. Re-running the script after a partial or full success
cannot create a duplicate — every row that already made it in gets
reported as "skipped: already exists" instead.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.import_isbn_reports
    python -m app.scripts.import_isbn_reports --dry-run
"""
from __future__ import annotations

import argparse
import asyncio
import re

from pydantic import ValidationError
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Admin, Book
from app.schemas.admin_books import AdminBookCreateRequest
from app.services.books_admin import create_book

# Exact title / author / ISBN / language as read from the source workbook cells.
# `edition` is None for every row: none of the 58 genuinely populate the
# spreadsheet's Edition column (the one non-blank cell, R4 row 69, held a
# second author's name that had spilled into the wrong column — see the
# reconciliation report; importing it as an edition would misrepresent the
# source, so it is left blank and reported as an exception instead).
APPROVED: list[dict] = [
    {"source": 'R1', "source_row": 3, "title": 'Artificial Organs and Biomedical Devices', "author": 'Dr.S.Pragadeswaran, B. MANOJKUMAR, N. Subha, H. Indrapriyadarsini', "isbn": '9788165940072', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 5, "title": 'Quantum Computing: Principles, Algorithms and Hands-on Implementation', "author": 'Dr. Santosh Kumar Sahoo, Dr. Subodh Kumar Panda, Dr Sailaja Vemuri, Dr. Radhika Vadhi', "isbn": '9788165940058', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 6, "title": 'BUILT, NOT BORN - From Potential to Performance : The RE-SEARCH Framework for Industry-Ready Talent', "author": 'Prof. Dr. Prakash Muthudoss', "isbn": '9788165940041', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 7, "title": 'Copy, Customize, Innovate: How to Enter a Market Before Anyone Else, and Stay', "author": 'M.K. Elango', "isbn": '9788165940034', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 8, "title": 'The Constitution Engine: How a Company Wrote Its Limits First, and Grew Faster Because of Them', "author": 'M.K. Elango', "isbn": '9788165940027', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 9, "title": 'Foundations of Data Science using Python', "author": 'Dr. A. Vijayaraj, Dr. D. Jayalakshmi, Dr. J. Sathiamoorthy, Mrs.  S. Asma Begum.', "isbn": '9788165940003', "language": 'English', "edition": None},
    {"source": 'R1', "source_row": 10, "title": 'Reach, Read, Run:  How to Set Goals Bigger Than Your Headcount', "author": 'M.K. Elango', "isbn": '9788165940010', "language": 'English', "edition": None},
    {"source": 'R2', "source_row": 3, "title": 'Milk, Mountain, Moonshot How to build the impossible without going broke', "author": 'M.K.Elango', "isbn": '9788168776296', "language": 'English', "edition": None},
    {"source": 'R2', "source_row": 4, "title": 'Joyspan', "author": 'Chinnakannan Sivasankaran', "isbn": '9788168776272', "language": 'English', "edition": None},
    {"source": 'R2', "source_row": 7, "title": 'Fundable Founder', "author": 'Premananth S', "isbn": '9788168776258', "language": 'English', "edition": None},
    {"source": 'R2', "source_row": 9, "title": 'The AI Flywheel', "author": 'M. K. Elango', "isbn": '9788168776234', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 4, "title": 'Intelligent Business Analytics for Decision Making in Digital Enterprises', "author": 'Dr.T.Buvaneswari, Dr.B.Shanthini, Dr.S.Subhashini', "isbn": '9788199936430', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 5, "title": 'RED The Elite Gymnastics Protocol', "author": 'DHARSHAN.K', "isbn": '9788199936485', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 6, "title": 'International Times of World Record', "author": 'R.Ajitha, R.Sabari', "isbn": '9788199936447', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 7, "title": '5th International Conference on Building a Sustainable Future With Recent Trends in Science and Technology', "author": 'Dr.A.Anbuchezian, Dr.R.Venkatesh, Dr.J.Sivakumar, Dr.B.Ramesh', "isbn": '9788199936409', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 8, "title": 'Programming in C', "author": 'Dr.K.Sasikala, Ms.Marikozhunthu A, Mrs.M.Vijayalakshmi, Dr.P.Kavitha', "isbn": '9788199936454', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 10, "title": 'One Day International Conference on "Commerce Confluence 2026 Smart Commerce: AI Driven Innovation for Business Growth - Bridging Technology and Business" Organised by  Department of Commerce Sona College of Arts and Science, Salem', "author": 'Dr .S.Gnanalakshmi', "isbn": '9788199936478', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 11, "title": 'Beyond Labels: An Academic Guide For Special Educators: Vocations: Pathways to Purpose - Skill Development, Work Readiness, and Meaningful Careers', "author": 'Dr. Gayatri Narasimhan', "isbn": '9788199936423', "language": 'English', "edition": None},
    {"source": 'R3', "source_row": 12, "title": 'Beyond Labels: An Academic Guide For Special Educators: Yoga For Good Health: Balance from Within - Mind-Body Harmony for Emotional and Physical Regulation', "author": 'Ms. Chandan P Mahajani & Dr. Gayatri Narasimhan', "isbn": '9788199936416', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 3, "title": 'Beyond Labels: An Academic Guide For Special Educators: Physical Fitness: Move, Play, Thrive - A Fitness Guide', "author": 'Ms. Nagaarthi Kalyanaraman & Dr. Gayatri Narasimhan', "isbn": '9789391977450', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 4, "title": 'Beyond Labels: An Academic Guide For Special Educators: Soft Skills: Skills for Success - Social, Emotional, and Workplace Readiness', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977658', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 5, "title": 'Beyond Labels: An Academic Guide For Special Educators: Financial Literacy: Money Matters - Earning, Saving, and Making Responsible Choices', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977689', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 6, "title": 'Beyond Labels: An Academic Guide For Special Educators: Safety: Staying Safe, Staying Aware - Personal, Social, and Environmental Safety Skills', "author": 'Ms. Pushpa Nair & Dr. Gayatri Narasimhan', "isbn": '9789391977566', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 7, "title": 'Beyond Labels: An Academic Guide For Special Educators: Self-Advocacy: Speaking for Oneself - Rights, Choices, and Empowered Decision-Making', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977696', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 8, "title": 'Beyond Labels: An Academic Guide For Special Educators: Sex Education: Understanding Self and Relationships - Body Awareness, Boundaries, and Emotional Safety', "author": 'Ms. Francesca Geeta Souza & Dr. Gayatri Narasimhan', "isbn": '9789391977849', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 9, "title": 'Beyond Labels: An Academic Guide For Special Educators: Personality Development: Shaping Identity - Confidence, Socio-emotional Competencies, and Self-Presentation', "author": 'Dr. Shobha Ramesh & Dr. Gayatri Narasimhan', "isbn": '9789391977726', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 10, "title": 'Beyond Labels: An Academic Guide For Special Educators: Activities of Daily Living (ADL): Living Independently - Foundations of Self-Care, Routine, and Daily Responsibility', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977801', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 11, "title": 'Beyond Labels: An Academic Guide For Special Educators: Computer Skills: Technical Literacy - Technology as a Tool for Independence and Opportunity', "author": 'Mrs. Akshaya Lalith Soundar & Dr. Gayatri Narasimhan', "isbn": '9789391977924', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 12, "title": 'Beyond Labels: An Academic Guide For Special Educators: Functional Academics: Learning for Life - Applying Academic Skills in Real-World Contexts', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977542', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 13, "title": 'Beyond Labels: An Academic Guide For Special Educators: Mathematics Skills: Numbers in Life - Developing Functional and Logical Thinking for Everyday Living', "author": 'Dr. Gayatri Narasimhan', "isbn": '9789391977344', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 14, "title": 'Beyond Labels: An Academic Guide For Special Educators: Communication Skills: Paths To Connect - Building Expression, Understanding, and Meaningful Interaction', "author": 'Ms. Akhila Lakshminarasimhan & Dr. Gayatri Narasimhan', "isbn": '9789391977627', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 16, "title": 'Computer Organization and Architecture', "author": 'Dr.B.Balakumar, Mr.S.Rajaram', "isbn": '9789391977511', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 17, "title": 'Fundamentals of Computer Science and Programming Concepts', "author": 'Dr.B.Balakumar, Mrs.M.Sathya', "isbn": '9789391977962', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 18, "title": 'Execution Excellence with OKRs', "author": 'Sasi Dharan', "isbn": '9789391977825', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 20, "title": 'Unreasonable Progress', "author": 'Chinnakannan Sivasankaran  Mentor, AIWO Limited, Chennai', "isbn": '9789391977764', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 24, "title": 'One Day National Seminar on "Sustainable Development Goals for Inclusive Growth: Infrastructure, Industry, Innovation and Entrepreneurship " Organised by  Department of Commerce Sona College of Arts and Science, Salem.', "author": 'Dr .S.Gnanalakshmi. Assistant Professor and Head, Department of Commerce, Sona College of Arts and\xa0Science,\xa0Salem.', "isbn": '9789391977917', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 25, "title": 'Born Twice', "author": 'T.Muthu Mathavan', "isbn": '9789391977795', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 26, "title": '6th International Conference on Advances in Steel, Power, and Construction Technology (ICASPCT-2025) Organized by OP Jindal University', "author": 'Dr. R.D. Patidar, Vice Chancellor,  Dr.M.Nithya, Vice Dean and HoD - CE,  Dr. M. Kalyan Phani, Professor and HoD - MME,OP Jindal University', "isbn": '9789391977535', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 27, "title": 'Wings from Wounds', "author": 'T.Muthu Mathavan', "isbn": '9789391977368', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 28, "title": 'National Conference On Recent Innovations in Engineering and Science (NCORIES-2K24)', "author": 'Dr.M.G.Kavitha', "isbn": '9789391977955', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 29, "title": 'International Conference on Engineering, Science and Technology (ICEST-2K25)', "author": 'Dr.M.G.Kavitha', "isbn": '9789391977788', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 30, "title": 'National Conference on "Smart Technologies, Artificial Intelligence, Robotics, Cybernetics and Emerging Technologies (NCSARCET 2026) organised by Dhanalakshmi Srinivasan College of Engineering (Autonomous), Coimbatore.', "author": 'Dr.M.Karthikeyan, Dr.K.Vetrivel Kumar, Dr.K.S.Sridhar Raja, Dr.N.Rajalakshmi', "isbn": '9789391977559', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 32, "title": 'National Conference on Innovation in Engineering and Technology - NCIET 2025', "author": 'Dr.V. Munusami - Professor - Mechanical, Dr.K.Arutselvan - HOD - EEE, Dr.N.Devakirubai - HOD - AI&DS, R P Sarathy Institute of Technology (Autonomous) Poosaripatty, Kadayampatti, Salem - 636305', "isbn": '9789391977641', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 33, "title": 'Rebooting of commerce and management', "author": 'Dr.B.Ramesh, Dr R Jayasri, Dr. A. Emthiyas, Dr V Palanivel.', "isbn": '9789391977733', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 34, "title": '4th International Conference on Building a Sustainable Future With Recent Trends in Science and Technology', "author": 'Dr.A.Anbuchezian, Dr.R.Venkatesh, Dr.J.Sivakumar, Dr.M. Poonguzhali.', "isbn": '9789391977610', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 37, "title": 'International Conference on “Next-Gen AI: Transforming Scientific and Mathematical Research" Organised by SRM INSTITUTE OF SCIENCE AND TECHNOLOGY (Deemed to be University) TIRUCHIRAPPALLI.', "author": 'Dr. P. Lakshmi - Head & Assistant Professor - Department of Computer Science & Applications SRM INSTITUTE OF SCIENCE AND TECHNOLOGY, Dr. S. Sathiyapriya,Dr. J. Suganya,Dr. D. Suresh Kumar - Assistant Professor - Department of Computer Science and Applications, FSH- SRMIST, Tiruchirappalli.', "isbn": '9789391977887', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 38, "title": 'Fundraising Playbook', "author": 'Premananth. S, Founder & CEO, Start Insights Private\xa0Limited, Salem, Tamil Nadu, India', "isbn": '9789391977603', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 41, "title": 'Second International Conference on Commerce Confluence 2025:Innovation and Digitalization in Commerce and Management Organised by Sona College of Arts and Science Salem\xa0-\xa05.', "author": 'Dr. S. Gnanalakshmi, Head & Assistant professor, Dr. R. Ramachandran, Assistant Professor - Department of commerce, Sona College of Arts and Science,\xa0Salem\xa0-\xa05', "isbn": '9789391977429', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 44, "title": 'Data-Driven E-Commerce Management', "author": 'Dr.M.Wasim Raja - Assistant Professor, Mr.Z.Harith Ahamed - Assistant Professor, Dr.M.Rajakumar - Associate Professor and Research Advisor, Mr.A.U.Shabeer Ahamed - Assistant Professor, Dr.S.Abdul Saleem - Associate Professor, Y.Mohammed Iqbal - Assistant Professor, Department of Computer Science, Jamal Mohamed College (Autonomous), Affiliated to Bharathidasan University, Tiruchirappalli, Tamil Nadu, India.', "isbn": '9789391977474', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 45, "title": 'Startup to Market Leader - The CCI\xa0Blueprint', "author": 'M. K. Elango, Founder & CEO, Startnet Ventures Private Limited', "isbn": '9789391977467', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 47, "title": 'The Future of Networking: IPv6 and Multimedia Innovations', "author": 'Dr.K.Nafees Ahmed, Mr.S.Balasubramanian, Dr.B.Mohamed Faize Basha, Mr.K.Mohamed Arif Khan, Mr.K.Anwar Sathik, Dr.S.Rasheed Mansoor Ali, Assistant Professor, Department of Computer Science, Jamal Mohamed College (Autonomous), Affiliated to Bharathidasan University, Tiruchirappalli, Tamil Nadu, India.', "isbn": '9789391977443', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 49, "title": 'Fundamental of Machine Learning & its Applications', "author": 'Mr.S.Syed Ibrahim, Associate Professor, Department of Computer Science, Jamal Mohamed College (Autonomous), Affiliated to Bharathidasan University, Tiruchirappalli, Tamil Nadu, India.', "isbn": '9789391977573', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 54, "title": '3rd INTERNATIONAL CONFERENCE ON BUILDING A SUSTAINABLE FUTURE WITH RECENT TRENDS IN SCIENCE AND TECHNOLOGY - 2024 (ICOST-2024) Organized by ANNAPOORANA ENGINEERING COLLEGE(AUTONOMOUS), SALEM-636308, TAMIL NADU, INDIA', "author": 'Dr.N.Nedunchezian, Dr.R.Venkatesh, Dr.B.Ramesh, Dr.J.Sivakumar, ANNAPOORANA ENGINEERING COLLEGE (AUTONOMOUS), SALEM-636308, INDIA', "isbn": '9789391977436', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 55, "title": 'DATA STRUCTURES AND ALGORITHMS', "author": 'Dr. V. INDHUMATHI, Dr. M. REKA, Mrs. M.SNEHA, Assistant Professor, Department of Computer Applications, Sona College of Arts and Science Salem-5', "isbn": '9789391977634', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 57, "title": 'FIRST NATIONAL CONFERENCE ON EMERGING TRENDS IN ENGINEERING AND TECHNOLOGY\xa0-\xa0ETET\xa02024 Organized by Department of Mechanical Engineering, National Institute of Technology (NITPY), Puducherry', "author": 'Dr. KARPAGARAJ.A, Dr. SATHISH KUMAR, P. Dr. NAVEEN RAJ.R', "isbn": '9789391977498', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 60, "title": "Second International Conference on Recent Trends in Computer Science and Data Analytics - 2024 (ICRTCSDA'24), Organized by School of Computing Science Department of Computer Science with Data Analytics, KPR College of Arts Science and Research,Coimbatore on February 02, 2024", "author": 'Dr. G. Sathyavathy, Professor & Head/ B.Sc(CS with DA) & Dr. T. Genish, Associate Professor/ B.Sc(CS with DA), KPRCAS', "isbn": '9789391977504', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 65, "title": 'INTERNATIONAL CONFERENCE ON HUMANITIES, SOCIAL SCIENCE & BUSINESS MANAGEMENT (ICHSBM-2K23) Organized By Department of Commerce (CA) &  Department of Commerce (PA) AVS College of Arts & Science (Autonomous), Ramalingapuram, Attur Main Road, SALEM – 636 106.', "author": 'Dr. M. ANTHONISAMY M.Com., M.Phil., PhD., Assistant Professor, Department of Commerce (CA)', "isbn": '9789391977702', "language": 'English', "edition": None},
    {"source": 'R4', "source_row": 69, "title": 'International Conference on Advances in Sensors, Controls and Safety Networks (ASCSN-2023), Book of Abstract, organized by National Institute of Technology Puducherry, Karaikal, India', "author": 'Dr. Sunanda Ambulker', "isbn": '9789391977528', "language": 'English', "edition": None},
]

assert len(APPROVED) == 58, f"expected 58 approved rows, found {len(APPROVED)}"


def _normalize_isbn(raw: str | None) -> str:
    return re.sub(r"[^0-9Xx]", "", raw or "").upper()


def _normalize_title(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", raw.lower()).strip()


async def run(dry_run: bool) -> None:
    async with SessionLocal() as db:
        admin = (await db.execute(select(Admin).limit(1))).scalars().first()
        if admin is None:
            raise SystemExit(
                "No admin account found — create one first with "
                "`python -m app.scripts.create_admin` (needed for audit logging)."
            )

        # Live recheck, not the reconciliation snapshot: fetch every existing
        # book's isbn/title fresh, right before inserting anything.
        existing_rows = (await db.execute(select(Book.title, Book.isbn))).all()
        seen_isbns = {_normalize_isbn(isbn) for _title, isbn in existing_rows if isbn}
        seen_titles = {_normalize_title(title) for title, _isbn in existing_rows}
        existing_count_before = len(existing_rows)

        inserted: list[dict] = []
        skipped: list[dict] = []
        exceptions: list[dict] = []

        for row in APPROVED:
            isbn_norm = _normalize_isbn(row["isbn"])
            title_norm = _normalize_title(row["title"])
            label = f"{row['source']} row {row['source_row']}"

            if isbn_norm in seen_isbns:
                skipped.append({**row, "reason": "ISBN already in database"})
                continue
            if title_norm in seen_titles:
                skipped.append({**row, "reason": "title already in database"})
                continue

            try:
                payload = AdminBookCreateRequest(
                    title=row["title"],
                    author=row["author"],
                    isbn=row["isbn"],
                    edition=row["edition"],
                    language=row["language"],
                    stock_quantity=0,
                    stock_status="instock",
                    is_published=True,
                )
            except ValidationError as exc:
                exceptions.append({**row, "reason": f"validation failed: {exc}"})
                continue

            if dry_run:
                inserted.append({**row, "slug": "(dry-run, not created)", "book_id": None})
                seen_isbns.add(isbn_norm)
                seen_titles.add(title_norm)
                continue

            try:
                book = await create_book(db, payload, admin.id)
            except Exception as exc:  # noqa: BLE001 - report, don't abort the batch
                exceptions.append({**row, "reason": f"insert failed: {exc}"})
                continue

            inserted.append({**row, "slug": book.slug, "book_id": str(book.id)})
            seen_isbns.add(isbn_norm)
            seen_titles.add(title_norm)
            print(f"  [{label}] inserted -> slug={book.slug} id={book.id}")

        # ---- final verification ----
        total_after = (await db.execute(select(Book.id))).all()
        dup_isbn_check = (await db.execute(select(Book.title, Book.isbn))).all()
        isbn_counts: dict[str, int] = {}
        title_counts: dict[str, int] = {}
        for title, isbn in dup_isbn_check:
            if isbn:
                key = _normalize_isbn(isbn)
                isbn_counts[key] = isbn_counts.get(key, 0) + 1
            tkey = _normalize_title(title)
            title_counts[tkey] = title_counts.get(tkey, 0) + 1
        dup_isbns = {k: v for k, v in isbn_counts.items() if v > 1}
        dup_titles = {k: v for k, v in title_counts.items() if v > 1}

        print()
        print("=" * 72)
        print(f"{'DRY RUN — ' if dry_run else ''}Import summary")
        print("=" * 72)
        print(f"Approved candidates considered : {len(APPROVED)}")
        print(f"Inserted                        : {len(inserted)}")
        print(f"Skipped (already exists)        : {len(skipped)}")
        print(f"Exceptions (not inserted)       : {len(exceptions)}")
        print(f"Books before this run           : {existing_count_before}")
        print(f"Books after this run             : {len(total_after)}")
        print(f"Duplicate ISBNs across catalogue : {dup_isbns or 'none'}")
        print(f"Duplicate titles across catalogue: {dup_titles or 'none'}")

        if skipped:
            print("\nSkipped rows:")
            for s in skipped:
                print(f"  - [{s['source']} row {s['source_row']}] {s['title'][:70]!r} -> {s['reason']}")

        if exceptions:
            print("\nExceptions (needs your attention):")
            for e in exceptions:
                print(f"  - [{e['source']} row {e['source_row']}] {e['title'][:70]!r} -> {e['reason']}")

        if dry_run:
            print("\nDry run only — no rows were written. Re-run without --dry-run to commit.")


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
