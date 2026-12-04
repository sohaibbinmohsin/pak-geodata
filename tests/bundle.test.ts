import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { statSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(resolve(process.cwd(), 'package.json'));

describe('Packaging, Subpath Exports & Distribution Bundles', () => {
  const distDir = resolve(process.cwd(), 'packages/npm/dist');
  const esmHierarchy = resolve(distDir, 'hierarchy.js');
  const cjsHierarchy = resolve(distDir, 'hierarchy.cjs');
  const dtsHierarchy = resolve(distDir, 'hierarchy.d.ts');

  test('hierarchy subpath build artifacts exist and are lightweight (< 25 KB unminified, < 10 KB gzipped)', () => {
    assert.ok(existsSync(esmHierarchy), 'hierarchy.js must exist');
    assert.ok(existsSync(cjsHierarchy), 'hierarchy.cjs must exist');
    assert.ok(existsSync(dtsHierarchy), 'hierarchy.d.ts must exist');

    const esmSize = statSync(esmHierarchy).size;
    assert.ok(esmSize < 25000, `hierarchy.js size (${esmSize} bytes) should be < 25 KB`);

    const gzippedSize = gzipSync(readFileSync(esmHierarchy)).length;
    assert.ok(gzippedSize < 10000, `hierarchy.js gzipped size (${gzippedSize} bytes) should be < 10 KB`);
  });

  test('hierarchy subpath export in package.json is correctly configured', () => {
    const pkgPath = resolve(process.cwd(), 'packages/npm/package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));

    assert.ok(pkg.exports, 'package.json must declare exports field');
    assert.deepEqual(pkg.exports['./hierarchy'], {
      types: './dist/hierarchy.d.ts',
      import: './dist/hierarchy.js',
      require: './dist/hierarchy.cjs'
    });
  });

  test('hierarchy subpath exports valid ESM and can be imported dynamically', async () => {
    const esm = await import(esmHierarchy);

    assert.equal(typeof esm.getCityName, 'function');
    assert.equal(typeof esm.getAreaName, 'function');
    assert.equal(typeof esm.toLocationItem, 'function');
    assert.equal(typeof esm.getProvincesAsLocationItems, 'function');
    assert.equal(typeof esm.getCitiesAsLocationItems, 'function');
    assert.equal(typeof esm.getAreasAsLocationItems, 'function');
    assert.equal(typeof esm.searchLocationItems, 'function');

    assert.equal(esm.getCityName('lahore', 'en'), 'Lahore');
    assert.equal(esm.getCityName('lahore', 'ur'), 'لاہور');

    const provinces = esm.getProvincesAsLocationItems();
    assert.equal(provinces.length, 7);
    assert.equal(provinces[0].type, 'province');

    const lahoreAreas = esm.getAreasAsLocationItems('lahore');
    assert.ok(lahoreAreas.length > 0);
    assert.equal(lahoreAreas[0].type, 'area');
    assert.equal(lahoreAreas[0].parentId, 'lahore');
  });

  test('hierarchy subpath exports valid CommonJS and can be required', () => {
    const cjs = require(cjsHierarchy);

    assert.equal(typeof cjs.getCityName, 'function');
    assert.equal(typeof cjs.getAreaName, 'function');
    assert.equal(typeof cjs.toLocationItem, 'function');
    assert.equal(typeof cjs.getProvincesAsLocationItems, 'function');
    assert.equal(typeof cjs.getCitiesAsLocationItems, 'function');
    assert.equal(typeof cjs.getAreasAsLocationItems, 'function');
    assert.equal(typeof cjs.searchLocationItems, 'function');

    assert.equal(cjs.getCityName('islamabad', 'en'), 'Islamabad');
    const searchResults = cjs.searchLocationItems('lahore', 'Gulberg');
    assert.ok(searchResults.length > 0);
    assert.equal(searchResults[0].parentId, 'lahore');
  });

  test('root package exports all hierarchy, urdu, and search utilities in ESM and CJS', async () => {
    const rootEsm = await import(resolve(distDir, 'index.js'));
    const rootCjs = require(resolve(distDir, 'index.cjs'));

    for (const mod of [rootEsm, rootCjs]) {
      // Urdu helpers
      assert.equal(typeof mod.normalizeUrduText, 'function');
      assert.equal(typeof mod.toWesternDigits, 'function');
      assert.equal(typeof mod.toEasternDigits, 'function');
      assert.equal(typeof mod.stripUrduDiacritics, 'function');

      // Hierarchy helpers
      assert.equal(typeof mod.getCityName, 'function');
      assert.equal(typeof mod.getAreaName, 'function');
      assert.equal(typeof mod.toLocationItem, 'function');
      assert.equal(typeof mod.getProvincesAsLocationItems, 'function');
      assert.equal(typeof mod.getCitiesAsLocationItems, 'function');
      assert.equal(typeof mod.getAreasAsLocationItems, 'function');
      assert.equal(typeof mod.searchLocationItems, 'function');

      // Search and geo
      assert.equal(typeof mod.searchAreas, 'function');
      assert.equal(typeof mod.getNearestArea, 'function');

      // City-scoped overload test
      const cityScopedResults = mod.searchAreas('Lahore', 'DHA', 'ur');
      assert.ok(Array.isArray(cityScopedResults));
      assert.ok(cityScopedResults.length > 0);
      assert.equal(cityScopedResults[0].type, 'area');
      assert.equal(cityScopedResults[0].parentId, 'lahore');

      // Classic overload test
      const classicResults = mod.searchAreas('DHA Phase 5', { cityId: 'lahore' });
      assert.ok(Array.isArray(classicResults));
      assert.ok(classicResults.length > 0);
      assert.equal(classicResults[0].id, 'lahore-dha-phase-5');
    }
  });

  test('build pipeline synchronizes LICENSE-DATA and ATTRIBUTION.md to packages', () => {
    const root = process.cwd();
    const files = [
      resolve(root, 'LICENSE-DATA'),
      resolve(root, 'ATTRIBUTION.md'),
      resolve(root, 'packages/npm/LICENSE-DATA'),
      resolve(root, 'packages/npm/ATTRIBUTION.md'),
      resolve(root, 'packages/pypi/LICENSE-DATA'),
      resolve(root, 'packages/pypi/ATTRIBUTION.md'),
    ];
    for (const f of files) {
      assert.ok(existsSync(f), `Expected file to exist: ${f}`);
    }
  });

  test('institutions subpath export is configured and builds isolated ESM, CJS, and DTS bundles', async () => {
    const pkgPath = resolve(process.cwd(), 'packages/npm/package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));

    assert.deepEqual(pkg.exports['./institutions'], {
      types: './dist/institutions.d.ts',
      import: './dist/institutions.js',
      require: './dist/institutions.cjs'
    });

    const esmInst = resolve(distDir, 'institutions.js');
    const cjsInst = resolve(distDir, 'institutions.cjs');
    const dtsInst = resolve(distDir, 'institutions.d.ts');

    assert.ok(existsSync(esmInst), 'institutions.js must exist');
    assert.ok(existsSync(cjsInst), 'institutions.cjs must exist');
    assert.ok(existsSync(dtsInst), 'institutions.d.ts must exist');

    // Verify root index & hierarchy bundles do NOT pull in institutions (zero bundle cost)
    const rootIndexSrc = readFileSync(resolve(distDir, 'index.js'), 'utf-8');
    const hierarchySrc = readFileSync(esmHierarchy, 'utf-8');
    assert.ok(!rootIndexSrc.includes('institutions'), 'index.js must not import institutions');
    assert.ok(!hierarchySrc.includes('institutions'), 'hierarchy.js must not import institutions');

    // Verify both ESM and CJS subpath imports work identically
    const esm = await import(esmInst);
    const cjs = require(cjsInst);

    for (const mod of [esm, cjs]) {
      assert.equal(typeof mod.getAllInstitutions, 'function');
      assert.equal(typeof mod.getInstitutionById, 'function');
      assert.equal(typeof mod.getInstitutionsByCategory, 'function');
      assert.equal(typeof mod.getInstitutionsByCity, 'function');
      assert.equal(typeof mod.getInstitutionsByProvince, 'function');
      assert.equal(typeof mod.getBranchesByInstitution, 'function');
      assert.equal(typeof mod.searchInstitutions, 'function');

      assert.equal(mod.getAllInstitutions().length, 428);
      assert.equal(mod.searchInstitutions('SMIU')[0]?.id, 'smiu');
      assert.equal(mod.searchInstitutions('PAF Chapter')[0]?.id, 'the-city-school');
    }
  });
});

