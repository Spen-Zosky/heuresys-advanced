"use client";

/**
 * apps/web/src/app/scegli-profilo/page.tsx — ADR-0066, un profilo alla volta.
 *
 * Chi ha più ruoli, dopo password e secondo fattore, sceglie qui con quale profilo lavorare. La
 * sessione porterà solo quel ruolo (più «Dipendente», che hanno tutti): permessi, perimetro,
 * barra laterale, cockpit e assistente seguiranno lui. Il profilo usato l'ultima volta sta in
 * cima ed è segnato, ma non è scelto da sé.
 *
 * La stessa pagina serve a cambiare profilo da una sessione già aperta: l'API chiude la sessione
 * di prima e ne apre una nuova (D4). I profili e i ruoli arrivano da `GET /v1/auth/me`.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, CardHeader, CardTitle, HeuresysWordmark } from "@heuresys/ui";
import { useCurrentUser, useLogout, useSelectProfile } from "../../lib/api/auth";
import { isApiError } from "../../lib/api/errors";
import { landingForPermissions } from "../../lib/landing";
import { readNextParam } from "../../lib/next-param";

export default function ScegliProfiloPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const me = useCurrentUser();
  const scegli = useSelectProfile();
  const esci = useLogout();

  // Senza una sessione (scaduta la finestra di scelta, o mai aperta) si torna all'accesso.
  useEffect(() => {
    if (me.isError) router.replace("/login");
  }, [me.isError, router]);

  const profili = me.data?.profiles ?? [];
  const ultimo = me.data?.lastRoleCode ?? null;
  const attivo = me.data?.roleSelectionPending ? null : (me.data?.activeRole ?? null);
  const ordinati = ultimo && profili.includes(ultimo) ? [ultimo, ...profili.filter((p) => p !== ultimo)] : profili;

  async function onScegli(ruolo: string) {
    try {
      const res = await scegli.mutateAsync(ruolo);
      router.replace(readNextParam() ?? landingForPermissions(res.permissions));
    } catch (e) {
      if (isApiError(e) && e.status === 401) router.replace("/login");
    }
  }

  async function onEsci() {
    await esci.mutateAsync().catch(() => undefined);
    router.replace("/login");
  }

  const errore =
    scegli.isError && !(isApiError(scegli.error) && scegli.error.status === 401)
      ? t("auth.profilo.errore")
      : null;

  return (
    <main data-testid="scegli-profilo-page" className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader>
          <div className="mb-4 flex items-center justify-center">
            <HeuresysWordmark variant="brand" size="hero" as="h1" aria-label="Heuresys" />
          </div>
          <CardTitle as="h2" className="text-center">
            {t("auth.profilo.titolo")}
          </CardTitle>
          <p className="text-sm opacity-70 mt-1 text-center">{t("auth.profilo.sottotitolo")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {me.isPending ? (
            <p className="text-sm opacity-70 text-center">{t("auth.profilo.caricamento")}</p>
          ) : (
            <ul className="space-y-2" data-testid="scegli-profilo-elenco">
              {ordinati.map((ruolo) => (
                <li key={ruolo}>
                  <Button
                    type="button"
                    data-testid={`profilo-${ruolo}`}
                    variant={ruolo === ultimo ? "default" : "outline"}
                    className="w-full justify-between"
                    disabled={scegli.isPending || ruolo === attivo}
                    onClick={() => void onScegli(ruolo)}
                  >
                    <span>{t(`shell:roles.${ruolo}`, { defaultValue: ruolo })}</span>
                    <span className="text-xs opacity-70">
                      {ruolo === attivo
                        ? t("auth.profilo.attivo")
                        : ruolo === ultimo
                          ? t("auth.profilo.ultimo")
                          : ""}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {scegli.isPending && (
            <p role="status" className="text-sm opacity-70 text-center">
              {t("auth.profilo.inCorso")}
            </p>
          )}
          {errore && (
            <div role="alert" className="text-sm text-danger bg-danger/10 border border-danger/30 rounded px-3 py-2">
              {errore}
            </div>
          )}
          <p className="text-xs opacity-70">{t("auth.profilo.nota")}</p>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            data-testid="scegli-profilo-esci"
            disabled={esci.isPending}
            onClick={() => void onEsci()}
          >
            {t("auth.profilo.esci")}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
