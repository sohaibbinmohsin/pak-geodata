<?php

declare(strict_types=1);

namespace PakGeoData\Models;

final class InstitutionBranch
{
    /**
     * @param array<string> $aliases
     */
    public function __construct(
        public readonly string $id,
        public readonly string $name,
        public readonly string $cityId,
        public readonly string $provinceId,
        public readonly array $aliases = []
    ) {}
}
