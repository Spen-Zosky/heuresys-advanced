/**
 * apps/web/src/lib/next-param.ts — il `next` della pagina di accesso, validato.
 *
 * Spostato dalla pagina di accesso perché lo legge anche la scelta del profilo (ADR-0066): una
 * sola validazione, non due copie che possono divergere.
 */

export function readNextParam(): string | null {
  if (typeof window === "undefined") return null;
  const next = new URLSearchParams(window.location.search).get("next");
  // Same-origin absolute path only: a single leading slash, never protocol-relative
  // ("//evil.com") nor backslash-smuggled ("/\evil.com") — browsers resolve those to a
  // foreign origin, so an unvalidated `next` is an open redirect. F-002.
  if (!next || next[0] !== "/" || next[1] === "/" || next[1] === "\\") return null;
  return next;
}
