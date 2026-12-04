"""Lookups and search utilities for Pakistan educational institutions.

Lazy-loaded from bundled JSON datasets with zero external runtime dependencies.
"""

import json
import re
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from .models import InstitutionBranch, PakistanInstitution

_DATA_DIR = Path(__file__).resolve().parent / "data"

_loaded: bool = False
_institutions: List[PakistanInstitution] = []
_institution_by_id: Dict[str, PakistanInstitution] = {}
_institutions_by_category: Dict[str, List[PakistanInstitution]] = {}
_institutions_by_city: Dict[str, List[PakistanInstitution]] = {}
_institutions_by_province: Dict[str, List[PakistanInstitution]] = {}
_institution_tokens_by_id: Dict[
    str, Tuple[Set[str], List[str], Set[str], List[str]]
] = {}


def _ensure_loaded() -> None:
    global _loaded
    if _loaded:
        return

    inst_dir = _DATA_DIR / "institutions"
    if inst_dir.is_dir():
        for file_path in sorted(inst_dir.glob("*.json")):
            raw_list = json.loads(file_path.read_text(encoding="utf-8"))
            for item in raw_list:
                branches = [
                    InstitutionBranch(
                        id=str(b["id"]),
                        name=str(b["name"]),
                        city_id=str(b["cityId"]),
                        province_id=str(b["provinceId"]),
                        aliases=list(b.get("aliases") or []),
                    )
                    for b in (item.get("branches") or [])
                ]
                inst = PakistanInstitution(
                    id=str(item["id"]),
                    name=str(item["name"]),
                    category=str(item["category"]),
                    sector=item.get("sector"),
                    city_id=item.get("cityId"),
                    province_id=item.get("provinceId"),
                    aliases=list(item.get("aliases") or []),
                    branches=branches,
                )
                _institutions.append(inst)
                id_key = inst.id.lower()
                _institution_by_id[id_key] = inst

                inst_set: Set[str] = set()
                inst_set.update(_tokenize(_normalize_query(inst.id)))
                inst_set.update(_tokenize(_normalize_query(inst.name)))
                for alias in inst.aliases:
                    inst_set.update(_tokenize(_normalize_query(alias)))

                all_set: Set[str] = set(inst_set)
                if inst.city_id:
                    all_set.update(_tokenize(_normalize_query(inst.city_id)))
                for b in branches:
                    all_set.update(_tokenize(_normalize_query(b.id)))
                    all_set.update(_tokenize(_normalize_query(b.name)))
                    all_set.update(_tokenize(_normalize_query(b.city_id)))
                    for alias in b.aliases:
                        all_set.update(_tokenize(_normalize_query(alias)))

                _institution_tokens_by_id[id_key] = (
                    inst_set,
                    list(inst_set),
                    all_set,
                    list(all_set),
                )

                cat_key = inst.category.lower()
                _institutions_by_category.setdefault(cat_key, []).append(inst)

                city_keys: Set[str] = set()
                prov_keys: Set[str] = set()
                if inst.city_id:
                    city_keys.add(inst.city_id.lower())
                if inst.province_id:
                    prov_keys.add(inst.province_id.lower())
                for b in branches:
                    city_keys.add(b.city_id.lower())
                    prov_keys.add(b.province_id.lower())

                for ck in city_keys:
                    _institutions_by_city.setdefault(ck, []).append(inst)
                for pk in prov_keys:
                    _institutions_by_province.setdefault(pk, []).append(inst)

    _loaded = True


def _normalize_query(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def _tokenize(text: str) -> List[str]:
    return [t for t in re.split(r"[^a-z0-9]+", text) if t]


def _token_max_dist(length: int) -> int:
    if length <= 3:
        return 0
    if length <= 5:
        return 1
    if length <= 8:
        return 2
    return 3


def _levenshtein_distance(a: str, b: str) -> int:
    m, n = len(a), len(b)
    if m == 0:
        return n
    if n == 0:
        return m

    prev = list(range(n + 1))
    curr = [0] * (n + 1)

    for i in range(1, m + 1):
        curr[0] = i
        ca = a[i - 1]
        for j in range(1, n + 1):
            cost = 0 if ca == b[j - 1] else 1
            curr[j] = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
        prev, curr = curr, prev

    return prev[n]


def _match_tokens_fuzzy(
    q_tokens: List[str], cand_token_set: Set[str], cand_tokens: List[str]
) -> int:
    total_penalty = 0
    clean_matches = 0

    for q_tok in q_tokens:
        if q_tok in cand_token_set:
            best_dist = 0
        elif any(c_tok.startswith(q_tok) for c_tok in cand_tokens):
            best_dist = 0
        else:
            q_len = len(q_tok)
            max_dist = _token_max_dist(q_len)
            if max_dist == 0:
                return -1
            best_dist = max_dist + 1
            for c_tok in cand_tokens:
                if abs(len(c_tok) - q_len) > max_dist:
                    continue
                dist = _levenshtein_distance(q_tok, c_tok)
                if dist < best_dist:
                    best_dist = dist
                    if best_dist == 1:
                        break
            if best_dist > max_dist:
                return -1

        total_penalty += best_dist
        if best_dist <= 1:
            clean_matches += 1

    required_clean = (len(q_tokens) + 1) // 2
    if clean_matches < required_clean:
        return -1

    return total_penalty


def _score_institution(inst: PakistanInstitution, q: str, q_tokens: List[str]) -> int:
    norm_id = _normalize_query(inst.id)
    norm_name = _normalize_query(inst.name)
    norm_aliases = [_normalize_query(a) for a in inst.aliases]

    score = 0

    # Tier 1: Exact ID or alias match
    if norm_id == q or q in norm_aliases:
        score = max(score, 100)

    # Tier 2: Exact canonical name match
    if norm_name == q:
        score = max(score, 95)

    # Tier 3: Exact branch ID, branch name, or branch alias match
    if score < 92:
        for b in inst.branches:
            if (
                _normalize_query(b.id) == q
                or _normalize_query(b.name) == q
                or any(_normalize_query(a) == q for a in b.aliases)
            ):
                score = max(score, 92)
                break

    # Tier 4: Prefix match on institution name or aliases
    if score < 85:
        if norm_name.startswith(q) or any(a.startswith(q) for a in norm_aliases):
            score = max(score, 85)

    # Tier 5: Prefix match on branch name or branch aliases
    if score < 80:
        for b in inst.branches:
            if _normalize_query(b.name).startswith(q) or any(
                _normalize_query(a).startswith(q) for a in b.aliases
            ):
                score = max(score, 80)
                break

    # Tier 6: Substring match on institution name or aliases
    if score < 75:
        if q in norm_name or any(q in a for a in norm_aliases):
            score = max(score, 75)

    # Tier 7: Substring match on branch name or branch aliases
    if score < 72:
        for b in inst.branches:
            if q in _normalize_query(b.name) or any(
                q in _normalize_query(a) for a in b.aliases
            ):
                score = max(score, 72)
                break

    # Tier 8: Multi-token match across institution + branches haystack
    if score == 0 and len(q_tokens) >= 2:
        haystack_parts = [norm_id, norm_name, *norm_aliases]
        if inst.city_id:
            haystack_parts.append(_normalize_query(inst.city_id))
        for b in inst.branches:
            haystack_parts.extend(
                [
                    _normalize_query(b.id),
                    _normalize_query(b.name),
                    _normalize_query(b.city_id),
                    *[_normalize_query(a) for a in b.aliases],
                ]
            )
        haystack = " ".join(haystack_parts)
        if all(tok in haystack for tok in q_tokens):
            score = 65

    # Tier 9: Fuzzy Levenshtein fallback for queries >= 4 chars
    if score == 0 and len(q) >= 4:
        max_dist = 2 if len(q) >= 7 else 1
        candidates = [norm_id, norm_name, *norm_aliases]
        for b in inst.branches:
            candidates.append(_normalize_query(b.name))
            candidates.extend(_normalize_query(a) for a in b.aliases)
        min_dist = max_dist + 1
        for cand in candidates:
            if abs(len(cand) - len(q)) > max_dist:
                continue
            dist = _levenshtein_distance(q, cand)
            if dist < min_dist:
                min_dist = dist
                if min_dist == 1:
                    break
        if min_dist <= max_dist:
            score = 55 - min_dist * 10

    # Tier 10: Token-level fuzzy fallback for multi-word queries
    if score == 0 and len(q_tokens) >= 2:
        idx = _institution_tokens_by_id.get(inst.id.lower())
        if idx is not None:
            inst_set, inst_list, all_set, all_list = idx
            inst_penalty = _match_tokens_fuzzy(q_tokens, inst_set, inst_list)
            if inst_penalty >= 0:
                score = max(score, max(1, 32 - inst_penalty * 3))
            if inst_penalty != 0:
                all_penalty = _match_tokens_fuzzy(q_tokens, all_set, all_list)
                if all_penalty >= 0:
                    score = max(score, max(1, 30 - all_penalty * 3))

    return score


def get_all_institutions() -> List[PakistanInstitution]:
    """Return all verified Pakistani educational institutions."""
    _ensure_loaded()
    return list(_institutions)


def get_institution_by_id(institution_id: str) -> Optional[PakistanInstitution]:
    """Find an educational institution by its canonical slug identifier."""
    if not isinstance(institution_id, str):
        return None
    _ensure_loaded()
    return _institution_by_id.get(institution_id.strip().lower())


def get_institutions_by_category(category: str) -> List[PakistanInstitution]:
    """Return all institutions matching a category ('school', 'college', or 'university')."""
    if not isinstance(category, str):
        return []
    _ensure_loaded()
    return list(_institutions_by_category.get(category.strip().lower(), []))


def get_institutions_by_city(city_id: str) -> List[PakistanInstitution]:
    """Return all institutions located in or operating a branch in the specified city."""
    if not isinstance(city_id, str):
        return []
    _ensure_loaded()
    return list(_institutions_by_city.get(city_id.strip().lower(), []))


def get_institutions_by_province(province_id: str) -> List[PakistanInstitution]:
    """Return all institutions located in or operating a branch in the specified province."""
    if not isinstance(province_id, str):
        return []
    _ensure_loaded()
    return list(_institutions_by_province.get(province_id.strip().lower(), []))


def get_branches_by_institution(institution_id: str) -> List[InstitutionBranch]:
    """Return all verified branches or campuses for a given institution identifier."""
    inst = get_institution_by_id(institution_id)
    if inst is None:
        return []
    return list(inst.branches)


def search_institutions(
    query: str,
    category: Optional[str] = None,
    city_id: Optional[str] = None,
    province_id: Optional[str] = None,
    limit: int = 20,
) -> List[PakistanInstitution]:
    """Search Pakistani educational institutions by name, alias, or branch."""
    if not isinstance(query, str):
        return []
    q = _normalize_query(query)
    if not q or limit <= 0:
        return []

    _ensure_loaded()

    if category:
        candidates: List[PakistanInstitution] = list(
            _institutions_by_category.get(category.strip().lower(), [])
        )
    else:
        candidates = list(_institutions)

    if city_id:
        c_key = city_id.strip().lower()
        candidates = [
            inst
            for inst in candidates
            if (inst.city_id and inst.city_id.lower() == c_key)
            or any(b.city_id.lower() == c_key for b in inst.branches)
        ]

    if province_id:
        p_key = province_id.strip().lower()
        candidates = [
            inst
            for inst in candidates
            if (inst.province_id and inst.province_id.lower() == p_key)
            or any(b.province_id.lower() == p_key for b in inst.branches)
        ]

    q_tokens = _tokenize(q)
    scored: List[Tuple[int, str, PakistanInstitution]] = []
    for inst in candidates:
        s = _score_institution(inst, q, q_tokens)
        if s > 0:
            scored.append((-s, inst.id, inst))

    scored.sort(key=lambda item: (item[0], item[1]))
    return [item[2] for item in scored[:limit]]
