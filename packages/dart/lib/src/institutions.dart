/// Lookups and search utilities for Pakistan educational institutions.
library;

import 'data/institutions.dart';
import 'models.dart';

final Map<String, PakistanInstitution> _institutionById = {
  for (final inst in pakistanInstitutions) inst.id.toLowerCase(): inst,
};

final Map<String, List<PakistanInstitution>> _institutionsByCategory = () {
  final map = <String, List<PakistanInstitution>>{};
  for (final inst in pakistanInstitutions) {
    (map[inst.category.toLowerCase()] ??= []).add(inst);
  }
  return map.map((k, v) => MapEntry(k, List<PakistanInstitution>.unmodifiable(v)));
}();

final Map<String, List<PakistanInstitution>> _institutionsByCity = () {
  final map = <String, List<PakistanInstitution>>{};
  for (final inst in pakistanInstitutions) {
    final cityKeys = <String>{};
    if (inst.cityId != null && inst.cityId!.isNotEmpty) {
      cityKeys.add(inst.cityId!.toLowerCase());
    }
    for (final b in inst.branches) {
      cityKeys.add(b.cityId.toLowerCase());
    }
    for (final ck in cityKeys) {
      (map[ck] ??= []).add(inst);
    }
  }
  return map.map((k, v) => MapEntry(k, List<PakistanInstitution>.unmodifiable(v)));
}();

final Map<String, List<PakistanInstitution>> _institutionsByProvince = () {
  final map = <String, List<PakistanInstitution>>{};
  for (final inst in pakistanInstitutions) {
    final provKeys = <String>{};
    if (inst.provinceId != null && inst.provinceId!.isNotEmpty) {
      provKeys.add(inst.provinceId!.toLowerCase());
    }
    for (final b in inst.branches) {
      provKeys.add(b.provinceId.toLowerCase());
    }
    for (final pk in provKeys) {
      (map[pk] ??= []).add(inst);
    }
  }
  return map.map((k, v) => MapEntry(k, List<PakistanInstitution>.unmodifiable(v)));
}();

String _normalizeQuery(String text) =>
    text.trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');

List<String> _tokenize(String text) => text
    .split(RegExp(r'[^a-z0-9]+'))
    .where((t) => t.isNotEmpty)
    .toList(growable: false);

int _levenshtein(String a, String b) {
  final m = a.length;
  final n = b.length;
  if (m == 0) return n;
  if (n == 0) return m;

  var prev = List<int>.generate(n + 1, (j) => j);
  var curr = List<int>.filled(n + 1, 0);

  for (var i = 1; i <= m; i++) {
    curr[0] = i;
    final ca = a.codeUnitAt(i - 1);
    for (var j = 1; j <= n; j++) {
      final cost = ca == b.codeUnitAt(j - 1) ? 0 : 1;
      var minVal = prev[j] + 1;
      final ins = curr[j - 1] + 1;
      final sub = prev[j - 1] + cost;
      if (ins < minVal) minVal = ins;
      if (sub < minVal) minVal = sub;
      curr[j] = minVal;
    }
    final tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

int _scoreInstitution(PakistanInstitution inst, String q, List<String> qTokens) {
  final normId = _normalizeQuery(inst.id);
  final normName = _normalizeQuery(inst.name);
  final normAliases = inst.aliases.map(_normalizeQuery).toList(growable: false);

  var score = 0;

  // Tier 1: Exact ID or alias match
  if (normId == q || normAliases.contains(q)) {
    score = 100;
  }

  // Tier 2: Exact canonical name match
  if (score < 95 && normName == q) {
    score = 95;
  }

  // Tier 3: Exact branch ID, branch name, or branch alias match
  if (score < 92) {
    for (final b in inst.branches) {
      if (_normalizeQuery(b.id) == q ||
          _normalizeQuery(b.name) == q ||
          b.aliases.any((a) => _normalizeQuery(a) == q)) {
        score = 92;
        break;
      }
    }
  }

  // Tier 4: Prefix match on institution name or aliases
  if (score < 85) {
    if (normName.startsWith(q) || normAliases.any((a) => a.startsWith(q))) {
      score = 85;
    }
  }

  // Tier 5: Prefix match on branch name or branch aliases
  if (score < 80) {
    for (final b in inst.branches) {
      if (_normalizeQuery(b.name).startsWith(q) ||
          b.aliases.any((a) => _normalizeQuery(a).startsWith(q))) {
        score = 80;
        break;
      }
    }
  }

  // Tier 6: Substring match on institution name or aliases
  if (score < 75) {
    if (normName.contains(q) || normAliases.any((a) => a.contains(q))) {
      score = 75;
    }
  }

  // Tier 7: Substring match on branch name or branch aliases
  if (score < 72) {
    for (final b in inst.branches) {
      if (_normalizeQuery(b.name).contains(q) ||
          b.aliases.any((a) => _normalizeQuery(a).contains(q))) {
        score = 72;
        break;
      }
    }
  }

  // Tier 8: Multi-token match across institution + branches haystack
  if (score == 0 && qTokens.length >= 2) {
    final parts = <String>[normId, normName, ...normAliases];
    if (inst.cityId != null) parts.add(_normalizeQuery(inst.cityId!));
    for (final b in inst.branches) {
      parts.add(_normalizeQuery(b.id));
      parts.add(_normalizeQuery(b.name));
      parts.add(_normalizeQuery(b.cityId));
      for (final a in b.aliases) {
        parts.add(_normalizeQuery(a));
      }
    }
    final haystack = parts.join(' ');
    if (qTokens.every(haystack.contains)) {
      score = 65;
    }
  }

  // Tier 9: Fuzzy Levenshtein fallback for queries >= 4 chars
  if (score == 0 && q.length >= 4) {
    final maxDist = q.length >= 7 ? 2 : 1;
    final candidates = <String>[normId, normName, ...normAliases];
    for (final b in inst.branches) {
      candidates.add(_normalizeQuery(b.name));
      for (final a in b.aliases) {
        candidates.add(_normalizeQuery(a));
      }
    }
    var minDist = maxDist + 1;
    for (final cand in candidates) {
      if ((cand.length - q.length).abs() > maxDist) continue;
      final dist = _levenshtein(q, cand);
      if (dist < minDist) {
        minDist = dist;
        if (minDist == 1) break;
      }
    }
    if (minDist <= maxDist) {
      score = 55 - minDist * 10;
    }
  }

  return score;
}

/// Returns all verified Pakistani educational institutions.
List<PakistanInstitution> getAllInstitutions() => pakistanInstitutions;

/// Finds an educational institution by its canonical slug identifier.
PakistanInstitution? getInstitutionById(String id) =>
    _institutionById[id.trim().toLowerCase()];

/// Returns all educational institutions matching [category] ("school", "college", or "university").
List<PakistanInstitution> getInstitutionsByCategory(String category) =>
    _institutionsByCategory[category.trim().toLowerCase()] ?? const [];

/// Returns all educational institutions located in or operating a branch in [cityId].
List<PakistanInstitution> getInstitutionsByCity(String cityId) =>
    _institutionsByCity[cityId.trim().toLowerCase()] ?? const [];

/// Returns all educational institutions located in or operating a branch in [provinceId].
List<PakistanInstitution> getInstitutionsByProvince(String provinceId) =>
    _institutionsByProvince[provinceId.trim().toLowerCase()] ?? const [];

/// Returns all verified branches or campuses for a given [institutionId].
List<InstitutionBranch> getBranchesByInstitution(String institutionId) =>
    getInstitutionById(institutionId)?.branches ?? const [];

/// Searches Pakistani educational institutions by name, acronym/alias, or branch.
List<PakistanInstitution> searchInstitutions(
  String query, {
  InstitutionSearchOptions? options,
}) {
  final q = _normalizeQuery(query);
  if (q.isEmpty) return const [];

  final opts = options ?? const InstitutionSearchOptions();
  if (opts.limit <= 0) return const [];

  Iterable<PakistanInstitution> candidates = opts.category != null
      ? (_institutionsByCategory[opts.category!.trim().toLowerCase()] ?? const [])
      : pakistanInstitutions;

  if (opts.cityId != null && opts.cityId!.trim().isNotEmpty) {
    final cKey = opts.cityId!.trim().toLowerCase();
    candidates = candidates.where(
      (inst) =>
          inst.cityId?.toLowerCase() == cKey ||
          inst.branches.any((b) => b.cityId.toLowerCase() == cKey),
    );
  }

  if (opts.provinceId != null && opts.provinceId!.trim().isNotEmpty) {
    final pKey = opts.provinceId!.trim().toLowerCase();
    candidates = candidates.where(
      (inst) =>
          inst.provinceId?.toLowerCase() == pKey ||
          inst.branches.any((b) => b.provinceId.toLowerCase() == pKey),
    );
  }

  final qTokens = _tokenize(q);
  final scored = <({PakistanInstitution inst, int score})>[];

  for (final inst in candidates) {
    final s = _scoreInstitution(inst, q, qTokens);
    if (s > 0) {
      scored.add((inst: inst, score: s));
    }
  }

  scored.sort((a, b) {
    if (b.score != a.score) return b.score.compareTo(a.score);
    return a.inst.id.compareTo(b.inst.id);
  });

  return scored.take(opts.limit).map((e) => e.inst).toList(growable: false);
}
