/**
 * Removes keys, tokens, addresses and home folders from everything that reaches the live feed. The senders do this too,
 * but a machine keeps the sender that its build started with, and the feed never deletes anything.
 * scripts/physproof_streamd.py holds the same rules. tests/scrub.test.mjs checks that both clean the same text.
 */

const KEY_GAP = String.raw`(?:\s|\\+[nrt])+`;
const KEY_BODY = String.raw`(?:${KEY_GAP}(?:Proc-Type|DEK-Info|Comment|Version): ?[^\\\r\n]*|${KEY_GAP}[A-Za-z0-9+/=]{16,})*(?:${KEY_GAP}[A-Za-z0-9+/]*=)?`;
const KEY_BEGIN = '-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----';
const KEY_END = '-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----';

const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // A whole key, then one whose end is missing, then one whose start is missing.
  [new RegExp(String.raw`${KEY_BEGIN}(?:(?!-----BEGIN )[\s\S])*?${KEY_END}`, 'g'), '[REDACTED_KEY]'],
  [new RegExp(`${KEY_BEGIN}${KEY_BODY}`, 'g'), '[REDACTED_KEY]'],
  [
    new RegExp(
      String.raw`(?<![A-Za-z0-9+/=\\])(?:[A-Za-z0-9+/=]{16,}${KEY_GAP}){0,200}(?:[A-Za-z0-9+/=]+${KEY_GAP})?${KEY_END}`,
      'g'
    ),
    '[REDACTED_KEY]',
  ],
  [/\bAGE-SECRET-KEY-1[A-Z0-9]{20,}/g, '[REDACTED_KEY]'],
  [
    /[A-Za-z]:(?:\\+|\/)Users(?:\\+|\/)(?:[^\\/\s"'`<>|]+(?: [^\\/\s"'`<>|]+){1,2}(?=[\\/])|[^\\/\s"'`<>|]+)/gi,
    '<home>',
  ],
  [/\/Users\/[A-Za-z0-9._-]+/g, '<home>'],
  [/\/home\/[A-Za-z0-9._-]+/g, '<home>'],
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/:@"'<>]*:[^\s/@"'<>]+@/gi, '$1[REDACTED]@'],
  // The older sender of Gemini's thoughts looks for email addresses first and takes the end of such a password for one.
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/:@"'<>]*:[^\s/@"'<>]*\[REDACTED_EMAIL\]/gi, '$1[REDACTED]'],
  [
    /\b(?:gh[pousr]_|github_pat_|glpat-|cf(?:ut|at|k|oat)_|op_service_account_|ops_eyJ|crsr_|whsec_|sk-|[sr]k_(?:live|test)_|xai-|hf_|npm_|pypi-|dop_v1_|tskey-|xox[a-z]-|xapp-|ya29\.|GOCSPX-)[A-Za-z0-9_.-]{10,}/g,
    '[REDACTED_TOKEN]',
  ],
  [/\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/g, '[REDACTED_TOKEN]'],
  [/\bAIza[A-Za-z0-9_-]{30,}/g, '[REDACTED_TOKEN]'],
  [/\b1\/\/0[A-Za-z0-9_-]{20,}/g, '[REDACTED_TOKEN]'],
  [/\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g, '[REDACTED_TOKEN]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*)?/g, '[REDACTED_TOKEN]'],
  [/\bhooks\.slack\.com\/(?:services|workflows)\/[A-Za-z0-9/_-]+/g, '[REDACTED_TOKEN]'],
  [/Bearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, 'Bearer [REDACTED]'],
  [/\b(authorization\\*["']?\s*[:=]\s*\\*["']?(?:basic|token))\s+[A-Za-z0-9+/=._-]{8,}/gi, '$1 [REDACTED]'],
  // A name such as DB_PASSWORD or api-key with its value, also in a web address and in JSON.
  [
    /((?:password|passwd|secret|(?:api|access|private|secret|signing)[_-]?key|(?:auth|access|ingest|refresh|api|session|bot)[_-]?token|_token|[?&](?:token|key|sig|signature)|[?&]x-(?:amz|goog)-signature)\\*["']?\s*[=:]\s*\\*["']?)(?!\[REDACTED)[A-Za-z0-9+/_.=~%-]{12,}/gi,
    '$1[REDACTED]',
  ],
  [/\b[A-Za-z0-9._%+-]{1,64}@(?!users\.noreply\.github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]'],
  [
    /\b(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/g,
    '[REDACTED_IP]',
  ],
];

export function scrubText(text: string): string {
  let out = text;
  for (const [rule, replacement] of RULES) out = out.replace(rule, replacement);
  return out;
}

/** The same value with every text in it cleaned. Names of fields stay. */
export function scrubValue<T>(value: T): T {
  if (typeof value === 'string') return scrubText(value) as T;
  if (Array.isArray(value)) return value.map(scrubValue) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([name, v]) => [name, scrubValue(v)])) as T;
  }
  return value;
}

const KEY_START_RE = new RegExp(KEY_BEGIN, 'g');
const KEY_STOP_RE = new RegExp(KEY_END);
const KEY_LINE_RE = /^\s*(?:[A-Za-z0-9+/=]*|(?:Proc-Type|DEK-Info|Comment|Version): .*)\s*$/;

/** Removes a private key that comes as several lines. One line alone doesn't show that it is part of a key. */
export class KeyLines {
  private inside = false;

  /** Returns the line without the key, or null if the whole line is part of one. */
  clean(line: string): string | null {
    if (this.inside) {
      const stop = KEY_STOP_RE.exec(line);
      if (stop) {
        this.inside = false;
        const rest = line.slice(stop.index + stop[0].length);
        return rest.trim() ? this.clean(rest) : null;
      }
      if (line.split('\n').every((part) => KEY_LINE_RE.test(part))) return null;
    }
    const start = [...line.matchAll(KEY_START_RE)].at(-1);
    this.inside = start !== undefined && !KEY_STOP_RE.test(line.slice(start.index));
    return this.inside ? scrubText(line) : line;
  }

  get open(): boolean {
    return this.inside;
  }
}
