"""Offline checks for the permanent and monthly question sets.

No network, no database: the pieces that need either are exercised through
the small pure helpers they are built from, and the migration is run against
an in-memory SQLite database.
"""

import importlib.util
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


class PermanentWritesTests(unittest.TestCase):
    def test_absent_questions_keep_their_answer(self):
        from src.services.intake import permanent_writes

        writes = permanent_writes(
            {"cases_seen", "tone"},
            {"cases_seen": "implants", "tone": "simple_friendly", "prices": "x"},
        )
        self.assertEqual(writes, {"cases_seen": "implants", "tone": "simple_friendly"})

    def test_everything_is_written_when_nothing_is_named(self):
        from src.services.intake import permanent_writes

        self.assertEqual(permanent_writes(None, {"prices": "x"}), {"prices": "x"})

    def test_a_cleared_answer_is_sent_as_empty(self):
        from src.services.intake import clean_text, permanent_writes

        writes = permanent_writes({"prices"}, {"prices": ""})
        self.assertIsNone(clean_text(writes["prices"]))


class CleanTextTests(unittest.TestCase):
    def test_blank_becomes_none(self):
        from src.services.intake import clean_text

        self.assertIsNone(clean_text("   "))
        self.assertIsNone(clean_text(""))
        self.assertIsNone(clean_text(None))
        self.assertEqual(clean_text("  Cairo "), "Cairo")


class PermanentDueTests(unittest.TestCase):
    def test_never_answered_is_due(self):
        from src.services.intake import permanent_due

        self.assertTrue(permanent_due(None))

    def test_five_months_is_still_fresh(self):
        from src.services.intake import permanent_due

        self.assertFalse(permanent_due(datetime.now(timezone.utc) - timedelta(days=150)))

    def test_seven_months_is_due(self):
        from src.services.intake import permanent_due

        self.assertTrue(permanent_due(datetime.now(timezone.utc) - timedelta(days=210)))

    def test_a_naive_timestamp_does_not_raise(self):
        from src.services.intake import permanent_due

        answered = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=200)
        self.assertTrue(permanent_due(answered))


def doctor(**overrides):
    from src.models.enums import DoctorLanguage, DoctorSpecialization

    values = dict(
        id=uuid4(),
        name="Clinic",
        city="Cairo",
        doctor_specialization=DoctorSpecialization.DENTISTRY,
        language=DoctorLanguage.AR,
        picture_path="p",
        audiences=["families"],
        types_of_medical_procedures=["Teeth cleaning"],
        strengths=["Same-day crowns"],
        designs_per_month=4,
        cases_seen=None,
        ideal_patient=None,
        common_questions=None,
        misconceptions=None,
        off_limits=None,
        tone=None,
        on_camera=None,
        admired_doctors=None,
        address=None,
        opening_hours=None,
        prices=None,
        booking_channels=None,
        credentials=None,
    )
    values.update(overrides)
    return SimpleNamespace(**values)


def monthly(**overrides):
    values = dict(
        doctor_offers=[],
        advice_and_matters_that_most_people_find_confusing=[],
        whats_new=None,
        offers_valid_until=None,
        key_message=None,
        changes_from_last_month=None,
        occasions=None,
        repeated_cases=None,
        standout_case=None,
        focus_service=None,
        new_offers=None,
        seasonal_angle=None,
        social_questions=None,
        guidance_changes=None,
        last_month_feedback=None,
        story_to_tell=None,
    )
    values.update(overrides)
    return SimpleNamespace(**values)


class PermanentContextTests(unittest.TestCase):
    def test_answered_questions_reach_the_prompt(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(
            doctor(
                cases_seen="implants and cosmetic work",
                off_limits="politics and religion",
                tone="formal_scientific",
                on_camera="no",
                prices="cleaning 300",
                credentials="Cairo University, 2011",
            )
        )
        block = context.permanent_details
        self.assertIn("<permanent_details>", block)
        self.assertIn("Cases the doctor most likes to see: implants", block)
        self.assertIn("Topics that are off-limits: politics and religion", block)
        self.assertIn("Preferred tone: formal and scientific", block)
        self.assertIn("Appearing in video or reels: no", block)
        self.assertIn("Prices the doctor is willing to publish: cleaning 300", block)
        self.assertIn("Certificates, awards and past workplaces", block)

    def test_unanswered_permanent_questions_leave_the_prompt_alone(self):
        from src.controllers.common import build_doctor_context

        self.assertEqual(build_doctor_context(doctor(city=None)).permanent_details, "")

    def test_partial_records_do_not_break_the_context(self):
        from src.controllers.common import build_doctor_context

        full = doctor()
        partial = SimpleNamespace(
            id=uuid4(),
            name="Clinic",
            city=None,
            doctor_specialization=full.doctor_specialization,
            language=full.language,
            picture_path="p",
            audiences=[],
            types_of_medical_procedures=[],
            strengths=[],
            designs_per_month=2,
        )
        self.assertEqual(build_doctor_context(partial).permanent_details, "")


class MonthlyContextTests(unittest.TestCase):
    def test_the_nine_answers_reach_the_prompt(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(
            doctor(),
            monthly(
                repeated_cases="whitening questions",
                standout_case="a nervous patient who came back smiling",
                focus_service="implants",
                new_offers="new scanner",
                seasonal_angle="summer drinks",
                social_questions="sensitivity after cleaning",
                guidance_changes="new fluoride guidance",
                last_month_feedback="more before and after",
                story_to_tell="a child who was scared of the chair",
            ),
        )
        block = context.monthly_update
        for expected in (
            "Cases and questions that came up repeatedly: whitening questions",
            "A standout case this month",
            "Service to focus on next month: implants",
            "New offers, slots, equipment or conferences: new scanner",
            "Seasonal angle: summer drinks",
            "Questions that came in on social media and WhatsApp",
            "Changes in medical guidance or research",
            "What the doctor thought of last month's content",
            "Something that happened that they want turned into content",
        ):
            self.assertIn(expected, block)

    def test_no_answers_means_no_block(self):
        from src.controllers.common import build_doctor_context

        self.assertEqual(build_doctor_context(doctor(), monthly()).monthly_update, "")

    def test_an_old_month_still_renders_through_the_older_fields(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(doctor(), monthly(whats_new="new chair"))
        self.assertIn("What is new this month: new chair", context.monthly_update)

    def test_the_nine_win_over_the_older_fields(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(
            doctor(), monthly(whats_new="new chair", repeated_cases="bleeding gums")
        )
        self.assertIn("bleeding gums", context.monthly_update)
        self.assertNotIn("new chair", context.monthly_update)


class PromptTests(unittest.TestCase):
    def test_the_prompt_asks_for_the_new_blocks(self):
        prompt = (ROOT / "src/prompts/user.txt").read_text(encoding="utf-8")
        self.assertIn("{permanent_details}", prompt)
        self.assertIn("{monthly_update}", prompt)

    def test_the_prompt_keeps_the_doctor_in_the_loop(self):
        prompt = (ROOT / "src/prompts/user.txt").read_text(encoding="utf-8")
        self.assertIn("The doctor reviews every post before it is published", prompt)
        self.assertIn("never name or describe an identifiable patient", prompt)
        self.assertIn("off-limits", prompt)


class SchemaTests(unittest.TestCase):
    def test_only_the_answered_questions_are_marked_as_sent(self):
        from src.schemas.companies import PermanentDetailsRequest

        request = PermanentDetailsRequest(cases_seen="implants")
        self.assertEqual(request.model_fields_set, {"cases_seen"})
        self.assertIsNone(request.prices)

    def test_a_cleared_question_is_marked_as_sent(self):
        from src.schemas.companies import PermanentDetailsRequest

        request = PermanentDetailsRequest.model_validate({"prices": ""})
        self.assertEqual(request.model_fields_set, {"prices"})
        self.assertEqual(request.prices, "")

    def test_tone_only_takes_the_two_answers(self):
        from pydantic import ValidationError

        from src.schemas.companies import PermanentDetailsRequest

        PermanentDetailsRequest(tone="simple_friendly")
        with self.assertRaises(ValidationError):
            PermanentDetailsRequest(tone="chatty")

    def test_the_monthly_request_takes_the_nine(self):
        from src.schemas.companies import MonthlyIdeasRequest

        request = MonthlyIdeasRequest(repeated_cases="a", story_to_tell="b")
        self.assertEqual(request.model_fields_set, {"repeated_cases", "story_to_tell"})


class WiringTests(unittest.TestCase):
    def test_the_details_route_passes_the_provided_keys(self):
        route = (ROOT / "src/routes/profile.py").read_text(encoding="utf-8")
        self.assertIn('@router.post("/details"', route)
        self.assertIn("provided=set(details.model_fields_set)", route)

    def test_the_profile_read_reports_whether_a_refresh_is_due(self):
        from src.schemas.overview import ProfileReadResponse

        self.assertIn("permanent_due", ProfileReadResponse.model_fields)
        controller = (ROOT / "src/controllers/overview.py").read_text(encoding="utf-8")
        self.assertIn("permanent_due=permanent_due(", controller)

    def test_the_model_has_the_new_columns(self):
        from src.models.companies import DoctorModel, MonthlyIdeasModel

        for name in (
            "cases_seen",
            "ideal_patient",
            "common_questions",
            "misconceptions",
            "off_limits",
            "tone",
            "on_camera",
            "admired_doctors",
            "address",
            "opening_hours",
            "prices",
            "booking_channels",
            "credentials",
            "permanent_answered_at",
        ):
            self.assertIn(name, DoctorModel.__table__.columns)
        for name in (
            "repeated_cases",
            "standout_case",
            "focus_service",
            "new_offers",
            "seasonal_angle",
            "social_questions",
            "guidance_changes",
            "last_month_feedback",
            "story_to_tell",
        ):
            self.assertIn(name, MonthlyIdeasModel.__table__.columns)


class MigrationTests(unittest.TestCase):
    def migration(self):
        path = next((ROOT / "src/models/alembic/versions").glob("c3e5a7b9d1f2_*.py"))
        spec = importlib.util.spec_from_file_location("questions_migration", path)
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        return migration

    def test_it_sits_on_the_occasions_revision(self):
        self.assertEqual(self.migration().down_revision, "b2d4f6a8c0e1")

    def test_it_is_the_only_head(self):
        versions = ROOT / "src/models/alembic/versions"
        revisions = {}
        parents = set()
        for path in versions.glob("*.py"):
            spec = importlib.util.spec_from_file_location(path.stem, path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            revisions[module.revision] = path.name
            down = module.down_revision
            if isinstance(down, (list, tuple)):
                parents.update(down)
            elif down:
                parents.add(down)
        self.assertEqual(set(revisions) - parents, {"c3e5a7b9d1f2"})

    def test_it_upgrades_and_downgrades(self):
        import sqlalchemy as sa
        from alembic.migration import MigrationContext
        from alembic.operations import Operations

        migration = self.migration()
        engine = sa.create_engine("sqlite://")
        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    "CREATE TABLE companies (id INTEGER PRIMARY KEY, "
                    "owner_id INTEGER, name VARCHAR(255) NOT NULL)"
                )
            )
            conn.execute(sa.text("INSERT INTO companies VALUES (1, 1, 'Clinic')"))
            conn.execute(
                sa.text(
                    "CREATE TABLE monthly_ideas (id INTEGER PRIMARY KEY, "
                    "company_id INTEGER NOT NULL, month_start DATETIME NOT NULL)"
                )
            )
            conn.execute(sa.text("INSERT INTO monthly_ideas VALUES (1, 1, '2026-12-01')"))
            with Operations.context(MigrationContext.configure(conn)):
                migration.upgrade()
            company_columns = [
                row[1] for row in conn.execute(sa.text("PRAGMA table_info(companies)"))
            ]
            monthly_columns = [
                row[1]
                for row in conn.execute(sa.text("PRAGMA table_info(monthly_ideas)"))
            ]
            for name in (
                "cases_seen",
                "tone",
                "on_camera",
                "permanent_answered_at",
                "credentials",
            ):
                self.assertIn(name, company_columns)
            for name in ("repeated_cases", "story_to_tell"):
                self.assertIn(name, monthly_columns)
            self.assertEqual(
                conn.execute(sa.text("SELECT name FROM companies")).scalar(), "Clinic"
            )
            with Operations.context(MigrationContext.configure(conn)):
                migration.downgrade()
            company_columns = [
                row[1] for row in conn.execute(sa.text("PRAGMA table_info(companies)"))
            ]
            self.assertNotIn("permanent_answered_at", company_columns)


if __name__ == "__main__":
    unittest.main()
