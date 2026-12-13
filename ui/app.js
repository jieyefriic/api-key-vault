"use strict";
const $ = (s) => document.querySelector(s),
  root = $("#app"),
  modal = $("#dialog");
const api = window.go?.main?.App,
  mac = navigator.platform.includes("Mac");
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const paths = {
  external:
    "M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5",
  globe:
    "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2C6 7 6 17 12 22c6-5 6-15 0-20",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hide: "M3 3l18 18M3 9l-1 3q7 10 14 6M8 6q8-4 14 6l-2 3",

  down: "M6 9l6 6 6-6",
  check: "M4 12l5 5L20 6",
  back: "M20 12H4m7-7-7 7 7 7",
  compact: "M4 9h5V4M15 4v5h5M20 15h-5v5M9 20v-5H4",
  grid: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3",
  sort: "M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4",

  expand: "M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6",
  mark: "M1 4h5l5 16H6zM9 4h5l5 16h-5zM17 4h6l-3.4 12L17 7z",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2",
  add: "M12 5v14M5 12h14",
  search: "M17 10.5a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0M15.5 15.5L21 21",
  all: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  pin: "M12 2l3.1 6.3L22 9.4l-5 4.9 1.2 7L12 18l-6.2 3.3L7 14.3 2 9.4l6.9-1.1z",
  pem: "M16 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0M6 14v8l4-3 4 3v-8M8 9l1 1 3-3",
  agent: "M3 4h18v16H3zM7 9l3 3-3 3m6 0h4",
  archive: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  project: "M3 5h7l2 3h9v11H3z",
  copy: "M9 9h11v12H9zM5 15H3V3h11v2",
  edit: "M4 16L16 4l4 4L8 20H4zM14 6l4 4",
  save: "M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5",
  import: "M4 16v4h16v-4M12 15V3M7 8l5-5 5 5",
  close: "M6 6l12 12M6 18 18 6",
  right: "M9 6l6 6-6 6",
  refresh: "M20 10a8 8 0 1 0 0 5M20 4v6h-6",
  key: "M20 8a5 5 0 1 0-10 0 5 5 0 0 0 10 0M11 11l-8 8v2h4v-3h3v-3h2l2-2",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[k] +
  '"/></svg>';
const brand = '<div class="brand">' + icon("mark") + "Vault</div>";
let types, scopes, environment, envRows, orderRows;
function localizeLabels() {
  types = {
    api: ["API Key", "API_KEY"],
    token: ["Token", "TOKEN"],
    pair: ["AK / SK", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY"],
    oauth: ["OAuth", "CLIENT_ID", "CLIENT_SECRET"],
    login: [t("账号与密码"), "USERNAME", "PASSWORD"],
    pem: [t("PEM 证书与私钥"), "CERTIFICATE", "PRIVATE_KEY"],
  };
  scopes = {
    all: t("全部凭据"),
    pin: t("收藏"),
    pem: t("证书与私钥"),
    agent: t("Agent 收件箱"),
    archive: t("已归档"),
  };
  environment = {
    dev: t("开发"),
    test: t("测试"),
    staging: t("预发布"),
    prod: t("生产"),
  };
  envRows = envs.map((k) => [k, environment[k], badge({ Env: k })]);
  orderRows = [
    ["recent", t("最近更新"), icon("sort")],
    ["provider", t("按供应商"), icon("sort")],
    ["name", t("按名称"), icon("sort")],
  ];
}
const envs = ["dev", "test", "staging", "prod"];
let all = [],
  inbox = [],
  scope = "all",
  project = "",
  env = "",
  q = "",
  selected = "",
  open = false,
  epoch = 0,
  notice,
  active;
const localizedProviders = {
  "zh-CN": {
    bloomberg: "彭博 Bloomberg",
    nasdaq: "纳斯达克 Data Link",
    morningstar: "晨星 Morningstar",
    ibkr: "盈透证券 IBKR",
    schwab: "嘉信理财 Schwab",
    wind: "万得 Wind",
    choice: "东方财富 Choice",
    ifind: "同花顺 iFinD",
    futu: "富途 Futu",
    tigerbrokers: "老虎证券 Tiger",
    longbridge: "长桥 Longbridge",
    airwallex: "空中云汇 Airwallex",
    unionpay: "中国银联 UnionPay",
    clarivate: "科睿唯安 Web of Science",
    zhihu: "知乎",
    bilibili: "哔哩哔哩 Bilibili",
    sinaweibo: "微博 Weibo",
    jimeng: "即梦 Dreamina",
    kling: "可灵 Kling AI",
    hunyuan: "腾讯混元",
    bailian: "阿里云百炼",
    stepfun: "阶跃星辰",
    iflytekcloud: "科大讯飞",
    modelscope: "魔搭 ModelScope",
    baichuan: "百川智能",
    coze: "扣子 Coze",
    hailuo: "海螺 AI",
    huaweicloud: "华为云",
    qiniu: "七牛云",
  },
  "zh-TW": {
    bloomberg: "彭博 Bloomberg",
    nasdaq: "納斯達克 Data Link",
    morningstar: "晨星 Morningstar",
    ibkr: "盈透證券 IBKR",
    schwab: "嘉信理財 Schwab",
    wind: "萬得 Wind",
    choice: "東方財富 Choice",
    ifind: "同花順 iFinD",
    futu: "富途 Futu",
    tigerbrokers: "老虎證券 Tiger",
    longbridge: "長橋 Longbridge",
    airwallex: "空中雲匯 Airwallex",
    unionpay: "中國銀聯 UnionPay",
    clarivate: "科睿唯安 Web of Science",
    zhihu: "知乎",
    bilibili: "嗶哩嗶哩 Bilibili",
    sinaweibo: "微博 Weibo",
    jimeng: "即夢 Dreamina",
    kling: "可靈 Kling AI",
    hunyuan: "騰訊混元",
    bailian: "阿里雲百鍊",
    stepfun: "階躍星辰",
    iflytekcloud: "科大訊飛",
    modelscope: "魔搭 ModelScope",
    baichuan: "百川智能",
    coze: "扣子 Coze",
    hailuo: "海螺 AI",
    huaweicloud: "華為雲",
    qiniu: "七牛雲",
  },
};
function provider(id) {
  if (!Object.hasOwn(catalog, id)) return id;
  return localizedProviders[locale]?.[id] || t(catalog[id][0]);
}
function logo(id) {
  const file = Object.hasOwn(catalog, id) && catalog[id][2];
  return (
    (id === "lark" ? '<span class="logo lark">' : '<span class="logo">') +
    (file
      ? '<img alt="" class="' +
        (file.endsWith("svg") ? "svg" : "") +
        '" src="logos/' +
        file +
        '">'
      : esc(provider(id).slice(0, 2).toUpperCase())) +
    "</span>"
  );
}
const badge = (x) =>
  '<span class="env ' + esc(x.Env) + '">' + esc(x.Env) + "</span>";
localizeLabels();
const date = (t) => new Date(t * 1000).toLocaleDateString("sv-SE");
const btn = (action, name, i = "", cls = "", title = "") =>
  '<button type="button" data-act="' +
  action +
  '" class="' +
  cls +
  '" title="' +
  esc(title || name) +
  '">' +
  (i ? icon(i) : "") +
  esc(name) +
  "</button>";
function toast(text) {
  clearTimeout(notice);
  $("#toast").textContent = text;
  notice = setTimeout(() => ($("#toast").textContent = ""), 2700);
}
function error(e) {
  const el = modal.open
    ? modal.querySelector(".error")
    : root.querySelector(".error");
  if (el) el.textContent = uiError(e);
  else toast(uiError(e));
}
function closeModal() {
  modal.getAnimations().forEach((a) => a.cancel());
  closeMenu();
  cancelEdit = null;
  modal.close();
  modal.inert = false;
  modal.replaceChildren();
  if (
    open &&
    $(".shell") &&
    $(".shell").dataset.layout !== (compact() ? "quick" : "full")
  ) {
    showDetail = false;
    shell();
  }
}
modal.oncancel = (e) => {
  e.preventDefault();
  if (menu) closeMenu(true);
  else if (cancelEdit) cancelEdit();
  else closeModal();
};
async function submit(f, fn) {
  f.noValidate = true;
  f.onsubmit = async (e) => {
    e.preventDefault();
    let b = f.querySelector("[type=submit]");
    if (b.disabled) return;
    const invalid = f.querySelector(":invalid");
    if (invalid) {
      invalid.focus();
      error(t("必填"));
      return;
    }
    b.disabled = true;
    f.querySelector(".error").textContent = "";
    try {
      await fn(new FormData(f));
    } catch (e) {
      error(e);
    } finally {
      b.disabled = false;
    }
  };
}
function reset() {
  scope = "all";
  env = "";
  q = "";
  selected = "";
  project = "";
  brandFilter = "";
  showDetail = false;
  lastIndex = 0;
  results = [];
}
let pendingSetup = false,
  hasVault = false;
let stopCover;
function welcome(create) {
  stopCover?.();
  create = create || pendingSetup;
  epoch++;
  closeGate();
  open = false;
  all = [];
  inbox = [];
  active = null;
  reset();
  closeModal();
  $("#toast").textContent = "";
  root.innerHTML =
    '<div class="welcome"><div class="key-field" aria-hidden="true"><canvas></canvas></div>' +
    languageButton() +
    '<form autocomplete="off">' +
    brand +
    "<div><h1>" +
    (pendingSetup
      ? t("为迁入的凭据设置口令")
      : create
        ? t("创建本机凭据库")
        : t("解锁凭据库")) +
    "</h1>" +
    (create
      ? "<p>" +
        (pendingSetup
          ? t(
              "旧库已加密迁入。首次设置口令需要通过 Mac 身份验证，以后用此口令解锁。",
            )
          : t(
              "口令与系统凭据共同保护本机数据。没有云端找回功能，请妥善保管口令和原始凭据。",
            )) +
        "</p>"
      : "") +
    '</div><label><span class="pass-wrap">' +
    icon("lock") +
    '<input name="pass" type="password" aria-label="' +
    esc(t("本地口令")) +
    '" autocomplete="new-password" required placeholder="' +
    (create ? t("至少 12 个字符") : t("输入口令")) +
    '"></span></label>' +
    (create
      ? "<label>" +
        t("确认口令") +
        '<input required type="password" autocomplete="new-password" name="repeat"></label>'
      : "") +
    '<div class="error"></div><button type="submit" class="primary">' +
    (pendingSetup
      ? t("验证身份并设置口令")
      : create
        ? t("创建凭据库")
        : t("解锁")) +
    icon("back") +
    '</button><span class="micro"><i class="dot"></i> ' +
    t("仅限本机") +
    " · " +
    (mac ? "Keychain" : "DPAPI") +
    "</span></form></div>";
  bindLanguage();
  $("input").focus({ preventScroll: true });
  submit($("form"), async (d) => {
    if (create && d.get("pass") !== d.get("repeat"))
      throw t("两次输入的口令不一致");
    await api.Unlock(d.get("pass"), create);
    await refresh();
  });
  stopCover = mountCover($(".welcome"));
}
async function refresh(savedID) {
  const wasOpen = open;
  const token = ++epoch,
    s = await api.Status();
  if (token !== epoch) return;
  hasVault = !!s.Exists;
  setLanguage(s.Locale || (s.English ? "en" : "zh-CN"));
  pendingSetup = !!s.Pending;
  if (!s.Open) return welcome(!s.Exists);
  stopCover?.();
  stopCover = null;
  open = true;
  all = (s.Items || []).map((x) => ({
    ...x,
    preview: x.Kind === "api" && !x.Archived ? s.Previews?.[x.ID] || "" : "",
  }));
  inbox = s.Inbox || [];
  if (savedID) {
    if (!filtered().some((x) => x.ID === savedID)) reset();
    selected = savedID;
  }
  shell();
  if (!wasOpen && compact()) $("#query").focus();
  syncAccess().catch(error);
}
const compact = () => matchMedia("(max-width:899px)").matches;
const aliases = {
  huoshan: "火山引擎 volcengine 豆包",
  zhipu: "智谱 glm",
  moonshot: "kimi 月之暗面",
  openai: "gpt chatgpt",
  anthropic: "claude",
  gemini: "google",
  qwen: "阿里 dashscope",
  amazonwebservices: "aws",
  custom: "自定义 自訂 自定義",
  lark: "feishu 飛書",
};
const providerTerms = (k) =>
  [
    aliases[k],
    localizedProviders["zh-TW"][k],
    localizedProviders["zh-CN"][k],
    catalog[k]?.[0],
    English[catalog[k]?.[0]],
    catalog[k]?.[3],
    catalog[k]?.[1],
    English[catalog[k]?.[1]],
    t(catalog[k]?.[1]),
  ].join(" ");
const providerRow = (k) => [
  k,
  provider(k),
  logo(k),
  t(catalog[k]?.[1]) || t("自定义"),
  providerTerms(k),
];
let brandFilter = "",
  order = "recent",
  showDetail = false,
  results = [],
  lastIndex = 0;
function filteredBy(x) {
  const haystack = [
    x.Label,
    x.Provider,
    provider(x.Provider),
    providerTerms(x.Provider),
    x.Project,
    x.Subject,
    x.Notes,
    types[x.Kind][0],
    x.Env,
    environment[x.Env],
  ]
    .join(" ")
    .toLowerCase();
  return (
    (!project || x.Project === project) &&
    (!env || x.Env === env) &&
    (!brandFilter || x.Provider === brandFilter) &&
    q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((t) => haystack.includes(t))
  );
}
function filtered() {
  return group(scope)
    .filter(filteredBy)
    .sort(
      (a, b) =>
        Number(!!b.Pinned) - Number(!!a.Pinned) ||
        (order === "provider"
          ? provider(a.Provider).localeCompare(provider(b.Provider))
          : order === "name"
            ? a.Label.localeCompare(b.Label)
            : b.Updated - a.Updated) ||
        a.Label.localeCompare(b.Label),
    );
}
function switchScope(k, p = "") {
  scope = k;
  project = p;
  selected = "";
  showDetail = false;
  lastIndex = 0;
  if (k === "agent" || k === "archive" || !filtered().length) {
    q = "";
    env = "";
    brandFilter = "";
  }
  shell();
}
const providerRank = new Map(Object.keys(catalog).map((k, i) => [k, i]));
function providerRail(vendors, scrollTop) {
  const rail = $(".rail"),
    counts = new Map();
  const items = group(scope);
  for (const x of items)
    counts.set(x.Provider, (counts.get(x.Provider) || 0) + 1);
  const button = (k) => {
    const title =
      (k ? provider(k) : t("全部供应商")) +
      " · " +
      (k ? counts.get(k) || 0 : items.length);
    return (
      '<button type="button" data-vendor="' +
      esc(k) +
      '" aria-label="' +
      esc(title) +
      '" aria-pressed="' +
      (k === brandFilter) +
      '">' +
      (k ? logo(k) : icon("all")) +
      "</button>"
    );
  };
  rail.innerHTML =
    button("") +
    '<div class="railscroll scroll">' +
    [...vendors]
      .sort(
        (a, b) =>
          (providerRank.get(a) ?? Infinity) - (providerRank.get(b) ?? Infinity),
      )
      .map(button)
      .join("") +
    '</div><div class="railTip" aria-hidden="true" hidden></div>';
  const scroller = $(".railscroll"),
    tip = $(".railTip");
  scroller.scrollTop = scrollTop;
  function hint(e) {
    const b = e.target.closest("[data-vendor]");
    if (!b) {
      tip.hidden = true;
      return;
    }
    const rect = b.getBoundingClientRect();
    tip.textContent = b.getAttribute("aria-label");
    tip.style.top = Math.min(innerHeight - 34, rect.top + 5) + "px";
    tip.style.left = rail.getBoundingClientRect().right + 4 + "px";
    tip.hidden = false;
  }
  rail.onmouseover = hint;
  rail.onfocusin = (e) => {
    if (e.target.matches(":focus-visible")) hint(e);
  };
  rail.onkeydown = (e) => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const buttons = [...rail.querySelectorAll("button")];
    const index = buttons.indexOf(e.target);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : index + (e.key === "ArrowUp" ? -1 : 1);
    buttons[next]?.focus();
  };
  scroller.onscroll =
    rail.onmouseleave =
    rail.onfocusout =
      () => (tip.hidden = true);
}
function chooseVendor(value, fromRail = false) {
  brandFilter = value;
  if (fromRail) {
    q = "";
    if (!filtered().length) env = "";
    if (!filtered().length) project = "";
  }
  showDetail = false;
  selected = "";
  lastIndex = 0;
  shell();
  const activeButton = $(".rail [aria-pressed=true]");
  activeButton.scrollIntoView({ block: "nearest" });
  if (fromRail) activeButton.focus({ preventScroll: true });
}
matchMedia("(max-width:899px)").addEventListener("change", () => {
  if (open && !modal.open) {
    showDetail = false;
    shell();
    if (compact()) $("#query").focus();
  }
});
function shell() {
  closeMenu();
  const projects = [
    ...new Set(
      all.filter((x) => !x.Archived && x.Project).map((x) => x.Project),
    ),
  ].sort();
  if (!projects.includes(project)) project = "";
  const railY = $(".railscroll")?.scrollTop || 0,
    navY = $(".navscroll")?.scrollTop || 0,
    listY = $(".items")?.scrollTop || 0;
  const pageName = project || scopes[scope];
  root.innerHTML =
    '<div class="shell" data-layout="' +
    (compact() ? "quick" : "full") +
    '"><header>' +
    brand +
    '<div class="search">' +
    icon("search") +
    '<input type="search" id="query" aria-label="' +
    t("搜索凭据") +
    '" placeholder="' +
    (compact() ? t("搜索凭据或项目") : t("搜索名称、供应商、项目或备注")) +
    '" autocomplete="off" value="' +
    esc(q) +
    '"><kbd>' +
    (mac ? "⌘" : "Ctrl") +
    ' K</kbd></div><div class="row">' +
    languageButton() +
    btn("expand", "", "expand", "expand", t("展开主管理窗口")) +
    btn("compact", "", "compact", "compact", t("快速查找")) +
    btn("lock", t("锁定"), "lock", "", mac ? t("锁定 ⌘ L") : t("锁定 Ctrl L")) +
    btn("new", compact() ? t("新建") : t("新建凭据"), "add", "primary") +
    '</div></header><nav><div class="navscroll scroll"><div class="micro">' +
    t("凭据库") +
    "</div>" +
    Object.keys(scopes)
      .map(
        (k) =>
          '<button data-scope="' +
          k +
          '" class="' +
          (scope === k && !project ? "active" : "") +
          '">' +
          icon(k) +
          scopes[k] +
          '<span class="num">' +
          group(k).length +
          "</span></button>",
      )
      .join("") +
    (projects.length
      ? '<div class="rule"></div><div class="micro">' +
        t("项目列表") +
        '</div><div class="projects">' +
        projects
          .map(
            (p) =>
              '<button title="' +
              esc(p) +
              '" data-project="' +
              esc(p) +
              '" class="' +
              (project === p ? "active" : "") +
              '">' +
              icon("project") +
              '<span class="ell">' +
              esc(p) +
              '</span><span class="num">' +
              group("all").filter((x) => x.Project === p).length +
              "</span></button>",
          )
          .join("") +
        "</div>"
      : "") +
    '</div><div class="tools">' +
    btn("access", t("Agent 授权"), "agent") +
    btn("backup", all.length ? t("加密备份") : t("从备份恢复"), "save") +
    btn("import", t("导入旧版"), "import") +
    '</div><footer class="row"><i class="dot"></i>' +
    t("闲置 5 分钟后锁定") +
    "</footer></nav>" +
    '<aside class="rail" aria-label="' +
    t("供应商") +
    '"></aside><section class="library"><div class="listhead"><div class="row sectiontitle"><h2 class="ell" title="' +
    esc(pageName) +
    '">' +
    esc(pageName) +
    '</h2><small id="count" aria-live="polite"></small>' +
    btn("clear", t("清除筛选"), "", "filter-reset") +
    '</div><div class="filters">' +
    pickButton("scope", t("范围")) +
    pickButton("brandFilter", t("供应商")) +
    pickButton("env", t("环境")) +
    pickButton("order", t("排序")) +
    '</div></div><div class="items scroll"></div><div class="quickfooter">' +
    '<small id="quickcount"></small><span class="fill"></span>' +
    btn("clear", t("清除筛选"), "", "filter-reset") +
    "<small>" +
    t("↑ ↓ 选择　↵ 打开") +
    '</small></div></section><section class="detail scroll"></section></div>';
  bindLanguage();
  $(".navscroll").scrollTop = navY;
  const scopeOpts = Object.keys(scopes).map((k) => [
    k,
    scopes[k],
    icon(k),
    String(group(k).length),
  ]);
  bindPick(
    "scope",
    t("范围"),
    [
      ...scopeOpts,
      ...projects.map((p) => ["p/" + p, p, icon("project"), t("项目")]),
    ],
    project ? "p/" + project : scope,
    (k) =>
      k.startsWith("p/") ? switchScope("all", k.slice(2)) : switchScope(k),
    {
      width: 232,
      short: !project && scope === "all" && locale === "ja" ? t("全部") : "",
    },
  );
  const vendors = [
    ...new Set([
      ...group(scope).map((x) => x.Provider),
      ...(brandFilter ? [brandFilter] : []),
    ]),
  ].sort((a, b) => provider(a).localeCompare(provider(b)));
  providerRail(vendors, railY);
  bindPick(
    "brandFilter",
    t("供应商"),
    [["", t("全部供应商"), icon("grid")], ...vendors.map(providerRow)],
    brandFilter,
    (v) => chooseVendor(v),
    { search: t("查找供应商"), width: 290 },
  );
  bindPick(
    "env",
    t("环境"),
    [["", t("全部环境")], ...envRows],
    env,
    (v) => {
      env = v;
      showDetail = false;
      lastIndex = 0;
      shell();
    },
    {
      end: !compact(),
      short: !env && (locale === "en" || locale === "es") ? t("所有环境") : "",
    },
  );
  bindPick(
    "order",
    t("排序"),
    orderRows,
    order,
    (v) => {
      order = v;
      shell();
    },
    { end: true },
  );
  $("#query").oninput = (e) => {
    q = e.target.value;
    showDetail = false;
    lastIndex = 0;
    list();
  };
  list(listY);
}
function empty() {
  if (q.trim() || env || brandFilter)
    return [
      "search",
      t("没有匹配的凭据"),
      t("换个关键词，或清除当前筛选条件。"),
      btn("clear", t("清除筛选"), "close", "outline"),
    ];
  const messages = {
    pin: ["pin", t("还没有收藏"), t("点击凭据旁的星标，即可放在列表最前面。")],
    archive: [
      "archive",
      t("归档为空"),
      t("归档的凭据会保留在这里，随时可以恢复。"),
    ],
    agent: [
      "agent",
      t("没有待确认的申请"),
      t("通过 vault-agent propose 提交的申请会出现在这里。"),
      btn("refresh", t("刷新"), "refresh", "outline"),
    ],
    pem: [
      "pem",
      t("还没有证书"),
      t("添加 PEM 证书和配对的私钥后即可查看到期日期。"),
      btn("new", t("添加证书"), "add", "primary"),
    ],
    all: [
      "key",
      t("还没有凭据"),
      t("添加第一条凭据，或从旧版导入。"),
      btn("new", t("新建凭据"), "add", "primary"),
    ],
  };
  const [i, title, m, b] = messages[scope];
  return [i, title, m, b || btn("all", t("查看全部凭据"), "", "outline")];
}
function list(scrollTop = 0) {
  results = filtered();
  active =
    results.find((x) => x.ID === selected) ||
    results[Math.min(lastIndex, results.length - 1)];
  selected = active?.ID || "";
  lastIndex = Math.max(0, results.indexOf(active));
  $("#count").textContent = results.length;
  $("#quickcount").textContent =
    results.length === 1 ? t("共 1 条") : formatText("{n} 条", results.length);
  document
    .querySelectorAll(".filter-reset")
    .forEach((b) => (b.hidden = !(q || env || brandFilter)));
  const listbox = $(".items");
  listbox.innerHTML = results
    .map((x) => {
      const copy = !x.Archived && scope !== "agent" && x.Fields.length === 1;
      return (
        '<div class="entry"><button type="button" data-id="' +
        x.ID +
        '" class="item ' +
        (x.ID === selected ? "active" : "") +
        '" aria-pressed="' +
        (x.ID === selected) +
        '" title="' +
        esc(
          x.Label +
            " · " +
            provider(x.Provider) +
            " · " +
            (x.Project || t("未分配")),
        ) +
        '">' +
        logo(x.Provider) +
        '<span class="fill"><strong class="ell">' +
        esc(x.Label) +
        '</strong><small class="ell">' +
        esc(provider(x.Provider)) +
        (x.Project ? " · " + esc(x.Project) : "") +
        '</small></span><span class="item-meta"><span class="side">' +
        (x.Pinned ? '<span class="green">' + icon("pin") + "</span>" : "") +
        badge(x) +
        "</span>" +
        (x.preview
          ? '<code class="key-hint">' + esc(x.preview) + "</code>"
          : "") +
        "</span></button>" +
        '<div class="quickactions">' +
        (copy
          ? '<button type="button" class="quickcopy" title="' +
            t("复制") +
            " " +
            esc(x.Label) +
            '" data-quick="' +
            x.ID +
            '">' +
            icon("copy") +
            t("复制") +
            "</button>"
          : '<button class="more" data-open="' +
            x.ID +
            '">' +
            (scope === "agent"
              ? t("审核")
              : x.Archived
                ? t("查看")
                : t("选字段")) +
            icon("right") +
            "</button>") +
        "</div></div>"
      );
    })
    .join("");
  if (!active) {
    showDetail = false;
    const [i, title, m, b] = empty(),
      html =
        '<div class="empty">' +
        icon(i) +
        "<h2>" +
        title +
        "</h2><p>" +
        m +
        "</p>" +
        b +
        "</div>";
    listbox.innerHTML =
      '<div class="compactEmpty">' +
      html +
      '</div><p class="listEmpty">' +
      (q || env || brandFilter ? t("没有匹配结果") : t("暂无条目")) +
      "</p>";
    $(".detail").innerHTML = html;
  } else detail(active);
  $(".shell").classList.toggle("showdetail", showDetail);
  listbox.scrollTop = scrollTop;
  revealSelection();
}
function revealSelection() {
  const row = $(".item.active")?.parentElement;
  if (row && row.clientHeight)
    row.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function selectRow(id, show = true) {
  const index = results.findIndex((x) => x.ID === id);
  if (index < 0) return;
  active = results[index];
  selected = id;
  lastIndex = index;
  document.querySelectorAll(".item").forEach((el) => {
    const match = el.dataset.id === id;
    el.classList.toggle("active", match);
    el.setAttribute("aria-pressed", String(match));
  });
  showDetail = show && compact();
  $(".shell").classList.toggle("showdetail", showDetail);
  detail(active);
  $(".detail .heading")?.classList.add("changed-detail");
  revealSelection();
  if (showDetail) $(".back").focus({ preventScroll: true });
}
function goBack() {
  showDetail = false;
  $(".shell").classList.remove("showdetail");
  revealSelection();
  $(".item.active")?.focus({ preventScroll: true });
}

function group(k) {
  if (k === "agent") return inbox;
  return all.filter((x) =>
    k === "archive"
      ? x.Archived
      : !x.Archived &&
        (k === "all" ||
          (k === "pin" && x.Pinned) ||
          (k === "pem" && x.Kind === "pem")),
  );
}
function detail(x) {
  $(".detail").scrollTop = 0;
  const pending = scope === "agent",
    a = x.Archived;
  const line = (k, v) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>";
  $(".detail").innerHTML =
    '<div class="row spread"><span class="row">' +
    btn("back", t("返回"), "back", "back") +
    (pending
      ? '<span class="micro">' + t("待确认申请") + "</span>"
      : a
        ? '<span class="micro">' + t("已归档") + "</span>"
        : badge(x)) +
    '</span><div class="row">' +
    (!a && !pending
      ? btn(
          "pin",
          "",
          "pin",
          x.Pinned ? "green" : "",
          x.Pinned ? t("取消收藏") : t("添加到收藏"),
        ) + btn("edit", t("编辑"), "edit", "outline")
      : btn("refresh", t("刷新"), "refresh")) +
    "</div></div>" +
    '<div class="row heading">' +
    logo(x.Provider) +
    '<div class="fill"><h1>' +
    esc(x.Label) +
    "</h1><p>" +
    esc(provider(x.Provider)) +
    " · " +
    esc(types[x.Kind][0]) +
    '</p></div><span class="provider-destination" hidden></span></div>' +
    '<div class="fields">' +
    x.Fields.map(
      (f) =>
        '<div class="secret row"><div class="fill"><code>' +
        esc(f.Name) +
        "</code>" +
        (x.preview && f.Name === "API_KEY"
          ? '<div class="key-hint">' + esc(x.preview) + "</div>"
          : '<div class="mask">••••••••••••</div>') +
        "</div>" +
        (!pending && !a
          ? (x.Kind === "pem"
              ? btn("export-" + f.Name, "", "save", "", t("导出明文 PEM"))
              : "") + btn("copy-" + f.Name, t("复制"), "copy", "outline")
          : "") +
        "</div>",
    ).join("") +
    "</div>" +
    "<dl>" +
    line(t("项目"), esc(x.Project || t("未分配"))) +
    (pending || a ? line(t("环境"), badge(x)) : "") +
    (x.Origin?.ProjectNotes
      ? line(t("项目备注"), esc(x.Origin.ProjectNotes))
      : "") +
    (x.Subject ? line(t("证书主体"), esc(x.Subject)) : "") +
    (x.Expires
      ? line(
          t("到期日期"),
          date(x.Expires) +
            (x.Expires * 1000 < Date.now() ? " · " + t("已过期") : ""),
        )
      : "") +
    (x.Notes ? line(t("备注"), esc(x.Notes)) : "") +
    (pending
      ? line(t("请求编号"), "<code>" + esc(x.ID.slice(0, 16)) + "</code>")
      : line(t("更新日期"), date(x.Updated))) +
    "</dl>" +
    (pending
      ? '<p class="notice">' +
        t(
          "本地请求未验证发送者。请核对请求编号和目标，确认后将新增一条凭据。",
        ) +
        "</p>"
      : "") +
    '<div class="detailbottom row spread">' +
    (pending
      ? btn("reject", t("拒绝"), "", "danger") +
        btn("approve", t("确认写入"), "add", "primary")
      : a
        ? btn("delete", t("永久删除"), "", "danger") +
          btn("restore", t("恢复"), "", "outline")
        : "<small>" +
          t("复制后 30 秒清理剪贴板") +
          "</small>" +
          btn("archive", t("归档"), "archive")) +
    "</div>";
  if (!pending)
    bindProviderLink(
      $(".detail .provider-destination"),
      x.Provider,
      x.Kind,
      x.Env,
      x.Label,
    );
}
function confirmAction(title, description, ok, fn, danger = false) {
  modal.innerHTML =
    "<form><h2>" +
    esc(title) +
    "</h2><p>" +
    esc(description) +
    '</p><div class="error"></div><div class="actions">' +
    btn("cancel", t("取消")) +
    '<button type="submit" class="' +
    (danger ? "danger outline" : "primary") +
    '">' +
    esc(ok) +
    "</button></div></form>";
  modal.showModal();
  submit(modal.querySelector("form"), async () => {
    await fn();
    closeModal();
  });
}
// Locks always bypass editor transitions and clear the dialog immediately.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
async function dismissEditor() {
  if (!modal.open || modal.inert) return;
  closeMenu();
  if (!reducedMotion.matches && document.visibilityState === "visible") {
    modal.inert = true;
    const exit = modal.animate(
      [{ opacity: 1 }, { opacity: 0, transform: "translateY(5px) scale(.99)" }],
      { duration: 110, easing: "ease-in" },
    );
    // WebKit can suspend animation completion when the window is obscured.
    // A lock still cancels the animation and tears down the editor immediately.
    let timeout;
    try {
      await Promise.race([
        exit.finished,
        new Promise((resolve) => {
          timeout = setTimeout(resolve, 210);
        }),
      ]);
    } catch {
      return;
    } finally {
      clearTimeout(timeout);
    }
    if (!modal.inert) return;
  }
  closeModal();
}
let cancelEdit = null;
function editor(x) {
  let id = x?.Provider || brandFilter || "custom",
    kind = x?.Kind || (scope === "pem" ? "pem" : "api"),
    environmentId = x?.Env || env || "dev",
    projectName = x?.Project ?? project;
  const draft = new Map();
  const inputLabel = {
    API_KEY: "API Key",
    TOKEN: "Token",
    CERTIFICATE: t("PEM 证书"),
    PRIVATE_KEY: t("PEM 私钥"),
    USERNAME: t("用户名"),
    PASSWORD: t("密码"),
    ACCESS_KEY_ID: "Access Key ID",
    SECRET_ACCESS_KEY: "Secret Access Key",
    CLIENT_ID: "Client ID",
    CLIENT_SECRET: "Client Secret",
  };
  const title = x ? t("编辑凭据") : t("新建凭据");
  const initial = [id, kind, environmentId, projectName];
  const field = (label, control) =>
    '<div class="control"><span>' + label + "</span>" + control + "</div>";
  closeMenu();
  modal.innerHTML =
    '<form id="edit" autocomplete="off"><div class="row spread edithead"><h2>' +
    title +
    '</h2><span class="provider-destination" hidden></span>' +
    btn("cancel", "", "close", "", t("关闭")) +
    '</div><div class="editbody scroll">' +
    '<div class="row">' +
    field(t("供应商"), pickButton("provider", t("供应商"))) +
    field(t("类型"), pickButton("type", t("类型"))) +
    "</div>" +
    "<label>" +
    t("名称") +
    '<input name="label" maxlength="192" value="' +
    esc(x?.Label) +
    '" placeholder="' +
    t("例如，本地开发") +
    '" required></label>' +
    '<div class="row">' +
    field(t("项目"), pickButton("project", t("项目"))) +
    field(t("环境"), pickButton("environment", t("环境"))) +
    "</div>" +
    '<div id="values"></div><label>' +
    t("备注") +
    ' <span class="dim">' +
    t("（选填）") +
    '</span><textarea rows="2" name="notes" placeholder="' +
    t("只填写用途，请勿在备注中放密钥") +
    '">' +
    esc(x?.Notes) +
    "</textarea></label></div>" +
    '<div class="editfoot"><div class="error" role="alert"></div><div class="actions">' +
    btn("cancel", t("取消")) +
    '<button type="submit" class="primary">' +
    (x ? t("保存修改") : t("保存凭据")) +
    "</button></div></div></form>";
  const form = $("#edit");
  const ids = [
    ...new Set([
      "custom",
      ...all.map((a) => a.Provider),
      ...Object.keys(catalog),
    ]),
  ];
  const projects = [
    ...new Set(all.map((a) => a.Project).filter(Boolean)),
  ].sort();
  function updateDestination() {
    bindProviderLink(
      form.querySelector(".provider-destination"),
      id,
      kind,
      environmentId,
      form.elements.label.value,
    );
  }
  form.elements.label.addEventListener("input", () => {
    if (id === "huoshan" || id === "jimeng") updateDestination();
  });
  function controls() {
    updateDestination();
    bindPick(
      "provider",
      t("供应商"),
      ids.map(providerRow),
      id,
      (k) => {
        id = k;
        controls();
        $("#provider .logo")?.classList.add("changed-logo");
      },
      { search: t("搜索供应商或分类"), width: 372, categories: true },
    );
    bindPick(
      "type",
      t("类型"),
      Object.entries(types).map(([key, v]) => [
        key,
        v[0],
        icon(key === "pem" ? "pem" : "key"),
      ]),
      kind,
      (k) => {
        for (const f of types[kind].slice(1))
          draft.set(f, form.elements[f].value);
        kind = k;
        controls();
        fields();
        $("#values .fields").classList.add("changed-fields");
      },
      { disabled: !!x, end: true },
    );
    bindPick(
      "environment",
      t("环境"),
      envRows,
      environmentId,
      (k) => {
        environmentId = k;
        controls();
      },
      { end: true },
    );
    bindPick(
      "project",
      t("项目"),
      [
        ["", t("未分配"), icon("project")],
        ...projects.map((p) => [p, p, icon("project")]),
      ],
      projectName,
      (k) => {
        if (k && !projects.includes(k)) projects.push(k);
        projectName = k;
        controls();
      },
      { search: t("搜索或输入新项目名"), create: true, width: 278 },
    );
  }
  function fields() {
    const pem = kind === "pem";
    $("#values").innerHTML =
      '<div class="fields">' +
      types[kind]
        .slice(1)
        .map(
          (f) =>
            "<label>" +
            inputLabel[f] +
            (pem
              ? '<textarea class="private" rows="3"'
              : '<input type="password"') +
            ' name="' +
            f +
            '" autocomplete="new-password" ' +
            (x ? "" : "required") +
            ' placeholder="' +
            (x
              ? t("留空保留原值")
              : pem
                ? t("粘贴 PEM 文本")
                : t("输入凭据值")) +
            '">' +
            (pem ? "</textarea>" : "") +
            "</label>",
        )
        .join("") +
      "</div>";
    for (const f of types[kind].slice(1))
      form.elements[f].value = draft.get(f) || "";
  }
  controls();
  fields();
  modal.showModal();
  form.elements.label.focus({ preventScroll: true });
  cancelEdit = () => {
    if (modal.inert || form.querySelector("[type=submit]").disabled) return;
    const changed =
      initial.some((v, i) => v !== [id, kind, environmentId, projectName][i]) ||
      [...form.querySelectorAll("input,textarea")].some(
        (el) => el.value !== el.defaultValue,
      ) ||
      [...draft.values()].some(Boolean);
    if (!changed) return dismissEditor();
    if ($("#discard")) {
      $("#discard").remove();
      form.hidden = false;
      form.elements.label.focus();
      return;
    }
    form.hidden = true;
    form.insertAdjacentHTML(
      "afterend",
      '<div id="discard"><h2>' +
        t("放弃未保存的修改？") +
        "</h2><p>" +
        t("已填写的内容会被清除。") +
        '</p><div class="actions">' +
        btn("cancel", t("继续编辑"), "", "outline") +
        btn("discard", t("放弃修改"), "", "danger") +
        "</div></div>",
    );
    $("#discard button").focus();
  };
  submit(form, async (d) => {
    const key = await api.Put({
      ID: x?.ID || "",
      Provider: id,
      Label: d.get("label"),
      Project: projectName,
      Env: environmentId,
      Kind: kind,
      Notes: d.get("notes"),
      Fields: types[kind]
        .slice(1)
        .map((Name) => ({ Name, Value: d.get(Name) })),
    });
    if (!open || !form.isConnected) return;
    await dismissEditor();
    if (!open) return;
    await refresh(key);
    if (!open || active?.ID !== key) return;
    const row = $(".item.active");
    row?.classList.add("just-saved");
    row?.addEventListener(
      "animationend",
      () => row.classList.remove("just-saved"),
      { once: true },
    );
    $(".detail .fields")?.classList.add("just-saved");
    if (!showDetail) row?.focus({ preventScroll: true });
    toast(t("已保存到本机"));
    $("#toast").insertAdjacentHTML("afterbegin", icon("check"));
  });
}
async function copyField(x, name, button) {
  if (!x || x.Archived || scope === "agent") return;
  const token = epoch;
  await api.Copy(x.ID, name);
  if (!open || token !== epoch) return;
  const original = button?.innerHTML;
  if (button && button.isConnected && !button.classList.contains("copied")) {
    button.classList.add("copied");
    button.innerHTML = icon("check") + t("已复制");
    setTimeout(() => {
      button.classList.remove("copied");
      button.innerHTML = original;
    }, 1650);
  }
  toast(formatText("已复制 {n}，30 秒后清理", name));
}

async function action(op, button) {
  const x = active;
  if (op === "cancel") return cancelEdit ? cancelEdit() : closeModal();
  if (op === "discard") return dismissEditor();
  if (op === "compact") return api.Compact(true);
  if (op === "back") return goBack();
  if (op === "all") {
    reset();
    return shell();
  }
  if (op === "clear") {
    env = "";
    brandFilter = "";
    q = "";
    lastIndex = 0;
    showDetail = false;
    shell();
    return $("#query").focus();
  }
  if (op === "expand") return api.Compact(false);
  if (op === "lock") return api.Lock();
  if (op === "new") return editor();
  if (op === "access") return syncAccess(true);
  if (op === "backup") return backup(all.length === 0);
  if (op === "refresh") return refresh();
  if (op === "import")
    return confirmAction(
      t("导入旧版凭据"),
      t(
        "选择旧版 vault.json 后立即导入全部密钥。相同供应商、项目和环境下的相同值会跳过。原文件保持不变。",
      ),
      t("选择文件"),
      async () => {
        const n = await api.ImportLegacy();
        reset();
        await refresh();
        toast(
          n === 1 ? t("已导入 1 条凭据") : formatText("已导入 {n} 条凭据", n),
        );
      },
    );
  if (!x) return;
  if (op === "edit") return editor(x);
  if (op.startsWith("copy-")) {
    return copyField(x, op.slice(5), button);
  }
  if (op.startsWith("export-"))
    return confirmAction(
      t("导出明文 PEM"),
      t(
        "导出的文件不受本凭据库保护。请选择受控的本机目录，避免使用同步文件夹。",
      ),
      t("选择新文件"),
      async () => {
        await api.SavePEM(x.ID, op.slice(7));
        toast(t("已导出"));
      },
      true,
    );
  if (op === "delete")
    return confirmAction(
      formatText("永久删除「{n}」？", x.Label),
      t("删除后无法恢复。"),
      t("永久删除"),
      async () => {
        await api.Action(x.ID, op);
        showDetail = false;
        await refresh();
      },
      true,
    );
  if (op === "approve" || op === "reject") {
    const key = await api.Decide(x.ID, op === "approve");
    showDetail = false;
    if (key) {
      reset();
      selected = key;
    }
    await refresh();
    return toast(key ? t("已确认写入") : t("已拒绝申请"));
  }
  await api.Action(x.ID, op);
  if (op === "archive" || op === "restore") showDetail = false;
  if (op === "restore") {
    reset();
    selected = x.ID;
  }
  await refresh();
  if (op === "archive" && open) {
    toast(t("已归档"));
    const undo = document.createElement("button");
    undo.textContent = t("撤销");
    undo.onclick = async () => {
      undo.disabled = true;
      try {
        await api.Action(x.ID, "restore");
        await refresh(x.ID);
        toast(t("已撤销归档"));
      } catch (e) {
        error(e);
      }
    };
    $("#toast").append(undo);
    clearTimeout(notice);
    notice = setTimeout(() => $("#toast").replaceChildren(), 5500);
  } else if (op === "restore") toast(t("已恢复"));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;

  if (!open) return;
  const d = b.dataset;
  if (d.vendor !== undefined)
    return chooseVendor(d.vendor === brandFilter ? "" : d.vendor, true);
  if (d.act) action(d.act, b).catch(error);
  if (d.scope || d.project) switchScope(d.scope || "all", d.project || "");
  if (d.id || d.open) selectRow(d.id || d.open);
  if (d.quick) {
    selectRow(d.quick, false);
    const x = active;
    if (x && x.Fields.length === 1)
      copyField(x, x.Fields[0].Name, b).catch(error);
  }
});
document.addEventListener("keydown", (e) => {
  if (!open || e.isComposing || e.keyCode === 229) return;
  if (gate.open && !((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "l"))
    return;
  if (!modal.open && !menu && !gate.open) {
    if (e.key === "Escape") {
      if (showDetail && compact()) goBack();
      else if (q) {
        $("#query").value = "";
        q = "";
        list();
        $("#query").focus();
      } else $("#query").blur();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && results.length) {
      const search = e.target === $("#query"),
        row = e.target.closest(".item");
      if ((search || row) && ["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        selectRow(
          results[
            Math.max(
              0,
              Math.min(
                results.length - 1,
                lastIndex + (e.key === "ArrowDown" ? 1 : -1),
              ),
            )
          ].ID,
          false,
        );
        if (row) $(".item.active").focus({ preventScroll: true });
        return;
      }
      if (search && e.key === "Enter") {
        e.preventDefault();
        selectRow(selected);
        if (!compact()) $(".item.active")?.focus();
        return;
      }
    }
  }
  if (!(e.metaKey || e.ctrlKey)) return;
  const k = e.key.toLowerCase();
  if (k === "l") {
    e.preventDefault();
    api.Lock();
    return;
  }
  if (modal.open || menu) return;
  if (
    k === "c" &&
    e.shiftKey &&
    active &&
    !active.Archived &&
    scope !== "agent" &&
    active.Fields.length === 1
  ) {
    e.preventDefault();
    copyField(
      active,
      active.Fields[0].Name,
      $(".detail [data-act^=copy-]"),
    ).catch(error);
    return;
  }
  if (k === "k") {
    e.preventDefault();
    if (compact() && showDetail) goBack();
    $("#query").select();
  }
  if (k === "n") {
    e.preventDefault();
    editor();
  }
});
let last = 0;
for (const name of ["keydown", "pointerdown", "wheel"])
  document.addEventListener(
    name,
    () => {
      if (open && Date.now() - last > 10000) {
        last = Date.now();
        api.Touch().then((ok) => {
          if (!ok && open) welcome(false);
        });
      }
    },
    { passive: true },
  );
if (api) {
  window.runtime.EventsOn("layout", (compact) => {
    if (compact && open && !modal.open) {
      showDetail = false;
      $(".shell").classList.remove("showdetail");
      $("#query").focus();
      $("#query").select();
      revealSelection();
    }
  });
  window.runtime.EventsOn("locked", () => {
    if (open) welcome(false);
    else document.querySelector(".welcome form")?.reset();
  });

  window.addEventListener("DOMContentLoaded", () => refresh().catch(error), {
    once: true,
  });
  setInterval(async () => {
    if (
      !open ||
      modal.open ||
      menu ||
      gate.open ||
      document.hidden ||
      $("#query") === document.activeElement
    )
      return;
    const token = epoch,
      s = await api.Status();
    if (token !== epoch || modal.open || menu) return;
    if (!s.Open) return welcome(false);
    if (
      (s.Inbox || []).map((v) => v.ID).join() !== inbox.map((v) => v.ID).join()
    ) {
      inbox = s.Inbox || [];
      shell();
    }
  }, 6000);
} else root.textContent = t("请使用 Vault Desktop 打开本机凭据库。");

function backup(restore) {
  const secret = (name, text) =>
    "<label>" +
    text +
    '<input type="password" name="' +
    name +
    '" autocomplete="new-password" required></label>';
  modal.innerHTML =
    '<form autocomplete="off"><h2>' +
    (restore ? t("从备份恢复") : t("导出加密备份")) +
    "</h2><p>" +
    (restore
      ? t("选择一个加密备份，将凭据恢复到当前空库。")
      : t("包含已归档条目。请在可信位置保管备份，忘记备份口令将无法恢复。")) +
    "</p>" +
    (restore ? "" : secret("local", t("验证本地口令"))) +
    secret(
      "pass",
      restore ? t("备份口令") : t("独立备份口令 · 至少 16 个字符"),
    ) +
    (restore ? "" : secret("repeat", t("确认备份口令"))) +
    '<div class="error"></div><div class="actions">' +
    btn("cancel", t("取消")) +
    '<button class="primary" type="submit">' +
    (restore ? t("选择文件并恢复") : t("选择位置并保存")) +
    "</button></div></form>";
  modal.showModal();
  submit(modal.querySelector("form"), async (d) => {
    if (!restore && d.get("repeat") !== d.get("pass"))
      throw t("两次输入的口令不一致");
    if (restore) {
      const n = await api.Restore(d.get("pass"));
      reset();
      await refresh();
      toast(
        n === 1 ? t("已恢复 1 条凭据") : formatText("已恢复 {n} 条凭据", n),
      );
    } else {
      await api.Backup(d.get("local"), d.get("pass"));
      toast(t("加密备份已保存"));
    }
    closeModal();
  });
}
