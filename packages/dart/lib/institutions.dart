/// Tree-shakeable entrypoint for Pakistan educational institutions data.
///
/// Import `package:pak_geodata/institutions.dart` to access schools, colleges,
/// universities, and multi-campus branch hierarchies without pulling in area data.
library;

export 'src/data/institutions.dart';
export 'src/institutions.dart';
export 'src/models.dart'
    show InstitutionBranch, InstitutionSearchOptions, PakistanInstitution;
