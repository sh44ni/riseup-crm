/**
 * Text and Data Formatting Utilities for Rise Up Roofing CRM
 * Provides consistent formatting for names, addresses, cities, and zip codes.
 */

// Common surname particles that should remain lowercase in the middle of a name
const NAME_LOWERCASE_PARTICLES = new Set([
  "de", "la", "van", "von", "der", "den", "del", "di", "da", "du", "ter", "y", "le", "al", "el", "bin", "bint", "ibn"
]);

// Roman numerals up to XX (20)
const ROMAN_NUMERALS = new Set([
  "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x",
  "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx"
]);

// Common name suffixes
const SUFFIX_MAP: Record<string, string> = {
  "jr": "Jr.",
  "jr.": "Jr.",
  "sr": "Sr.",
  "sr.": "Sr.",
  "esq": "Esq.",
  "esq.": "Esq.",
  "ii": "II",
  "iii": "III",
  "iv": "IV",
  "v": "V",
  "vi": "VI",
  "vii": "VII",
  "viii": "VIII",
  "ix": "IX",
  "x": "X",
  "md": "MD",
  "m.d.": "MD",
  "dds": "DDS",
  "d.d.s.": "DDS",
  "phd": "PhD",
  "ph.d.": "PhD",
  "dvm": "DVM",
  "rn": "RN",
  "cpa": "CPA",
  "pe": "PE",
};

// Common honorific prefixes
const PREFIX_MAP: Record<string, string> = {
  "mr": "Mr.",
  "mr.": "Mr.",
  "mrs": "Mrs.",
  "mrs.": "Mrs.",
  "ms": "Ms.",
  "ms.": "Ms.",
  "dr": "Dr.",
  "dr.": "Dr.",
  "prof": "Prof.",
  "prof.": "Prof.",
  "rev": "Rev.",
  "rev.": "Rev.",
  "st": "St.",
  "st.": "St.",
};

// Business & entity acronyms that should remain uppercase in names
const UPPERCASE_ACRONYMS = new Set([
  "llc", "llp", "inc", "hoa", "poa", "usa", "diy", "vip", "e2e", "ceo", "cfo"
]);

// US State names and 2-letter postal codes
const US_STATE_MAP: Record<string, string> = {
  "al": "AL", "alabama": "AL",
  "ak": "AK", "alaska": "AK",
  "az": "AZ", "arizona": "AZ",
  "ar": "AR", "arkansas": "AR",
  "ca": "CA", "california": "CA", "calif": "CA",
  "co": "CO", "colorado": "CO",
  "ct": "CT", "connecticut": "CT",
  "de": "DE", "delaware": "DE",
  "dc": "DC", "district of columbia": "DC",
  "fl": "FL", "florida": "FL",
  "ga": "GA", "georgia": "GA",
  "hi": "HI", "hawaii": "HI",
  "id": "ID", "idaho": "ID",
  "il": "IL", "illinois": "IL",
  "in": "IN", "indiana": "IN",
  "ia": "IA", "iowa": "IA",
  "ks": "KS", "kansas": "KS",
  "ky": "KY", "kentucky": "KY",
  "la": "LA", "louisiana": "LA",
  "me": "ME", "maine": "ME",
  "md": "MD", "maryland": "MD",
  "ma": "MA", "massachusetts": "MA",
  "mi": "MI", "michigan": "MI",
  "mn": "MN", "minnesota": "MN",
  "ms": "MS", "mississippi": "MS",
  "mo": "MO", "missouri": "MO",
  "mt": "MT", "montana": "MT",
  "ne": "NE", "nebraska": "NE",
  "nv": "NV", "nevada": "NV",
  "nh": "NH", "new hampshire": "NH",
  "nj": "NJ", "new jersey": "NJ",
  "nm": "NM", "new mexico": "NM",
  "ny": "NY", "new york": "NY",
  "nc": "NC", "north carolina": "NC",
  "nd": "ND", "north dakota": "ND",
  "oh": "OH", "ohio": "OH",
  "ok": "OK", "oklahoma": "OK",
  "or": "OR", "oregon": "OR",
  "pa": "PA", "pennsylvania": "PA",
  "ri": "RI", "rhode island": "RI",
  "sc": "SC", "south carolina": "SC",
  "sd": "SD", "south dakota": "SD",
  "tn": "TN", "tennessee": "TN",
  "tx": "TX", "texas": "TX",
  "ut": "UT", "utah": "UT",
  "vt": "VT", "vermont": "VT",
  "va": "VA", "virginia": "VA",
  "wa": "WA", "washington": "WA",
  "wv": "WV", "west virginia": "WV",
  "wi": "WI", "wisconsin": "WI",
  "wy": "WY", "wyoming": "WY",
};

// Well-known Celtic 'Mac' surnames
const MAC_EXCEPTIONS = new Set([
  "macarthur", "macdonald", "macdougall", "macfarlane", "macgregor",
  "macintyre", "macintosh", "mackay", "mackenzie", "mackinnon",
  "maclean", "macleod", "macmillan", "macneil", "macnicol",
  "macpherson", "macrae", "mactavish"
]);

// Directionals
const DIRECTIONALS: Record<string, string> = {
  "n": "N", "north": "N", "n.": "N",
  "s": "S", "south": "S", "s.": "S",
  "e": "E", "east": "E", "e.": "E",
  "w": "W", "west": "W", "w.": "W",
  "ne": "NE", "northeast": "NE", "ne.": "NE", "n.e.": "NE",
  "nw": "NW", "northwest": "NW", "nw.": "NW", "n.w.": "NW",
  "se": "SE", "southeast": "SE", "se.": "SE", "s.e.": "SE",
  "sw": "SW", "southwest": "SW", "sw.": "SW", "s.w.": "SW",
};

// USPS standard street suffixes
const STREET_SUFFIX_MAP: Record<string, string> = {
  "st": "St", "st.": "St", "street": "St",
  "ave": "Ave", "ave.": "Ave", "avenue": "Ave",
  "rd": "Rd", "rd.": "Rd", "road": "Rd",
  "dr": "Dr", "dr.": "Dr", "drive": "Dr",
  "blvd": "Blvd", "blvd.": "Blvd", "boulevard": "Blvd",
  "ln": "Ln", "ln.": "Ln", "lane": "Ln",
  "ct": "Ct", "ct.": "Ct", "court": "Ct",
  "cir": "Cir", "cir.": "Cir", "circle": "Cir",
  "pl": "Pl", "pl.": "Pl", "place": "Pl",
  "pkwy": "Pkwy", "pkwy.": "Pkwy", "parkway": "Pkwy",
  "way": "Way", "wy": "Way",
  "hwy": "Hwy", "hwy.": "Hwy", "highway": "Hwy",
  "trl": "Trl", "trl.": "Trl", "trail": "Trl",
  "ter": "Ter", "ter.": "Ter", "terr": "Ter", "terrace": "Ter",
  "loop": "Loop",
  "walk": "Walk",
  "cswy": "Cswy", "causeway": "Cswy",
  "path": "Path",
  "run": "Run",
  "row": "Row",
  "sq": "Sq", "square": "Sq",
  "aly": "Aly", "alley": "Aly",
  "xing": "Xing", "crossing": "Xing",
};

// Unit designators
const UNIT_DESIGNATORS: Record<string, string> = {
  "apt": "Apt", "apt.": "Apt", "apartment": "Apt",
  "ste": "Ste", "ste.": "Ste", "suite": "Ste",
  "unit": "Unit",
  "bldg": "Bldg", "bldg.": "Bldg", "building": "Bldg",
  "spc": "Spc", "spc.": "Spc", "space": "Spc",
  "fl": "Fl", "fl.": "Fl", "floor": "Fl",
  "rm": "Rm", "rm.": "Rm", "room": "Rm",
  "dept": "Dept", "dept.": "Dept", "department": "Dept",
  "#": "#",
};

/**
 * Collapses consecutive whitespace characters and strips ends.
 */
function cleanWhitespace(val: string | null | undefined): string {
  if (!val) return "";
  return String(val).replace(/\s+/g, " ").trim();
}

/**
 * Capitalizes first, middle, and last names appropriately.
 * Handles casing, suffixes, Roman numerals, initials, Celtic names, apostrophes, hyphens, and particles.
 */
export function formatPersonName(rawName: string | null | undefined): string {
  const clean = cleanWhitespace(rawName);
  if (!clean) return "";

  const isUniformCase = clean === clean.toUpperCase() || clean === clean.toLowerCase();
  const tokens = clean.split(" ");
  const formattedTokens: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const hasTrailingComma = token.endsWith(",");
    const coreToken = token.replace(/,+$/, "");
    const lowerCore = coreToken.toLowerCase();

    // 1. Suffix checks
    if (SUFFIX_MAP[lowerCore]) {
      let formatted = SUFFIX_MAP[lowerCore];
      if (hasTrailingComma) formatted += ",";
      formattedTokens.push(formatted);
      continue;
    }

    // 2. Prefix / honorific checks
    if (PREFIX_MAP[lowerCore]) {
      let formatted = PREFIX_MAP[lowerCore];
      if (hasTrailingComma) formatted += ",";
      formattedTokens.push(formatted);
      continue;
    }

    // 3. Roman numerals
    if (ROMAN_NUMERALS.has(lowerCore)) {
      let formatted = lowerCore.toUpperCase();
      if (hasTrailingComma) formatted += ",";
      formattedTokens.push(formatted);
      continue;
    }

    // 4. Particles in the middle of a name
    if (NAME_LOWERCASE_PARTICLES.has(lowerCore) && i > 0) {
      let formatted = lowerCore;
      if (hasTrailingComma) formatted += ",";
      formattedTokens.push(formatted);
      continue;
    }

    // 5. Middle initials or single letters
    if (/^[a-zA-Z]\.?$/.test(coreToken)) {
      let formatted = `${coreToken[0].toUpperCase()}.`;
      if (hasTrailingComma) formatted += ",";
      formattedTokens.push(formatted);
      continue;
    }

    // Helper for single word formatting
    const formatWord = (w: string): string => {
      if (!w) return "";
      const wLower = w.toLowerCase();
      // Preserve or uppercase alphanumeric tokens (e.g. E2E, 3M, A1) and business acronyms (LLC, HOA, etc.)
      if (UPPERCASE_ACRONYMS.has(wLower) || (/\d/.test(w) && /[a-zA-Z]/.test(w))) {
        return w.toUpperCase();
      }
      // If word is already mixed case and input wasn't uniform case, preserve it
      if (!isUniformCase && w !== w.toLowerCase() && w !== w.toUpperCase() && /[A-Z]/.test(w.slice(1))) {
        return w;
      }
      // Celtic 'Mc' prefix
      if (wLower.startsWith("mc") && w.length > 2) {
        return "Mc" + w[2].toUpperCase() + w.slice(3).toLowerCase();
      }
      // Celtic 'Mac' exceptions
      if (MAC_EXCEPTIONS.has(wLower)) {
        return "Mac" + w[3].toUpperCase() + w.slice(4).toLowerCase();
      }
      // Default: Capitalize first letter
      return wLower.charAt(0).toUpperCase() + wLower.slice(1);
    };

    let formatted = "";
    if (coreToken.includes("-")) {
      formatted = coreToken.split("-").map(formatWord).join("-");
    } else if (coreToken.includes("'") || coreToken.includes("’")) {
      const delim = coreToken.includes("'") ? "'" : "’";
      const parts = coreToken.split(delim);
      if (parts.length === 2 && parts[0].length <= 2) {
        formatted = formatWord(parts[0]) + "'" + formatWord(parts[1]);
      } else {
        formatted = parts.map(formatWord).join(delim);
      }
    } else {
      formatted = formatWord(coreToken);
    }

    if (hasTrailingComma) formatted += ",";
    formattedTokens.push(formatted);
  }

  return formattedTokens.join(" ");
}

/**
 * Standardizes address capitalization, spacing, directionals, unit designators, and suffixes.
 */
export function formatStreetAddress(rawAddress: string | null | undefined): string {
  const clean = cleanWhitespace(rawAddress);
  if (!clean) return "";

  // PO Box
  const poBoxMatch = clean.match(/^(?:p\.?\s*o\.?\s*box|post\s+office\s+box)\s+(\S+.*)$/i);
  if (poBoxMatch) {
    const boxNum = cleanWhitespace(poBoxMatch[1]);
    return `PO Box ${/^[a-zA-Z]+$/.test(boxNum) ? boxNum.toUpperCase() : boxNum}`;
  }

  const commaSegments = clean.split(",").map(s => s.trim()).filter(Boolean);
  const formattedSegments: string[] = [];

  for (let segIdx = 0; segIdx < commaSegments.length; segIdx++) {
    const segment = commaSegments[segIdx];
    const tokens = segment.split(" ");
    const formattedTokens: string[] = [];
    let skipNext = false;

    let unitStartIdx = tokens.length;
    for (let j = 0; j < tokens.length; j++) {
      const t = tokens[j];
      const lowerC = t.replace(/\.+$/, "").toLowerCase();
      if (
        UNIT_DESIGNATORS[lowerC] ||
        /^#([a-zA-Z0-9\-]+)$/.test(t) ||
        /^(apt|ste|unit)\.?([a-zA-Z0-9\-]+)$/i.test(t)
      ) {
        unitStartIdx = j;
        break;
      }
    }

    const streetEndIdx = unitStartIdx - 1;
    let suffixIdx = -1;
    if (streetEndIdx >= 1) {
      const endCore = tokens[streetEndIdx].replace(/\.+$/, "").toLowerCase();
      const prevCore = streetEndIdx >= 2 ? tokens[streetEndIdx - 1].replace(/\.+$/, "").toLowerCase() : "";
      if (DIRECTIONALS[endCore] && prevCore && STREET_SUFFIX_MAP[prevCore]) {
        suffixIdx = streetEndIdx - 1;
      } else if (STREET_SUFFIX_MAP[endCore]) {
        suffixIdx = streetEndIdx;
      }
    }

    for (let i = 0; i < tokens.length; i++) {
      if (skipNext) {
        skipNext = false;
        continue;
      }
      const token = tokens[i];
      const coreToken = token.replace(/\.+$/, "");
      const lowerToken = token.toLowerCase();
      const lowerCore = coreToken.toLowerCase();

      // State code in trailing comma segment (e.g. "123 Main St, Oceanside, CA")
      if (segIdx > 0 && coreToken.length === 2 && US_STATE_MAP[lowerCore]) {
        formattedTokens.push(US_STATE_MAP[lowerCore]);
        continue;
      }

      // 1. Directionals (do not abbreviate if it is the street name immediately before the suffix)
      if (DIRECTIONALS[lowerCore] && i !== suffixIdx - 1) {
        formattedTokens.push(DIRECTIONALS[lowerCore]);
        continue;
      }

      // 2. Unit Designators
      if (UNIT_DESIGNATORS[lowerCore]) {
        const desig = UNIT_DESIGNATORS[lowerCore];
        if (i + 1 < tokens.length) {
          const nextToken = tokens[i + 1];
          const formattedUnit = /[a-zA-Z]/.test(nextToken) ? nextToken.toUpperCase() : nextToken;
          if (desig === "#") {
            formattedTokens.push(`#${formattedUnit}`);
          } else {
            formattedTokens.push(`${desig} ${formattedUnit}`);
          }
          skipNext = true;
          continue;
        } else {
          formattedTokens.push(desig);
          continue;
        }
      }

      // Unit with attached hash/code
      const hashMatch = token.match(/^#([a-zA-Z0-9\-]+)$/);
      if (hashMatch) {
        formattedTokens.push(`#${hashMatch[1].toUpperCase()}`);
        continue;
      }

      const aptAttached = token.match(/^(apt|ste|unit)\.?([a-zA-Z0-9\-]+)$/i);
      if (aptAttached) {
        const desig = aptAttached[1].charAt(0).toUpperCase() + aptAttached[1].slice(1).toLowerCase();
        formattedTokens.push(`${desig} ${aptAttached[2].toUpperCase()}`);
        continue;
      }

      // 3. Street Suffixes (only at the suffix position)
      if (i === suffixIdx && (STREET_SUFFIX_MAP[lowerToken] || STREET_SUFFIX_MAP[lowerCore])) {
        formattedTokens.push(STREET_SUFFIX_MAP[lowerToken] || STREET_SUFFIX_MAP[lowerCore]);
        continue;
      }

      // 4. Ordinals: 1st, 2nd, etc.
      const ordinalMatch = lowerToken.match(/^(\d+)(st|nd|rd|th)$/);
      if (ordinalMatch) {
        formattedTokens.push(`${ordinalMatch[1]}${ordinalMatch[2]}`);
        continue;
      }

      // 5. Highway / Route
      const hwyMatch = token.match(/^(us|i|sr|ca|cr|state\s*route)[\s\-]?(\d+[a-zA-Z]?)$/i);
      if (hwyMatch) {
        formattedTokens.push(`${hwyMatch[1].toUpperCase()}-${hwyMatch[2].toUpperCase()}`);
        continue;
      }

      // 6. Default
      if (token !== token.toLowerCase() && token !== token.toUpperCase() && /[A-Z]/.test(token.slice(1))) {
        formattedTokens.push(token);
      } else {
        formattedTokens.push(token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
      }
    }
    const segResult = formattedTokens.join(" ");
    // Collapse duplicate consecutive trailing segments (e.g. "Oceanside, CA, CA" -> "Oceanside, CA")
    if (formattedSegments.length === 0 || formattedSegments[formattedSegments.length - 1].toLowerCase() !== segResult.toLowerCase()) {
      formattedSegments.push(segResult);
    }
  }

  let result = formattedSegments.join(", ");
  result = result.replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
  return result;
}

/**
 * Standardizes city name capitalization and spacing, stripping any accidental trailing state/zip segments.
 */
export function formatCityName(rawCity: string | null | undefined): string {
  let clean = cleanWhitespace(rawCity);
  if (!clean) return "";

  // Strip trailing state/zip comma segments (e.g. "Oceanside, CA" or "Oceanside, CA, CA" -> "Oceanside")
  if (clean.includes(",")) {
    const parts = clean.split(",").map(s => s.trim()).filter(Boolean);
    clean = parts[0] || "";
  }
  // Also strip trailing 2-letter state code + optional zip if separated by space after comma removal
  clean = clean.replace(/\s+\b(?:CA|California)\b(?:\s+\d{5}(?:-\d{4})?)?$/i, "").trim();
  if (!clean) return "";

  const words = clean.split(" ");
  const formattedWords: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const wLower = w.toLowerCase();
    if ((wLower === "de" || wLower === "del") && i > 0) {
      formattedWords.push(wLower);
    } else {
      formattedWords.push(wLower.charAt(0).toUpperCase() + wLower.slice(1));
    }
  }

  return formattedWords.join(" ");
}

/**
 * Standardizes US state names and 2-letter postal abbreviations (e.g. "california" -> "CA", "ca" -> "CA").
 */
export function formatStateCode(rawState: string | null | undefined): string {
  const clean = cleanWhitespace(rawState).replace(/\.+$/, "");
  if (!clean) return "";
  const lower = clean.toLowerCase();
  if (US_STATE_MAP[lower]) {
    return US_STATE_MAP[lower];
  }
  if (/^[a-zA-Z]{2}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

/**
 * Standardizes 5-digit and 9-digit (ZIP+4) US zip codes.
 */
export function formatZipCode(rawZip: string | null | undefined): string {
  const clean = cleanWhitespace(rawZip);
  if (!clean) return "";

  const match = clean.match(/\b(\d{5}(?:-\d{4})?)\b/);
  if (match) {
    return match[1];
  }

  const digits = clean.replace(/\D/g, "");
  if (digits.length === 5) {
    return digits;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }

  return clean;
}
