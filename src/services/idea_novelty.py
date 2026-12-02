"""Keeps the planner from repeating earlier post ideas.

Free and offline: it only compares words. It does not call any model by itself.
It catches repeats and near-copies well. It can miss an idea that says the same
thing in different words, so it lowers repeats, it does not guarantee uniqueness.
"""
import logging
import re
import unicodedata
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

from sqlalchemy import select

from src.database.companies import async_session_factory
from src.models.companies import IdeasModel
from src.schemas.doctor_agent import AgentOutput

logger = logging.getLogger(__name__)

HISTORY_LIMIT = 30
SIMILARITY_THRESHOLD = 0.5
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def _words(text: str) -> set[str]:
    t = unicodedata.normalize("NFKC", text.lower()).translate(_DIGITS)
    t = re.sub("[\u064b-\u065f\u0640]", "", t)
    t = re.sub("[أإآ]", "ا", t).replace("ى", "ي").replace("ة", "ه")
    t = re.sub(r"[^\w\s]", " ", t)
    return {w for w in t.split() if len(w) > 1}


def similarity(a: str, b: str) -> float:
    wa, wb = _words(a), _words(b)
    if not wa or not wb:
        return 0.0
    return len(wa & wb) / len(wa | wb)


def too_similar(text: str, others: list[str], threshold: float = SIMILARITY_THRESHOLD) -> bool:
    return any(similarity(text, o) >= threshold for o in others)


def find_repeats(
    new_ideas: list[str], history: list[str], threshold: float = SIMILARITY_THRESHOLD
) -> list[int]:
    """Positions of ideas that match an earlier idea or an earlier idea in the same plan."""
    flagged: list[int] = []
    for i, idea in enumerate(new_ideas):
        if too_similar(idea, history, threshold) or too_similar(idea, new_ideas[:i], threshold):
            flagged.append(i)
    return flagged


def avoid_block(avoid: list[str] | None) -> str:
    if not avoid:
        return ""
    lines = "\n".join(f"- {a.strip()}" for a in avoid if a and a.strip())
    return (
        "\n\nIdeas already used in earlier plans for this doctor. Do not repeat them, "
        "and do not reuse them in different words. Choose different topics and angles:\n"
        + lines
    )


async def load_recent_ideas(company_id: UUID, limit: int = HISTORY_LIMIT) -> list[str]:
    """The last `limit` ideas the company got, newest first. Read only."""
    out: list[str] = []
    async with async_session_factory() as session:
        rows = (
            await session.execute(
                select(IdeasModel.ideas)
                .where(IdeasModel.company_id == company_id)
                .order_by(IdeasModel.created_at.desc())
                .limit(10)
            )
        ).scalars().all()
    for batch in rows:
        for idea in batch or []:
            if isinstance(idea, str) and idea.strip():
                out.append(idea)
            if len(out) >= limit:
                return out
    return out


PlanCall = Callable[..., Awaitable[AgentOutput]]


async def plan_with_novelty(
    call: PlanCall, context: Any, history: list[str]
) -> tuple[AgentOutput, str | None]:
    """Run the planner with the history in the prompt. If some ideas still repeat,
    make ONE more call and swap in fresh ideas for them. The count never changes.
    Returns (plan, note). The note is set only when something still looks repeated.
    """
    first = await call(context, avoid_ideas=history)
    flagged = find_repeats(first.ideas, history)
    if not flagged:
        return first, None

    ideas = list(first.ideas)
    types = list(first.post_types)
    retry_avoid = history + [first.ideas[i] for i in flagged]
    try:
        second = await call(context, avoid_ideas=retry_avoid)
    except Exception:
        logger.exception("planner retry failed, keeping the first plan")
        return first, _note(flagged)

    kept = [ideas[i] for i in range(len(ideas)) if i not in flagged]
    used: list[str] = []
    unfixed: list[int] = []
    for pos in flagged:
        pick = None
        for j, cand in enumerate(second.ideas):
            if cand in used or j >= len(second.post_types):
                continue
            if not too_similar(cand, history + kept + used):
                pick = j
                break
        if pick is None:
            unfixed.append(pos)
            continue
        ideas[pos] = second.ideas[pick]
        types[pos] = second.post_types[pick]
        used.append(second.ideas[pick])
    merged = AgentOutput(ideas=ideas, post_types=types)
    return merged, (_note(unfixed) if unfixed else None)


def _note(positions: list[int]) -> str:
    shown = ", ".join(str(p + 1) for p in positions)
    return f"Idea number {shown} still looks close to an earlier idea. Check it before approving."
