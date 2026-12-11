"""Offline checks for preserve-on-absent saves and the occasions step.

No network, no database: the pieces that need either are exercised through
the small pure helpers they are built from.
"""

import importlib.util
import sys
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


class MonthlyWritesTests(unittest.TestCase):
    def values(self):
        return {
            "doctor_offers": ["offer"],
            "advice_and_matters_that_most_people_find_confusing": [],
            "whats_new": "scanner",
            "offers_valid_until": date(2027, 1, 15),
            "key_message": "book early",
            "changes_from_last_month": None,
            "occasions": ["x"],
        }

    def test_no_provided_set_writes_everything(self):
        from src.services.intake import monthly_writes

        self.assertEqual(monthly_writes(None, self.values()), self.values())

    def test_absent_fields_are_not_written(self):
        from src.services.intake import monthly_writes

        writes = monthly_writes({"whats_new", "occasions"}, self.values())
        self.assertEqual(set(writes), {"whats_new", "occasions"})

    def test_empty_provided_set_writes_nothing(self):
        from src.services.intake import monthly_writes

        self.assertEqual(monthly_writes(set(), self.values()), {})

    def test_schema_reports_only_the_keys_that_were_sent(self):
        from src.schemas.companies import MonthlyIdeasRequest

        self.assertEqual(
            MonthlyIdeasRequest(whats_new="scanner").model_fields_set, {"whats_new"}
        )
        self.assertEqual(
            MonthlyIdeasRequest(
                doctor_offers=["a"],
                advice_and_matters_that_most_people_find_confusing=["b"],
            ).model_fields_set,
            {"doctor_offers", "advice_and_matters_that_most_people_find_confusing"},
        )


class CityTests(unittest.TestCase):
    def test_blank_city_becomes_none(self):
        from src.services.intake import clean_city

        self.assertIsNone(clean_city("   "))
        self.assertIsNone(clean_city(""))
        self.assertIsNone(clean_city(None))
        self.assertEqual(clean_city("  Cairo "), "Cairo")


class OccasionsTests(unittest.TestCase):
    def test_month_window_and_names(self):
        from src.services.occasions import egypt_occasions_in_month

        items = egypt_occasions_in_month(
            datetime(2026, 4, 1, tzinfo=timezone.utc), today=date(2026, 4, 1)
        )
        dates = [item["date"] for item in items]
        self.assertIn("2026-04-13", dates)  # Sham El Nessim
        self.assertEqual(dates, sorted(dates))
        for item in items:
            self.assertEqual(set(item), {"date", "name", "name_ar", "value"})
            self.assertTrue(item["value"].endswith(": " + item["name"]))
            self.assertTrue(item["name"].isascii())
            self.assertTrue(any("\u0600" <= char <= "\u06ff" for char in item["name_ar"]))

        sham = next(item for item in items if item["date"] == "2026-04-13")
        self.assertEqual(sham["name_ar"], "عيد شم النسيم")
        self.assertEqual(sham["value"], "Monday, April 13, 2026: Spring Festival")

    def test_arabic_comes_from_our_table_not_the_package(self):
        # The installed package decides its own default language, and which
        # translations it ships, so a version can hand back English names only.
        # The Arabic the doctor reads must not depend on that.
        from src.services import occasions as mod

        english_only = {
            date(2026, 4, 13): "Spring Festival",
            date(2026, 4, 25): "Sinai Liberation Day",
        }

        def fake_egypt(years, language=None):
            return dict(english_only) if language else english_only

        original = mod._egypt
        mod._egypt = fake_egypt
        try:
            items = mod.egypt_occasions_in_month(
                datetime(2026, 4, 1, tzinfo=timezone.utc), today=date(2026, 4, 1)
            )
        finally:
            mod._egypt = original

        by_date = {item["date"]: item for item in items}
        self.assertEqual(by_date["2026-04-13"]["name_ar"], "عيد شم النسيم")
        self.assertEqual(by_date["2026-04-25"]["name_ar"], "عيد تحرير سيناء")
        self.assertEqual(
            by_date["2026-04-13"]["value"], "Monday, April 13, 2026: Spring Festival"
        )

    def test_unknown_holiday_falls_back_to_the_package_then_to_english(self):
        from src.services.occasions import arabic_name

        self.assertEqual(arabic_name("Spring Festival", "anything"), "عيد شم النسيم")
        self.assertEqual(arabic_name("Brand New Holiday", "عطلة جديدة"), "عطلة جديدة")
        self.assertEqual(arabic_name("Brand New Holiday", None), "Brand New Holiday")

    def test_past_days_of_the_current_month_are_dropped(self):
        from src.services.occasions import egypt_occasions_in_month

        items = egypt_occasions_in_month(
            datetime(2026, 4, 1, tzinfo=timezone.utc), today=date(2026, 4, 20)
        )
        self.assertNotIn("2026-04-13", [item["date"] for item in items])

    def test_other_months_are_not_trimmed(self):
        from src.services.occasions import egypt_occasions_in_month

        items = egypt_occasions_in_month(
            datetime(2027, 1, 1, tzinfo=timezone.utc), today=date(2026, 12, 6)
        )
        self.assertIn("2027-01-07", [item["date"] for item in items])


class OccasionSelectionTests(unittest.TestCase):
    def doctor(self):
        from src.models.enums import DoctorLanguage, DoctorSpecialization

        return SimpleNamespace(
            id="00000000-0000-0000-0000-000000000001",
            name="Clinic",
            city="Cairo",
            doctor_specialization=DoctorSpecialization.DENTISTRY,
            language=DoctorLanguage.EN,
            picture_path="p",
            audiences=[],
            types_of_medical_procedures=[],
            strengths=[],
            designs_per_month=4,
        )

    def monthly(self, occasions):
        return SimpleNamespace(
            doctor_offers=[],
            advice_and_matters_that_most_people_find_confusing=[],
            whats_new=None,
            offers_valid_until=None,
            key_message=None,
            changes_from_last_month=None,
            occasions=occasions,
        )

    def test_saved_selection_replaces_the_calendar(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(self.doctor(), self.monthly(["Eid"]))
        self.assertEqual(context.upcoming_occasions, ["Eid"])

    def test_empty_selection_means_none_this_month(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(self.doctor(), self.monthly([]))
        self.assertEqual(context.upcoming_occasions, [])

    def test_no_selection_falls_back_to_the_calendar(self):
        from src.controllers.common import build_doctor_context

        context = build_doctor_context(self.doctor(), self.monthly(None))
        self.assertTrue(context.upcoming_occasions)


class WiringTests(unittest.TestCase):
    def test_route_passes_the_provided_keys(self):
        route = (ROOT / "src/routes/profile.py").read_text(encoding="utf-8")
        self.assertIn("provided=set(monthly_ideas.model_fields_set)", route)
        self.assertIn("occasions=monthly_ideas.occasions", route)

    def test_occasions_route_exists(self):
        route = (ROOT / "src/routes/overview.py").read_text(encoding="utf-8")
        self.assertIn(
            '@router.get("/occasions", response_model=OccasionsResponse)', route
        )

    def test_city_is_only_touched_when_sent(self):
        controller = (ROOT / "src/controllers/profile.py").read_text(encoding="utf-8")
        self.assertIn("if city is not None:", controller)
        self.assertIn("doctor.city = clean_city(city)", controller)


class OccasionsMigrationTests(unittest.TestCase):
    def test_reversible_on_sqlite(self):
        import sqlalchemy as sa
        from alembic.migration import MigrationContext
        from alembic.operations import Operations

        path = next(
            (ROOT / "src/models/alembic/versions").glob("b2d4f6a8c0e1_*.py")
        )
        spec = importlib.util.spec_from_file_location("occasions_migration", path)
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        self.assertEqual(migration.down_revision, "a9f3c1e7d5b2")

        engine = sa.create_engine("sqlite://")
        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    "CREATE TABLE monthly_ideas (id INTEGER PRIMARY KEY, "
                    "company_id INTEGER NOT NULL, doctor_offers JSON NOT NULL)"
                )
            )
            conn.execute(
                sa.text("INSERT INTO monthly_ideas VALUES (1, 1, '[\"offer\"]')")
            )
            with Operations.context(MigrationContext.configure(conn)):
                migration.upgrade()
            columns = [
                row[1]
                for row in conn.execute(sa.text("PRAGMA table_info(monthly_ideas)"))
            ]
            self.assertIn("occasions", columns)
            self.assertIsNone(
                conn.execute(sa.text("SELECT occasions FROM monthly_ideas")).scalar()
            )
            with Operations.context(MigrationContext.configure(conn)):
                migration.downgrade()
            self.assertNotIn(
                "occasions",
                [
                    row[1]
                    for row in conn.execute(sa.text("PRAGMA table_info(monthly_ideas)"))
                ],
            )


if __name__ == "__main__":
    unittest.main()
