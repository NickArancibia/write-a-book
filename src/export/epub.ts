import JSZip from "jszip";
import { fontById } from "../editor/fonts";
import { chapterHeading, type ExportBook } from "./book";
import { docToXhtml, xmlEscape } from "./xhtml";

/**
 * The book as an EPUB 3 file (with an EPUB 2 table of contents too, for older readers).
 * Fonts aren't embedded: e-readers let the reader choose; the book's font goes first in the CSS in case it's there.
 */
export async function bookToEpub(book: ExportBook, id: string = crypto.randomUUID(), now = new Date()): Promise<Uint8Array> {
  const zip = new JSZip();
  // The mimetype must be the first file, uncompressed
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml", `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`);

  const title = book.title || "—";
  const pages: { file: string; id: string; label: string; toc: boolean }[] = [];
  if (book.options.titlePage) {
    pages.push({ file: "title.xhtml", id: "title", label: title, toc: true });
    zip.file("OEBPS/title.xhtml", page(book, title, `<section class="title-page"><h1 class="book-title">${xmlEscape(title)}</h1></section>`));
  }
  for (const ch of book.chapters) {
    const head = chapterHeading(book, ch);
    const position = String(ch.position).padStart(3, "0");
    if (!head) {
      // A free page: only its text; in the table of contents only if it has a name
      const file = `page-${position}.xhtml`;
      pages.push({ file, id: `pg${ch.position}`, label: ch.title, toc: !!ch.title });
      zip.file(`OEBPS/${file}`, page(book, ch.title || title, `<section class="free-page">\n${docToXhtml(ch.doc, book.format.size)}</section>`));
      continue;
    }
    const { label, title: chTitle } = head;
    const file = `chapter-${position}.xhtml`;
    const header = label || chTitle
      ? `<header class="chapter-head">${label ? `<p class="chapter-label">${xmlEscape(label)}</p>` : ""}${chTitle ? `<h1>${xmlEscape(chTitle)}</h1>` : ""}</header>`
      : "";
    const tocLabel = [label, chTitle].filter(Boolean).join(": ") || `${book.chapterWord} ${ch.number}`;
    pages.push({ file, id: `ch${ch.position}`, label: tocLabel, toc: true });
    zip.file(`OEBPS/${file}`, page(book, tocLabel, `<section>${header}\n${docToXhtml(ch.doc, book.format.size)}</section>`));
  }
  const toc = pages.filter((p) => p.toc);

  zip.file("OEBPS/styles.css", css(book));
  zip.file("OEBPS/nav.xhtml", `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${book.lang}" xml:lang="${book.lang}">
<head><meta charset="UTF-8"/><title>${xmlEscape(title)}</title></head>
<body><nav epub:type="toc" id="toc"><h1>${xmlEscape(title)}</h1><ol>
${toc.map((p) => `<li><a href="${p.file}">${xmlEscape(p.label)}</a></li>`).join("\n")}
</ol></nav></body>
</html>`);
  zip.file("OEBPS/toc.ncx", `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="urn:uuid:${id}"/></head>
<docTitle><text>${xmlEscape(title)}</text></docTitle>
<navMap>
${toc.map((p, i) => `<navPoint id="${p.id}" playOrder="${i + 1}"><navLabel><text>${xmlEscape(p.label)}</text></navLabel><content src="${p.file}"/></navPoint>`).join("\n")}
</navMap>
</ncx>`);
  const modified = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  zip.file("OEBPS/content.opf", `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${book.lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:identifier id="bookid">urn:uuid:${id}</dc:identifier>
  <dc:title>${xmlEscape(title)}</dc:title>
  <dc:language>${book.lang}</dc:language>
  <meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  <item id="css" href="styles.css" media-type="text/css"/>
${pages.map((p) => `  <item id="${p.id}" href="${p.file}" media-type="application/xhtml+xml"/>`).join("\n")}
</manifest>
<spine toc="ncx">
${pages.map((p) => `  <itemref idref="${p.id}"/>`).join("\n")}
</spine>
</package>`);
  return zip.generateAsync({ type: "uint8array", mimeType: "application/epub+zip", compression: "DEFLATE" });
}

function page(book: ExportBook, title: string, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${book.lang}" xml:lang="${book.lang}">
<head><meta charset="UTF-8"/><title>${xmlEscape(title)}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head>
<body>
${body}
</body>
</html>`;
}

/** Same rules as the manuscript: first-line indent except after a heading or a scene break. */
function css(book: ExportBook): string {
  const f = book.format;
  return `body { font-family: ${fontById(f.font).css}; line-height: ${f.lineHeight}; }
p { margin: 0; text-indent: ${f.indent}em; text-align: ${f.justify ? "justify" : "left"}; }
p + p { margin-top: ${f.spacing}em; }
section > p:first-of-type, h1 + p, h2 + p, h3 + p, h4 + p, .chapter-head + p, .scene + p, blockquote + p, ul + p, ol + p { text-indent: 0; }
.scene { text-align: center; text-indent: 0; margin: 0.9em 0; }
.chapter-head { margin: 3em 0 2em; text-align: center; }
.chapter-label { text-indent: 0; text-align: center; font-size: 0.85em; letter-spacing: 0.12em; text-transform: uppercase; margin: 0 0 0.6em; }
h1 { font-size: 1.6em; text-align: center; margin: 0; }
h2 { font-size: 1.35em; } h3 { font-size: 1.15em; } h4, h5, h6 { font-size: 1em; }
blockquote { margin: 0.8em 0 0.8em 1.5em; font-style: italic; }
.title-page { text-align: center; margin-top: 30%; }
.book-title { font-size: 2.2em; }
`;
}
