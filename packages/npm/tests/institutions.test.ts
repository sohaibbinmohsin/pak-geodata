import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllInstitutions,
  getInstitutionById,
  getInstitutionsByCategory,
  getInstitutionsByCity,
  getInstitutionsByProvince,
  getBranchesByInstitution,
  searchInstitutions
} from '../src/institutions.js';

test('getAllInstitutions returns all 428 verified educational institutions across 3 categories', () => {
  const all = getAllInstitutions();
  assert.equal(all.length, 428);

  const schools = getInstitutionsByCategory('school');
  const colleges = getInstitutionsByCategory('college');
  const universities = getInstitutionsByCategory('university');

  assert.equal(schools.length, 69);
  assert.equal(colleges.length, 75);
  assert.equal(universities.length, 284);
  assert.equal(schools.length + colleges.length + universities.length, all.length);
});

test('getInstitutionById resolves canonical slugs case-insensitively and returns undefined for unknown IDs', () => {
  const lums = getInstitutionById('LUMS');
  assert.ok(lums);
  assert.equal(lums.id, 'lums');
  assert.equal(lums.name, 'Lahore University of Management Sciences');
  assert.equal(lums.category, 'university');
  assert.equal(lums.cityId, 'lahore');
  assert.equal(lums.provinceId, 'punjab');

  const giki = getInstitutionById('  giki  ');
  assert.ok(giki);
  assert.equal(giki.cityId, 'topi');
  assert.equal(giki.provinceId, 'kpk');

  assert.equal(getInstitutionById('non-existent-institution'), undefined);
});

test('includes all Issue #25 required institutions and branch aliases', () => {
  // 1. Sindh Madressatul Islam University (SMIU)
  const smiu = getInstitutionById('smiu');
  assert.ok(smiu, 'SMIU must exist');
  assert.equal(smiu.name, 'Sindh Madressatul Islam University');
  assert.equal(smiu.cityId, 'karachi');
  assert.equal(smiu.provinceId, 'sindh');
  assert.ok(smiu.aliases.includes('SMIU'));
  assert.ok(smiu.aliases.includes('Sindh Madressatul Islam'));

  // 2. Jinnah University for Women (JUW)
  const juw = getInstitutionById('jinnah-university-for-women');
  assert.ok(juw, 'Jinnah University for Women must exist');
  assert.equal(juw.cityId, 'karachi');
  assert.ok(juw.aliases.includes('JUW'));

  // 3. Ziauddin University
  const ziauddin = getInstitutionById('ziauddin-university');
  assert.ok(ziauddin, 'Ziauddin University must exist');
  assert.equal(ziauddin.cityId, 'karachi');

  // 4. The City School — PAF Campus (alias: PAF Chapter)
  const tcsBranches = getBranchesByInstitution('the-city-school');
  const pafCampus = tcsBranches.find((b) => b.id === 'the-city-school-paf-campus');
  assert.ok(pafCampus, 'The City School PAF Campus branch must exist');
  assert.equal(pafCampus.cityId, 'karachi');
  assert.equal(pafCampus.provinceId, 'sindh');
  assert.ok(pafCampus.aliases.includes('PAF Chapter'));
});

test('includes all priority institutions highlighted in Issue #24', () => {
  const requiredIds = [
    // Schools
    'beaconhouse-school-system',
    'the-city-school',
    'lahore-grammar-school',
    'lacas',
    'sicas',
    'roots-school-system',
    'froebels-international-school',
    'the-american-lyceum',
    'learning-alliance',
    'international-school-of-lahore',
    'karachi-grammar-school',
    'aitchison-college',
    // Colleges
    'beaconhouse-college-programme',
    'roots-ivy',
    'tmuc',
    'kips-college',
    'punjab-group-of-colleges',
    'heuser-college',
    'generations-college',
    // Universities
    'nust',
    'lums',
    'university-of-the-punjab',
    'fast-nuces',
    'comsats-university',
    'air-university',
    'bahria-university',
    'uet-lahore',
    'ned-university',
    'iba-karachi',
    'giki',
    'fccu',
    'gcu-lahore',
    'ucp',
    'umt',
    'uol',
    'aku'
  ];

  for (const id of requiredIds) {
    assert.ok(getInstitutionById(id), `Expected institution "${id}" to exist`);
  }
});

test('getBranchesByInstitution returns multi-campus hierarchies linked to verified cities', () => {
  const nustBranches = getBranchesByInstitution('nust');
  assert.ok(nustBranches.length >= 6);
  assert.ok(nustBranches.some((b) => b.cityId === 'islamabad'));
  assert.ok(nustBranches.some((b) => b.cityId === 'rawalpindi'));
  assert.ok(nustBranches.some((b) => b.cityId === 'karachi'));
  assert.ok(nustBranches.some((b) => b.cityId === 'quetta'));

  const airBranches = getBranchesByInstitution('air-university');
  assert.ok(airBranches.some((b) => b.cityId === 'kamra'));
  assert.ok(airBranches.some((b) => b.cityId === 'kharian'));

  const uetBranches = getBranchesByInstitution('uet-lahore');
  assert.ok(uetBranches.some((b) => b.cityId === 'narowal'));

  assert.deepEqual(getBranchesByInstitution('lums'), []);
  assert.deepEqual(getBranchesByInstitution('unknown-id'), []);
});

test('getInstitutionsByCity and getInstitutionsByProvince include both HQ and branch campuses', () => {
  const topiInsts = getInstitutionsByCity('topi');
  assert.ok(topiInsts.some((i) => i.id === 'giki'));

  const jamshoroInsts = getInstitutionsByCity('jamshoro');
  assert.ok(jamshoroInsts.some((i) => i.id === 'university-of-sindh'));
  assert.ok(jamshoroInsts.some((i) => i.id === 'muet'));
  assert.ok(jamshoroInsts.some((i) => i.id === 'cadet-college-petaro'));

  const karachiSchools = getInstitutionsByCity('karachi').filter((i) => i.category === 'school');
  assert.ok(karachiSchools.some((i) => i.id === 'the-city-school'));
  assert.ok(karachiSchools.some((i) => i.id === 'karachi-grammar-school'));

  const gbInsts = getInstitutionsByProvince('gilgit-baltistan');
  assert.ok(gbInsts.some((i) => i.id === 'kiu'));
  assert.ok(gbInsts.some((i) => i.id === 'uobs'));

  const ajkInsts = getInstitutionsByProvince('ajk');
  assert.ok(ajkInsts.some((i) => i.id === 'uajk'));
  assert.ok(ajkInsts.some((i) => i.id === 'must'));
});

test('searchInstitutions ranks aliases, branch aliases, multi-token queries, filters, and fuzzy typos', () => {
  assert.equal(searchInstitutions('SMIU')[0]?.id, 'smiu');
  assert.equal(searchInstitutions('Sindh Madressatul Islam')[0]?.id, 'smiu');
  assert.equal(searchInstitutions('JUW')[0]?.id, 'jinnah-university-for-women');
  assert.equal(searchInstitutions('Ziauddin')[0]?.id, 'ziauddin-university');
  assert.equal(searchInstitutions('PAF Chapter')[0]?.id, 'the-city-school');
  assert.equal(searchInstitutions('City School PAF')[0]?.id, 'the-city-school');
  assert.equal(searchInstitutions('LGS')[0]?.id, 'lahore-grammar-school');
  assert.equal(searchInstitutions('BSS')[0]?.id, 'beaconhouse-school-system');
  assert.equal(searchInstitutions('BCP')[0]?.id, 'beaconhouse-college-programme');
  assert.equal(searchInstitutions('TMUC')[0]?.id, 'tmuc');
  assert.equal(searchInstitutions('PGC')[0]?.id, 'punjab-group-of-colleges');
  assert.equal(searchInstitutions('Heuser')[0]?.id, 'heuser-college');
  assert.equal(searchInstitutions('GIKI')[0]?.id, 'giki');
  assert.equal(searchInstitutions('University of Home Economics')[0]?.id, 'uhe');
  assert.equal(searchInstitutions('Lahore College of Women')[0]?.id, 'lcwu');
  assert.equal(searchInstitutions('NUTECH')[0]?.id, 'nutech');

  // Category filter
  const beaconhouseColleges = searchInstitutions('Beaconhouse', { category: 'college' });
  assert.ok(beaconhouseColleges.length > 0);
  assert.ok(beaconhouseColleges.every((i) => i.category === 'college'));
  assert.equal(beaconhouseColleges[0].id, 'beaconhouse-college-programme');

  // City filter
  const lahoreUnis = searchInstitutions('Engineering', {
    category: 'university',
    cityId: 'lahore'
  });
  assert.ok(lahoreUnis.some((i) => i.id === 'uet-lahore'));
  assert.ok(!lahoreUnis.some((i) => i.id === 'ned-university'));

  // Fuzzy typo fallback
  const fuzzy = searchInstitutions('Aitchisn');
  assert.ok(fuzzy.some((i) => i.id === 'aitchison-college'));

  // Empty & limit handling
  assert.deepEqual(searchInstitutions(''), []);
  assert.deepEqual(searchInstitutions('   '), []);
  assert.equal(searchInstitutions('University', { limit: 3 }).length, 3);
});

test('includes all 23 v0.12.1 institutions and expanded branches', () => {
  const addedIds = [
    // Schools (8)
    'american-lycetuff',
    'icas',
    'lords-international-school',
    'message-grammar-school',
    'national-grammar-school',
    'newlands-grammar-school',
    'sage-school',
    'trinity-school',
    // Colleges (7)
    'beaconhouse-international-college',
    'beaconhouse-iquest-programme',
    'gimes',
    'hadaf-group-of-colleges',
    'kims-karachi',
    'swedish-college',
    'ziauddin-college-of-physical-therapy',
    // Universities (8)
    'bnbwu',
    'fata-university',
    'gcwuf',
    'gscwu',
    'ksbl',
    'nfc-iet',
    'szabmu',
    'university-of-chenab'
  ];

  for (const id of addedIds) {
    assert.ok(getInstitutionById(id), `Expected v0.12.1 institution "${id}" to exist`);
  }

  // Notable added branches
  assert.ok(
    getBranchesByInstitution('beaconhouse-school-system').some(
      (b) => b.id === 'beaconhouse-school-system-lahore-liberty'
    )
  );
  assert.ok(
    getBranchesByInstitution('beaconhouse-college-programme').some(
      (b) => b.id === 'beaconhouse-college-programme-lahore-liberty'
    )
  );
  assert.ok(
    getBranchesByInstitution('roots-ivy').some(
      (b) => b.id === 'roots-ivy-lahore-icms-dha-rahbar'
    )
  );
  assert.ok(
    getBranchesByInstitution('the-city-school').some(
      (b) => b.id === 'the-city-school-kapco-chapter' && b.cityId === 'kot-addu'
    )
  );
  assert.ok(
    getBranchesByInstitution('lahore-grammar-school').some(
      (b) => b.id === 'lahore-grammar-school-shahjamal'
    )
  );
  assert.ok(
    getBranchesByInstitution('bahria-university').some(
      (b) => b.id === 'bahria-university-ipp-karachi'
    )
  );
  assert.ok(
    getBranchesByInstitution('nust').some((b) => b.id === 'nust-nowshera-mce')
  );
  assert.ok(
    getBranchesByInstitution('riphah').some(
      (b) => b.id === 'riphah-sahiwal' && b.cityId === 'sahiwal' && b.provinceId === 'punjab'
    )
  );
});

test('searchInstitutions Tier 10 token-level fuzzy fallback handles multi-word typos and rejects gibberish', () => {
  assert.equal(searchInstitutions('sindh madarsatui islam university')[0]?.id, 'smiu');
  assert.equal(searchInstitutions('lahor gramar')[0]?.id, 'lahore-grammar-school');
  assert.equal(searchInstitutions('beconhouse defense')[0]?.id, 'beaconhouse-school-system');
  assert.equal(searchInstitutions('riphah sahiwal')[0]?.id, 'riphah');
  assert.equal(searchInstitutions('riphah sahiwl')[0]?.id, 'riphah');
  assert.equal(searchInstitutions('bcp defnse')[0]?.id, 'beaconhouse-college-programme');

  const beconhouseGulberg = searchInstitutions('beconhouse gulberg');
  assert.ok(beconhouseGulberg.some((i) => i.id === 'beaconhouse-school-system'));
  assert.ok(beconhouseGulberg.some((i) => i.id === 'beaconhouse-college-programme'));

  // Category filter composes with Tier 10
  const bssGulberg = searchInstitutions('beconhouse gulberg', { category: 'school' });
  assert.equal(bssGulberg[0]?.id, 'beaconhouse-school-system');

  // Gibberish guardrails: must return empty
  assert.deepEqual(searchInstitutions('foo bar baz'), []);
  assert.deepEqual(searchInstitutions('fghjk qwert'), []);
  assert.deepEqual(searchInstitutions('lahore xxxxxxxx'), []);
  assert.deepEqual(searchInstitutions('qx zzzzzz'), []);
});

