/** Constant-time UTF-8 string comparison for Bearer token verification. */
export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/** Extracts Bearer token from Authorization header and compares against configured secret. */
export function verifyBearerToken(authHeader: string | undefined, expectedToken: string | undefined): boolean {
  if (!expectedToken || !expectedToken.trim()) {
    return false;
  }
  if (!authHeader) {
    return false;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return false;
  }
  return constantTimeEqual(match[1].trim(), expectedToken.trim());
}

/** Resolves CORS Access-Control-Allow-Origin header based on ALLOWED_ORIGINS config. */
export function resolveAllowedOrigin(
  requestOrigin: string | undefined,
  configuredOrigins: string | undefined,
): string {
  const raw = (configuredOrigins ?? '*').trim();
  if (!raw || raw === '*') {
    return '*';
  }
  if (!requestOrigin) {
    return '';
  }
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (list.includes('*') || list.includes(requestOrigin)) {
    return requestOrigin;
  }
  // Allow Edge/Chrome extensions when explicitly listed as chrome-extension://*
  if (
    requestOrigin.startsWith('chrome-extension://') &&
    list.includes('chrome-extension://*')
  ) {
    return requestOrigin;
  }
  return '';
}
