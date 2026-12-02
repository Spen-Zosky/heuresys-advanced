/**
 * test/helpers/pdf.ts — un PDF vero e minimo per le prove che passano da `pdftotext` (R4b).
 */

/** Un PDF minimo e valido, una riga di testo per pagina (Helvetica), con la tabella xref esatta. */
export function pdfDiDuePagine(righe: string[]): Buffer {
  const oggetti: string[] = [];
  const pagine = righe.map((_, i) => 3 + i * 2);
  oggetti.push("<< /Type /Catalog /Pages 2 0 R >>");
  oggetti.push(`<< /Type /Pages /Kids [${pagine.map((n) => `${n} 0 R`).join(" ")}] /Count ${righe.length} >>`);
  const font = 3 + righe.length * 2;
  righe.forEach((r, i) => {
    const flusso = `BT /F1 18 Tf 72 720 Td (${r.replace(/[()\\]/g, "\\$&")}) Tj ET`;
    oggetti.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`);
    oggetti.push(`<< /Length ${flusso.length} >>\nstream\n${flusso}\nendstream`);
  });
  oggetti.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let out = "%PDF-1.4\n";
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => { posizioni.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n${posizioni.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
