export interface RedactionResult {
  redactedText: string;
  tokenMap: Record<string, string>;
  redactionCount: number;
}

const CNIC_REGEX = /\b\d{5}-\d{7}-\d\b/g;
const PK_MOBILE_REGEX = /(?:\+92|0092|0)3\d{2}-?\d{7}\b/g;
const LABELED_POLICY_REGEX =
  /\b(Policy|Certificate|Cover\s*Note|PMD)\s*(?:No\.?|#|Number)?\s*[:\-]\s*([A-Z0-9][A-Z0-9/-]{4,24})\b/gi;
const PREFIX_POLICY_REGEX = /\b(?:POL|TAK|HOVP)[A-Z0-9/-]{4,20}\b/g;
const CHASSIS_REGEX = /\b[A-Z]{2,5}\d{1,3}-\d{6,7}\b/g;
const LABELED_NAME_REGEX =
  /\b(Name|Participant|Insured|Owner|Seller|Dealer|Surveyor)\s*[:\-]\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})/g;

export function redactPII(
  input: string,
  extraNames: string[] = []
): RedactionResult {
  const tokenMap: Record<string, string> = {};
  const reverseMap = new Map<string, string>();
  const counters = {
    CNIC: 0,
    PHONE: 0,
    POLICY: 0,
    CHASSIS: 0,
    NAME: 0,
  };

  function getToken(
    kind: keyof typeof counters,
    originalValue: string
  ): string {
    const existing = reverseMap.get(`${kind}:${originalValue}`);
    if (existing) return existing;
    counters[kind] += 1;
    const token = `[${kind}_${counters[kind]}]`;
    tokenMap[token] = originalValue;
    reverseMap.set(`${kind}:${originalValue}`, token);
    return token;
  }

  let redacted = input;

  redacted = redacted.replace(CNIC_REGEX, (match) => getToken("CNIC", match));
  redacted = redacted.replace(PK_MOBILE_REGEX, (match) =>
    getToken("PHONE", match)
  );
  redacted = redacted.replace(
    LABELED_POLICY_REGEX,
    (_full, label: string, code: string) =>
      `${label}: ${getToken("POLICY", code)}`
  );
  redacted = redacted.replace(PREFIX_POLICY_REGEX, (match) =>
    getToken("POLICY", match)
  );
  redacted = redacted.replace(CHASSIS_REGEX, (match) =>
    getToken("CHASSIS", match)
  );
  redacted = redacted.replace(
    LABELED_NAME_REGEX,
    (_full, label: string, personName: string) =>
      `${label}: ${getToken("NAME", personName.trim())}`
  );

  for (const name of extraNames) {
    const trimmed = name.trim();
    if (trimmed.length < 2) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "gi");
    redacted = redacted.replace(regex, (match) => getToken("NAME", match));
  }

  return {
    redactedText: redacted,
    tokenMap,
    redactionCount: Object.keys(tokenMap).length,
  };
}

export function restorePII(
  text: string,
  tokenMap: Record<string, string>
): string {
  let restored = text;
  for (const [token, original] of Object.entries(tokenMap)) {
    restored = restored.split(token).join(original);
  }
  return restored;
}
