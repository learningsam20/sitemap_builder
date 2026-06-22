import { createHash } from 'node:crypto';
import { chmodSync, existsSync } from 'node:fs';
import { v4 as uuidv4 } from 'uuid';

/**
 * Normalizes a URL: resolves relative URLs against base, strips fragments,
 * and optionally strips query parameters.
 */
export function normalizeUrl(url: string, base?: string, stripQueryParams = false): string {
  let resolved: URL;
  try {
    resolved = new URL(url, base);
  } catch {
    // If URL is invalid, return as-is
    return url;
  }
  // Strip fragment
  resolved.hash = '';
  // Optionally strip query params
  if (stripQueryParams) {
    resolved.search = '';
  }
  // Remove trailing slash from pathname (except root)
  if (resolved.pathname.length > 1 && resolved.pathname.endsWith('/')) {
    resolved.pathname = resolved.pathname.slice(0, -1);
  }
  return resolved.toString();
}

/**
 * Generates a UUID v4.
 */
export function generateId(): string {
  return uuidv4();
}

/**
 * Returns a hex SHA-256 hash of the given text.
 */
export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Sets file permissions (chmod) on POSIX platforms.
 */
export function setFilePermissions(filePath: string, mode: number): void {
  if (process.platform !== 'win32') {
    if (existsSync(filePath)) {
      chmodSync(filePath, mode);
    }
  }
}

/**
 * Returns the hostname (domain) of the given URL.
 */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/**
 * Returns true if the URL's domain matches any of the given domains.
 */
export function isUrlInDomains(url: string, domains: string[]): boolean {
  const host = domainOf(url);
  if (!host) return false;
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Returns a promise that resolves after `ms` milliseconds.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Masks a password value for display purposes.
 */
export function maskPassword(_value: string): string {
  return '****';
}
