// Stops a saved API key being sent to a host it wasn't entered for.

export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function needsNewKey(input: {
  currentUrl: string; // the URL the server calls now
  nextUrl: string; // the URL it would call after saving
  newKey: boolean;
  storedKey: boolean;
  envKey: boolean;
}): boolean {
  const { currentUrl, nextUrl, newKey, storedKey, envKey } = input;
  const current = originOf(currentUrl);
  const next = originOf(nextUrl);
  if (next === current) return false;
  // A key from the environment can't be re-entered, and clearing then re-setting
  // the URL must not get around that, so only a first-time setup is allowed.
  if (envKey) return current !== null;
  return storedKey && !newKey && next !== null;
}
