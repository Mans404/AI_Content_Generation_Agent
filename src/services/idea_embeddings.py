"""Planner novelty part 2: catches ideas that repeat an earlier idea in different words.

Adds an embedding check on top of the free word check (idea_novelty.py).
- One embedding request for the history plus the new ideas, and at most one more
  for the replacement ideas. Text only, a few thousand tokens, a fraction of a cent.
- Nothing is stored. Vectors live in memory for the one planning call.
- If the embedding service fails for any reason, it falls back to the word check
  alone, the same as part 1. A planning run never fails because of this file.
"""
import logging
import math
import os
from collections.abc import Awaitable, Callable
from typing import Any

import httpx

from src.schemas.doctor_agent import AgentOutput
from src.services.idea_novelty import _note, find_repeats, too_similar

logger = logging.getLogger(__name__)

EMBEDDINGS_URL = "https://openrouter.ai/api/v1/embeddings"
DEFAULT_MODEL = "openai/text-embedding-3-small"
EMBEDDING_THRESHOLD = 0.70
MAX_TEXTS = 200
_TRANSPORT: httpx.AsyncBaseTransport | None = None  # tests only

Embed = Callable[[list[str]], Awaitable[list[list[float]]]]


async def openrouter_embed(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    if len(texts) > MAX_TEXTS:
        raise ValueError(f"too many texts to embed ({len(texts)})")
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        raise RuntimeError("OPENROUTER_API_KEY is not set")
    model = os.getenv("EMBEDDING_MODEL", DEFAULT_MODEL)
    async with httpx.AsyncClient(timeout=20, transport=_TRANSPORT) as client:
        response = await client.post(
            EMBEDDINGS_URL,
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={"model": model, "input": texts},
        )
    if response.is_error:
        raise RuntimeError(f"embeddings request failed with status {response.status_code}")
    data = response.json().get("data")
    if not isinstance(data, list) or len(data) != len(texts):
        raise RuntimeError("embeddings answer has the wrong size")
    ordered = sorted(data, key=lambda d: d["index"])
    vectors = [d["embedding"] for d in ordered]
    if any(not isinstance(v, list) or not v for v in vectors):
        raise RuntimeError("embeddings answer has an empty vector")
    return vectors


def cosine(u: list[float], v: list[float]) -> float:
    nu = math.sqrt(sum(x * x for x in u))
    nv = math.sqrt(sum(y * y for y in v))
    if nu == 0 or nv == 0 or len(u) != len(v):
        return 0.0
    return sum(x * y for x, y in zip(u, v)) / (nu * nv)


def _close(vec: list[float], others: list[list[float]], threshold: float) -> bool:
    return any(cosine(vec, o) >= threshold for o in others)


async def plan_with_embeddings(
    call: Callable[..., Awaitable[AgentOutput]],
    context: Any,
    history: list[str],
    embed: Embed = openrouter_embed,
    threshold: float = EMBEDDING_THRESHOLD,
) -> tuple[AgentOutput, str | None]:
    """Same contract as plan_with_novelty: (plan, note). One planner retry at most."""
    first = await call(context, avoid_ideas=history)
    flagged = set(find_repeats(first.ideas, history))

    hist_vecs: list[list[float]] = []
    new_vecs: list[list[float]] = []
    emb_ok = True
    try:
        vecs = await embed(history + first.ideas)
        hist_vecs, new_vecs = vecs[: len(history)], vecs[len(history):]
        if len(new_vecs) != len(first.ideas):
            raise RuntimeError("wrong number of vectors")
        for i, v in enumerate(new_vecs):
            if _close(v, hist_vecs, threshold) or _close(v, new_vecs[:i], threshold):
                flagged.add(i)
    except Exception as exc:
        emb_ok = False
        logger.warning("embedding check skipped, word check only: %s", type(exc).__name__)

    if not flagged:
        return first, None
    order = sorted(flagged)

    ideas = list(first.ideas)
    types = list(first.post_types)
    try:
        second = await call(context, avoid_ideas=history + [first.ideas[i] for i in order])
    except Exception:
        logger.exception("planner retry failed, keeping the first plan")
        return first, _note(order)

    cand_vecs: list[list[float]] = []
    if emb_ok:
        try:
            cand_vecs = await embed(second.ideas)
            if len(cand_vecs) != len(second.ideas):
                raise RuntimeError("wrong number of vectors")
        except Exception as exc:
            emb_ok = False
            logger.warning("embedding of replacements skipped: %s", type(exc).__name__)

    kept_idx = [i for i in range(len(ideas)) if i not in flagged]
    kept_text = [ideas[i] for i in kept_idx]
    kept_vecs = [new_vecs[i] for i in kept_idx] if emb_ok else []
    used_idx: list[int] = []
    unfixed: list[int] = []
    for pos in order:
        pick = None
        for j, cand in enumerate(second.ideas):
            if j in used_idx or j >= len(second.post_types):
                continue
            used_text = [second.ideas[u] for u in used_idx]
            if too_similar(cand, history + kept_text + used_text):
                continue
            if emb_ok:
                pool = hist_vecs + kept_vecs + [cand_vecs[u] for u in used_idx]
                if _close(cand_vecs[j], pool, threshold):
                    continue
            pick = j
            break
        if pick is None:
            unfixed.append(pos)
            continue
        ideas[pos] = second.ideas[pick]
        types[pos] = second.post_types[pick]
        used_idx.append(pick)
    merged = AgentOutput(ideas=ideas, post_types=types)
    return merged, (_note(unfixed) if unfixed else None)
