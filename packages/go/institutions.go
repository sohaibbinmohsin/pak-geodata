package pakgeodata

import (
	"encoding/json"
	"io/fs"
	"sort"
	"strings"
	"sync"
	"unicode"
)

type institutionTokenIndex struct {
	instSet  map[string]struct{}
	instList []string
	allSet   map[string]struct{}
	allList  []string
}

var (
	initInstitutionsOnce sync.Once

	institutions           []Institution
	institutionByID        map[string]Institution
	institutionsByCategory map[string][]Institution
	institutionsByCity     map[string][]Institution
	institutionsByProvince map[string][]Institution
	institutionTokensByID  map[string]institutionTokenIndex
)

func addInstitutionTokens(set map[string]struct{}, text string) {
	for _, tok := range tokenizeInstitutionQuery(normalizeInstitutionQuery(text)) {
		set[tok] = struct{}{}
	}
}

func tokenSetToSlice(set map[string]struct{}) []string {
	list := make([]string, 0, len(set))
	for tok := range set {
		list = append(list, tok)
	}
	return list
}

func initInstitutionsData() {
	initInstitutionsOnce.Do(func() {
		institutionByID = make(map[string]Institution)
		institutionsByCategory = make(map[string][]Institution)
		institutionsByCity = make(map[string][]Institution)
		institutionsByProvince = make(map[string][]Institution)
		institutionTokensByID = make(map[string]institutionTokenIndex)

		var instFiles []string
		_ = fs.WalkDir(dataFS, "data/institutions", func(path string, d fs.DirEntry, err error) error {
			if err == nil && !d.IsDir() && strings.HasSuffix(path, ".json") {
				instFiles = append(instFiles, path)
			}
			return nil
		})
		sort.Strings(instFiles)

		for _, filePath := range instFiles {
			fileBytes, err := dataFS.ReadFile(filePath)
			if err != nil {
				continue
			}
			var fileInsts []Institution
			if err := json.Unmarshal(fileBytes, &fileInsts); err != nil {
				continue
			}
			for _, inst := range fileInsts {
				if inst.Aliases == nil {
					inst.Aliases = []string{}
				}
				if inst.Branches == nil {
					inst.Branches = []InstitutionBranch{}
				}
				for i := range inst.Branches {
					if inst.Branches[i].Aliases == nil {
						inst.Branches[i].Aliases = []string{}
					}
				}

				institutions = append(institutions, inst)
				idKey := strings.ToLower(strings.TrimSpace(inst.ID))
				institutionByID[idKey] = inst

				instSet := make(map[string]struct{})
				addInstitutionTokens(instSet, inst.ID)
				addInstitutionTokens(instSet, inst.Name)
				for _, alias := range inst.Aliases {
					addInstitutionTokens(instSet, alias)
				}

				allSet := make(map[string]struct{}, len(instSet))
				for tok := range instSet {
					allSet[tok] = struct{}{}
				}
				if inst.CityID != "" {
					addInstitutionTokens(allSet, inst.CityID)
				}
				for _, b := range inst.Branches {
					addInstitutionTokens(allSet, b.ID)
					addInstitutionTokens(allSet, b.Name)
					addInstitutionTokens(allSet, b.CityID)
					for _, alias := range b.Aliases {
						addInstitutionTokens(allSet, alias)
					}
				}
				institutionTokensByID[idKey] = institutionTokenIndex{
					instSet:  instSet,
					instList: tokenSetToSlice(instSet),
					allSet:   allSet,
					allList:  tokenSetToSlice(allSet),
				}

				catKey := strings.ToLower(strings.TrimSpace(inst.Category))
				institutionsByCategory[catKey] = append(institutionsByCategory[catKey], inst)

				citySeen := make(map[string]bool)
				provSeen := make(map[string]bool)

				if inst.CityID != "" {
					ck := strings.ToLower(strings.TrimSpace(inst.CityID))
					citySeen[ck] = true
				}
				if inst.ProvinceID != "" {
					pk := strings.ToLower(strings.TrimSpace(inst.ProvinceID))
					provSeen[pk] = true
				}
				for _, b := range inst.Branches {
					if b.CityID != "" {
						citySeen[strings.ToLower(strings.TrimSpace(b.CityID))] = true
					}
					if b.ProvinceID != "" {
						provSeen[strings.ToLower(strings.TrimSpace(b.ProvinceID))] = true
					}
				}

				for ck := range citySeen {
					institutionsByCity[ck] = append(institutionsByCity[ck], inst)
				}
				for pk := range provSeen {
					institutionsByProvince[pk] = append(institutionsByProvince[pk], inst)
				}
			}
		}
	})
}

func cloneInstitution(inst Institution) Institution {
	cp := inst
	if inst.Aliases != nil {
		cp.Aliases = make([]string, len(inst.Aliases))
		copy(cp.Aliases, inst.Aliases)
	} else {
		cp.Aliases = []string{}
	}
	if inst.Branches != nil {
		cp.Branches = make([]InstitutionBranch, len(inst.Branches))
		for i, b := range inst.Branches {
			bc := b
			if b.Aliases != nil {
				bc.Aliases = make([]string, len(b.Aliases))
				copy(bc.Aliases, b.Aliases)
			} else {
				bc.Aliases = []string{}
			}
			cp.Branches[i] = bc
		}
	} else {
		cp.Branches = []InstitutionBranch{}
	}
	return cp
}

func cloneInstitutions(list []Institution) []Institution {
	res := make([]Institution, len(list))
	for i, inst := range list {
		res[i] = cloneInstitution(inst)
	}
	return res
}

func normalizeInstitutionQuery(text string) string {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(text)))
	return strings.Join(fields, " ")
}

func tokenizeInstitutionQuery(text string) []string {
	var tokens []string
	var cur strings.Builder
	for _, r := range text {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			cur.WriteRune(r)
		} else if cur.Len() > 0 {
			tokens = append(tokens, cur.String())
			cur.Reset()
		}
	}
	if cur.Len() > 0 {
		tokens = append(tokens, cur.String())
	}
	return tokens
}

func instLevenshteinDistance(a, b string) int {
	ra := []rune(a)
	rb := []rune(b)
	m, n := len(ra), len(rb)
	if m == 0 {
		return n
	}
	if n == 0 {
		return m
	}

	prev := make([]int, n+1)
	curr := make([]int, n+1)
	for j := 0; j <= n; j++ {
		prev[j] = j
	}
	for i := 1; i <= m; i++ {
		curr[0] = i
		for j := 1; j <= n; j++ {
			cost := 1
			if unicode.ToLower(ra[i-1]) == unicode.ToLower(rb[j-1]) {
				cost = 0
			}
			del := prev[j] + 1
			ins := curr[j-1] + 1
			sub := prev[j-1] + cost
			minVal := del
			if ins < minVal {
				minVal = ins
			}
			if sub < minVal {
				minVal = sub
			}
			curr[j] = minVal
		}
		prev, curr = curr, prev
	}
	return prev[n]
}

func instTokenMaxDist(length int) int {
	if length <= 3 {
		return 0
	}
	if length <= 5 {
		return 1
	}
	if length <= 8 {
		return 2
	}
	return 3
}

func matchInstitutionTokensFuzzy(qTokens []string, candTokenSet map[string]struct{}, candTokens []string) int {
	totalPenalty := 0
	cleanMatches := 0

	for _, qTok := range qTokens {
		var bestDist int
		if _, ok := candTokenSet[qTok]; ok {
			bestDist = 0
		} else {
			prefixMatch := false
			for _, cTok := range candTokens {
				if strings.HasPrefix(cTok, qTok) {
					prefixMatch = true
					break
				}
			}
			if prefixMatch {
				bestDist = 0
			} else {
				qLen := len(qTok)
				maxDist := instTokenMaxDist(qLen)
				if maxDist == 0 {
					return -1
				}
				bestDist = maxDist + 1
				for _, cTok := range candTokens {
					diff := len(cTok) - qLen
					if diff < 0 {
						diff = -diff
					}
					if diff > maxDist {
						continue
					}
					dist := instLevenshteinDistance(qTok, cTok)
					if dist < bestDist {
						bestDist = dist
						if bestDist == 1 {
							break
						}
					}
				}
				if bestDist > maxDist {
					return -1
				}
			}
		}

		totalPenalty += bestDist
		if bestDist <= 1 {
			cleanMatches++
		}
	}

	requiredClean := (len(qTokens) + 1) / 2
	if cleanMatches < requiredClean {
		return -1
	}

	return totalPenalty
}

func scoreInstitution(inst Institution, q string, qTokens []string) int {
	normID := normalizeInstitutionQuery(inst.ID)
	normName := normalizeInstitutionQuery(inst.Name)
	normAliases := make([]string, len(inst.Aliases))
	for i, a := range inst.Aliases {
		normAliases[i] = normalizeInstitutionQuery(a)
	}

	score := 0

	// Tier 1: Exact ID or alias match
	if normID == q {
		score = 100
	} else {
		for _, a := range normAliases {
			if a == q {
				score = 100
				break
			}
		}
	}

	// Tier 2: Exact canonical name match
	if score < 95 && normName == q {
		score = 95
	}

	// Tier 3: Exact branch ID, branch name, or branch alias match
	if score < 92 {
		for _, b := range inst.Branches {
			if normalizeInstitutionQuery(b.ID) == q || normalizeInstitutionQuery(b.Name) == q {
				score = 92
				break
			}
			matched := false
			for _, a := range b.Aliases {
				if normalizeInstitutionQuery(a) == q {
					matched = true
					break
				}
			}
			if matched {
				score = 92
				break
			}
		}
	}

	// Tier 4: Prefix match on institution name or aliases
	if score < 85 {
		if strings.HasPrefix(normName, q) {
			score = 85
		} else {
			for _, a := range normAliases {
				if strings.HasPrefix(a, q) {
					score = 85
					break
				}
			}
		}
	}

	// Tier 5: Prefix match on branch name or branch aliases
	if score < 80 {
		for _, b := range inst.Branches {
			if strings.HasPrefix(normalizeInstitutionQuery(b.Name), q) {
				score = 80
				break
			}
			matched := false
			for _, a := range b.Aliases {
				if strings.HasPrefix(normalizeInstitutionQuery(a), q) {
					matched = true
					break
				}
			}
			if matched {
				score = 80
				break
			}
		}
	}

	// Tier 6: Substring match on institution name or aliases
	if score < 75 {
		if strings.Contains(normName, q) {
			score = 75
		} else {
			for _, a := range normAliases {
				if strings.Contains(a, q) {
					score = 75
					break
				}
			}
		}
	}

	// Tier 7: Substring match on branch name or branch aliases
	if score < 72 {
		for _, b := range inst.Branches {
			if strings.Contains(normalizeInstitutionQuery(b.Name), q) {
				score = 72
				break
			}
			matched := false
			for _, a := range b.Aliases {
				if strings.Contains(normalizeInstitutionQuery(a), q) {
					matched = true
					break
				}
			}
			if matched {
				score = 72
				break
			}
		}
	}

	// Tier 8: Multi-token match across institution + branches haystack
	if score == 0 && len(qTokens) >= 2 {
		parts := []string{normID, normName}
		parts = append(parts, normAliases...)
		if inst.CityID != "" {
			parts = append(parts, normalizeInstitutionQuery(inst.CityID))
		}
		for _, b := range inst.Branches {
			parts = append(parts, normalizeInstitutionQuery(b.ID), normalizeInstitutionQuery(b.Name), normalizeInstitutionQuery(b.CityID))
			for _, a := range b.Aliases {
				parts = append(parts, normalizeInstitutionQuery(a))
			}
		}
		haystack := strings.Join(parts, " ")
		allMatch := true
		for _, tok := range qTokens {
			if !strings.Contains(haystack, tok) {
				allMatch = false
				break
			}
		}
		if allMatch {
			score = 65
		}
	}

	// Tier 9: Fuzzy Levenshtein fallback for queries >= 4 chars
	if score == 0 && len([]rune(q)) >= 4 {
		qLen := len([]rune(q))
		maxDist := 1
		if qLen >= 7 {
			maxDist = 2
		}
		candidates := []string{normID, normName}
		candidates = append(candidates, normAliases...)
		for _, b := range inst.Branches {
			candidates = append(candidates, normalizeInstitutionQuery(b.Name))
			for _, a := range b.Aliases {
				candidates = append(candidates, normalizeInstitutionQuery(a))
			}
		}
		minDist := maxDist + 1
		for _, cand := range candidates {
			diff := len([]rune(cand)) - qLen
			if diff < 0 {
				diff = -diff
			}
			if diff > maxDist {
				continue
			}
			dist := instLevenshteinDistance(q, cand)
			if dist < minDist {
				minDist = dist
				if minDist == 1 {
					break
				}
			}
		}
		if minDist <= maxDist {
			score = 55 - minDist*10
		}
	}

	// Tier 10: Token-level fuzzy fallback for multi-word queries
	if score == 0 && len(qTokens) >= 2 {
		if idx, ok := institutionTokensByID[strings.ToLower(strings.TrimSpace(inst.ID))]; ok {
			instPenalty := matchInstitutionTokensFuzzy(qTokens, idx.instSet, idx.instList)
			if instPenalty >= 0 {
				s := 32 - instPenalty*3
				if s < 1 {
					s = 1
				}
				if s > score {
					score = s
				}
			}
			if instPenalty != 0 {
				allPenalty := matchInstitutionTokensFuzzy(qTokens, idx.allSet, idx.allList)
				if allPenalty >= 0 {
					s := 30 - allPenalty*3
					if s < 1 {
						s = 1
					}
					if s > score {
						score = s
					}
				}
			}
		}
	}

	return score
}

// GetAllInstitutions returns all verified Pakistani educational institutions.
func GetAllInstitutions() []Institution {
	initInstitutionsData()
	return cloneInstitutions(institutions)
}

// GetInstitutionByID retrieves an educational institution by its canonical slug ID.
func GetInstitutionByID(id string) (Institution, bool) {
	initInstitutionsData()
	key := strings.ToLower(strings.TrimSpace(id))
	inst, ok := institutionByID[key]
	if !ok {
		return Institution{}, false
	}
	return cloneInstitution(inst), true
}

// GetInstitutionsByCategory retrieves all educational institutions matching a category ("school", "college", or "university").
func GetInstitutionsByCategory(category string) []Institution {
	initInstitutionsData()
	key := strings.ToLower(strings.TrimSpace(category))
	list, ok := institutionsByCategory[key]
	if !ok {
		return []Institution{}
	}
	return cloneInstitutions(list)
}

// GetInstitutionsByCity retrieves all educational institutions located in or operating a branch in cityID.
func GetInstitutionsByCity(cityID string) []Institution {
	initInstitutionsData()
	key := strings.ToLower(strings.TrimSpace(cityID))
	list, ok := institutionsByCity[key]
	if !ok {
		return []Institution{}
	}
	return cloneInstitutions(list)
}

// GetInstitutionsByProvince retrieves all educational institutions located in or operating a branch in provinceID.
func GetInstitutionsByProvince(provinceID string) []Institution {
	initInstitutionsData()
	key := strings.ToLower(strings.TrimSpace(provinceID))
	list, ok := institutionsByProvince[key]
	if !ok {
		return []Institution{}
	}
	return cloneInstitutions(list)
}

// GetBranchesByInstitution returns all verified branches or campuses for a given institution ID.
func GetBranchesByInstitution(institutionID string) []InstitutionBranch {
	inst, ok := GetInstitutionByID(institutionID)
	if !ok {
		return []InstitutionBranch{}
	}
	return inst.Branches
}

// SearchInstitutions searches Pakistani educational institutions by name, acronym/alias, or branch.
func SearchInstitutions(query string, opts *InstitutionSearchOptions) []Institution {
	q := normalizeInstitutionQuery(query)
	if q == "" {
		return []Institution{}
	}

	limit := 20
	var category, cityID, provinceID string
	if opts != nil {
		if opts.Limit > 0 {
			limit = opts.Limit
		} else if opts.Limit < 0 {
			return []Institution{}
		}
		category = strings.ToLower(strings.TrimSpace(opts.Category))
		cityID = strings.ToLower(strings.TrimSpace(opts.CityID))
		provinceID = strings.ToLower(strings.TrimSpace(opts.ProvinceID))
	}

	initInstitutionsData()

	var candidates []Institution
	if category != "" {
		candidates = institutionsByCategory[category]
	} else {
		candidates = institutions
	}

	type scoredInst struct {
		inst  Institution
		score int
	}

	qTokens := tokenizeInstitutionQuery(q)
	var scored []scoredInst

	for _, inst := range candidates {
		if cityID != "" {
			matchesCity := strings.ToLower(inst.CityID) == cityID
			if !matchesCity {
				for _, b := range inst.Branches {
					if strings.ToLower(b.CityID) == cityID {
						matchesCity = true
						break
					}
				}
			}
			if !matchesCity {
				continue
			}
		}
		if provinceID != "" {
			matchesProv := strings.ToLower(inst.ProvinceID) == provinceID
			if !matchesProv {
				for _, b := range inst.Branches {
					if strings.ToLower(b.ProvinceID) == provinceID {
						matchesProv = true
						break
					}
				}
			}
			if !matchesProv {
				continue
			}
		}

		s := scoreInstitution(inst, q, qTokens)
		if s > 0 {
			scored = append(scored, scoredInst{inst: inst, score: s})
		}
	}

	sort.Slice(scored, func(i, j int) bool {
		if scored[i].score != scored[j].score {
			return scored[i].score > scored[j].score
		}
		return scored[i].inst.ID < scored[j].inst.ID
	})

	if len(scored) > limit {
		scored = scored[:limit]
	}

	res := make([]Institution, len(scored))
	for i, item := range scored {
		res[i] = cloneInstitution(item.inst)
	}
	return res
}
