<?php

declare(strict_types=1);

namespace PakGeoData;

use PakGeoData\Models\Institution;

final class InstitutionsSearch
{
    /**
     * @var array<string, array{instSet: array<int|string, string>, instList: array<string>, allSet: array<int|string, string>, allList: array<string>}>|null
     */
    private static ?array $tokenIndex = null;

    private function __construct() {}

    /**
     * @return array{instSet: array<int|string, string>, instList: array<string>, allSet: array<int|string, string>, allList: array<string>}
     */
    private static function getTokenIndexFor(Institution $inst): array
    {
        if (self::$tokenIndex === null) {
            self::$tokenIndex = [];
        }
        $idKey = strtolower($inst->id);
        if (isset(self::$tokenIndex[$idKey])) {
            return self::$tokenIndex[$idKey];
        }

        $instSet = [];
        foreach (self::tokenize(self::normalizeQuery($inst->id)) as $t) {
            $instSet[$t] = $t;
        }
        foreach (self::tokenize(self::normalizeQuery($inst->name)) as $t) {
            $instSet[$t] = $t;
        }
        foreach ($inst->aliases as $a) {
            foreach (self::tokenize(self::normalizeQuery($a)) as $t) {
                $instSet[$t] = $t;
            }
        }

        $allSet = $instSet;
        if ($inst->cityId !== null) {
            foreach (self::tokenize(self::normalizeQuery($inst->cityId)) as $t) {
                $allSet[$t] = $t;
            }
        }
        foreach ($inst->branches as $b) {
            foreach (self::tokenize(self::normalizeQuery($b->id)) as $t) {
                $allSet[$t] = $t;
            }
            foreach (self::tokenize(self::normalizeQuery($b->name)) as $t) {
                $allSet[$t] = $t;
            }
            foreach (self::tokenize(self::normalizeQuery($b->cityId)) as $t) {
                $allSet[$t] = $t;
            }
            foreach ($b->aliases as $a) {
                foreach (self::tokenize(self::normalizeQuery($a)) as $t) {
                    $allSet[$t] = $t;
                }
            }
        }

        $entry = [
            'instSet' => $instSet,
            'instList' => array_values($instSet),
            'allSet' => $allSet,
            'allList' => array_values($allSet),
        ];
        self::$tokenIndex[$idKey] = $entry;
        return $entry;
    }

    /**
     * Searches Pakistani educational institutions by name, acronym/alias, or branch.
     *
     * @return array<Institution>
     */
    public static function searchInstitutions(
        string $query,
        ?string $category = null,
        ?string $cityId = null,
        int $limit = 20,
        ?string $provinceId = null
    ): array {
        $q = self::normalizeQuery($query);
        if ($q === '' || $limit <= 0) {
            return [];
        }

        $candidates = $category !== null && trim($category) !== ''
            ? PakGeoData::getInstitutionsByCategory($category)
            : PakGeoData::getAllInstitutions();

        if ($cityId !== null && trim($cityId) !== '') {
            $cKey = strtolower(trim($cityId));
            $candidates = array_values(array_filter(
                $candidates,
                static function (Institution $inst) use ($cKey): bool {
                    if ($inst->cityId !== null && strtolower($inst->cityId) === $cKey) {
                        return true;
                    }
                    foreach ($inst->branches as $b) {
                        if (strtolower($b->cityId) === $cKey) {
                            return true;
                        }
                    }
                    return false;
                }
            ));
        }

        if ($provinceId !== null && trim($provinceId) !== '') {
            $pKey = strtolower(trim($provinceId));
            $candidates = array_values(array_filter(
                $candidates,
                static function (Institution $inst) use ($pKey): bool {
                    if ($inst->provinceId !== null && strtolower($inst->provinceId) === $pKey) {
                        return true;
                    }
                    foreach ($inst->branches as $b) {
                        if (strtolower($b->provinceId) === $pKey) {
                            return true;
                        }
                    }
                    return false;
                }
            ));
        }

        $qTokens = self::tokenize($q);
        $scored = [];

        foreach ($candidates as $inst) {
            $score = self::scoreInstitution($inst, $q, $qTokens);
            if ($score > 0) {
                $scored[] = ['inst' => $inst, 'score' => $score];
            }
        }

        usort(
            $scored,
            static function (array $a, array $b): int {
                if ($b['score'] !== $a['score']) {
                    return $b['score'] <=> $a['score'];
                }
                return strcmp($a['inst']->id, $b['inst']->id);
            }
        );

        $slice = array_slice($scored, 0, $limit);
        return array_map(static fn(array $item): Institution => $item['inst'], $slice);
    }

    private static function normalizeQuery(string $text): string
    {
        $lower = strtolower(trim($text));
        return (string) preg_replace('/\s+/', ' ', $lower);
    }

    /**
     * @return array<string>
     */
    private static function tokenize(string $text): array
    {
        $parts = preg_split('/[^a-z0-9]+/', $text) ?: [];
        return array_values(array_filter($parts, static fn(string $t): bool => $t !== ''));
    }

    private static function tokenMaxDist(int $len): int
    {
        if ($len <= 3) {
            return 0;
        }
        if ($len <= 5) {
            return 1;
        }
        if ($len <= 8) {
            return 2;
        }
        return 3;
    }

    /**
     * @param array<string> $qTokens
     * @param array<int|string, string> $candTokenSet
     * @param array<string> $candTokens
     */
    private static function matchTokensFuzzy(
        array $qTokens,
        array $candTokenSet,
        array $candTokens
    ): int {
        $totalPenalty = 0;
        $cleanMatches = 0;

        foreach ($qTokens as $qTok) {
            if (isset($candTokenSet[$qTok])) {
                $bestDist = 0;
            } else {
                $prefixMatch = false;
                foreach ($candTokens as $cTok) {
                    if (str_starts_with($cTok, $qTok)) {
                        $prefixMatch = true;
                        break;
                    }
                }
                if ($prefixMatch) {
                    $bestDist = 0;
                } else {
                    $qLen = strlen($qTok);
                    $maxDist = self::tokenMaxDist($qLen);
                    if ($maxDist === 0) {
                        return -1;
                    }
                    $bestDist = $maxDist + 1;
                    foreach ($candTokens as $cTok) {
                        if (abs(strlen($cTok) - $qLen) > $maxDist) {
                            continue;
                        }
                        $dist = levenshtein($qTok, $cTok);
                        if ($dist < $bestDist) {
                            $bestDist = $dist;
                            if ($bestDist === 1) {
                                break;
                            }
                        }
                    }
                    if ($bestDist > $maxDist) {
                        return -1;
                    }
                }
            }

            $totalPenalty += $bestDist;
            if ($bestDist <= 1) {
                $cleanMatches += 1;
            }
        }

        $requiredClean = intdiv(count($qTokens) + 1, 2);
        if ($cleanMatches < $requiredClean) {
            return -1;
        }

        return $totalPenalty;
    }

    /**
     * @param array<string> $qTokens
     */
    private static function scoreInstitution(Institution $inst, string $q, array $qTokens): int
    {
        $normId = self::normalizeQuery($inst->id);
        $normName = self::normalizeQuery($inst->name);
        $normAliases = array_map([self::class, 'normalizeQuery'], $inst->aliases);

        $score = 0;

        // Tier 1: Exact ID or alias match
        if ($normId === $q || in_array($q, $normAliases, true)) {
            $score = 100;
        }

        // Tier 2: Exact canonical name match
        if ($score < 95 && $normName === $q) {
            $score = 95;
        }

        // Tier 3: Exact branch ID, branch name, or branch alias match
        if ($score < 92) {
            foreach ($inst->branches as $b) {
                if (
                    self::normalizeQuery($b->id) === $q ||
                    self::normalizeQuery($b->name) === $q
                ) {
                    $score = 92;
                    break;
                }
                foreach ($b->aliases as $a) {
                    if (self::normalizeQuery($a) === $q) {
                        $score = 92;
                        break 2;
                    }
                }
            }
        }

        // Tier 4: Prefix match on institution name or aliases
        if ($score < 85) {
            if (str_starts_with($normName, $q)) {
                $score = 85;
            } else {
                foreach ($normAliases as $a) {
                    if (str_starts_with($a, $q)) {
                        $score = 85;
                        break;
                    }
                }
            }
        }

        // Tier 5: Prefix match on branch name or branch aliases
        if ($score < 80) {
            foreach ($inst->branches as $b) {
                if (str_starts_with(self::normalizeQuery($b->name), $q)) {
                    $score = 80;
                    break;
                }
                foreach ($b->aliases as $a) {
                    if (str_starts_with(self::normalizeQuery($a), $q)) {
                        $score = 80;
                        break 2;
                    }
                }
            }
        }

        // Tier 6: Substring match on institution name or aliases
        if ($score < 75) {
            if (str_contains($normName, $q)) {
                $score = 75;
            } else {
                foreach ($normAliases as $a) {
                    if (str_contains($a, $q)) {
                        $score = 75;
                        break;
                    }
                }
            }
        }

        // Tier 7: Substring match on branch name or branch aliases
        if ($score < 72) {
            foreach ($inst->branches as $b) {
                if (str_contains(self::normalizeQuery($b->name), $q)) {
                    $score = 72;
                    break;
                }
                foreach ($b->aliases as $a) {
                    if (str_contains(self::normalizeQuery($a), $q)) {
                        $score = 72;
                        break 2;
                    }
                }
            }
        }

        // Tier 8: Multi-token match across institution + branches haystack
        if ($score === 0 && count($qTokens) >= 2) {
            $parts = [$normId, $normName, ...$normAliases];
            if ($inst->cityId !== null) {
                $parts[] = self::normalizeQuery($inst->cityId);
            }
            foreach ($inst->branches as $b) {
                $parts[] = self::normalizeQuery($b->id);
                $parts[] = self::normalizeQuery($b->name);
                $parts[] = self::normalizeQuery($b->cityId);
                foreach ($b->aliases as $a) {
                    $parts[] = self::normalizeQuery($a);
                }
            }
            $haystack = implode(' ', $parts);
            $allMatch = true;
            foreach ($qTokens as $tok) {
                if (!str_contains($haystack, $tok)) {
                    $allMatch = false;
                    break;
                }
            }
            if ($allMatch) {
                $score = 65;
            }
        }

        // Tier 9: Fuzzy Levenshtein fallback for queries >= 4 chars
        if ($score === 0 && strlen($q) >= 4) {
            $qLen = strlen($q);
            $maxDist = $qLen >= 7 ? 2 : 1;
            $candidates = [$normId, $normName, ...$normAliases];
            foreach ($inst->branches as $b) {
                $candidates[] = self::normalizeQuery($b->name);
                foreach ($b->aliases as $a) {
                    $candidates[] = self::normalizeQuery($a);
                }
            }
            $minDist = $maxDist + 1;
            foreach ($candidates as $cand) {
                if (abs(strlen($cand) - $qLen) > $maxDist) {
                    continue;
                }
                $dist = levenshtein($q, $cand);
                if ($dist < $minDist) {
                    $minDist = $dist;
                    if ($minDist === 1) {
                        break;
                    }
                }
            }
            if ($minDist <= $maxDist) {
                $score = 55 - $minDist * 10;
            }
        }

        // Tier 10: Token-level fuzzy fallback for multi-word queries
        if ($score === 0 && count($qTokens) >= 2) {
            $idx = self::getTokenIndexFor($inst);
            $instPenalty = self::matchTokensFuzzy($qTokens, $idx['instSet'], $idx['instList']);
            if ($instPenalty >= 0) {
                $score = max($score, max(1, 32 - $instPenalty * 3));
            }
            if ($instPenalty !== 0) {
                $allPenalty = self::matchTokensFuzzy($qTokens, $idx['allSet'], $idx['allList']);
                if ($allPenalty >= 0) {
                    $score = max($score, max(1, 30 - $allPenalty * 3));
                }
            }
        }

        return $score;
    }
}
