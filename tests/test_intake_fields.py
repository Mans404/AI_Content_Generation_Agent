"""Offline checks for the intake fields (no network, SQLite only)."""

import importlib.util
import re
import sys
import unittest
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

PROMPT = ROOT / "src/prompts/user.txt"
MIGRATION_GLOB = "a9f3c1e7d5b2_*.py"


def _context(**overrides):
    from src.models.enums import DoctorLanguage, DoctorSpecialization
    from src.schemas.doctor_agent import DoctorContext

    fields = dict(
        doctor_id="00000000-0000-0000-0000-000000000001",
        doctor_name="Clinic",
        doctor_specialization=list(DoctorSpecialization)[0],
        language=list(DoctorLanguage)[0],
        picture_path="p",
        audiences=["families"],
        types_of_medical_procedures=["cleaning"],
        doctor_offers=[],
        advice_and_matters_that_most_people_find_confusing=[],
        strengths=[],
        designs_per_month=4,
        upcoming_occasions=["Sunday, January 10, 2027: Test"],
    )
    fields.update(overrides)
    return DoctorContext(**fields)


def _render(context):
    text = PROMPT.read_text(encoding="utf-8")
    names = set(re.findall(r"\{(\w+)\}", text))
    return text, names, text.format(
        **{name: getattr(context, name) for name in names}
    )


class MonthlyIdeasSchemaTests(unittest.TestCase):
    def test_old_payload_is_unchanged(self):
        from src.schemas.companies import MonthlyIdeasRequest

        request = MonthlyIdeasRequest(
            doctor_offers=["offer"],
            advice_and_matters_that_most_people_find_confusing=["topic"],
        )
        self.assertEqual(
            request.model_dump(exclude_unset=True),
            {
                "doctor_offers": ["offer"],
                "advice_and_matters_that_most_people_find_confusing": ["topic"],
            },
        )
        self.assertIsNone(request.whats_new)
        self.assertIsNone(request.offers_valid_until)
        self.assertIsNone(request.key_message)
        self.assertIsNone(request.changes_from_last_month)

    def test_new_fields_round_trip(self):
        from src.schemas.companies import MonthlyIdeasRequest, MonthlyIdeasResponse

        request = MonthlyIdeasRequest(
            doctor_offers=["offer"],
            advice_and_matters_that_most_people_find_confusing=["topic"],
            whats_new="new scanner",
            offers_valid_until=date(2027, 1, 15),
            key_message="book early",
            changes_from_last_month="dropped the whitening offer",
        )
        response = MonthlyIdeasResponse(
            month_start=datetime(2026, 12, 1, tzinfo=timezone.utc),
            **request.model_dump(),
        )
        self.assertEqual(response.whats_new, "new scanner")
        self.assertEqual(response.offers_valid_until, date(2027, 1, 15))
        self.assertEqual(response.key_message, "book early")
        self.assertEqual(
            response.changes_from_last_month, "dropped the whitening offer"
        )

    def test_long_text_is_refused(self):
        from pydantic import ValidationError

        from src.schemas.companies import MonthlyIdeasRequest

        with self.assertRaises(ValidationError):
            MonthlyIdeasRequest(whats_new="x" * 2001)


class ProfileSchemaTests(unittest.TestCase):
    def test_city_defaults_to_none(self):
        from src.models.enums import DoctorLanguage
        from src.schemas.companies import DoctorDataResponse
        from src.schemas.overview import ProfileReadResponse

        doctor = DoctorDataResponse(
            doctor_name="Clinic",
            doctor_specialization="dentistry",
            yourPicture_filename="p.jpg",
            yourPicture_size=10,
            language=DoctorLanguage.EN,
            audiences=[],
            types_of_medical_procedures=[],
            strengths=[],
            designs_per_month=4,
        )
        self.assertIsNone(doctor.city)

        profile = ProfileReadResponse(
            doctor_name="Clinic",
            doctor_specialization="dentistry",
            language=DoctorLanguage.EN,
            audiences=[],
            types_of_medical_procedures=[],
            strengths=[],
            designs_per_month=4,
        )
        self.assertIsNone(profile.city)
        self.assertEqual(
            ProfileReadResponse(
                **{**profile.model_dump(), "city": "Cairo"}
            ).city,
            "Cairo",
        )


class PromptTests(unittest.TestCase):
    def test_empty_fields_leave_the_prompt_identical(self):
        context = _context()
        text, names, rendered = _render(context)
        self.assertEqual(context.monthly_update, "")
        reference = text.replace("{monthly_update}", "").format(
            **{name: getattr(context, name) for name in names}
        )
        self.assertEqual(rendered, reference)
        self.assertNotIn("<monthly_update>", rendered)
        self.assertNotIn("Clinic city", rendered)

    def test_answered_fields_add_one_block(self):
        context = _context(
            city="Cairo",
            whats_new="new scanner",
            offers_valid_until=date(2027, 1, 15),
            key_message="book early",
            changes_from_last_month="dropped the whitening offer",
        )
        _, _, rendered = _render(context)
        self.assertIn("<monthly_update>", rendered)
        self.assertIn("</monthly_update>", rendered)
        self.assertEqual(rendered.count("<monthly_update>"), 1)
        self.assertIn("- Clinic city: Cairo", context.permanent_details)
        self.assertIn("- What is new this month: new scanner", rendered)
        self.assertIn("valid until 2027-01-15", rendered)
        self.assertIn("book early", rendered)
        self.assertIn("dropped the whitening offer", rendered)
        self.assertLess(
            rendered.index("<monthly_update>"), rendered.index("</doctor_profile>")
        )

    def test_only_the_answered_field_appears(self):
        context = _context(key_message="book early")
        _, _, rendered = _render(context)
        self.assertIn("book early", rendered)
        self.assertNotIn("Clinic city", rendered)
        self.assertNotIn("What is new this month", rendered)
        self.assertNotIn("valid until", rendered)
        self.assertNotIn("Changes from last month", rendered)

    def test_placeholders_match_the_profile_fields(self):
        from src.schemas.doctor_agent import DoctorContext

        text, names, _ = _render(_context())
        self.assertIn("monthly_update", names)
        self.assertLessEqual(names, set(DoctorContext.model_fields))


class MonthWindowTests(unittest.TestCase):
    def test_default_is_the_current_month(self):
        from src.services.month_window import month_start_from

        now = datetime(2026, 12, 6, 17, 30, tzinfo=timezone.utc)
        self.assertEqual(
            month_start_from(None, now), datetime(2026, 12, 1, tzinfo=timezone.utc)
        )
        self.assertEqual(
            month_start_from("", now), datetime(2026, 12, 1, tzinfo=timezone.utc)
        )

    def test_explicit_month(self):
        from src.services.month_window import month_start_from

        self.assertEqual(
            month_start_from(" 2026-11 "),
            datetime(2026, 11, 1, tzinfo=timezone.utc),
        )

    def test_bad_month_is_refused(self):
        from src.services.month_window import month_start_from

        for value in ["2026-13", "2026-00", "nope", "2026-11-01", "2026"]:
            with self.assertRaises(ValueError):
                month_start_from(value)

    def test_next_month_wraps_the_year(self):
        from src.services.month_window import next_month_start

        self.assertEqual(
            next_month_start(datetime(2026, 12, 1, tzinfo=timezone.utc)),
            datetime(2027, 1, 1, tzinfo=timezone.utc),
        )
        self.assertEqual(
            next_month_start(datetime(2026, 11, 1, tzinfo=timezone.utc)),
            datetime(2026, 12, 1, tzinfo=timezone.utc),
        )


class ModelColumnTests(unittest.TestCase):
    def test_columns_exist(self):
        from src.models.companies import DoctorModel, MonthlyIdeasModel

        self.assertIn("city", DoctorModel.__table__.c)
        for name in (
            "whats_new",
            "offers_valid_until",
            "key_message",
            "changes_from_last_month",
        ):
            self.assertIn(name, MonthlyIdeasModel.__table__.c)

    def test_columns_are_nullable(self):
        from src.models.companies import DoctorModel, MonthlyIdeasModel

        self.assertTrue(DoctorModel.__table__.c.city.nullable)
        for name in (
            "whats_new",
            "offers_valid_until",
            "key_message",
            "changes_from_last_month",
        ):
            self.assertTrue(MonthlyIdeasModel.__table__.c[name].nullable)


class MigrationTests(unittest.TestCase):
    def _migration(self):
        path = next((ROOT / "src/models/alembic/versions").glob(MIGRATION_GLOB))
        spec = importlib.util.spec_from_file_location("intake_migration", path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_branch_and_reversible_on_sqlite(self):
        import sqlalchemy as sa
        from alembic.migration import MigrationContext
        from alembic.operations import Operations

        migration = self._migration()
        self.assertEqual(migration.down_revision, "c8d9e0f1a2b3")

        engine = sa.create_engine("sqlite://")
        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    "CREATE TABLE companies (id INTEGER PRIMARY KEY, "
                    "name TEXT NOT NULL, designs_per_month INTEGER NOT NULL)"
                )
            )
            conn.execute(
                sa.text(
                    "CREATE TABLE monthly_ideas (id INTEGER PRIMARY KEY, "
                    "company_id INTEGER NOT NULL, doctor_offers JSON NOT NULL)"
                )
            )
            conn.execute(sa.text("INSERT INTO companies VALUES (1, 'clinic', 4)"))
            conn.execute(
                sa.text("INSERT INTO monthly_ideas VALUES (1, 1, '[\"offer\"]')")
            )

            with Operations.context(MigrationContext.configure(conn)):
                migration.upgrade()

            company_columns = [
                row[1] for row in conn.execute(sa.text("PRAGMA table_info(companies)"))
            ]
            monthly_columns = [
                row[1]
                for row in conn.execute(sa.text("PRAGMA table_info(monthly_ideas)"))
            ]
            self.assertIn("city", company_columns)
            for name in (
                "whats_new",
                "offers_valid_until",
                "key_message",
                "changes_from_last_month",
            ):
                self.assertIn(name, monthly_columns)

            # Existing rows keep their values and read NULL in the new columns.
            self.assertEqual(
                tuple(conn.execute(sa.text("SELECT name, city FROM companies")).one()),
                ("clinic", None),
            )
            self.assertEqual(
                tuple(
                    conn.execute(
                        sa.text("SELECT doctor_offers, whats_new FROM monthly_ideas")
                    ).one()
                ),
                ('["offer"]', None),
            )

            with Operations.context(MigrationContext.configure(conn)):
                migration.downgrade()

            self.assertNotIn(
                "city",
                [row[1] for row in conn.execute(sa.text("PRAGMA table_info(companies)"))],
            )
            self.assertNotIn(
                "whats_new",
                [
                    row[1]
                    for row in conn.execute(sa.text("PRAGMA table_info(monthly_ideas)"))
                ],
            )
            self.assertEqual(
                conn.execute(sa.text("SELECT count(*) FROM companies")).scalar(), 1
            )


class WiringTests(unittest.TestCase):
    def test_profile_route_takes_city(self):
        route = (ROOT / "src/routes/profile.py").read_text(encoding="utf-8")
        self.assertIn("city: str | None = Form(None, max_length=200)", route)
        self.assertIn("city=city", route)

    def test_monthly_route_passes_the_new_fields(self):
        route = (ROOT / "src/routes/profile.py").read_text(encoding="utf-8")
        for name in (
            "whats_new=monthly_ideas.whats_new",
            "offers_valid_until=monthly_ideas.offers_valid_until",
            "key_message=monthly_ideas.key_message",
            "changes_from_last_month=monthly_ideas.changes_from_last_month",
        ):
            self.assertIn(name, route)

    def test_overview_route_reads_a_month(self):
        route = (ROOT / "src/routes/overview.py").read_text(encoding="utf-8")
        self.assertIn("month: str | None = Query(", route)
        self.assertIn("month=month", route)

    def test_planning_agent_passes_the_block(self):
        agent = (ROOT / "src/agents/doctor_agent.py").read_text(encoding="utf-8")
        self.assertIn("monthly_update=Doctor.monthly_update", agent)


if __name__ == "__main__":
    unittest.main()
