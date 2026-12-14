(() => {
  const existing = document.getElementById("ascii-dom-panel");
  if (existing) {
    existing.remove();
    return;
  }

  // Extract matching rules from Internal (<style>) and External (<link>) stylesheets
  const getMatchedSheetRules = (el, type) => {
    const matched = [];
    for (const sheet of document.styleSheets) {
      const owner = sheet.ownerNode;
      if (!owner) continue;
      const isInternal = owner.tagName === "STYLE";
      const isExternal = owner.tagName === "LINK";
      if ((type === "internal" && !isInternal) || (type === "external" && !isExternal)) continue;

      try {
        for (const rule of sheet.cssRules || []) {
          if (rule.selectorText && el.matches(rule.selectorText)) {
            const props = rule.style.cssText.trim();
            if (props) matched.push(`${rule.selectorText} { ${props} }`);
          }
        }
      } catch (e) {
        // Cross-origin external stylesheets block cssRules access in browsers
      }
    }
    return matched.join(" | ");
  };

  const getLabel = (el, opts) => {
    let str = el.tagName.toLowerCase();
    if (opts.id && el.id) str += `#${el.id}`;
    if (opts.classes && el.classList.length) str += `.${[...el.classList].join(".")}`;

    const meta = [];

    if (opts.attrs) {
      [...el.attributes]
        .filter(a => !["id", "class", "style"].includes(a.name))
        .forEach(a => meta.push(a.value ? `${a.name}="${a.value}"` : a.name));
    }

    if (opts.inlineCss && el.getAttribute("style")) {
      meta.push(`inline-css: "${el.getAttribute("style").trim()}"`);
    }

    if (opts.internalCss) {
      const internal = getMatchedSheetRules(el, "internal");
      if (internal) meta.push(`internal-css: "${internal}"`);
    }

    if (opts.externalCss) {
      const external = getMatchedSheetRules(el, "external");
      if (external) meta.push(`external-css: "${external}"`);
    }

    if (meta.length) str += ` [${meta.join(", ")}]`;

    if (opts.content) {
      const text = [...el.childNodes]
        .filter(n => n.nodeType === 3 && n.textContent.trim())
        .map(n => n.textContent.trim()).join(" ");
      if (text) str += ` ("${text}")`;
    }

    return str;
  };

  const buildTree = (el, opts) => {
    const label = getLabel(el, opts);
    const kids = [...el.children].map(child => buildTree(child, opts));
    if (!kids.length) return { lines: [label], width: label.length, center: Math.floor(label.length / 2) };

    const gap = 4;
    let totalW = kids.reduce((sum, k) => sum + k.width, 0) + gap * (kids.length - 1);
    const width = Math.max(label.length, totalW);
    const center = Math.floor(width / 2);

    const padLabel = " ".repeat(Math.max(0, center - Math.floor(label.length / 2))) + label;
    const pipe1 = " ".repeat(center) + "│";

    let offset = Math.floor((width - totalW) / 2);
    const centers = kids.map(k => {
      const c = offset + k.center;
      offset += k.width + gap;
      return c;
    });

    const minC = centers[0], maxC = centers[centers.length - 1];
    let branch = Array(width).fill(" ");
    if (kids.length === 1) {
      branch[center] = "│";
    } else {
      for (let i = minC; i <= maxC; i++) branch[i] = "─";
      centers.forEach(c => branch[c] = "┬");
      branch[minC] = "┌";
      branch[maxC] = "┐";
      branch[center] = branch[center] === "┬" ? "┼" : "┴";
    }

    const pipe2 = Array(width).fill(" ");
    centers.forEach(c => pipe2[c] = "│");

    const maxH = Math.max(...kids.map(k => k.lines.length));
    const merged = [];
    for (let r = 0; r < maxH; r++) {
      let row = " ".repeat(Math.floor((width - totalW) / 2));
      kids.forEach((k, idx) => {
        const line = k.lines[r] || "";
        row += line + " ".repeat(k.width - line.length + (idx < kids.length - 1 ? gap : 0));
      });
      merged.push(row.trimEnd());
    }

    return { lines: [padLabel, pipe1, branch.join("").trimEnd(), pipe2.join("").trimEnd(), ...merged], width, center };
  };

  // Build Floating UI Panel
  const panel = document.createElement("div");
  panel.id = "ascii-dom-panel";
  Object.assign(panel.style, {
    position: "fixed", top: "20px", right: "20px", width: "310px",
    background: "#1e1e24", color: "#f4f4f6", padding: "16px",
    borderRadius: "10px", boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
    zIndex: "2147483647", fontFamily: "system-ui, sans-serif", fontSize: "13px"
  });

  panel.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <strong style="font-size:14px;">ASCII DOM Diagram</strong>
      <button id="ascii-close" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✕</button>
    </div>
    <input id="ascii-selector" type="text" placeholder="e.g. #settingsModal or .card"
      style="width:100%; box-sizing:border-box; padding:8px; border-radius:6px; border:1px solid #444; background:#121216; color:#fff; margin-bottom:12px; font-family:monospace;" />
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:14px;">
      <label><input type="checkbox" id="opt-id" checked> ID (#id)</label>
      <label><input type="checkbox" id="opt-classes" checked> Classes (.class)</label>
      <label><input type="checkbox" id="opt-content" checked> Text Content</label>
      <label><input type="checkbox" id="opt-attrs" checked> Attributes</label>
      <label><input type="checkbox" id="opt-inline"> Inline CSS</label>
      <label><input type="checkbox" id="opt-internal"> Internal CSS</label>
      <label style="grid-column:span 2;"><input type="checkbox" id="opt-external"> External CSS</label>
    </div>
    <button id="ascii-copy-btn" style="width:100%; padding:9px; background:#2563eb; color:#fff; border:none; border-radius:6px; font-weight:600; cursor:pointer;">
      Copy ASCII Diagram
    </button>
    <div id="ascii-status" style="margin-top:8px; font-size:12px; color:#4ade80; text-align:center;"></div>
  `;

  document.body.appendChild(panel);
  document.getElementById("ascii-selector").focus();

  document.getElementById("ascii-close").onclick = () => panel.remove();

  document.getElementById("ascii-copy-btn").onclick = async () => {
    const selector = document.getElementById("ascii-selector").value.trim();
    const status = document.getElementById("ascii-status");
    if (!selector) {
      status.style.color = "#f87171";
      status.textContent = "Please enter a #id or .class selector.";
      return;
    }

    let target;
    try {
      target = document.querySelector(selector);
    } catch {
      status.style.color = "#f87171";
      status.textContent = "Invalid CSS selector syntax.";
      return;
    }

    if (!target) {
      status.style.color = "#f87171";
      status.textContent = `No element found for "${selector}".`;
      return;
    }

    const opts = {
      id: document.getElementById("opt-id").checked,
      classes: document.getElementById("opt-classes").checked,
      content: document.getElementById("opt-content").checked,
      attrs: document.getElementById("opt-attrs").checked,
      inlineCss: document.getElementById("opt-inline").checked,
      internalCss: document.getElementById("opt-internal").checked,
      externalCss: document.getElementById("opt-external").checked
    };

    const ascii = "/*\n" + buildTree(target, opts).lines.join("\n") + "\n*/";
    await navigator.clipboard.writeText(ascii);
    status.style.color = "#4ade80";
    status.textContent = "Copied to clipboard!";
  };
})();
