/** A small real PDF: each page is lines of text, or drawing operators for a page without any. */
const LINE_HEIGHT = 16;
const FIRST_PAGE_OBJECT = 4;

type PdfPage = readonly string[] | { readonly draw: string };

const contentOf = (page: PdfPage): string =>
  "draw" in page
    ? page.draw
    : page
        .map(
          (line, row) =>
            `BT /F1 12 Tf 72 ${720 - row * LINE_HEIGHT} Td (${line}) Tj ET`
        )
        .join("\n");

export const pdfWithPages = (
  pages: readonly PdfPage[]
): Uint8Array<ArrayBuffer> => {
  const kids = pages.map((_, index) => `${FIRST_PAGE_OBJECT + index * 2} 0 R`);
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${kids.join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Courier>>",
    ...pages.flatMap((page, index) => {
      const content = contentOf(page);
      return [
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${FIRST_PAGE_OBJECT + index * 2 + 1} 0 R>>`,
        `<</Length ${content.length}>>stream\n${content}\nendstream`,
      ];
    }),
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const start = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return new TextEncoder().encode(body);
};
