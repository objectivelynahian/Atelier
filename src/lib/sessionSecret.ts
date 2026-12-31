const MIN_SESSION_SECRET_LENGTH = 32;
const MIN_SESSION_SECRET_DISTINCT_CHARS = 12;
const DEV_SESSION_SECRET = "atelier-local-dev-secret-change-in-production";
const KNOWN_WEAK_SECRET_PATTERNS = [
  /replace-with/i,
  /change[-_ ]?me/i,
  /long[-_ ]?random[-_ ]?string/i,
  /dev[-_ ]?secret/i,
  /your[-_ ]?secret/i,
  /example/i,
];

function isHighEntropySecret(secret: string): boolean {
  if (secret.length < MIN_SESSION_SECRET_LENGTH) return false;
  if (KNOWN_WEAK_SECRET_PATTERNS.some((pattern) => pattern.test(secret))) {
    return false;
  }
  if (secret === DEV_SESSION_SECRET) return false;
  return new Set(secret).size >= MIN_SESSION_SECRET_DISTINCT_CHARS;
}

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  const isProduction =
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

  if (configured && isHighEntropySecret(configured)) {
    return configured;
  }

  if (isProduction) {
    throw new Error(
      `SESSION_SECRET must be set to a high-entropy random string of at least ${MIN_SESSION_SECRET_LENGTH} characters in production. Generate one with \`openssl rand -hex 32\`.`
    );
  }

  return configured || DEV_SESSION_SECRET;
}

export const SESSION_SECRET = resolveSessionSecret();
