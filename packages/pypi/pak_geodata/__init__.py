"""pak_geodata: Comprehensive, offline geographic data for all areas and cities in Pakistan."""

from .lookups import (
    find_area_by_postal_code,
    find_areas_by_postal_code,
    get_all_areas,
    get_all_cities,
    get_all_provinces,
    get_areas_by_city,
    get_cities_by_province,
    get_city_by_id,
    get_nearest_area,
    get_province_by_id,
    haversine_distance_km,
    search_areas,
    CITY_COLLOQUIAL_ALIASES,
)
from .institutions import (
    get_all_institutions,
    get_branches_by_institution,
    get_institution_by_id,
    get_institutions_by_category,
    get_institutions_by_city,
    get_institutions_by_province,
    search_institutions,
)
from .models import (
    CityBounds,
    Coordinates,
    InstitutionBranch,
    PakistanArea,
    PakistanCity,
    PakistanInstitution,
    PakistanProvince,
    ProvenanceSource,
)

__version__ = "0.12.1"

__all__ = [
    "Coordinates",
    "CityBounds",
    "PakistanProvince",
    "PakistanCity",
    "PakistanArea",
    "ProvenanceSource",
    "InstitutionBranch",
    "PakistanInstitution",
    "get_all_provinces",
    "get_province_by_id",
    "get_all_cities",
    "get_cities_by_province",
    "get_city_by_id",
    "get_all_areas",
    "get_areas_by_city",
    "search_areas",
    "find_area_by_postal_code",
    "find_areas_by_postal_code",
    "get_nearest_area",
    "haversine_distance_km",
    "CITY_COLLOQUIAL_ALIASES",
    "get_all_institutions",
    "get_institution_by_id",
    "get_institutions_by_category",
    "get_institutions_by_city",
    "get_institutions_by_province",
    "get_branches_by_institution",
    "search_institutions",
]
