<?php

declare(strict_types=1);

namespace PakGeoData\Models;

final class Institution
{
    /**
     * @param array<string> $aliases
     * @param array<InstitutionBranch> $branches
     */
    public function __construct(
        public readonly string $id,
        public readonly string $name,
        public readonly string $category,
        public readonly ?string $sector = null,
        public readonly ?string $cityId = null,
        public readonly ?string $provinceId = null,
        public readonly array $aliases = [],
        public readonly array $branches = []
    ) {}
}
