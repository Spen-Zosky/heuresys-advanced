/**
 * apps/agent-gateway/scripts/profilo-di-accesso.ts — ADR-0066, un profilo alla volta.
 *
 * Gli script di accettazione entrano come una persona vera; se la persona ha più ruoli, dopo il
 * login la sessione aspetta la scelta del profilo. Qui la si fa con il profilo dichiarato dallo
 * script (`ACC_PROFILO`), mai indovinato: senza un profilo valido lo script si ferma e lo dice.
 */

/** Se la risposta del login chiede la scelta, sceglie `profilo` e restituisce la risposta nuova. */
export async function conProfilo(
  api: string,
  r: Response,
  j: { status: string },
  profilo: string,
): Promise<Response> {
  if (j.status !== "role_selection_required") return r;
  const b = j as { profiles?: string[]; csrfToken?: string };
  if (!b.profiles?.includes(profilo)) {
    throw new Error(`la persona ha più profili (${(b.profiles ?? []).join(", ")}): ACC_PROFILO=${profilo} non è fra loro`);
  }
  const cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const s = await fetch(`${api}/v1/auth/active-role`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie, "x-csrf-token": b.csrfToken ?? "" },
    body: JSON.stringify({ roleCode: profilo }),
  });
  if (s.status !== 200) throw new Error(`scelta del profilo ${profilo} rifiutata: HTTP ${s.status}`);
  return s;
}
