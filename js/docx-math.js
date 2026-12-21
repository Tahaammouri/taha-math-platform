function decodeXmlEntities(str = "") {
  return str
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

function normalizeArabicText(str = "") {
  return String(str || "")
    .replace(/[\u064B-\u065F\u0670\u0300-\u036F]/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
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
    darkBlue: "#93C5FD",
    darkCyan: "#67E8F9",
    darkGreen: "#86EFAC",
    darkMagenta: "#E879F9",
    darkRed: "#FCA5A5",
    darkYellow: "#FDE047",
    darkGray: "#CBD5E1",
    lightGray: "#E2E8F0",
    black: "#1E293B",
    white: "#FFFFFF"
  };

  if (palette[key]) return palette[key];
  return normalizeHexColor(key);
}

function buildRunStyleAttr(rPrXml = "") {
  const styles = [];

  const colorMatch = rPrXml.match(/<w:color\b[^>]*w:val="([^"]*)"/i);
  if (colorMatch) {
    const hexColor = normalizeHexColor(colorMatch[1]);
    if (hexColor) styles.push(`color:${hexColor}`);
  }

  const highlightMatch = rPrXml.match(/<w:highlight\b[^>]*w:val="([^"]*)"/i);
  if (highlightMatch) {
    const hlColor = mapWordHighlightColor(highlightMatch[1]);
    if (hlColor) styles.push(`background-color:${hlColor};padding:1px 4px;border-radius:3px`);
  } else {
    const shdMatch = rPrXml.match(/<w:shd\b[^>]*w:fill="([^"]*)"/i);
    if (shdMatch) {
      const fillColor = normalizeHexColor(shdMatch[1]);
      if (fillColor) styles.push(`background-color:${fillColor};padding:1px 4px;border-radius:3px`);
    }
  }

  return styles.length ? ` style="${styles.join(";")}"` : "";
}

function cleanLatexString(latex = "") {
  let s = decodeXmlEntities(latex)
    .replace(/\bbackslash\b/gi, " ")
    .replace(/\\textbackslash\b/gi, " ")
    .replace(/⇒/g, " \\Rightarrow ")
    .replace(/⇔/g, " \\Leftrightarrow ")
    .replace(/×/g, " \\times ")
    .replace(/÷/g, " \\div ")
    .replace(/∥/g, " \\parallel ")
    .replace(/⊥/g, " \\perp ")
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

function extractMathTextNodes(xmlFragment) {
  const matches = [...xmlFragment.matchAll(/<m:t[^>]*>([\s\S]*?)<\/m:t>/g)];
  return matches.map((m) => decodeXmlEntities(m[1])).join("").trim();
}

function mapDelimiterChar(chr = "") {
  const clean = decodeXmlEntities(chr).trim();
  if (!clean) return "";
  if (clean === "{" || clean === "}") return `\\${clean}`;
  if (["[", "]", "(", ")", "|"].includes(clean)) return clean;
  return clean;
}

function convertAccentToLatex(base, rawChr) {
  const accChr = decodeXmlEntities(rawChr || "").trim();
  const acuteChars = new Set(["´", "́", "′", "׳", "\u00B4", "\u0301", "\u2032", "\u02CA", "\u02B9"]);
  if (acuteChars.has(accChr)) return ` \\acute{${base}} `;
  if (["̄", "¯", "‾", "\u0304", "\u00AF"].includes(accChr)) return ` \\overline{${base}} `;
  if (["̃", "~", "\u0303", "\u02DC"].includes(accChr)) return ` \\tilde{${base}} `;
  if (["̇", "\u0307"].includes(accChr)) return ` \\dot{${base}} `;
  return ` \\widehat{${base}} `;
}

function convertOmmlNodeToLatex(ommlXml) {
  let out = ommlXml;

  out = out.replace(/<m:acc>([\s\S]*?)<\/m:acc>/g, (_, accBody) => {
    const chrMatch = accBody.match(/<m:chr\b[^>]*m:val="([^"]*)"/i);
    const eMatch = accBody.match(/<m:e>([\s\S]*?)<\/m:e>/i);
    const base = cleanLatexString(convertOmmlNodeToLatex(eMatch ? eMatch[1] : ""));
    return base ? convertAccentToLatex(base, chrMatch ? chrMatch[1] : "") : "";
  });

  out = out.replace(/<m:m>([\s\S]*?)<\/m:m>/g, (_, matrixBody) => {
    const rows = [...matrixBody.matchAll(/<m:mr>([\s\S]*?)<\/m:mr>/g)];
    if (!rows.length) return "";
    const rowLatex = rows
      .map((rMatch) => {
        const cells = [...rMatch[1].matchAll(/<m:e>([\s\S]*?)<\/m:e>/g)];
        return cells
          .map((cMatch) => cleanLatexString(convertOmmlNodeToLatex(cMatch[1])) || "\\cdot")
          .join(" & ");
      })
      .join(" \\\\ ");
    return ` \\begin{matrix} ${rowLatex} \\end{matrix} `;
  });

  out = out.replace(/<m:eqArr>([\s\S]*?)<\/m:eqArr>/g, (_, eqArrBody) => {
    const items = [...eqArrBody.matchAll(/<m:e>([\s\S]*?)<\/m:e>/g)];
    if (!items.length) return "";
    const lines = items.map((item) => cleanLatexString(convertOmmlNodeToLatex(item[1]))).filter(Boolean);
    return lines.length ? ` \\begin{matrix} ${lines.join(" \\\\ ")} \\end{matrix} ` : "";
  });

  out = out.replace(/<m:f>([\s\S]*?)<\/m:f>/g, (_, body) => {
    const numMatch = body.match(/<m:num>([\s\S]*?)<\/m:num>/);
    const denMatch = body.match(/<m:den>([\s\S]*?)<\/m:den>/);
    const num = cleanLatexString(convertOmmlNodeToLatex(numMatch ? numMatch[1] : ""));
    const den = cleanLatexString(convertOmmlNodeToLatex(denMatch ? denMatch[1] : ""));
    return ` \\frac{${num}}{${den}} `;
  });

  out = out.replace(/<m:rad>([\s\S]*?)<\/m:rad>/g, (_, body) => {
    const degMatch = body.match(/<m:deg>([\s\S]*?)<\/m:deg>/);
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const degText = degMatch ? cleanLatexString(convertOmmlNodeToLatex(degMatch[1])) : "";
    const baseText = cleanLatexString(convertOmmlNodeToLatex(eMatch ? eMatch[1] : ""));
    return degText ? ` \\sqrt[${degText}]{${baseText}} ` : ` \\sqrt{${baseText}} `;
  });

  out = out.replace(/<m:sSup>([\s\S]*?)<\/m:sSup>/g, (_, body) => {
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const supMatch = body.match(/<m:sup>([\s\S]*?)<\/m:sup>/);
    const base = cleanLatexString(convertOmmlNodeToLatex(eMatch ? eMatch[1] : ""));
    const sup = cleanLatexString(convertOmmlNodeToLatex(supMatch ? supMatch[1] : ""));
    return `{${base}}^{${sup}}`;
  });

  out = out.replace(/<m:sSub>([\s\S]*?)<\/m:sSub>/g, (_, body) => {
    const eMatch = body.match(/<m:e>([\s\S]*?)<\/m:e>/);
    const subMatch = body.match(/<m:sub>([\s\S]*?)<\/m:sub>/);
    const base = cleanLatexString(convertOmmlNodeToLatex(eMatch ? eMatch[1] : ""));
    const sub = cleanLatexString(convertOmmlNodeToLatex(subMatch ? subMatch[1] : ""));
    return `{${base}}_{${sub}}`;
  });

  out = out.replace(/<m:d>([\s\S]*?)<\/m:d>/g, (_, dBody) => {
    const begMatch = dBody.match(/<m:begChr\b[^>]*m:val="([^"]*)"/);
    const endMatch = dBody.match(/<m:endChr\b[^>]*m:val="([^"]*)"/);
    const leftDelim = begMatch ? mapDelimiterChar(begMatch[1]) : "(";
    const rightDelim = endMatch ? mapDelimiterChar(endMatch[1]) : ")";
    const innerItems = [...dBody.matchAll(/<m:e>([\s\S]*?)<\/m:e>/g)]
      .map((m) => cleanLatexString(convertOmmlNodeToLatex(m[1])))
      .filter(Boolean)
      .join(" , ");

    if (!innerItems) return "";
    return ` ${leftDelim ? `\\left${leftDelim}` : "\\left."} ${innerItems} ${rightDelim ? `\\right${rightDelim}` : "\\right."} `;
  });

  out = out.replace(/<[^>]+>/g, " ");
  return cleanLatexString(out);
}

function wrapMathToken(latex, isDisplay = false) {
  const cleaned = cleanLatexString(latex);
  if (!cleaned) return "";
  if (isDisplay || cleaned.startsWith("\\begin{matrix}")) {
    return `<span class="math-eq-inline" dir="ltr">$$${cleaned}$$</span>`;
  }
  return `<span class="math-eq-inline" dir="ltr">$${cleaned}$</span>`;
}

function guessMimeFromTarget(target = "") {
  const lower = target.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

async function loadDocxMediaMap(zip) {
  const mediaMap = new Map();
  try {
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (!relsFile) return mediaMap;

    const relsXml = await relsFile.async("string");
    const relMatches = [...relsXml.matchAll(/<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*>/g)];

    for (const [, rId, target] of relMatches) {
      if (target.startsWith("http://") || target.startsWith("https://")) continue;
      const cleanTarget = target.replace(/^\/+/, "").replace(/^(\.\.\/)+/, "");
      const zipPath = cleanTarget.startsWith("word/") ? cleanTarget : `word/${cleanTarget}`;
      const fileEntry = zip.file(zipPath) || zip.file(cleanTarget);
      if (!fileEntry) continue;
      const base64 = await fileEntry.async("base64");
      mediaMap.set(rId, `data:${guessMimeFromTarget(zipPath)};base64,${base64}`);
    }
  } catch {
    // تجاهل أخطاء الوسائط دون تعطيل الاستيراد
  }
  return mediaMap;
}

function extractInlineImagesHtml(pXml, mediaMap) {
  const imgs = [];
  const blipMatches = [...pXml.matchAll(/<a:blip\b[^>]*r:embed="([^"]+)"[^>]*>/g)];
  for (const [, rId] of blipMatches) {
    const src = mediaMap.get(rId);
    if (src) {
      imgs.push(`<img src="${src}" alt="شكل هندسي" class="docx-inline-img" />`);
    }
  }
  return imgs;
}

function buildOrderedParagraphHtml(pXml, mediaMap = new Map()) {
  const tokenRegex =
    /<m:oMathPara>[\s\S]*?<\/m:oMathPara>|<m:oMath>[\s\S]*?<\/m:oMath>|<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
  const tokens = [...pXml.matchAll(tokenRegex)];

  let hasMath = false;
  let hasStyledText = false;
  let hasImage = false;
  let hasAnyContent = false;
  const parts = [];

  for (const match of tokens) {
    const raw = match[0];

    if (raw.startsWith("<m:oMathPara>") || raw.startsWith("<m:oMath>")) {
      const inner = raw
        .replace(/^<m:oMathPara>|<\/m:oMathPara>$/g, "")
        .replace(/^<m:oMath>|<\/m:oMath>$/g, "");
      const latex = convertOmmlNodeToLatex(inner) || extractMathTextNodes(inner);
      const wrapped = wrapMathToken(latex, raw.startsWith("<m:oMathPara>"));
      if (wrapped) {
        hasMath = true;
        hasAnyContent = true;
        parts.push(wrapped);
      }
    } else if (raw.startsWith("<w:r")) {
      const rPrMatch = raw.match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/i);
      const styleAttr = buildRunStyleAttr(rPrMatch ? rPrMatch[1] : "");
      const texts = [...raw.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map((t) => decodeXmlEntities(t[1]))
        .join("");
      const hasTab = /<w:tab\b/.test(raw);
      const hasBreak = /<w:br\b/.test(raw);
      const combined = texts + (hasTab ? " " : "") + (hasBreak ? "\n" : "");
      if (combined) {
        hasAnyContent = true;
        const escaped = escapeHtml(combined).replace(/\n/g, "<br/>");
        if (styleAttr && combined.trim()) {
          hasStyledText = true;
          parts.push(`<span class="docx-styled-run"${styleAttr}>${escaped}</span>`);
        } else {
          parts.push(escaped);
        }
      }

      const runImgs = extractInlineImagesHtml(raw, mediaMap);
      if (runImgs.length) {
        hasImage = true;
        hasAnyContent = true;
        parts.push(...runImgs);
      }
    }
  }

  if (!hasAnyContent) {
    const extraImgs = extractInlineImagesHtml(pXml, mediaMap);
    if (!extraImgs.length) return null;
    parts.push(...extraImgs);
    hasImage = true;
  }

  const plainText = parts
    .join("")
    .replace(/<img[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    html: parts.join(""),
    plainText,
    normText: normalizeArabicText(plainText),
    hasMath,
    hasStyledText,
    hasImage
  };
}

async function extractOrderedDocxBlocks(file) {
  if (typeof window.JSZip === "undefined") return [];
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) return [];

  const mediaMap = await loadDocxMediaMap(zip);
  const xmlText = await docXmlFile.async("string");
  const bodyMatch = xmlText.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/);
  const bodyXml = bodyMatch ? bodyMatch[1] : xmlText;

  const blockRegex = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  const blocks = [...bodyXml.matchAll(blockRegex)];
  const ordered = [];

  for (const bMatch of blocks) {
    const rawBlock = bMatch[0];
    if (rawBlock.startsWith("<w:tbl")) {
      const rows = [...rawBlock.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)];
      const rowHtmls = [];
      const rowTexts = [];

      for (const rMatch of rows) {
        const cells = [...rMatch[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)];
        const cellItems = [];
        for (const cMatch of cells) {
          const cellPs = [...cMatch[1].matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)]
            .map((p) => buildOrderedParagraphHtml(p[0], mediaMap))
            .filter((x) => x && x.html.trim());
          if (cellPs.length) {
            cellItems.push(cellPs.map((x) => x.html).join("<br/>"));
            rowTexts.push(cellPs.map((x) => x.plainText).join(" "));
          }
        }
        if (cellItems.length) {
          rowHtmls.push(`<div class="docx-table-row">${cellItems.join(" | ")}</div>`);
        }
      }

      if (rowHtmls.length) {
        const plainText = rowTexts.join(" ").replace(/\s+/g, " ").trim();
        ordered.push({
          html: `<div class="docx-table-block">${rowHtmls.join("")}</div>`,
          plainText,
          normText: normalizeArabicText(plainText),
          hasMath: rowHtmls.some((h) => h.includes("math-eq-inline")),
          hasStyledText: rowHtmls.some((h) => h.includes("docx-styled-run")),
          hasImage: rowHtmls.some((h) => h.includes("<img")),
          isTable: true
        });
      }
    } else {
      const built = buildOrderedParagraphHtml(rawBlock, mediaMap);
      if (built && built.html.trim()) {
        ordered.push({ ...built, isTable: false });
      }
    }
  }

  return ordered;
}

function repairRawLatexInHtmlString(htmlStr = "") {
  const temp = document.createElement("div");
  temp.innerHTML = htmlStr;

  const walker = document.createTreeWalker(temp, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.trim()) textNodes.push(node);
  }

  const exprRegex =
    /(\\?(?:frac|sqrt(?:\[[^\]]*\])?|widehat|acute|overline|tilde|dot|left[a-zA-Z()\[\]{|.]*|right[a-zA-Z()\[\]{|.]*|sin|cos|tan|Rightarrow|Leftrightarrow|perp|parallel)\s*(?:\{[^{}]*\})+)/g;

  for (const tn of textNodes) {
    const parentTag = tn.parentElement?.tagName || "";
    if (parentTag === "SCRIPT" || parentTag === "STYLE") continue;
    const parentText = tn.parentElement?.textContent || "";
    if (parentText.includes("$")) continue;

    const val = tn.nodeValue;
    if (!exprRegex.test(val)) continue;
    exprRegex.lastIndex = 0;

    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let m;
    while ((m = exprRegex.exec(val)) !== null) {
      if (m.index > lastIdx) frag.appendChild(document.createTextNode(val.slice(lastIdx, m.index)));
      const cleanedExpr = cleanLatexString(m[0]);
      if (cleanedExpr) {
        const span = document.createElement("span");
        span.className = "math-eq-inline";
        span.setAttribute("dir", "ltr");
        span.textContent = `$${cleanedExpr}$`;
        frag.appendChild(span);
      } else {
        frag.appendChild(document.createTextNode(m[0]));
      }
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < val.length) frag.appendChild(document.createTextNode(val.slice(lastIdx)));
    tn.parentNode.replaceChild(frag, tn);
  }

  return temp.innerHTML;
}

export async function convertDocxFileToHtml(file) {
  if (!file) return "";
  if (typeof window.mammoth === "undefined") {
    throw new Error("مكتبة قراءة ملفات Word غير متوفرة حالياً.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  const container = document.createElement("div");
  container.innerHTML = result.value || "";

  let orderedBlocks = [];
  try {
    orderedBlocks = await extractOrderedDocxBlocks(file);
  } catch {
    orderedBlocks = [];
  }

  if (orderedBlocks.length) {
    const rebuilt = document.createElement("div");
    for (const block of orderedBlocks) {
      if (block.isTable) {
        const div = document.createElement("div");
        div.setAttribute("dir", "rtl");
        div.innerHTML = block.html;
        rebuilt.appendChild(div);
      } else {
        const p = document.createElement("p");
        p.setAttribute("dir", "rtl");
        p.innerHTML = block.html;
        rebuilt.appendChild(p);
      }
    }
    const finalHtml = repairRawLatexInHtmlString(rebuilt.innerHTML);
    return `<div class="math-rtl-doc" dir="rtl">${finalHtml}</div>`;
  }

  const finalHtml = repairRawLatexInHtmlString(container.innerHTML);
  return `<div class="math-rtl-doc" dir="rtl">${finalHtml}</div>`;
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
```[cite: 6]

---

### 2. ملف `index.html`

```html
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>منصة الأستاذ طه للرياضيات — واجهة الطلاب</title>
  <link rel="stylesheet" href="css/style.css" />
  <script>
    window.MathJax = {
      tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], displayMath: [['$$', '$$'], ['\\[', '\\]']] },
      svg: { fontCache: 'global' }
    };
  </script>
  <script defer src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js"></script>
</head>
<body>
  <header class="topbar">
    <h1>منصة الأستاذ طه للرياضيات</h1>
    <div class="topbar-actions">
      <span id="studentBadge" class="badge hidden"></span>
      <a id="adminLink" href="admin.html" class="btn btn-accent btn-sm hidden">لوحة الإدارة</a>
      <button id="logoutBtn" class="btn btn-secondary btn-sm hidden">تسجيل الخروج</button>
    </div>
  </header>

  <main class="container">
    <div id="statusBox" class="status-msg"></div>

    <!-- قسم الدخول والتسجيل -->
    <section id="authSection" class="card grid-2">
      <div>
        <h2>تسجيل الدخول</h2>
        <label for="loginEmail">البريد الإلكتروني</label>
        <input type="email" id="loginEmail" placeholder="student@example.com" />
        <label for="loginPassword">كلمة المرور</label>
        <input type="password" id="loginPassword" placeholder="********" />
        <button id="loginBtn" class="btn">دخول</button>
      </div>

      <div>
        <h2>إنشاء حساب طالب جديد</h2>
        <label for="regName">الاسم الكامل</label>
        <input type="text" id="regName" placeholder="الاسم الثلاثي" />
        <label for="regGrade">الصف الدراسي</label>
        <select id="regGrade">
          <option value="grade_7">الصف السابع الأساسي</option>
          <option value="grade_8">الصف الثامن الأساسي</option>
          <option value="grade_9">الصف التاسع الأساسي</option>
        </select>
        <label for="regEmail">البريد الإلكتروني</label>
        <input type="email" id="regEmail" />
        <label for="regPassword">كلمة المرور (6 أحرف فأكثر)</label>
        <input type="password" id="regPassword" />
        <button id="registerBtn" class="btn btn-accent">إرسال طلب التسجيل</button>
      </div>
    </section>

    <!-- بانتظار موافقة الإدارة -->
    <section id="pendingSection" class="card hidden">
      <h2>حسابك بانتظار موافقة الإدارة</h2>
      <p>تم استلام طلب تسجيلك بنجاح. سيقوم الأستاذ طه بتفعيل حسابك قريباً.</p>
    </section>

    <!-- المحتوى التعليمي للطالب -->
    <section id="learningSection" class="hidden">
      <nav id="breadcrumbBar" class="card" aria-label="مسار التنقل" style="padding:12px 16px;font-weight:600">
        الصف ← الكتاب ← الوحدة ← الدرس
      </nav>

      <div class="card grid-4">
        <div>
          <label for="gradeSelect">1. الصف الدراسي</label>
          <select id="gradeSelect"></select>
        </div>
        <div>
          <label for="bookSelect">2. الكتاب</label>
          <select id="bookSelect"></select>
        </div>
        <div>
          <label for="unitSelect">3. الوحدة</label>
          <select id="unitSelect"></select>
        </div>
        <div>
          <label for="lessonSelect">4. الدرس</label>
          <select id="lessonSelect"></select>
        </div>
      </div>

      <div id="lessonViewer" class="card hidden">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <h2 id="lessonTitle" style="margin-bottom:4px"></h2>
            <span id="lessonBookBadge" class="badge"></span>
          </div>
        </div>

        <!-- زر الانتقال إلى اختبار الدرس أعلى المحتوى مباشرة -->
        <div style="margin:14px 0 18px">
          <button id="goToQuizBtn" type="button" class="btn btn-accent">
            📝 الانتقال إلى اختبار الدرس
          </button>
        </div>

        <h3>شرح الدرس</h3>
        <div id="lessonExplanation" class="lesson-content"></div>

        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:18px">
          <button id="backToUnitBtn" type="button" class="btn btn-secondary btn-sm">العودة إلى الوحدة</button>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button id="prevLessonBtn" type="button" class="btn btn-sm">الدرس السابق</button>
            <button id="nextLessonBtn" type="button" class="btn btn-sm">الدرس التالي</button>
          </div>
        </div>
      </div>

      <div id="quizSection" class="card hidden">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
          <h3 id="quizHeading" style="margin:0">اختبار الدرس</h3>
          <button id="backToLessonBtn" type="button" class="btn btn-secondary btn-sm">العودة إلى الدرس</button>
        </div>
        <div id="quizRunner"></div>
      </div>
    </section>
  </main>

  <script type="module" src="js/student-app.js"></script>
</body>
</html>
