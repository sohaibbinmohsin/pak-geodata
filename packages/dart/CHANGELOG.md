## 0.12.2

- Added Tier 10 token-level fuzzy search fallback to `searchInstitutions` across all 5 language packages so multi-word typo queries (e.g. `"sindh madarsatui islam university"`, `"beconhouse gulberg"`, `"beconhouse defense"`, `"lahor gramar"`) resolve accurately while rejecting gibberish.
- Added Riphah International University Sahiwal Campus (`riphah-sahiwal`, `cityId: "sahiwal"`, `provinceId: "punjab"`), bringing the dataset to 428 institutions and 641 campuses/branches.

## 0.12.1

- Expanded educational institutions dataset from 405 to 428 verified institutions (69 schools, 75 colleges, 284 universities) and 640 campuses/branches across Pakistan.
- Added 8 schools (American Lycetuff, ICAS, Lords International School, Message Grammar School, National Grammar School, Newlands Grammar School, SAGE, Trinity School), 7 colleges (Beaconhouse International College, Beaconhouse iQuest Programme, GIMES, Hadaf Group of Colleges, KIMS, Swedish College, Ziauddin College of Physical Therapy), and 8 universities (BNBWU, FATA University, GCWUF, GSCWU, KSBL, NFC-IET, SZABMU, University of Chenab).
- Added 69 notable campuses/branches across Beaconhouse School System & BCP (including Liberty Campus Lahore & regional/boys/girls campuses), Roots IVY (ICMS DHA Rahbar Campus), The City School (DHA Phase 6, Jhelum, DG Khan, Okara, Khanewal, KAPCO Chapter, Rawalpindi), LGS (Shahjamal, JTI, RYK, Karachi, Sargodha, Sheikhupura, Wah Cantt, DG Khan), Bahria University (Health Sciences Islamabad/Karachi & IPP Karachi), and NUST (Military College of Engineering).

## 0.12.0

- Expanded verified Pakistani cities & tehsils coverage from 79 to 136 across all 7 provinces and territories, plus 15 new colloquial city aliases (`ryk`, `dg khan`, `di khan`, `swat`, `wah`, `shaheed benazirabad`, etc.).
- Added comprehensive offline educational institutions dataset covering 405 verified Pakistani institutions (61 schools, 68 colleges, 276 HEC-recognized universities) and 571 multi-campus branches linked to verified `cityId` / `provinceId`.
- Added tree-shakeable `package:pak_geodata/institutions.dart` subpath export with `getAllInstitutions`, `getInstitutionById`, `getInstitutionsByCategory`, `getInstitutionsByCity`, `getInstitutionsByProvince`, `getBranchesByInstitution`, and `searchInstitutions`.

## 0.11.0

- Added official PHP package (`sohaibbinmohsin/pak-geodata`) with pre-compiled OPcache arrays.
- Expanded multi-language parity gate to 6 targets (Master JSON, TypeScript, Python, Go, Dart, PHP).
- Streamlined release workflow to eliminate parallel publication race conditions.
- Updated documentation and quickstarts across all five language targets.

## 0.10.1

- Add comprehensive dartdocs across all public model constructors and fields.
- Add `example/main.dart` demonstrating lookups, spatial Haversine distance, and multi-script search.
- Enhanced README with Flutter autocomplete example and pub.dev badges.
- Full verification and parity with master dataset (7 provinces, 79 cities, 3,953 areas).

## 0.10.0

- Initial release of `pak_geodata` for Dart and Flutter.
- Offline access to all 7 provinces/territories, 79 verified cities, and 3,953 verified urban areas across Pakistan.
- Fast in-memory lookups by ID, city, province, and 5-digit postal code.
- Spatial reverse-geocoding via spherical Haversine formula ($R = 6371.0088\text{ km}$).
- Multi-script Urdu text normalization, colloquial city aliases, and fuzzy search.
- Pure Dart SDK with zero runtime external dependencies.
