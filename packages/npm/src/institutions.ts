import type {
  InstitutionBranch,
  InstitutionCategory,
  InstitutionSearchOptions,
  InstitutionSector,
  PakistanInstitution
} from './types.js';
import { institutions } from './data/institutions.js';

export type {
  InstitutionBranch,
  InstitutionCategory,
  InstitutionSearchOptions,
  InstitutionSector,
  PakistanInstitution
};

interface InstitutionTokenIndex {
  instSet: Set<string>;
  instList: string[];
  allSet: Set<string>;
  allList: string[];
}

function normalizeQuery(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function tokenize(text: string): string[] {
  return text.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
}

// Pre-indexed lookup maps for O(1) lookups
const institutionByIdMap = new Map<string, PakistanInstitution>();
const institutionsByCategoryMap = new Map<string, PakistanInstitution[]>();
const institutionsByCityMap = new Map<string, PakistanInstitution[]>();
const institutionsByProvinceMap = new Map<string, PakistanInstitution[]>();
const institutionTokensByIdMap = new Map<string, InstitutionTokenIndex>();

for (const inst of institutions) {
  const idKey = inst.id.toLowerCase();
  institutionByIdMap.set(idKey, inst);

  const instSet = new Set<string>();
  for (const tok of tokenize(normalizeQuery(inst.id))) instSet.add(tok);
  for (const tok of tokenize(normalizeQuery(inst.name))) instSet.add(tok);
  for (const alias of inst.aliases) {
    for (const tok of tokenize(normalizeQuery(alias))) instSet.add(tok);
  }

  const allSet = new Set<string>(instSet);
  if (inst.cityId) {
    for (const tok of tokenize(normalizeQuery(inst.cityId))) allSet.add(tok);
  }
  for (const branch of inst.branches) {
    for (const tok of tokenize(normalizeQuery(branch.id))) allSet.add(tok);
    for (const tok of tokenize(normalizeQuery(branch.name))) allSet.add(tok);
    for (const tok of tokenize(normalizeQuery(branch.cityId))) allSet.add(tok);
    for (const alias of branch.aliases) {
      for (const tok of tokenize(normalizeQuery(alias))) allSet.add(tok);
    }
  }

  institutionTokensByIdMap.set(idKey, {
    instSet,
    instList: Array.from(instSet),
    allSet,
    allList: Array.from(allSet)
  });

  const catKey = inst.category.toLowerCase();
  const catList = institutionsByCategoryMap.get(catKey) || [];
  catList.push(inst);
  institutionsByCategoryMap.set(catKey, catList);

  const citySet = new Set<string>();
  const provSet = new Set<string>();

  if (inst.cityId) {
    citySet.add(inst.cityId.toLowerCase());
  }
  if (inst.provinceId) {
    provSet.add(inst.provinceId.toLowerCase());
  }
  for (const branch of inst.branches) {
    citySet.add(branch.cityId.toLowerCase());
    provSet.add(branch.provinceId.toLowerCase());
  }

  for (const cityKey of citySet) {
    const list = institutionsByCityMap.get(cityKey) || [];
    list.push(inst);
    institutionsByCityMap.set(cityKey, list);
  }

  for (const provKey of provSet) {
    const list = institutionsByProvinceMap.get(provKey) || [];
    list.push(inst);
    institutionsByProvinceMap.set(provKey, list);
  }
}

function tokenMaxDist(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  if (len <= 8) return 2;
  return 3;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

function matchTokensFuzzy(
  qTokens: string[],
  candTokenSet: ReadonlySet<string>,
  candTokens: readonly string[]
): number {
  let totalPenalty = 0;
  let cleanMatches = 0;

  for (const qTok of qTokens) {
    let bestDist: number;
    if (candTokenSet.has(qTok)) {
      bestDist = 0;
    } else {
      let prefixMatch = false;
      for (const cTok of candTokens) {
        if (cTok.startsWith(qTok)) {
          prefixMatch = true;
          break;
        }
      }
      if (prefixMatch) {
        bestDist = 0;
      } else {
        const qLen = qTok.length;
        const maxDist = tokenMaxDist(qLen);
        if (maxDist === 0) return -1;
        bestDist = maxDist + 1;
        for (const cTok of candTokens) {
          if (Math.abs(cTok.length - qLen) > maxDist) continue;
          const dist = levenshteinDistance(qTok, cTok);
          if (dist < bestDist) {
            bestDist = dist;
            if (bestDist === 1) break;
          }
        }
        if (bestDist > maxDist) return -1;
      }
    }

    totalPenalty += bestDist;
    if (bestDist <= 1) {
      cleanMatches += 1;
    }
  }

  const requiredClean = Math.floor((qTokens.length + 1) / 2);
  if (cleanMatches < requiredClean) {
    return -1;
  }

  return totalPenalty;
}

function scoreInstitution(
  inst: PakistanInstitution,
  q: string,
  qTokens: string[]
): number {
  const normId = normalizeQuery(inst.id);
  const normName = normalizeQuery(inst.name);
  const normAliases = inst.aliases.map(normalizeQuery);

  let score = 0;

  // Tier 1: Exact ID or alias match
  if (normId === q || normAliases.includes(q)) {
    score = Math.max(score, 100);
  }

  // Tier 2: Exact canonical name match
  if (normName === q) {
    score = Math.max(score, 95);
  }

  // Tier 3: Exact branch ID, branch name, or branch alias match
  if (score < 92) {
    for (const branch of inst.branches) {
      const bId = normalizeQuery(branch.id);
      const bName = normalizeQuery(branch.name);
      if (bId === q || bName === q) {
        score = Math.max(score, 92);
        break;
      }
      if (branch.aliases.some((a) => normalizeQuery(a) === q)) {
        score = Math.max(score, 92);
        break;
      }
    }
  }

  // Tier 4: Prefix match on institution name or aliases
  if (score < 85) {
    if (normName.startsWith(q) || normAliases.some((a) => a.startsWith(q))) {
      score = Math.max(score, 85);
    }
  }

  // Tier 5: Prefix match on branch name or branch aliases
  if (score < 80) {
    for (const branch of inst.branches) {
      if (
        normalizeQuery(branch.name).startsWith(q) ||
        branch.aliases.some((a) => normalizeQuery(a).startsWith(q))
      ) {
        score = Math.max(score, 80);
        break;
      }
    }
  }

  // Tier 6: Substring match on institution name or aliases
  if (score < 75) {
    if (normName.includes(q) || normAliases.some((a) => a.includes(q))) {
      score = Math.max(score, 75);
    }
  }

  // Tier 7: Substring match on branch name or branch aliases
  if (score < 72) {
    for (const branch of inst.branches) {
      if (
        normalizeQuery(branch.name).includes(q) ||
        branch.aliases.some((a) => normalizeQuery(a).includes(q))
      ) {
        score = Math.max(score, 72);
        break;
      }
    }
  }

  // Tier 8: Multi-token match across institution + branches haystack
  if (score === 0 && qTokens.length >= 2) {
    const haystackParts: string[] = [normId, normName, ...normAliases];
    if (inst.cityId) haystackParts.push(normalizeQuery(inst.cityId));
    for (const branch of inst.branches) {
      haystackParts.push(
        normalizeQuery(branch.id),
        normalizeQuery(branch.name),
        normalizeQuery(branch.cityId),
        ...branch.aliases.map(normalizeQuery)
      );
    }
    const haystack = haystackParts.join(' ');
    if (qTokens.every((tok) => haystack.includes(tok))) {
      score = 65;
    }
  }

  // Tier 9: Fuzzy Levenshtein fallback for queries >= 4 chars
  if (score === 0 && q.length >= 4) {
    const maxDist = q.length >= 7 ? 2 : 1;
    const candidates: string[] = [normId, normName, ...normAliases];
    for (const branch of inst.branches) {
      candidates.push(normalizeQuery(branch.name), ...branch.aliases.map(normalizeQuery));
    }
    let minDist = maxDist + 1;
    for (const cand of candidates) {
      if (Math.abs(cand.length - q.length) > maxDist) continue;
      const dist = levenshteinDistance(q, cand);
      if (dist < minDist) {
        minDist = dist;
        if (minDist === 1) break;
      }
    }
    if (minDist <= maxDist) {
      score = 55 - minDist * 10;
    }
  }

  // Tier 10: Token-level fuzzy fallback for multi-word queries
  if (score === 0 && qTokens.length >= 2) {
    const idx = institutionTokensByIdMap.get(inst.id.toLowerCase());
    if (idx) {
      const instPenalty = matchTokensFuzzy(qTokens, idx.instSet, idx.instList);
      if (instPenalty >= 0) {
        score = Math.max(score, Math.max(1, 32 - instPenalty * 3));
      }
      if (instPenalty !== 0) {
        const allPenalty = matchTokensFuzzy(qTokens, idx.allSet, idx.allList);
        if (allPenalty >= 0) {
          score = Math.max(score, Math.max(1, 30 - allPenalty * 3));
        }
      }
    }
  }

  return score;
}

/**
 * Returns all verified Pakistani educational institutions (schools, colleges, and universities).
 */
export function getAllInstitutions(): PakistanInstitution[] {
  return [...institutions];
}

/**
 * Finds an educational institution by its canonical slug identifier (e.g. "lums", "nust", "smiu", "the-city-school").
 */
export function getInstitutionById(id: string): PakistanInstitution | undefined {
  if (typeof id !== 'string') return undefined;
  return institutionByIdMap.get(id.toLowerCase().trim());
}

/**
 * Returns all verified educational institutions matching a category ("school", "college", or "university").
 */
export function getInstitutionsByCategory(category: InstitutionCategory): PakistanInstitution[] {
  if (typeof category !== 'string') return [];
  return [...(institutionsByCategoryMap.get(category.toLowerCase().trim()) || [])];
}

/**
 * Returns all educational institutions located in or operating a branch/campus in the specified city.
 */
export function getInstitutionsByCity(cityId: string): PakistanInstitution[] {
  if (typeof cityId !== 'string') return [];
  return [...(institutionsByCityMap.get(cityId.toLowerCase().trim()) || [])];
}

/**
 * Returns all educational institutions located in or operating a branch/campus in the specified province.
 */
export function getInstitutionsByProvince(provinceId: string): PakistanInstitution[] {
  if (typeof provinceId !== 'string') return [];
  return [...(institutionsByProvinceMap.get(provinceId.toLowerCase().trim()) || [])];
}

/**
 * Returns all verified branches or campuses for a given institution identifier.
 */
export function getBranchesByInstitution(institutionId: string): InstitutionBranch[] {
  const inst = getInstitutionById(institutionId);
  if (!inst) return [];
  return [...inst.branches];
}

/**
 * Searches Pakistani educational institutions by name, acronym/alias, branch/campus name, or branch alias.
 * Supports optional filtering by category, cityId, provinceId, and result limit.
 */
export function searchInstitutions(
  query: string,
  options: InstitutionSearchOptions = {}
): PakistanInstitution[] {
  if (typeof query !== 'string') return [];
  const q = normalizeQuery(query);
  if (!q) return [];

  const limit = options.limit ?? 20;
  if (limit <= 0) return [];

  let candidates: readonly PakistanInstitution[] = institutions;

  if (options.category) {
    candidates = institutionsByCategoryMap.get(options.category.toLowerCase().trim()) || [];
  }

  if (options.cityId) {
    const cKey = options.cityId.toLowerCase().trim();
    candidates = candidates.filter(
      (inst) =>
        inst.cityId?.toLowerCase() === cKey ||
        inst.branches.some((b) => b.cityId.toLowerCase() === cKey)
    );
  }

  if (options.provinceId) {
    const pKey = options.provinceId.toLowerCase().trim();
    candidates = candidates.filter(
      (inst) =>
        inst.provinceId?.toLowerCase() === pKey ||
        inst.branches.some((b) => b.provinceId.toLowerCase() === pKey)
    );
  }

  const qTokens = tokenize(q);
  const scored: Array<{ inst: PakistanInstitution; score: number }> = [];

  for (const inst of candidates) {
    const score = scoreInstitution(inst, q, qTokens);
    if (score > 0) {
      scored.push({ inst, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.inst.id.localeCompare(b.inst.id);
  });

  return scored.slice(0, limit).map((item) => item.inst);
}
