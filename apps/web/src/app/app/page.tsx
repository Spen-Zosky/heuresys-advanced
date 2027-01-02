"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { PAGINA_SCELTA_PROFILO, useCurrentUser, useCurrentUserPermissions } from "../../lib/api/auth";
import { landingForPermissions } from "../../lib/landing";

/**
 * V-4 (D-23 del giro V4). Il logo dell'intestazione porta qui, come «pagina iniziale».
 * Prima questa rotta rimandava al login, che non rimandava avanti chi era gia' entrato:
 * cliccare il logo voleva dire tornare al modulo di accesso. Ora la pagina iniziale si
 * calcola dalla sessione, con la stessa regola dell'accesso (`landingForPermissions`);
 * senza sessione si va al login.
 */
export default function AppHomePage() {
  const router = useRouter();
  const { t } = useTranslation();
  const me = useCurrentUser();
  const perms = useCurrentUserPermissions();

  // ADR-0066 D2: con il profilo ancora da scegliere i permessi non si chiedono (sarebbe un 401
  // sicuro): si va alla scelta.
  useEffect(() => {
    if (me.data?.roleSelectionPending) router.replace(PAGINA_SCELTA_PROFILO);
    else if (perms.data) router.replace(landingForPermissions(perms.data.permissions));
    else if (perms.isError || me.isError) router.replace("/login");
  }, [me.data, me.isError, perms.data, perms.isError, router]);

  return (
    <main className="min-h-screen flex items-center justify-center">
      <span data-testid="app-home-loading" className="text-sm text-muted-foreground">{t("loading")}</span>
    </main>
  );
}
