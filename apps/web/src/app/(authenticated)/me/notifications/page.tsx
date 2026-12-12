"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoNegato } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { PreferenzeNotifiche } from "../security/privacy-notifiche";

/**
 * Notifiche (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2).
 *
 * Come arrivano le notifiche alla persona, tipo per tipo e canale per canale
 * (`/v1/me/notification-preferences`, `notification:read:self`, che vale anche per cambiarle: è la
 * propria preferenza). Le notifiche ricevute stanno nella Posta in arrivo, a cui la pagina rimanda.
 * Il riquadro è lo stesso della pagina Sicurezza, dove resta.
 */
export default function MeNotificationsPage() {
  const { t } = useTranslation("ess");
  const puo = useCan("notification:read:self");
  return (
    <div data-testid="me-notifications-page" className="mx-auto max-w-4xl space-y-6 px-6 pb-8">
      <PageHeader title={t("notificationsPage.title")} description={t("notificationsPage.description")} />
      {puo ? (
        <>
          <PreferenzeNotifiche />
          <p className="text-sm text-muted-foreground">
            {t("notificationsPage.inboxHint")}{" "}
            <Link href="/me/inbox" className="font-medium text-primary underline underline-offset-2" data-testid="me-notifications-inbox-link">
              {t("notificationsPage.inboxLink")}
            </Link>
          </p>
        </>
      ) : (
        <StatoNegato testId="me-notifications-denied" />
      )}
    </div>
  );
}
