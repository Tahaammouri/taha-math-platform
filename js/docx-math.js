function decodeXmlEntities(str = "") {
  return String(str || "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeHexColor(val = "") {
  const clean = String(val || "").replace(/^#/, "").trim();
  if (!clean || clean.toLowerCase() === "auto" || clean.toLowerCase() === "none") {
    return "";
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return "";
}

function mapWordHighlightColor(val = "") {
  const key = String(val || "").trim().toLowerCase();
  if (!key || key === "none" || key === "auto") return "";

  const palette = {
    yellow: "#FEF08A",
    green: "#BBF7D0",
    cyan: "#A5F3FC",
    magenta: "#F5D0FE",
    pink: "#FBCFE8",
    blue: "#BFDBFE",
    red: "#FECACA",
    darkblue: "#93C5FD",
    darkcyan: "#67E8F9",
    darkgreen: "#86EFAC",
    darkmagenta: "#E879F9",
    darkred: "#FCA5A5",
    darkyellow: "#FDE047",
    darkgray: "#CBD5E1",
    lightgray: "#E2E8F0",
    black: "#1E293B",
    white: "#FFFFFF"
  };

  if (palette[key]) return palette[key];
  return normalizeHexColor(key);
}

function cleanLatexString(latex = "") {
  let s = decodeXmlEntities(latex)
    .replace(/\bbackslash\b/gi, " ")
    .replace(/\\textbackslash\b/gi, " ")
    .replace(/⇒/g, " \\Rightarrow ")
    .replace(/⇔/g, " \\Leftrightarrow ")
    .replace(/∥/g, " \\parallel ")
    .replace(/⊥/g, " \\perp ")
    .replace(/≠/g, " \\neq ")
    .replace(/≤/g, " \\le ")
    .replace(/≥/g, " \\ge ")
    .replace(/×/g, " \\times ")
    .replace(/÷/g, " \\div ")
    .replace(/\s+/g, " ")
    .replace(/\{\s+/g, "{")
    .replace(/\s+\}/g, "}")
    .trim();

  s = s.replace(/(^|[\s\(=+\-×÷])frac\{/g, "$1\\frac{");
  s = s.replace(/(^|[\s])left([(\[\{|.])/g, "$1\\left$2");
  s = s.replace(/(^|[\s])right([)\]\}|.])/g, "$1\\right$2");
  s = s.replace(/(\\\\)+$/g, "").replace(/\\+$/g, "").trim();
  s = s.replace(/\\left\.\s*\\right\./g, "");

  return s.trim();
}

function mapDelimiterChar(chr = "") {
  const clean = decodeXmlEntities(chr).trim();
  if (!clean) return "";
  if (clean === "{" || clean === "}") return `\\${clean}`;
  if (clean === "[" || clean === "]") return clean;
  if (clean === "(" || clean === ")") return clean;
  if (clean === "|") return "|";
  return clean;
}

function convertAccentToLatex(base, rawChr) {
  const accChr = decodeXmlEntities(rawChr || "").trim();
  const acuteChars = new Set(["´", "́", "′", "׳", "\u00B4", "\u0301", "\u2032", "\u02CA", "\u02B9"]);
  if (acuteChars.has(accChr)) return ` \\acute{${base}} `;
  if (accChr === "̄" || accChr === "¯" || accChr === "‾" || accChr === "\u0304" || accChr === "\u00AF") {
    return ` \\overline{${base}} `;
  }
  if (accChr === "̃" || accChr === "~" || accChr === "\u0303" || accChr === "\u02DC") {
    return ` \\tilde{${base}} `;
  }
  if (accChr === "̇" || accChr === "\u0307") return ` \\dot{${base}} `;
  return ` \\widehat{${base}} `;
}

function getLocalName(node) {
  return node ? (node.localName || node.nodeName.split(":").pop()) : "";
}

function getAttr(el, localName) {
  if (!el || !el.attributes) return "";
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    if (attr.localName === localName || attr.name === localName || attr.name.endsWith(`:${localName}`)) {
      return attr.value || "";
    }
  }
  return "";
}

function findDirectChild(el, localName) {
  if (!el || !el.childNodes) return null;
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child) === localName) return child;
  }
  return null;
}

function findDirectChildren(el, localName) {
  const out = [];
  if (!el || !el.childNodes) return out;
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === 1 && getLocalName(child) === localName) out.push(child);
  }
  return out;
}

function ommlElementToLatex(node) {
  if (!node) return "";
  if (node.nodeType === 3) return node.nodeValue || "";
  if (node.nodeType !== 1) return "";

  const name = getLocalName(node);

  if (name === "t") return node.textContent || "";

  if (name === "f") {
    const num = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "num")));
    const den = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "den")));
    return ` \\frac{${num}}{${den}} `;
  }

  if (name === "rad") {
    const deg = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "deg")));
    const base = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "e")));
    return deg ? ` \\sqrt[${deg}]{${base}} ` : ` \\sqrt{${base}} `;
  }

  if (name === "sSup") {
    const base = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "e")));
    const sup = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "sup")));
    return `{${base}}^{${sup}}`;
  }

  if (name === "sSub") {
    const base = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "e")));
    const sub = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "sub")));
    return `{${base}}_{${sub}}`;
  }

  if (name === "sSubSup") {
    const base = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "e")));
    const sub = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "sub")));
    const sup = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "sup")));
    return `{${base}}_{${sub}}^{${sup}}`;
  }

  if (name === "d") {
    const dPr = findDirectChild(node, "dPr");
    const begChr = dPr ? getAttr(findDirectChild(dPr, "begChr"), "val") : "(";
    const endChr = dPr ? getAttr(findDirectChild(dPr, "endChr"), "val") : ")";
    const leftDelim = mapDelimiterChar(begChr || "(");
    const rightDelim = mapDelimiterChar(endChr || ")");
    const items = findDirectChildren(node, "e")
      .map((e) => cleanLatexString(ommlChildrenToLatex(e)))
      .filter(Boolean)
      .join(" , ");
    if (!items) return "";
    return ` ${leftDelim ? `\\left${leftDelim}` : "\\left."} ${items} ${rightDelim ? `\\right${rightDelim}` : "\\right."} `;
  }

  if (name === "acc") {
    const accPr = findDirectChild(node, "accPr");
    const chrVal = accPr ? getAttr(findDirectChild(accPr, "chr"), "val") : "";
    const base = cleanLatexString(ommlChildrenToLatex(findDirectChild(node, "e")));
    return base ? convertAccentToLatex(base, chrVal) : "";
  }

  if (name === "m") {
    const rows = findDirectChildren(node, "mr").map((mr) =>
      findDirectChildren(mr, "e")
        .map((e) => cleanLatexString(ommlChildrenToLatex(e)) || "\\cdot")
        .join(" & ")
    );
    return rows.length ? ` \\begin{matrix} ${rows.join(" \\\\ ")} \\end{matrix} ` : "";
  }

  if (name === "eqArr") {
    const lines = findDirectChildren(node, "e")
      .map((e) => cleanLatexString(ommlChildrenToLatex(e)))
      .filter(Boolean);
    return lines.length ? ` \\begin{matrix} ${lines.join(" \\\\ ")} \\end{matrix} ` : "";
  }

  if (name.endsWith("Pr")) return "";
  return ommlChildrenToLatex(node);
}

function ommlChildrenToLatex(el) {
  if (!el || !el.childNodes) return "";
  let res = "";
  for (let i = 0; i < el.childNodes.length; i++) {
    res += ommlElementToLatex(el.childNodes[i]);
  }
  return res;
}

function wrapMathToken(latex, isDisplay = false, rawFallback = "") {
  const cleaned = cleanLatexString(latex);
  if (!cleaned) {
    const safeRaw = escapeHtml((rawFallback || "").trim());
    if (!safeRaw) return "";
    return `<span class="math-eq-inline math-fallback" dir="ltr" title="تحذير: لم يتم تحويل هذه المعادلة بالكامل">${safeRaw}</span>`;
  }
  if (isDisplay || cleaned.startsWith("\\begin{matrix}")) {
    return `<div class="math-eq-inline-block" dir="ltr">$$${cleaned}$$</div>`;
  }
  return `<span class="math-eq-inline" dir="ltr">$${cleaned}$</span>`;
}

function getRunStyles(rEl) {
  const rPr = findDirectChild(rEl, "rPr");
  if (!rPr) return { styleAttr: "", isBold: false, isItalic: false, isUnderline: false };

  const styles = [];
  const colorEl = findDirectChild(rPr, "color");
  if (colorEl) {
    const hex = normalizeHexColor(getAttr(colorEl, "val"));
    if (hex) styles.push(`color:${hex}`);
  }

  const szEl = findDirectChild(rPr, "sz") || findDirectChild(rPr, "szCs");
  if (szEl) {
    const rawSz = Number(getAttr(szEl, "val"));
    if (Number.isFinite(rawSz) && rawSz > 0) {
      styles.push(`font-size:${rawSz / 2}pt`);
    }
  }

  const hlEl = findDirectChild(rPr, "highlight");
  if (hlEl) {
    const hlColor = mapWordHighlightColor(getAttr(hlEl, "val"));
    if (hlColor) styles.push(`background-color:${hlColor};padding:1px 4px;border-radius:3px`);
  } else {
    const shdEl = findDirectChild(rPr, "shd");
    if (shdEl) {
      const fillColor = normalizeHexColor(getAttr(shdEl, "fill"));
      if (fillColor) styles.push(`background-color:${fillColor};padding:1px 4px;border-radius:3px`);
    }
  }

  return {
    styleAttr: styles.length ? ` style="${styles.join(";")}"` : "",
    isBold: Boolean(findDirectChild(rPr, "b")),
    isItalic: Boolean(findDirectChild(rPr, "i")),
    isUnderline: Boolean(findDirectChild(rPr, "u"))
  };
}

function getParagraphHeadingClass(pEl) {
  const pPr = findDirectChild(pEl, "pPr");
  if (!pPr) return "";
  const pStyle = findDirectChild(pPr, "pStyle");
  const val = (pStyle ? getAttr(pStyle, "val") : "").toLowerCase();
  if (val.includes("title")) return "docx-title";
  if (val.includes("heading1") || val === "1") return "docx-h1";
  if (val.includes("heading2") || val === "2") return "docx-h2";
  if (val.includes("heading3") || val === "3") return "docx-h3";
  return "";
}

function guessMimeType(target = "") {
  const ext = target.split(".").pop().toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "svg") return "image/svg+xml";
  if (ext === "webp") return "image/webp";
  return "image/png";
}

async function loadImageRelationships(zip) {
  const relMap = {};
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (!relsFile) return relMap;

  const relsXml = await relsFile.async("string");
  const parser = new DOMParser();
  const relsDoc = parser.parseFromString(relsXml, "application/xml");
  const rels = relsDoc.getElementsByTagName("Relationship");

  for (let i = 0; i < rels.length; i++) {
    const rel = rels[i];
    const id = rel.getAttribute("Id") || "";
    const target = rel.getAttribute("Target") || "";
    const type = rel.getAttribute("Type") || "";
    if (!id || !target || !type.includes("image")) continue;

    const normalizedPath = target.startsWith("word/")
      ? target
      : `word/${target.replace(/^\/+/, "")}`;
    const mediaFile = zip.file(normalizedPath);
    if (mediaFile) {
      const base64 = await mediaFile.async("base64");
      relMap[id] = `data:${guessMimeType(target)};base64,${base64}`;
    }
  }
  return relMap;
}

function extractImageRId(el) {
  if (!el) return "";
  const all = el.getElementsByTagName("*");
  for (let i = 0; i < all.length; i++) {
    const tag = getLocalName(all[i]);
    if (tag === "blip") {
      const embed = getAttr(all[i], "embed");
      if (embed) return embed;
    }
    if (tag === "imagedata") {
      const id = getAttr(all[i], "id");
      if (id) return id;
    }
  }
  return "";
}

function convertRunToHtml(rEl, imageMap, stats) {
  let out = "";
  const { styleAttr, isBold, isItalic, isUnderline } = getRunStyles(rEl);

  for (let i = 0; i < rEl.childNodes.length; i++) {
    const child = rEl.childNodes[i];
    if (child.nodeType !== 1) continue;
    const tag = getLocalName(child);

    if (tag === "t") {
      out += escapeHtml(child.textContent || "");
    } else if (tag === "tab") {
      out += " &emsp; ";
    } else if (tag === "br") {
      out += "<br/>";
    } else if (tag === "drawing" || tag === "pict") {
      const rId = extractImageRId(child);
      if (rId && imageMap[rId]) {
        stats.images++;
        out += `<img src="${imageMap[rId]}" alt="شكل هندسي" style="max-width:100%;height:auto;margin:8px auto;display:block" />`;
      } else {
        stats.warnings.push("تم العثور على صورة لم يُعثر على ملفها داخل مستند Word.");
      }
    }
  }

  if (!out) return "";
  if (isBold) out = `<strong>${out}</strong>`;
  if (isItalic) out = `<em>${out}</em>`;
  if (isUnderline) out = `<u>${out}</u>`;
  if (styleAttr) out = `<span class="docx-styled-run"${styleAttr}>${out}</span>`;
  return out;
}

function convertParagraphToHtml(pEl, imageMap, stats) {
  let inner = "";
  let hasContent = false;

  for (let i = 0; i < pEl.childNodes.length; i++) {
    const child = pEl.childNodes[i];
    if (child.nodeType !== 1) continue;
    const tag = getLocalName(child);

    if (tag === "r") {
      const rHtml = convertRunToHtml(child, imageMap, stats);
      if (rHtml) {
        hasContent = true;
        inner += rHtml;
      }
    } else if (tag === "oMath" || tag === "oMathPara") {
      stats.equations++;
      const latex = ommlElementToLatex(child);
      const rawText = child.textContent || "";
      if (!cleanLatexString(latex)) {
        stats.failedEquations++;
        stats.warnings.push(`معادلة لم يتم تحويلها بالكامل: ${rawText}`);
      }
      const wrapped = wrapMathToken(latex, tag === "oMathPara", rawText);
      if (wrapped) {
        hasContent = true;
        inner += wrapped;
      }
    } else if (tag === "hyperlink") {
      for (let j = 0; j < child.childNodes.length; j++) {
        const sub = child.childNodes[j];
        if (sub.nodeType === 1 && getLocalName(sub) === "r") {
          const rHtml = convertRunToHtml(sub, imageMap, stats);
          if (rHtml) {
            hasContent = true;
            inner += rHtml;
          }
        }
      }
    }
  }

  if (!hasContent) return "";
  stats.paragraphs++;
  const headingClass = getParagraphHeadingClass(pEl);
  const clsAttr = headingClass ? ` class="${headingClass}"` : "";
  return `<p dir="rtl"${clsAttr}>${inner}</p>`;
}

function convertTableToHtml(tblEl, imageMap, stats) {
  stats.tables++;
  const rows = findDirectChildren(tblEl, "tr");
  const rowsHtml = rows
    .map((tr) => {
      const cells = findDirectChildren(tr, "tc");
      const cellsHtml = cells
        .map((tc) => {
          const cellParts = [];
          for (let i = 0; i < tc.childNodes.length; i++) {
            const ch = tc.childNodes[i];
            if (ch.nodeType !== 1) continue;
            const tag = getLocalName(ch);
            if (tag === "p") {
              const pHtml = convertParagraphToHtml(ch, imageMap, stats);
              if (pHtml) cellParts.push(pHtml);
            } else if (tag === "tbl") {
              cellParts.push(convertTableToHtml(ch, imageMap, stats));
            }
          }
          return `<td style="border:1px solid #cbd5e1;padding:6px 10px;vertical-align:top">${cellParts.join("")}</td>`;
        })
        .join("");
      return `<tr>${cellsHtml}</tr>`;
    })
    .join("");

  return `<table style="width:100%;border-collapse:collapse;margin:12px 0" dir="rtl">${rowsHtml}</table>`;
}

export async function convertDocxFileToHtml(file) {
  if (!file) return "";

  if (typeof window.JSZip !== "undefined") {
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const docXmlFile = zip.file("word/document.xml");
    if (!docXmlFile) {
      throw new Error("ملف Word غير صالح (لا يحتوي على word/document.xml).");
    }

    const imageMap = await loadImageRelationships(zip);
    const xmlText = await docXmlFile.async("string");
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "application/xml");
    const parseErr = xmlDoc.getElementsByTagName("parsererror");
    if (parseErr && parseErr.length > 0) {
      throw new Error("تعذر تحليل بنية XML داخل ملف Word.");
    }

    const body = xmlDoc.getElementsByTagName("w:body")[0] || xmlDoc.documentElement;
    const stats = {
      paragraphs: 0,
      equations: 0,
      failedEquations: 0,
      images: 0,
      tables: 0,
      warnings: []
    };

    const outputParts = [];
    for (let i = 0; i < body.childNodes.length; i++) {
      const node = body.childNodes[i];
      if (node.nodeType !== 1) continue;
      const tag = getLocalName(node);

      if (tag === "p") {
        const pHtml = convertParagraphToHtml(node, imageMap, stats);
        if (pHtml) outputParts.push(pHtml);
      } else if (tag === "tbl") {
        outputParts.push(convertTableToHtml(node, imageMap, stats));
      } else if (tag === "oMathPara" || tag === "oMath") {
        stats.equations++;
        const latex = ommlElementToLatex(node);
        const rawText = node.textContent || "";
        if (!cleanLatexString(latex)) {
          stats.failedEquations++;
          stats.warnings.push(`معادلة لم يتم تحويلها بالكامل: ${rawText}`);
        }
        outputParts.push(wrapMathToken(latex, true, rawText));
      }
    }

    console.info("تقرير التحقق من استيراد Word:", stats);
    if (stats.warnings.length > 0) {
      console.warn("تحذيرات استيراد Word:", stats.warnings);
    }

    return `<div class="math-rtl-doc" dir="rtl">${outputParts.join("\n")}</div>`;
  }

  if (typeof window.mammoth !== "undefined") {
    const result = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return `<div class="math-rtl-doc" dir="rtl">${result.value || ""}</div>`;
  }

  throw new Error("مكتبات قراءة ملفات Word غير متوفرة حالياً.");
}

export async function renderMath(element = null) {
  if (!window.MathJax) return;

  try {
    if (typeof window.MathJax.typesetPromise === "function") {
      if (element) {
        if (typeof window.MathJax.typesetClear === "function") {
          window.MathJax.typesetClear([element]);
        }
        await window.MathJax.typesetPromise([element]);
      } else {
        await window.MathJax.typesetPromise();
      }
    }
  } catch (err) {
    console.warn("تنبيه MathJax:", err);
  }
}
