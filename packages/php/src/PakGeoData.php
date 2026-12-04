<?php

declare(strict_types=1);

namespace PakGeoData;

use PakGeoData\Models\Area;
use PakGeoData\Models\City;
use PakGeoData\Models\CityBounds;
use PakGeoData\Models\Coordinates;
use PakGeoData\Models\Institution;
use PakGeoData\Models\InstitutionBranch;
use PakGeoData\Models\NearestAreaResult;
use PakGeoData\Models\Province;
use PakGeoData\Models\SearchResult;

final class PakGeoData
{
    /** @var array<Province>|null */
    private static ?array $provinces = null;

    /** @var array<string, Province>|null */
    private static ?array $provincesById = null;

    /** @var array<City>|null */
    private static ?array $cities = null;

    /** @var array<string, City>|null */
    private static ?array $citiesById = null;

    /** @var array<string, array<City>>|null */
    private static ?array $citiesByProvince = null;

    /** @var array<Area>|null */
    private static ?array $areas = null;

    /** @var array<string, Area>|null */
    private static ?array $areasById = null;

    /** @var array<string, array<Area>>|null */
    private static ?array $areasByCity = null;

    /** @var array<string, array<Area>>|null */
    private static ?array $areasByPostalCode = null;

    /** @var array<Institution>|null */
    private static ?array $institutions = null;

    /** @var array<string, Institution>|null */
    private static ?array $institutionsById = null;

    /** @var array<string, array<Institution>>|null */
    private static ?array $institutionsByCategory = null;

    /** @var array<string, array<Institution>>|null */
    private static ?array $institutionsByCity = null;

    /** @var array<string, array<Institution>>|null */
    private static ?array $institutionsByProvince = null;

    private function __construct() {}

    /**
     * Returns all verified provinces and administrative territories of Pakistan.
     *
     * @return array<Province>
     */
    public static function getAllProvinces(): array
    {
        self::ensureProvincesLoaded();
        return self::$provinces;
    }

    /**
     * Finds a province by its unique identifier (e.g. "punjab", "sindh", "islamabad-ict").
     * Lookup is case-insensitive.
     */
    public static function getProvinceById(string $id): ?Province
    {
        self::ensureProvincesLoaded();
        $key = strtolower(trim($id));
        return self::$provincesById[$key] ?? null;
    }

    /**
     * Returns all verified cities in Pakistan.
     *
     * @return array<City>
     */
    public static function getAllCities(): array
    {
        self::ensureCitiesLoaded();
        return self::$cities;
    }

    /**
     * Finds a city by its unique identifier (e.g. "lahore", "karachi", "islamabad").
     * Lookup is case-insensitive.
     */
    public static function getCityById(string $id): ?City
    {
        self::ensureCitiesLoaded();
        $key = strtolower(trim($id));
        return self::$citiesById[$key] ?? null;
    }

    /**
     * Returns all cities within a given province identifier.
     * Lookup is case-insensitive.
     *
     * @return array<City>
     */
    public static function getCitiesByProvince(string $provinceId): array
    {
        self::ensureCitiesLoaded();
        $key = strtolower(trim($provinceId));
        return self::$citiesByProvince[$key] ?? [];
    }

    /**
     * Returns all verified areas across Pakistan.
     *
     * @return array<Area>
     */
    public static function getAllAreas(): array
    {
        self::ensureAreasLoaded();
        return self::$areas;
    }

    /**
     * Returns all verified areas within a given city identifier.
     * Lookup is case-insensitive.
     *
     * @return array<Area>
     */
    public static function getAreasByCity(string $cityId): array
    {
        self::ensureAreasLoaded();
        $key = strtolower(trim($cityId));
        return self::$areasByCity[$key] ?? [];
    }

    /**
     * Finds an area by its unique identifier (e.g. "lahore-dha-phase-5").
     * Lookup is case-insensitive.
     */
    public static function getAreaById(string $id): ?Area
    {
        self::ensureAreasLoaded();
        $key = strtolower(trim($id));
        return self::$areasById[$key] ?? null;
    }

    /**
     * Resolves the primary area associated with a 5-digit Pakistan Post postal code.
     */
    public static function findAreaByPostalCode(string|int $postalCode): ?Area
    {
        self::ensureAreasLoaded();
        $code = trim((string) $postalCode);
        if ($code === '') {
            return null;
        }
        return self::$areasByPostalCode[$code][0] ?? null;
    }

    /**
     * Returns all areas sharing a given 5-digit Pakistan Post postal code.
     *
     * @return array<Area>
     */
    public static function findAreasByPostalCode(string|int $postalCode): array
    {
        self::ensureAreasLoaded();
        $code = trim((string) $postalCode);
        if ($code === '') {
            return [];
        }
        return self::$areasByPostalCode[$code] ?? [];
    }

    /**
     * Calculates the great-circle Haversine distance in kilometers between two coordinates.
     */
    public static function haversineDistanceKm(Coordinates $c1, Coordinates $c2): float
    {
        return Geo::haversineDistanceKm($c1, $c2);
    }

    /**
     * Finds the nearest verified area to given coordinates.
     * Can optionally be filtered by cityId and/or provinceId, or constrained by maxRadiusKm.
     */
    public static function getNearestArea(
        Coordinates $coords,
        ?string $cityId = null,
        ?float $maxRadiusKm = null,
        ?string $provinceId = null
    ): ?NearestAreaResult {
        $candidates = $cityId !== null
            ? self::getAreasByCity($cityId)
            : self::getAllAreas();

        if ($provinceId !== null) {
            $pId = strtolower(trim($provinceId));
            $candidates = array_values(array_filter(
                $candidates,
                static fn(Area $a): bool => strtolower($a->provinceId) === $pId
            ));
        }

        if (empty($candidates)) {
            return null;
        }

        $nearest = null;
        $minDistance = ($maxRadiusKm !== null && $maxRadiusKm > 0.0) ? $maxRadiusKm : INF;

        foreach ($candidates as $area) {
            $dist = Geo::haversineDistanceKm($coords, $area->coordinates);
            if ($dist < $minDistance) {
                $minDistance = $dist;
                $nearest = $area;
            }
        }

        if ($nearest === null) {
            return null;
        }

        if ($maxRadiusKm !== null && $minDistance > $maxRadiusKm) {
            return null;
        }

        return new NearestAreaResult($nearest, $minDistance);
    }

    /**
     * Searches Pakistan areas using multi-tier ranking:
     * Exact match > Prefix match > Urdu match > Alias match > Token match > Fuzzy match.
     *
     * @return array<SearchResult>
     */
    public static function searchAreas(
        string $query,
        ?string $cityId = null,
        int $limit = 20,
        ?string $provinceId = null
    ): array {
        return Search::searchAreas($query, $cityId, $limit, $provinceId);
    }

    /**
     * Applies standard Urdu NLP normalization rules:
     * - Strips Tashkeel diacritics and Tatweel
     * - Normalizes Alef, Yeh, Kaf, and Heh variations
     * - Converts Eastern Arabic-Indic numerals to Western digits
     * - Trims and normalizes whitespace
     */
    public static function normalizeUrduText(string $text): string
    {
        return Search::normalizeUrduText($text);
    }

    /**
     * Lazily loads and indexes province datasets.
     */
    private static function ensureProvincesLoaded(): void
    {
        if (self::$provinces !== null) {
            return;
        }

        /** @var array<array<string, mixed>> $raw */
        $raw = require __DIR__ . '/Data/Provinces.php';
        $provinces = [];
        $provincesById = [];

        foreach ($raw as $item) {
            $province = new Province(
                id: (string) $item['id'],
                name: (string) $item['name'],
                urduName: (string) $item['urduName'],
                capitalCityId: (string) $item['capitalCityId'],
                type: (string) $item['type']
            );

            $provinces[] = $province;
            $provincesById[strtolower(trim($province->id))] = $province;
        }

        self::$provinces = $provinces;
        self::$provincesById = $provincesById;
    }

    /**
     * Lazily loads and indexes city datasets.
     */
    private static function ensureCitiesLoaded(): void
    {
        if (self::$cities !== null) {
            return;
        }

        /** @var array<array<string, mixed>> $raw */
        $raw = require __DIR__ . '/Data/Cities.php';
        $cities = [];
        $citiesById = [];
        $citiesByProvince = [];

        foreach ($raw as $item) {
            /** @var array{lat: float, lng: float} $coordRaw */
            $coordRaw = $item['coordinates'];
            $coordinates = new Coordinates((float) $coordRaw['lat'], (float) $coordRaw['lng']);

            $bounds = null;
            if (!empty($item['bounds'])) {
                /** @var array{minLat: float, maxLat: float, minLng: float, maxLng: float} $bRaw */
                $bRaw = $item['bounds'];
                $bounds = new CityBounds(
                    minLat: (float) $bRaw['minLat'],
                    maxLat: (float) $bRaw['maxLat'],
                    minLng: (float) $bRaw['minLng'],
                    maxLng: (float) $bRaw['maxLng']
                );
            }

            $city = new City(
                id: (string) $item['id'],
                name: (string) $item['name'],
                urduName: (string) $item['urduName'],
                provinceId: (string) $item['provinceId'],
                coordinates: $coordinates,
                totalAreasCount: (int) $item['totalAreasCount'],
                division: isset($item['division']) ? (string) $item['division'] : null,
                district: isset($item['district']) ? (string) $item['district'] : null,
                bounds: $bounds,
                postalCodeRange: isset($item['postalCodeRange']) ? (array) $item['postalCodeRange'] : null
            );

            $cities[] = $city;
            $citiesById[strtolower(trim($city->id))] = $city;
            $citiesByProvince[strtolower(trim($city->provinceId))][] = $city;
        }

        self::$cities = $cities;
        self::$citiesById = $citiesById;
        self::$citiesByProvince = $citiesByProvince;
    }

    /**
     * Lazily loads and indexes area datasets.
     */
    private static function ensureAreasLoaded(): void
    {
        if (self::$areas !== null) {
            return;
        }

        /** @var array<array<string, mixed>> $raw */
        $raw = require __DIR__ . '/Data/Areas.php';
        $areas = [];
        $areasById = [];
        $areasByCity = [];
        $areasByPostalCode = [];

        foreach ($raw as $item) {
            /** @var array{lat: float, lng: float} $coordRaw */
            $coordRaw = $item['coordinates'];
            $coordinates = new Coordinates((float) $coordRaw['lat'], (float) $coordRaw['lng']);

            $area = new Area(
                id: (string) $item['id'],
                cityId: (string) $item['cityId'],
                provinceId: (string) $item['provinceId'],
                name: (string) $item['name'],
                coordinates: $coordinates,
                urduName: isset($item['urduName']) ? (string) $item['urduName'] : null,
                postalCode: isset($item['postalCode']) ? (string) $item['postalCode'] : null,
                aliases: isset($item['aliases']) ? (array) $item['aliases'] : [],
                type: isset($item['type']) ? (string) $item['type'] : null,
                verified: (bool) ($item['verified'] ?? false),
                sources: isset($item['sources']) ? (array) $item['sources'] : []
            );

            $areas[] = $area;
            $areasById[strtolower(trim($area->id))] = $area;
            $areasByCity[strtolower(trim($area->cityId))][] = $area;

            if ($area->postalCode !== null && $area->postalCode !== '') {
                $code = trim($area->postalCode);
                $areasByPostalCode[$code][] = $area;
            }
        }

        self::$areas = $areas;
        self::$areasById = $areasById;
        self::$areasByCity = $areasByCity;
        self::$areasByPostalCode = $areasByPostalCode;
    }

    /**
     * Returns all verified Pakistani educational institutions (schools, colleges, and universities).
     *
     * @return array<Institution>
     */
    public static function getAllInstitutions(): array
    {
        self::ensureInstitutionsLoaded();
        return self::$institutions;
    }

    /**
     * Finds an educational institution by its canonical slug identifier (e.g. "lums", "nust", "smiu").
     */
    public static function getInstitutionById(string $id): ?Institution
    {
        self::ensureInstitutionsLoaded();
        $key = strtolower(trim($id));
        return self::$institutionsById[$key] ?? null;
    }

    /**
     * Returns all verified educational institutions matching a category ("school", "college", or "university").
     *
     * @return array<Institution>
     */
    public static function getInstitutionsByCategory(string $category): array
    {
        self::ensureInstitutionsLoaded();
        $key = strtolower(trim($category));
        return self::$institutionsByCategory[$key] ?? [];
    }

    /**
     * Returns all educational institutions located in or operating a branch in the specified city.
     *
     * @return array<Institution>
     */
    public static function getInstitutionsByCity(string $cityId): array
    {
        self::ensureInstitutionsLoaded();
        $key = strtolower(trim($cityId));
        return self::$institutionsByCity[$key] ?? [];
    }

    /**
     * Returns all educational institutions located in or operating a branch in the specified province.
     *
     * @return array<Institution>
     */
    public static function getInstitutionsByProvince(string $provinceId): array
    {
        self::ensureInstitutionsLoaded();
        $key = strtolower(trim($provinceId));
        return self::$institutionsByProvince[$key] ?? [];
    }

    /**
     * Returns all verified branches or campuses for a given institution identifier.
     *
     * @return array<InstitutionBranch>
     */
    public static function getBranchesByInstitution(string $institutionId): array
    {
        $inst = self::getInstitutionById($institutionId);
        return $inst !== null ? $inst->branches : [];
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
        return InstitutionsSearch::searchInstitutions($query, $category, $cityId, $limit, $provinceId);
    }

    /**
     * Lazily loads and indexes educational institution datasets.
     */
    private static function ensureInstitutionsLoaded(): void
    {
        if (self::$institutions !== null) {
            return;
        }

        /** @var array<array<string, mixed>> $raw */
        $raw = require __DIR__ . '/Data/Institutions.php';
        $institutions = [];
        $institutionsById = [];
        $institutionsByCategory = [];
        $institutionsByCity = [];
        $institutionsByProvince = [];

        foreach ($raw as $item) {
            $branches = [];
            if (!empty($item['branches']) && is_array($item['branches'])) {
                foreach ($item['branches'] as $bRaw) {
                    $branches[] = new InstitutionBranch(
                        id: (string) $bRaw['id'],
                        name: (string) $bRaw['name'],
                        cityId: (string) $bRaw['cityId'],
                        provinceId: (string) $bRaw['provinceId'],
                        aliases: isset($bRaw['aliases']) ? (array) $bRaw['aliases'] : []
                    );
                }
            }

            $inst = new Institution(
                id: (string) $item['id'],
                name: (string) $item['name'],
                category: (string) $item['category'],
                sector: isset($item['sector']) ? (string) $item['sector'] : null,
                cityId: isset($item['cityId']) ? (string) $item['cityId'] : null,
                provinceId: isset($item['provinceId']) ? (string) $item['provinceId'] : null,
                aliases: isset($item['aliases']) ? (array) $item['aliases'] : [],
                branches: $branches
            );

            $institutions[] = $inst;
            $institutionsById[strtolower(trim($inst->id))] = $inst;
            $institutionsByCategory[strtolower(trim($inst->category))][] = $inst;

            $citySeen = [];
            $provSeen = [];
            if ($inst->cityId !== null && $inst->cityId !== '') {
                $citySeen[strtolower(trim($inst->cityId))] = true;
            }
            if ($inst->provinceId !== null && $inst->provinceId !== '') {
                $provSeen[strtolower(trim($inst->provinceId))] = true;
            }
            foreach ($branches as $b) {
                $citySeen[strtolower(trim($b->cityId))] = true;
                $provSeen[strtolower(trim($b->provinceId))] = true;
            }

            foreach (array_keys($citySeen) as $ck) {
                $institutionsByCity[$ck][] = $inst;
            }
            foreach (array_keys($provSeen) as $pk) {
                $institutionsByProvince[$pk][] = $inst;
            }
        }

        self::$institutions = $institutions;
        self::$institutionsById = $institutionsById;
        self::$institutionsByCategory = $institutionsByCategory;
        self::$institutionsByCity = $institutionsByCity;
        self::$institutionsByProvince = $institutionsByProvince;
    }
}

