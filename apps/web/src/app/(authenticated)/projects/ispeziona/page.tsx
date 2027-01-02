"use client";

import { Suspense } from "react";
import { IspezionaPagina } from "@/components/ispeziona/pagina";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <IspezionaPagina tipo="progetto" />
    </Suspense>
  );
}
