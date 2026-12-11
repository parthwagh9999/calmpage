// CalmPage — Full-Viewport Shadow DOM Magazine Reader
(() => {
  const HOST_ID = "calmpage-studio-host";
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    window.speechSynthesis?.cancel();
    existing._cpAbort?.abort();
    document.documentElement.style.overflow = existing.dataset.prevOverflow || "";
    existing.remove();
    return;
  }

  const DEFAULT_PREFS = {
    theme: "sepia",
    sans: false,
    fontSize: 19,
    lineHeight: 1.78,
    maxWidth: 680,
    focusDim: false,
    ttsRate: 1
  };

  function pickContentRoot() {
    const candidates = [...document.querySelectorAll("article, main, [role='main'], .post-content, .article-body, .markdown-body, .prose")];
    if (candidates.length) {
      return candidates.sort((a, b) => (b.innerText || "").length - (a.innerText || "").length)[0];
    }
    return document.body || document.documentElement;
  }

  function sanitizeInline(srcEl, targetEl) {
    for (const child of srcEl.childNodes) {
      if (child.nodeType === 3) {
        targetEl.appendChild(document.createTextNode(child.nodeValue || ""));
      } else if (child.nodeType === 1) {
        const tag = child.tagName.toLowerCase();
        if (tag === "br") {
          targetEl.appendChild(document.createElement("br"));
        } else if (tag === "strong" || tag === "b") {
          const s = document.createElement("strong");
          sanitizeInline(child, s);
          targetEl.appendChild(s);
        } else if (tag === "em" || tag === "i") {
          const em = document.createElement("em");
          sanitizeInline(child, em);
          targetEl.appendChild(em);
        } else if (tag === "code") {
          const c = document.createElement("code");
          c.textContent = child.textContent || "";
          targetEl.appendChild(c);
        } else if (tag === "a") {
          const href = child.getAttribute("href") || "";
          let safeHref = "";
          try {
            const u = new URL(href, location.href);
            if (/^https?:$/i.test(u.protocol)) safeHref = u.href;
          } catch {}
          if (safeHref) {
            const a = document.createElement("a");
            a.href = safeHref;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            sanitizeInline(child, a);
            targetEl.appendChild(a);
          } else {
            sanitizeInline(child, targetEl);
          }
        } else {
          sanitizeInline(child, targetEl);
        }
      }
    }
  }

  const BLOCK_SELECTOR = "h1, h2, h3, h4, h5, h6, p, blockquote, pre, ul, ol, table, figure";
  const CONTAINER_BLOCKS = "ul, ol, blockquote, pre, table, figure";
  const SKIP_ANCESTORS = "nav, header, footer, aside, form, script, style, noscript, [role='navigation'], [aria-hidden='true']";

  const root = pickContentRoot();
  const rawBlocks = [...root.querySelectorAll(BLOCK_SELECTOR)].filter((el) => {
    if (el.closest(SKIP_ANCESTORS)) return false;
    // Prevent duplicating nested blocks inside ul/ol/blockquote/pre/table/figure
    let p = el.parentElement;
    while (p && p !== root) {
      if (p.matches && p.matches(CONTAINER_BLOCKS)) return false;
      p = p.parentElement;
    }
    if (el.tagName === "FIGURE") {
      return Boolean(el.querySelector("img") || (el.innerText || "").trim().length > 5);
    }
    if (el.tagName === "TABLE") {
      return Boolean(el.querySelector("tr"));
    }
    const txt = (el.innerText || "").trim();
    if (/^H[1-6]$/.test(el.tagName)) return txt.length > 1;
    if (el.tagName === "UL" || el.tagName === "OL") return el.querySelectorAll("li").length > 0;
    return txt.length > 20;
  });

  const title = document.querySelector("h1")?.innerText?.trim() || document.title || location.hostname;
  const fullText = rawBlocks.map((b) => (b.innerText || "").trim()).filter(Boolean).join("\n\n");
  const words = fullText.split(/\s+/).filter(Boolean).length;
  const readMin = Math.max(1, Math.round(words / 220));

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.dataset.prevOverflow = document.documentElement.style.overflow || "";
  document.documentElement.style.overflow = "hidden";

  const abortCtrl = new AbortController();
  host._cpAbort = abortCtrl;

  const sh = host.attachShadow({ mode: "open" });
  sh.innerHTML = `<style>
    :host { all: initial; }
    .shell { position: fixed; inset: 0; z-index: 2147483647; overflow-y: auto; font-family: Georgia, "Iowan Old Style", serif;
      background: var(--bg, #FBF7F0); color: var(--fg, #292524); transition: background 0.2s, color 0.2s; }
    .shell[data-theme="white"] { --bg: #FFFFFF; --fg: #18181B; --bar: rgba(255,255,255,0.94); --bdr: #E4E4E7; --accent: #B45309; }
    .shell[data-theme="sepia"] { --bg: #FBF7F0; --fg: #292524; --bar: rgba(251,247,240,0.94); --bdr: #E7E5E4; --accent: #B45309; }
    .shell[data-theme="sage"]  { --bg: #F2F7F4; --fg: #1C2B22; --bar: rgba(242,247,244,0.94); --bdr: #D1E3D8; --accent: #0F766E; }
    .shell[data-theme="dark"]  { --bg: #111318; --fg: #E5E7EB; --bar: rgba(17,19,24,0.94); --bdr: #27272A; --accent: #F59E0B; }
    .bar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 8px; padding: 10px 18px; background: var(--bar); backdrop-filter: blur(14px); border-bottom: 1px solid var(--bdr);
      font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 12px; }
    .controls { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    button { border: 1px solid var(--bdr); background: transparent; color: var(--fg); border-radius: 9999px;
      padding: 4px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit; }
    button:hover, button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
    .hidden { display: none !important; }
    .wrap { max-width: 1080px; margin: 0 auto; display: grid; grid-template-columns: 200px minmax(0, var(--art-w, 680px)); gap: 36px; padding: 36px 24px 96px; justify-content: center; }
    @media(max-width: 900px){ .wrap { grid-template-columns: 1fr; } .toc { display: none; } }
    .toc { position: sticky; top: 68px; align-self: start; font-family: -apple-system, sans-serif; font-size: 12px; opacity: 0.78; max-height: 75vh; overflow-y: auto; }
    .toc a { display: block; color: inherit; text-decoration: none; padding: 4px 0 4px 8px; border-left: 2px solid transparent; }
    .toc a:hover { border-left-color: var(--accent); opacity: 1; }
    article { font-size: var(--fs, 19px); line-height: var(--lh, 1.78); }
    article.sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    article h1 { font-size: 1.85em; line-height: 1.25; margin: 0 0 10px; }
    article h2 { font-size: 1.38em; line-height: 1.3; margin: 1.4em 0 0.55em; }
    article h3 { font-size: 1.15em; line-height: 1.35; margin: 1.2em 0 0.45em; }
    article h4, article h5, article h6 { font-size: 1.02em; line-height: 1.35; margin: 1em 0 0.4em; }
    .meta { font-family: -apple-system, sans-serif; font-size: 12.5px; opacity: 0.65; margin-bottom: 26px; padding-bottom: 14px; border-bottom: 1px solid var(--bdr); }
    article p, article blockquote, article ul, article ol { margin: 0 0 1.15em; transition: opacity 0.2s, background-color 0.2s; }
    article ul, article ol { padding-left: 1.4em; }
    article li { margin: 0 0 0.45em; }
    article a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
    article code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.86em; padding: 1px 5px; border-radius: 5px; background: rgba(128,128,128,0.14); }
    article pre { padding: 14px; border-radius: 10px; overflow-x: auto; background: rgba(128,128,128,0.12); font-size: 0.82em; margin: 0 0 1.2em; }
    article pre code { background: none; padding: 0; }
    article blockquote { border-left: 3px solid var(--accent); padding-left: 16px; opacity: 0.88; font-style: italic; }
    article figure { margin: 0 0 1.4em; text-align: center; }
    article figure img { max-width: 100%; height: auto; border-radius: 10px; }
    article figcaption { font-size: 0.82em; opacity: 0.72; margin-top: 6px; font-family: -apple-system, sans-serif; }
    article table { width: 100%; border-collapse: collapse; margin: 0 0 1.3em; font-size: 0.88em; font-family: -apple-system, sans-serif; }
    article th, article td { border: 1px solid var(--bdr); padding: 7px 10px; text-align: left; }
    article th { background: rgba(128,128,128,0.09); font-weight: 700; }
    article.dim-mode > .blk { opacity: 0.32; }
    article.dim-mode > .blk:hover, article.dim-mode > .blk.speaking { opacity: 1; }
    .blk.speaking { background: rgba(245, 158, 11, 0.16); border-radius: 8px; box-shadow: -6px 0 0 rgba(245, 158, 11, 0.16), 6px 0 0 rgba(245, 158, 11, 0.16); }
    .empty-notice { padding: 24px; border: 1px dashed var(--bdr); border-radius: 12px; font-family: -apple-system, sans-serif; font-size: 14px; opacity: 0.8; }
    select { border: 1px solid var(--bdr); background: transparent; color: var(--fg); border-radius: 9999px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer; }
    @media print { .bar, .toc { display: none !important; } .shell { position: static; overflow: visible; } .wrap { grid-template-columns: 1fr; padding: 0; } }
  </style>
  <div class="shell" id="shell" data-theme="sepia">
    <div class="bar">
      <strong>CalmPage · ${readMin} min read (${words.toLocaleString()} words)</strong>
      <div class="controls">
        <button data-th="white">White</button>
        <button data-th="sepia" class="active">Sepia</button>
        <button data-th="sage">Sage</button>
        <button data-th="dark">Dark</button>
        <button id="fontBtn">Sans / Serif</button>
        <button id="smBtn">A−</button>
        <button id="lgBtn">A+</button>
        <button id="lhBtn" title="Cycle line spacing">Line 1.8</button>
        <button id="widthBtn" title="Cycle reading width">Width M</button>
        <button id="dimBtn">Focus Dim</button>
        <button id="ttsBtn">Listen ▶</button>
        <button id="ttsPauseBtn" class="hidden">Pause ⏸</button>
        <select id="ttsRate" title="Speech Speed">
          <option value="0.8">0.8×</option>
          <option value="1" selected>1.0×</option>
          <option value="1.25">1.25×</option>
          <option value="1.5">1.5×</option>
          <option value="2">2.0×</option>
        </select>
        <button id="mdBtn">Copy MD</button>
        <button id="printBtn">Print</button>
        <button id="resetBtn" title="Reset reader preferences">Reset</button>
        <button id="closeBtn">✕ Esc</button>
      </div>
    </div>
    <div class="wrap" id="wrap">
      <nav class="toc" id="toc"></nav>
      <article id="art"></article>
    </div>
  </div>`;

  const shell = sh.getElementById("shell");
  const wrap = sh.getElementById("wrap");
  const art = sh.getElementById("art");
  const toc = sh.getElementById("toc");

  const h1 = document.createElement("h1");
  h1.textContent = title;
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = `${location.hostname} · ${readMin} min read`;
  art.append(h1, meta);

  let hIdx = 0;
  const speakChunks = [];

  if (words < 20) {
    const notice = document.createElement("div");
    notice.className = "empty-notice";
    notice.textContent = "This page has less than 20 words of extractable article text. CalmPage works best on articles, docs, and blog posts.";
    art.appendChild(notice);
  } else {
    rawBlocks.forEach((b) => {
      const tag = b.tagName.toLowerCase();
      if (tag === "h1" && (b.innerText || "").trim() === title) return;

      let node = null;
      if (tag === "ul" || tag === "ol") {
        node = document.createElement(tag);
        const lis = [...b.children].filter((c) => c.tagName === "LI");
        for (const srcLi of lis) {
          if (!(srcLi.innerText || "").trim()) continue;
          const li = document.createElement("li");
          sanitizeInline(srcLi, li);
          node.appendChild(li);
        }
        if (!node.children.length) return;
      } else if (tag === "table") {
        node = document.createElement("table");
        const rows = [...b.querySelectorAll("tr")].slice(0, 60);
        for (const srcTr of rows) {
          const tr = document.createElement("tr");
          for (const srcCell of [...srcTr.children].filter((c) => c.tagName === "TH" || c.tagName === "TD")) {
            const cell = document.createElement(srcCell.tagName.toLowerCase());
            sanitizeInline(srcCell, cell);
            tr.appendChild(cell);
          }
          if (tr.children.length) node.appendChild(tr);
        }
        if (!node.children.length) return;
      } else if (tag === "figure") {
        node = document.createElement("figure");
        const srcImg = b.querySelector("img");
        if (srcImg?.src && /^(https?:|data:image\/)/i.test(srcImg.src)) {
          const img = document.createElement("img");
          img.src = srcImg.src;
          img.alt = srcImg.alt || "";
          node.appendChild(img);
        }
        const cap = b.querySelector("figcaption");
        if (cap && (cap.innerText || "").trim()) {
          const fc = document.createElement("figcaption");
          fc.textContent = cap.innerText.trim();
          node.appendChild(fc);
        }
        if (!node.children.length) return;
      } else if (tag === "pre") {
        node = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = b.innerText.trim();
        node.appendChild(code);
      } else {
        node = document.createElement(tag);
        sanitizeInline(b, node);
      }

      node.classList.add("blk");
      if (/^h[2-6]$/.test(tag)) {
        node.id = `cp_h_${++hIdx}`;
        if (tag === "h2" || tag === "h3") {
          const a = document.createElement("a");
          a.href = "#";
          a.textContent = (node.textContent || "").trim().slice(0, 48);
          a.addEventListener("click", (e) => {
            e.preventDefault();
            node.scrollIntoView({ behavior: "smooth" });
          });
          toc.appendChild(a);
        }
      }
      art.appendChild(node);
      const chunkText = (node.innerText || node.textContent || "").trim();
      if (chunkText && tag !== "pre") {
        speakChunks.push({ node, text: chunkText });
      }
    });
  }

  let prefs = { ...DEFAULT_PREFS };
  let speaking = false;
  let paused = false;
  let currentChunkIdx = 0;
  let ttsSessionId = 0;

  function applyPrefsToUI() {
    shell.dataset.theme = prefs.theme;
    sh.querySelectorAll("[data-th]").forEach((x) => x.classList.toggle("active", x.dataset.th === prefs.theme));
    art.classList.toggle("sans", Boolean(prefs.sans));
    sh.getElementById("fontBtn").classList.toggle("active", Boolean(prefs.sans));
    art.style.setProperty("--fs", prefs.fontSize + "px");
    art.style.setProperty("--lh", String(prefs.lineHeight));
    sh.getElementById("lhBtn").textContent = `Line ${Number(prefs.lineHeight).toFixed(1)}`;
    wrap.style.setProperty("--art-w", prefs.maxWidth + "px");
    const wLabel = prefs.maxWidth <= 580 ? "S" : prefs.maxWidth >= 780 ? "L" : "M";
    sh.getElementById("widthBtn").textContent = `Width ${wLabel}`;
    art.classList.toggle("dim-mode", Boolean(prefs.focusDim));
    sh.getElementById("dimBtn").classList.toggle("active", Boolean(prefs.focusDim));
    sh.getElementById("ttsRate").value = String(prefs.ttsRate);
  }

  function savePrefs() {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.set({ cpPrefs: prefs }).catch(() => {});
    }
  }

  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    chrome.storage.local.get("cpPrefs", ({ cpPrefs }) => {
      if (cpPrefs && typeof cpPrefs === "object") {
        prefs = { ...DEFAULT_PREFS, ...cpPrefs };
      }
      applyPrefsToUI();
    });
  } else {
    applyPrefsToUI();
  }

  function clearSpeakHighlight() {
    art.querySelectorAll(".blk.speaking").forEach((el) => el.classList.remove("speaking"));
  }

  function stopSpeak() {
    ttsSessionId++;
    window.speechSynthesis?.cancel();
    speaking = false;
    paused = false;
    currentChunkIdx = 0;
    clearSpeakHighlight();
    sh.getElementById("ttsBtn").textContent = "Listen ▶";
    sh.getElementById("ttsPauseBtn").classList.add("hidden");
    sh.getElementById("ttsPauseBtn").textContent = "Pause ⏸";
  }

  function speakFrom(idx) {
    if (!window.speechSynthesis || !speakChunks.length) return;
    const mySession = ++ttsSessionId;
    window.speechSynthesis.cancel();
    speaking = true;
    paused = false;
    sh.getElementById("ttsBtn").textContent = "Stop ■";
    sh.getElementById("ttsPauseBtn").classList.remove("hidden");
    sh.getElementById("ttsPauseBtn").textContent = "Pause ⏸";

    function next(i) {
      if (mySession !== ttsSessionId) return;
      if (i >= speakChunks.length) {
        stopSpeak();
        return;
      }
      currentChunkIdx = i;
      const chunk = speakChunks[i];
      clearSpeakHighlight();
      chunk.node.classList.add("speaking");
      chunk.node.scrollIntoView({ behavior: "smooth", block: "nearest" });

      const u = new SpeechSynthesisUtterance(chunk.text);
      u.rate = parseFloat(sh.getElementById("ttsRate").value) || 1.0;
      u.onend = () => {
        if (mySession === ttsSessionId) next(i + 1);
      };
      u.onerror = () => {
        if (mySession === ttsSessionId) stopSpeak();
      };
      window.speechSynthesis.speak(u);
    }

    next(Math.max(0, Math.min(idx, speakChunks.length - 1)));
  }

  function closeStudio() {
    stopSpeak();
    abortCtrl.abort();
    document.documentElement.style.overflow = host.dataset.prevOverflow || "";
    host.remove();
  }

  sh.querySelectorAll("[data-th]").forEach((btn) => {
    btn.addEventListener("click", () => {
      prefs.theme = btn.dataset.th;
      applyPrefsToUI();
      savePrefs();
    });
  });

  sh.getElementById("fontBtn").addEventListener("click", () => {
    prefs.sans = !prefs.sans;
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("smBtn").addEventListener("click", () => {
    prefs.fontSize = Math.max(14, prefs.fontSize - 2);
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("lgBtn").addEventListener("click", () => {
    prefs.fontSize = Math.min(28, prefs.fontSize + 2);
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("lhBtn").addEventListener("click", () => {
    const steps = [1.5, 1.78, 2.05];
    const nextIdx = (steps.findIndex((v) => Math.abs(v - prefs.lineHeight) < 0.05) + 1) % steps.length;
    prefs.lineHeight = steps[nextIdx];
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("widthBtn").addEventListener("click", () => {
    const widths = [560, 680, 820];
    const nextIdx = (widths.indexOf(prefs.maxWidth) + 1) % widths.length;
    prefs.maxWidth = widths[nextIdx];
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("dimBtn").addEventListener("click", () => {
    prefs.focusDim = !prefs.focusDim;
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("ttsBtn").addEventListener("click", () => {
    if (speaking) stopSpeak();
    else speakFrom(0);
  });

  sh.getElementById("ttsPauseBtn").addEventListener("click", (e) => {
    if (!speaking || !window.speechSynthesis) return;
    if (paused) {
      window.speechSynthesis.resume();
      paused = false;
      e.target.textContent = "Pause ⏸";
    } else {
      window.speechSynthesis.pause();
      paused = true;
      e.target.textContent = "Resume ▶";
    }
  });

  sh.getElementById("ttsRate").addEventListener("change", (e) => {
    prefs.ttsRate = parseFloat(e.target.value) || 1;
    savePrefs();
    if (speaking) {
      speakFrom(currentChunkIdx);
    }
  });

  sh.getElementById("mdBtn").addEventListener("click", (e) => {
    const mdBlocks = [...art.querySelectorAll(".blk")].map((el) => {
      const tag = el.tagName.toLowerCase();
      if (tag === "h2") return `## ${el.textContent.trim()}`;
      if (tag === "h3") return `### ${el.textContent.trim()}`;
      if (/^h[4-6]$/.test(tag)) return `#### ${el.textContent.trim()}`;
      if (tag === "blockquote") return `> ${el.textContent.trim()}`;
      if (tag === "pre") return "```\n" + el.textContent.trim() + "\n```";
      if (tag === "ul") return [...el.querySelectorAll("li")].map((li) => `- ${li.textContent.trim()}`).join("\n");
      if (tag === "ol") return [...el.querySelectorAll("li")].map((li, idx) => `${idx + 1}. ${li.textContent.trim()}`).join("\n");
      if (tag === "table") {
        return [...el.querySelectorAll("tr")].map((tr, rIdx) => {
          const cells = [...tr.children].map((c) => c.textContent.trim());
          const line = `| ${cells.join(" | ")} |`;
          if (rIdx === 0) return `${line}\n| ${cells.map(() => "---").join(" | ")} |`;
          return line;
        }).join("\n");
      }
      return el.textContent.trim();
    }).filter(Boolean).join("\n\n");

    const md = `# ${title}\n\nSource: ${location.href}\n\n${mdBlocks}`;
    if (!navigator.clipboard?.writeText) {
      e.target.textContent = "Unavailable";
      setTimeout(() => { e.target.textContent = "Copy MD"; }, 1600);
      return;
    }
    navigator.clipboard.writeText(md).then(() => {
      e.target.textContent = "Copied!";
      setTimeout(() => { e.target.textContent = "Copy MD"; }, 1600);
    }).catch(() => {
      e.target.textContent = "Copy failed";
      setTimeout(() => { e.target.textContent = "Copy MD"; }, 1600);
    });
  });

  sh.getElementById("printBtn").addEventListener("click", () => window.print());

  sh.getElementById("resetBtn").addEventListener("click", () => {
    prefs = { ...DEFAULT_PREFS };
    applyPrefsToUI();
    savePrefs();
  });

  sh.getElementById("closeBtn").addEventListener("click", closeStudio);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.getElementById(HOST_ID)) {
      closeStudio();
    }
  }, { signal: abortCtrl.signal });

  document.documentElement.appendChild(host);
})();
