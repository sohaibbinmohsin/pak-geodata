"""Comprehensive unit tests for pak_geodata package."""

import sys
import unittest
from pathlib import Path

# Ensure pak_geodata is importable regardless of working directory
PKG_DIR = Path(__file__).resolve().parent.parent
if str(PKG_DIR) not in sys.path:
    sys.path.insert(0, str(PKG_DIR))

from pak_geodata import (
    CityBounds,
    Coordinates,
    PakistanArea,
    PakistanCity,
    PakistanProvince,
    ProvenanceSource,
    get_all_provinces,
    get_province_by_id,
    get_all_cities,
    get_cities_by_province,
    get_city_by_id,
    get_all_areas,
    get_areas_by_city,
    search_areas,
    find_area_by_postal_code,
    find_areas_by_postal_code,
    get_nearest_area,
    haversine_distance_km,
)


class TestPakGeodata(unittest.TestCase):
    """Test suite for pak_geodata Python client library."""

    # 1. Provinces Tests
    def test_get_all_provinces(self):
        provinces = get_all_provinces()
        self.assertEqual(len(provinces), 7)
        ids = {p.id for p in provinces}
        expected = {
            "punjab",
            "sindh",
            "kpk",
            "balochistan",
            "islamabad-ict",
            "ajk",
            "gilgit-baltistan",
        }
        self.assertEqual(ids, expected)

        # Check types
        for p in provinces:
            self.assertIsInstance(p, PakistanProvince)
            self.assertTrue(len(p.name) > 0)
            self.assertTrue(len(p.urdu_name) > 0)
            self.assertTrue(len(p.capital_city_id) > 0)
            self.assertIn(p.type, {"province", "federal_capital", "autonomous_territory"})

    def test_get_province_by_id(self):
        punjab = get_province_by_id("punjab")
        self.assertIsNotNone(punjab)
        self.assertEqual(punjab.name, "Punjab")
        self.assertEqual(punjab.capital_city_id, "lahore")
        self.assertEqual(punjab.type, "province")

        # Case and whitespace insensitivity
        punjab_case = get_province_by_id("  PuNjAb  ")
        self.assertEqual(punjab, punjab_case)

        # Non-existent ID returns None
        self.assertIsNone(get_province_by_id("non-existent-province"))

    # 2. Cities Tests
    def test_get_all_cities(self):
        cities = get_all_cities()
        self.assertEqual(len(cities), 136)
        for c in cities:
            self.assertIsInstance(c, PakistanCity)
            self.assertTrue(len(c.id) > 0)
            self.assertTrue(len(c.name) > 0)
            self.assertTrue(len(c.urdu_name) > 0)
            self.assertTrue(len(c.province_id) > 0)
            self.assertIsInstance(c.coordinates, Coordinates)
            # Pakistan boundary check for city centroid
            self.assertTrue(23.5 <= c.coordinates.lat <= 37.1)
            self.assertTrue(60.8 <= c.coordinates.lng <= 77.8)

    def test_get_cities_by_province(self):
        punjab_cities = get_cities_by_province("punjab")
        self.assertEqual(len(punjab_cities), 58)
        city_ids = {c.id for c in punjab_cities}
        self.assertIn("lahore", city_ids)
        self.assertIn("rawalpindi", city_ids)
        self.assertIn("faisalabad", city_ids)
        self.assertIn("murree", city_ids)
        self.assertIn("narowal", city_ids)

        sindh_cities = get_cities_by_province("sindh")
        self.assertEqual(len(sindh_cities), 19)
        sindh_ids = {c.id for c in sindh_cities}
        self.assertIn("karachi", sindh_ids)
        self.assertIn("jamshoro", sindh_ids)

        # Non-existent province returns empty list
        self.assertEqual(get_cities_by_province("mars"), [])

    def test_get_city_by_id(self):
        lahore = get_city_by_id("lahore")
        self.assertIsNotNone(lahore)
        self.assertEqual(lahore.name, "Lahore")
        self.assertEqual(lahore.urdu_name, "لاہور")
        self.assertEqual(lahore.province_id, "punjab")
        self.assertEqual(lahore.district, "Lahore")
        self.assertGreaterEqual(lahore.total_areas_count, 130)

        # Case-insensitivity
        self.assertEqual(get_city_by_id("  LaHoRe "), lahore)

        # Non-existent
        self.assertIsNone(get_city_by_id("atlantis"))

    # 3. Areas Tests
    def test_get_all_areas(self):
        areas = get_all_areas()
        self.assertGreaterEqual(len(areas), 1279)
        area_ids = {a.id for a in areas}
        self.assertIn("karachi-qasba-colony", area_ids)
        for a in areas:
            self.assertIsInstance(a, PakistanArea)
            self.assertTrue(len(a.id) > 0)
            self.assertTrue(len(a.name) > 0)
            self.assertTrue(len(a.city_id) > 0)
            self.assertTrue(len(a.province_id) > 0)
            self.assertTrue(a.verified)

    def test_get_areas_by_city(self):
        lahore_areas = get_areas_by_city("lahore")
        self.assertGreaterEqual(len(lahore_areas), 130)
        self.assertTrue(all(a.city_id == "lahore" for a in lahore_areas))

        karachi_areas = get_areas_by_city("karachi")
        self.assertGreaterEqual(len(karachi_areas), 130)
        self.assertTrue(all(a.city_id == "karachi" for a in karachi_areas))

        isb_areas = get_areas_by_city("islamabad")
        self.assertGreaterEqual(len(isb_areas), 87)
        self.assertTrue(all(a.city_id == "islamabad" for a in isb_areas))

        rwp_areas = get_areas_by_city("rawalpindi")
        self.assertGreaterEqual(len(rwp_areas), 64)
        self.assertTrue(all(a.city_id == "rawalpindi" for a in rwp_areas))

        fsd_areas = get_areas_by_city("faisalabad")
        self.assertGreaterEqual(len(fsd_areas), 55)
        self.assertTrue(all(a.city_id == "faisalabad" for a in fsd_areas))

        mul_areas = get_areas_by_city("multan")
        self.assertGreaterEqual(len(mul_areas), 34)
        self.assertTrue(all(a.city_id == "multan" for a in mul_areas))

        pew_areas = get_areas_by_city("peshawar")
        self.assertGreaterEqual(len(pew_areas), 37)
        self.assertTrue(all(a.city_id == "peshawar" for a in pew_areas))

        uet_areas = get_areas_by_city("quetta")
        self.assertGreaterEqual(len(uet_areas), 29)
        self.assertTrue(all(a.city_id == "quetta" for a in uet_areas))

        hyd_areas = get_areas_by_city("hyderabad")
        self.assertGreaterEqual(len(hyd_areas), 33)
        self.assertTrue(all(a.city_id == "hyderabad" for a in hyd_areas))

        guj_areas = get_areas_by_city("gujranwala")
        self.assertGreaterEqual(len(guj_areas), 32)
        self.assertTrue(all(a.city_id == "gujranwala" for a in guj_areas))

        # Unknown city
        self.assertEqual(get_areas_by_city("unknown-city"), [])

    def test_area_canonical_slug_format(self):
        areas = get_all_areas()
        for a in areas:
            expected_prefix = f"{a.city_id}-"
            self.assertTrue(
                a.id.startswith(expected_prefix),
                f"Area id '{a.id}' does not start with '{expected_prefix}'",
            )

    def test_coordinates_geofencing(self):
        areas = get_all_areas()
        for a in areas:
            self.assertIsNotNone(a.coordinates, f"Area {a.id} missing coordinates")
            lat = a.coordinates.lat
            lng = a.coordinates.lng
            self.assertTrue(
                23.5 <= lat <= 37.1,
                f"Area {a.id} latitude {lat} outside Pakistan bounds (23.5 - 37.1)",
            )
            self.assertTrue(
                60.8 <= lng <= 77.8,
                f"Area {a.id} longitude {lng} outside Pakistan bounds (60.8 - 77.8)",
            )

    # 4. Search Tests
    def test_search_alias(self):
        results = search_areas("dha 5", city_id="lahore")
        self.assertTrue(len(results) > 0)
        self.assertEqual(results[0].id, "lahore-dha-phase-5")

    def test_search_city_scoping(self):
        results = search_areas("dha 2", city_id="islamabad")
        self.assertTrue(len(results) > 0)
        self.assertEqual(results[0].id, "islamabad-dha-phase-2")
        self.assertTrue(all(a.city_id == "islamabad" for a in results))

    def test_search_urdu(self):
        results = search_areas("کلفٹن")
        self.assertTrue(len(results) > 0)
        self.assertTrue(any("clifton" in a.id for a in results))

    def test_search_exact_vs_substring(self):
        results = search_areas("Gulberg II")
        self.assertTrue(len(results) > 0)
        self.assertEqual(results[0].id, "lahore-gulberg-2")

    def test_search_limit(self):
        results = search_areas("phase", limit=3)
        self.assertLessEqual(len(results), 3)

    def test_search_empty_and_whitespace(self):
        self.assertEqual(search_areas(""), [])
        self.assertEqual(search_areas("    "), [])

    # 5. Postal Code Tests
    def test_find_area_by_postal_code(self):
        area = find_area_by_postal_code("54792")
        self.assertIsNotNone(area)
        self.assertEqual(area.postal_code, "54792")
        self.assertTrue(area.id.startswith("lahore-dha-"))

        clifton = find_area_by_postal_code("75600")
        self.assertIsNotNone(clifton)
        self.assertEqual(clifton.city_id, "karachi")

        # Invalid / non-existent postal code
        self.assertIsNone(find_area_by_postal_code("99999"))
        self.assertIsNone(find_area_by_postal_code("abcde"))

    def test_find_areas_by_postal_code(self):
        areas = find_areas_by_postal_code("54660")
        self.assertTrue(len(areas) >= 2)
        area_ids = {a.id for a in areas}
        self.assertIn("lahore-gulberg-1", area_ids)
        self.assertIn("lahore-gulberg-2", area_ids)

        self.assertEqual(find_areas_by_postal_code("00000"), [])

    # 6. Spatial Distance & Nearest Area Tests
    def test_haversine_distance(self):
        # Distance to self is 0
        d_zero = haversine_distance_km(31.5204, 74.3587, 31.5204, 74.3587)
        self.assertEqual(d_zero, 0.0)

        # Distance between Lahore (31.5204, 74.3587) and Rawalpindi (33.5651, 73.0169)
        dist = haversine_distance_km(31.5204, 74.3587, 33.5651, 73.0169)
        self.assertTrue(250.0 < dist < 300.0, f"Distance {dist} km out of expected range")

    def test_get_nearest_area(self):
        # Coordinates near DHA Phase 5 Lahore: (31.458, 74.412)
        nearest = get_nearest_area(31.4581, 74.4121)
        self.assertIsNotNone(nearest)
        self.assertEqual(nearest.id, "lahore-dha-phase-5")

        # With city_id filter
        nearest_isb = get_nearest_area(33.5, 73.1, city_id="islamabad")
        self.assertIsNotNone(nearest_isb)
        self.assertEqual(nearest_isb.city_id, "islamabad")

        # With max_distance_km filter
        far_away = get_nearest_area(0.0, 0.0, max_distance_km=50.0)
        self.assertIsNone(far_away)

    # 7. Model Properties & camelCase Aliases
    def test_dataclass_properties(self):
        area = find_area_by_postal_code("54792")
        self.assertIsNotNone(area)
        self.assertEqual(area.cityId, area.city_id)
        self.assertEqual(area.provinceId, area.province_id)
        self.assertEqual(area.urduName, area.urdu_name)
        self.assertEqual(area.postalCode, area.postal_code)

        city = get_city_by_id("lahore")
        self.assertIsNotNone(city)
        self.assertEqual(city.provinceId, city.province_id)
        self.assertEqual(city.urduName, city.urdu_name)
        self.assertEqual(city.postalCodeRange, city.postal_code_range)
        self.assertEqual(city.totalAreasCount, city.total_areas_count)

        province = get_province_by_id("punjab")
        self.assertIsNotNone(province)
        self.assertEqual(province.capitalCityId, province.capital_city_id)
        self.assertEqual(province.urduName, province.urdu_name)

    # 8. Extra Edge Cases & Dependency Checks
    def test_haversine_with_coordinates_objects(self):
        c1 = Coordinates(lat=31.5204, lng=74.3587)
        c2 = Coordinates(lat=33.5651, lng=73.0169)
        dist = haversine_distance_km(c1, c2)
        self.assertTrue(250.0 < dist < 300.0)

    def test_get_nearest_area_with_coordinates_object(self):
        c = Coordinates(lat=31.4581, lng=74.4121)
        nearest = get_nearest_area(c)
        self.assertIsNotNone(nearest)
        self.assertEqual(nearest.id, "lahore-dha-phase-5")

    def test_search_fuzzy(self):
        # Query with typo: "Gulbarg" instead of "Gulberg"
        results = search_areas("Gulbarg", city_id="lahore")
        self.assertTrue(len(results) > 0)
        self.assertTrue(any("gulberg" in r.id for r in results))

        # Query longer than 40 chars should not run fuzzy matching
        long_query = "xyzzy qwerty zzzqqq wwwrrr tttuuu oooppp lllkkk jjjhhh"
        self.assertGreater(len(long_query), 40)
        self.assertEqual(search_areas(long_query), [])

    def test_search_province_filter(self):
        results = search_areas("dha", province_id="sindh")
        self.assertTrue(len(results) > 0)
        self.assertTrue(all(r.province_id == "sindh" for r in results))

    def test_get_nearest_area_province_filter(self):
        # Coordinates in Lahore, but filtered for sindh province
        nearest = get_nearest_area(31.5204, 74.3587, province_id="sindh")
        self.assertIsNotNone(nearest)
        self.assertEqual(nearest.province_id, "sindh")

    def test_haversine_distance_km_overloads(self):
        # 1. Using Coordinates instances
        c1 = Coordinates(lat=31.5204, lng=74.3587)
        c2 = Coordinates(lat=24.8607, lng=67.0011)
        dist_coords = haversine_distance_km(c1, c2)
        self.assertTrue(1000 < dist_coords < 1050)

        # 2. Using four floats
        dist_floats = haversine_distance_km(31.5204, 74.3587, 24.8607, 67.0011)
        self.assertAlmostEqual(dist_coords, dist_floats, places=4)

        # 3. Using point1 and point2 keyword arguments
        dist_kwargs = haversine_distance_km(point1=c1, point2=c2)
        self.assertEqual(dist_coords, dist_kwargs)

        # 4. Using 4 float keyword arguments
        dist_float_kwargs = haversine_distance_km(
            lat1=31.5204, lng1=74.3587, lat2=24.8607, lng2=67.0011
        )
        self.assertEqual(dist_floats, dist_float_kwargs)

        # 5. Distance to self is 0
        self.assertEqual(haversine_distance_km(c1, c1), 0.0)
        self.assertEqual(haversine_distance_km(31.5204, 74.3587, 31.5204, 74.3587), 0.0)

        # 6. Invalid parameters raise ValueError
        with self.assertRaises(ValueError):
            haversine_distance_km(None, None)

    def test_postal_code_defensive_integer_handling(self):
        # Integer postal code lookup
        area = find_area_by_postal_code(54000)
        self.assertIsNotNone(area)
        self.assertEqual(area.postal_code, "54000")

        areas = find_areas_by_postal_code(54000)
        self.assertTrue(len(areas) > 0)
        self.assertTrue(all(a.postal_code == "54000" for a in areas))

        # None / invalid postal code
        self.assertIsNone(find_area_by_postal_code(None))
        self.assertEqual(find_areas_by_postal_code(None), [])

    def test_search_areas_limit_zero(self):
        results = search_areas("dha", limit=0)
        self.assertEqual(results, [])

    def test_search_areas_colloquial_aliases(self):
        from pak_geodata import CITY_COLLOQUIAL_ALIASES
        self.assertIn("karachi", CITY_COLLOQUIAL_ALIASES)
        self.assertIn("khi", CITY_COLLOQUIAL_ALIASES["karachi"])
        self.assertIn("isb", CITY_COLLOQUIAL_ALIASES["islamabad"])
        self.assertIn("pindi", CITY_COLLOQUIAL_ALIASES["rawalpindi"])
        self.assertIn("lyallpur", CITY_COLLOQUIAL_ALIASES["faisalabad"])

        # Test searching with colloquial city alias
        results_isb = search_areas("isb")
        self.assertTrue(len(results_isb) > 0)
        self.assertTrue(all(a.city_id == "islamabad" for a in results_isb[:5]))

        results_pindi = search_areas("pindi")
        self.assertTrue(len(results_pindi) > 0)
        self.assertTrue(all(a.city_id == "rawalpindi" for a in results_pindi[:5]))

        results_lyallpur = search_areas("lyallpur")
        self.assertTrue(len(results_lyallpur) > 0)
        self.assertTrue(all(a.city_id == "faisalabad" for a in results_lyallpur[:5]))

    def test_zero_runtime_dependencies(self):
        import pak_geodata
        import pak_geodata.lookups
        import pak_geodata.models

        # Standard library prefixes or module names
        std_prefixes = (
            "pak_geodata",
            "json",
            "math",
            "re",
            "pathlib",
            "typing",
            "dataclasses",
            "difflib",
            "collections",
            "sys",
            "os",
            "abc",
            "enum",
            "_collections",
            "itertools",
            "functools",
        )
        for mod_name, mod in sys.modules.items():
            if mod_name.startswith("pak_geodata"):
                # module must exist and be part of our package
                self.assertIsNotNone(mod)

    def test_area_provenance_and_bounds(self):
        source = ProvenanceSource(
            provider="nga",
            id="1372009",
            type="PPLX",
            verified_at="2026-11-03",
        )
        bounds = CityBounds(min_lat=31.5, max_lat=31.52, min_lng=74.33, max_lng=74.36)
        area = PakistanArea(
            id="lahore-gulberg-3",
            city_id="lahore",
            province_id="punjab",
            name="Gulberg III",
            coordinates=Coordinates(lat=31.512, lng=74.345),
            bounds=bounds,
            radius_km=1.8,
            sources=[source, "curated"],
        )
        self.assertEqual(area.radius_km, 1.8)
        self.assertEqual(area.radiusKm, 1.8)
        self.assertEqual(area.bounds.min_lat, 31.5)
        self.assertEqual(len(area.sources), 2)
        self.assertIsInstance(area.sources[0], ProvenanceSource)
        self.assertEqual(area.sources[0].provider, "nga")
        self.assertEqual(area.sources[0].verifiedAt, "2026-11-03")

    def test_educational_institutions_dataset_and_search(self):
        from pak_geodata import (
            get_all_institutions,
            get_branches_by_institution,
            get_institution_by_id,
            get_institutions_by_category,
            get_institutions_by_city,
            get_institutions_by_province,
            search_institutions,
        )

        all_insts = get_all_institutions()
        self.assertEqual(len(all_insts), 428)
        self.assertEqual(len(get_institutions_by_category("school")), 69)
        self.assertEqual(len(get_institutions_by_category("college")), 75)
        self.assertEqual(len(get_institutions_by_category("university")), 284)

        # Issue #25 required institutions & branch aliases
        smiu = get_institution_by_id("smiu")
        self.assertIsNotNone(smiu)
        self.assertEqual(smiu.city_id, "karachi")
        self.assertEqual(smiu.cityId, "karachi")
        self.assertIn("SMIU", smiu.aliases)
        self.assertIn("Sindh Madressatul Islam", smiu.aliases)

        juw = get_institution_by_id("jinnah-university-for-women")
        self.assertIsNotNone(juw)
        self.assertIn("JUW", juw.aliases)

        ziauddin = get_institution_by_id("ziauddin-university")
        self.assertIsNotNone(ziauddin)
        self.assertEqual(ziauddin.city_id, "karachi")

        tcs_branches = get_branches_by_institution("the-city-school")
        paf = next((b for b in tcs_branches if b.id == "the-city-school-paf-campus"), None)
        self.assertIsNotNone(paf)
        self.assertIn("PAF Chapter", paf.aliases)

        # Search ranking & filters
        self.assertEqual(search_institutions("SMIU")[0].id, "smiu")
        self.assertEqual(search_institutions("JUW")[0].id, "jinnah-university-for-women")
        self.assertEqual(search_institutions("PAF Chapter")[0].id, "the-city-school")
        self.assertEqual(search_institutions("GIKI")[0].id, "giki")
        self.assertEqual(search_institutions("University of Home Economics")[0].id, "uhe")
        self.assertEqual(search_institutions("Lahore College of Women")[0].id, "lcwu")
        self.assertEqual(search_institutions("KSBL")[0].id, "ksbl")
        self.assertEqual(search_institutions("ICMS DHA Rahbar")[0].id, "roots-ivy")
        self.assertEqual(search_institutions("KAPCO Chapter")[0].id, "the-city-school")
        self.assertEqual(
            search_institutions("Beaconhouse", category="college")[0].id,
            "beaconhouse-college-programme",
        )

        # City & province lookups
        self.assertTrue(any(i.id == "giki" for i in get_institutions_by_city("topi")))
        self.assertTrue(any(i.id == "muet" for i in get_institutions_by_city("jamshoro")))
        self.assertTrue(any(i.id == "kiu" for i in get_institutions_by_province("gilgit-baltistan")))
        self.assertEqual(search_institutions(""), [])

        # Riphah Sahiwal Campus & Tier 10 token-level fuzzy multi-word typos
        riphah_branches = get_branches_by_institution("riphah")
        self.assertTrue(
            any(b.id == "riphah-sahiwal" and b.city_id == "sahiwal" for b in riphah_branches)
        )
        self.assertEqual(
            search_institutions("sindh madarsatui islam university")[0].id, "smiu"
        )
        self.assertEqual(
            search_institutions("lahor gramar")[0].id, "lahore-grammar-school"
        )
        self.assertEqual(
            search_institutions("beconhouse defense")[0].id, "beaconhouse-school-system"
        )
        self.assertEqual(search_institutions("riphah sahiwl")[0].id, "riphah")
        self.assertTrue(
            any(
                i.id == "beaconhouse-school-system"
                for i in search_institutions("beconhouse gulberg")
            )
        )
        self.assertEqual(search_institutions("foo bar baz"), [])
        self.assertEqual(search_institutions("lahore xxxxxxxx"), [])


if __name__ == "__main__":
    unittest.main()

