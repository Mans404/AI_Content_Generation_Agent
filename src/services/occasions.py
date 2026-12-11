import re
from datetime import date, datetime
from typing import Any

import holidays

from src.services.month_window import next_month_start


def _value(day: date, name: str) -> str:
    return f"{day.strftime('%A, %B %d, %Y')}: {name}"


def _key(name: str) -> str:
    """A comparable key for a holiday name.

    Drops the qualifiers the package adds, such as "(observed)" or
    "(estimated)", and everything that is not a letter or a digit, so
    "Eid al-Fitr (estimated)" and "Eid al Fitr" land on the same key.
    """
    base = re.sub(r"\([^)]*\)", " ", name)
    base = base.replace("\u2019", "'")
    return re.sub(r"[^a-z0-9]+", " ", base.lower()).strip()


# The Arabic the doctor reads on the intake screen. The package ships its own
# translations, but which language it uses by default, which languages it has
# data for and how it spells each name changes between versions, so the Arabic
# comes from here first. Keys are the package's English names; the value is the
# Arabic label. When the package adds an Egyptian holiday, add its English name
# here with the Arabic label, and a test keeps the fallback honest until then:
# an unknown name falls back to the package's Arabic, then to the English name,
# so a new holiday still shows up, just in English until someone adds the line.
_ARABIC_NAMES: dict[str, str] = {
    _key(name): arabic
    for name, arabic in {
        "Coptic Christmas Day": "عيد الميلاد المجيد",
        "Christmas Day": "عيد الميلاد المجيد",
        "Spring Festival": "عيد شم النسيم",
        "Sham El Nessim": "عيد شم النسيم",
        "Sham El Neseem": "عيد شم النسيم",
        "Sinai Liberation Day": "عيد تحرير سيناء",
        "Labor Day": "عيد العمال",
        "Labour Day": "عيد العمال",
        "Eid al-Fitr": "عيد الفطر المبارك",
        "Eid al-Adha": "عيد الأضحى المبارك",
        "Day of Arafah": "وقفة عيد الأضحى المبارك",
        "Arafat Day": "وقفة عيد الأضحى المبارك",
        "Arafah Day": "وقفة عيد الأضحى المبارك",
        "Islamic New Year": "رأس السنة الهجرية",
        "Prophet's Birthday": "المولد النبوي الشريف",
        "Prophet Muhammad's Birthday": "المولد النبوي الشريف",
        "Mawlid": "المولد النبوي الشريف",
        "January 25th Revolution and National Police Day": "عيد الشرطة وثورة ٢٥ يناير",
        "January 25th Revolution Day": "عيد ثورة ٢٥ يناير",
        "25 January Revolution Day": "عيد ثورة ٢٥ يناير",
        "Revolution Day January 25": "عيد ثورة ٢٥ يناير",
        "June 30 Revolution Day": "عيد ثورة ٣٠ يونيو",
        "30 June Revolution Day": "عيد ثورة ٣٠ يونيو",
        "July 23 Revolution Day": "عيد ثورة ٢٣ يوليو",
        "23 July Revolution Day": "عيد ثورة ٢٣ يوليو",
        "Armed Forces Day": "عيد القوات المسلحة",
        "National Day": "العيد الوطني",
    }.items()
}


def arabic_name(english_name: str, library_arabic: str | None = None) -> str:
    """The Arabic label for one occasion.

    Our table first, so the chips do not depend on the installed package's
    translations; then the package's own Arabic; then the English name, so a
    holiday nobody has translated yet still reaches the screen.
    """
    found = _ARABIC_NAMES.get(_key(english_name))
    if found:
        return found
    if library_arabic:
        return library_arabic
    return english_name


def _egypt(years: list[int], language: str | None = None) -> Any:
    """One Egyptian calendar, in the requested language when the package has it.

    Older package versions do not accept the language argument at all, so a
    version without it still returns a calendar instead of raising.
    """
    if language:
        try:
            return holidays.Egypt(years=years, language=language)
        except (TypeError, NotImplementedError):
            pass
    return holidays.Egypt(years=years)


def egypt_occasions_in_month(
    month_start: datetime,
    today: date | None = None,
) -> list[dict[str, str]]:
    """The Egyptian occasions inside one month, ready for the intake screen.

    Past days of the current month are dropped, so the list is always
    something the doctor can still use.
    """
    current = today or datetime.now().date()
    start = month_start.date()
    end = next_month_start(month_start).date()
    years = [start.year, end.year]
    names = _egypt(years)
    english = _egypt(years, "en_US")
    arabic = _egypt(years, "ar_EG")

    out: list[dict[str, str]] = []
    for day in sorted(names):
        if day < start or day >= end:
            continue
        if (start.year, start.month) == (current.year, current.month) and day < current:
            continue
        english_name = english.get(day) or names[day]
        out.append(
            {
                "date": day.isoformat(),
                "name": english_name,
                "name_ar": arabic_name(english_name, arabic.get(day)),
                "value": _value(day, english_name),
            }
        )
    return out


def future_egypt_occasions(today: date | None = None) -> list[str]:
    current_date = today or datetime.now().date()
    years = [current_date.year, current_date.year + 1]
    names = _egypt(years)
    english = _egypt(years, "en_US")

    return [
        f"{occasion_date.strftime('%A, %B %d, %Y')}: {english.get(occasion_date) or name}"
        for occasion_date, name in sorted(names.items())
        if occasion_date >= current_date
    ]
