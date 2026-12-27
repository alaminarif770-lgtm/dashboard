/* সব পেজে লাগে: আইকন আর প্রশ্নের বাক্স। <body>-র শুরুতে রাখতে হয়। */
(function () {
  "use strict";
  const icons = {
    back: '<path d="M15 18l-6-6 6-6"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', down: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    play: '<path d="M8 5l11 7-11 7z"/>', next: '<path d="M9 6l6 6-6 6"/>', refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', undo: '<path d="M4 10h10a5 5 0 0 1 0 10h-3M8 6l-4 4 4 4"/>',
    wave: '<path d="M3 12h1M7 8v8M11 5v14M15 9v6M19 7v10"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M10 9l5 3-5 3z"/>', qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3M20 14v6h-6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M4 7l8 6 8-6"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'
  };
  document.body.insertAdjacentHTML("afterbegin", '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    Object.entries(icons).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join("") + "</defs></svg>");
  window.ic = (name, cls = "") => `<svg class="ic ${cls}"><use href="#i-${name}"/></svg>`;
  window.bn = (v) => document.documentElement.lang === "en" ? String(v) : String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);

  // প্রশ্ন: buttons = [[মান, লেখা, ধরন]]; বাইরে চাপলে null
  window.ask = (title, text, buttons) => new Promise((resolve) => {
    const box = document.createElement("div");
    box.className = "modal-backdrop open";
    box.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true"><strong></strong><p></p><div class="modal-actions"></div></div>';
    const done = (v) => { box.remove(); resolve(v); };
    box.querySelector("strong").textContent = title; box.querySelector("p").textContent = text || "";
    buttons.forEach(([value, label, look]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn " + (look || ""); b.textContent = label;
      b.addEventListener("click", () => done(value)); box.querySelector(".modal-actions").appendChild(b);
    });
    box.addEventListener("click", (e) => { if (e.target === box) done(null); });
    document.body.appendChild(box); box.querySelector("button").focus({ preventScroll: true });
  });
  const en = document.documentElement.lang === "en";
  window.sure = (title, text, yes) => window.ask(title, text, [[true, yes, "btn-primary"], [null, en ? "Cancel" : "থাক"]]);
  window.tell = (msg) => window.ask(msg, "", [[null, en ? "OK" : "ঠিক আছে", "btn-primary"]]);
})();
