"use strict";
// Menus live in the current top layer, outside scrolling form sections.
let menu = null;
function closeMenu(focus = false) {
  if (!menu) return;
  const { panel, trigger } = menu;
  menu = null;
  panel.remove();
  trigger.setAttribute("aria-expanded", "false");
  trigger.removeAttribute("aria-controls");
  trigger.removeAttribute("aria-activedescendant");
  if (focus && trigger.isConnected) trigger.focus({ preventScroll: true });
}
function pickButton(id, label) {
  return (
    '<button type="button" class="pick" id="' +
    id +
    '" aria-label="' +
    esc(label) +
    '" aria-haspopup="listbox" aria-expanded="false"></button>'
  );
}
function bindPick(id, title, options, value, onChoose, config = {}) {
  const trigger = $("#" + id);
  const rows = options.map(([key, text, lead = "", hint = "", alias = ""]) => ({
    key,
    text,
    lead,
    hint,
    alias,
  }));
  const chosen = rows.find((o) => o.key === value) || {
    key: value,
    text: value,
    lead: "",
  };
  trigger.title = title + " · " + chosen.text;
  trigger.setAttribute("aria-label", trigger.title);
  trigger.innerHTML =
    chosen.lead +
    '<span class="ell fill">' +
    esc(config.short || chosen.text) +
    "</span>" +
    icon("down");
  trigger.disabled = !!config.disabled;
  trigger.onclick = () => {
    if (menu?.trigger === trigger) closeMenu(true);
    else show();
  };
  trigger.onkeydown = (e) => {
    if (!menu && ["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      show();
    }
  };
  function show() {
    closeMenu();
    const panel = document.createElement("div");
    panel.className = "popup";
    panel.innerHTML =
      (config.search
        ? '<div class="menusearch">' +
          icon("search") +
          '<input type="search" autocomplete="off" placeholder="' +
          esc(config.search) +
          '" aria-label="' +
          esc(config.search) +
          '" role="combobox" aria-expanded="true" aria-controls="options"></div>'
        : "") +
      '<div id="options" role="listbox" aria-label="' +
      esc(title) +
      '" class="scroll"></div>';
    (trigger.closest("dialog") || document.body).append(panel);
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-controls", "options");
    const listbox = panel.querySelector("#options"),
      input = panel.querySelector("input"),
      control = input || trigger;
    let browsing = false;
    const paired = ["zh-CN", "zh-TW"].includes(locale);
    const groups = new Map();
    let toggle;
    if (config.categories) {
      for (const { hint } of rows) {
        if (hint) groups.set(hint, (groups.get(hint) || 0) + 1);
      }
      toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "categories";
      toggle.setAttribute("aria-pressed", "false");
      toggle.innerHTML = icon("all") + esc(t("分类"));
      toggle.onclick = () => browse(!browsing);
      input.after(toggle);
    }
    function browse(active, category = "") {
      browsing = active;
      listbox.classList.toggle("group-grid", active && paired);
      toggle.setAttribute("aria-pressed", String(active));
      input.value = category;
      input.focus({ preventScroll: true });
      render();
    }
    // A transformed dialog would anchor this fixed popup to the dialog.
    trigger
      .closest("#edit")
      ?.parentElement.getAnimations({ subtree: true })
      .filter((a) => ["editor-in", "settle"].includes(a.animationName))
      .forEach((a) => a.finish());
    const r = trigger.getBoundingClientRect();
    const width = Math.min(
      innerWidth - 20,
      Math.max(r.width, config.width || (input ? 310 : 185)),
    );
    const below = innerHeight - r.bottom - 15,
      above = r.top - 15;
    const height = Math.min(350, rows.length * 39 + 15 + (input ? 47 : 0));
    const up = below < height && above > below;
    const capacity = up ? above : below;
    Object.assign(panel.style, {
      width: width + "px",
      maxHeight: capacity + "px",
      left:
        Math.max(
          10,
          Math.min(
            innerWidth - width - 10,
            config.end ? r.right - width : r.left,
          ),
        ) + "px",
      [up ? "bottom" : "top"]:
        (up ? innerHeight - r.top + 5 : r.bottom + 5) + "px",
    });
    let filtered = [],
      cursor = -1;
    function point(i) {
      if (!filtered.length) {
        control.removeAttribute("aria-activedescendant");
        return;
      }
      cursor = (i + filtered.length) % filtered.length;
      listbox.querySelector(".cursor")?.classList.remove("cursor");
      const el = listbox.children[cursor];
      el.classList.add("cursor");
      control.setAttribute("aria-activedescendant", el.id);
      if (el.offsetTop < listbox.scrollTop) listbox.scrollTop = el.offsetTop;
      else if (
        el.offsetTop + el.offsetHeight >
        listbox.scrollTop + listbox.clientHeight
      )
        listbox.scrollTop =
          el.offsetTop + el.offsetHeight - listbox.clientHeight;
    }
    function render() {
      const term = (input?.value || "").trim(),
        q = term.toLowerCase();
      const words = config.categories ? q.split(/\s+/) : [q];
      if (browsing) {
        filtered = Array.from(groups, ([text, count]) => ({
          text,
          hint: String(count),
          lead: paired ? "" : icon("right"),
        })).sort((a, b) => Number(b.hint) - Number(a.hint));
      } else if (groups.has(term)) {
        filtered = rows.filter((o) => o.hint === term);
      } else {
        filtered = rows.filter((o) => {
          if (!q) return true;
          const terms = [o.text, o.key, o.hint, o.alias]
            .join(" ")
            .toLowerCase();
          return words.every((word) => terms.includes(word));
        });
      }
      if (q)
        filtered.sort(
          (a, b) =>
            Number(b.text.toLowerCase() === q || b.key === q) -
            Number(a.text.toLowerCase() === q || a.key === q),
        );
      if (config.create && term && !rows.some((x) => x.key === term))
        filtered.push({
          key: term,
          text: formatText("新建项目「{n}」", term),
          lead: icon("add"),
          hint: "",
        });
      listbox.innerHTML =
        filtered
          .map(
            (o, i) =>
              '<button type="button" tabindex="-1" role="option" id="opt-' +
              i +
              '" data-index="' +
              i +
              '" aria-selected="' +
              (o.key === value) +
              '" title="' +
              esc(o.text) +
              '">' +
              o.lead +
              '<span class="ell fill">' +
              esc(o.text) +
              "</span>" +
              (o.hint && !groups.has(term)
                ? "<small>" + esc(o.hint) + "</small>"
                : "") +
              (o.key === value ? icon("check") : "") +
              "</button>",
          )
          .join("") || '<p class="no-options">' + t("没有匹配的选项") + "</p>";
      point(
        q
          ? 0
          : Math.max(
              0,
              filtered.findIndex((o) => o.key === value),
            ),
      );
    }
    function choose(i) {
      if (!filtered[i]) return;
      if (browsing) return browse(false, filtered[i].text);
      const key = filtered[i].key;
      closeMenu(true);
      onChoose(key);
      if (!trigger.isConnected)
        document.getElementById(id)?.focus({ preventScroll: true });
    }
    listbox.onmousedown = (e) => e.preventDefault();
    listbox.onclick = (e) => {
      const b = e.target.closest("[data-index]");
      if (b) choose(+b.dataset.index);
    };
    listbox.onmousemove = (e) => {
      const b = e.target.closest("[data-index]");
      if (b && +b.dataset.index !== cursor) point(+b.dataset.index);
    };
    if (input)
      input.oninput = () => {
        if (browsing) browse(false, input.value);
        else render();
      };
    menu = {
      trigger,
      panel,
      anchored() {
        const now = trigger.getBoundingClientRect();
        return now.top === r.top && now.left === r.left;
      },
      handle(e) {
        if (e.isComposing || e.keyCode === 229) return;
        if (
          toggle &&
          e.key === "Tab" &&
          ((e.target === input && !e.shiftKey) ||
            (e.target === toggle && e.shiftKey))
        )
          return;
        if (e.target === toggle && ["Enter", " "].includes(e.key)) return;
        if (e.key === "Tab") {
          closeMenu(true);
          return;
        }
        const key = e.key;
        if (
          browsing &&
          paired &&
          ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)
        ) {
          e.preventDefault();
          e.stopPropagation();
          point(
            cursor +
              { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[key],
          );
          return;
        }
        if (
          !["Escape", "Enter", "ArrowDown", "ArrowUp", "Home", "End"].includes(
            key,
          ) &&
          !(key === " " && !input)
        )
          return;
        if (input && ["Home", "End"].includes(key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (key === "Escape" && browsing) browse(false);
        else if (key === "Escape") closeMenu(true);
        else if (key === "Enter" || key === " ") choose(cursor);
        else
          point(
            key === "Home"
              ? 0
              : key === "End"
                ? filtered.length - 1
                : cursor + (key === "ArrowDown" ? 1 : -1),
          );
      },
    };
    render();
    control.focus({ preventScroll: true });
  }
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (
      menu &&
      !menu.panel.contains(e.target) &&
      !menu.trigger.contains(e.target)
    )
      closeMenu();
  },
  true,
);
document.addEventListener("keydown", (e) => menu?.handle(e), true);
document.addEventListener(
  "scroll",
  (e) => {
    if (menu && !menu.panel.contains(e.target) && !menu.anchored()) closeMenu();
  },
  true,
);
window.addEventListener("resize", () => closeMenu());
window.addEventListener("blur", () => closeMenu());
