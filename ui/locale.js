"use strict";
const locales = { "zh-CN": {}, en: English };
const languages = [
  ["zh-CN", "简体中文", "简"],
  ["zh-TW", "繁體中文", "繁"],
  ["en", "English", "EN"],
  ["ja", "日本語", "JA"],
  ["ko", "한국어", "KO"],
  ["es", "Español", "ES"],
];
let locale = "zh-CN";
function t(source) {
  const pack = locales[locale];
  return Object.hasOwn(pack, source) ? pack[source] : source;
}
function formatText(key, n) {
  return t(key).replace("{n}", () => String(n));
}
function uiError(err) {
  const message = String(err).replace(/^Error: /, "");
  const row = message.match(/^第 (\d+) 条格式不兼容/);
  return row ? formatText("第 {n} 条格式不兼容，未导入", row[1]) : t(message);
}
function languageButton() {
  return '<button type="button" id="language" class="lang" aria-haspopup="listbox" aria-expanded="false"></button>';
}
function bindLanguage() {
  const code = languages.find(([id]) => id === locale)[2];
  bindPick(
    "language",
    t("语言"),
    languages.map(([id, name]) => [id, name]),
    locale,
    (v) => switchLanguage(v).catch(error),
    { width: 195, end: true },
  );
  $("#language").innerHTML = icon("globe") + code;
}
function setLanguage(code) {
  locale = Object.hasOwn(locales, code) ? code : "zh-CN";
  document.documentElement.lang = locale;
  document.documentElement.classList.toggle(
    "latin",
    ["en", "es"].includes(locale),
  );
  localizeLabels();
}
async function switchLanguage(next) {
  if (modal.open || gate.open || next === locale) return;
  closeMenu();
  await api.SetLocale(next);
  setLanguage(next);
  const undo = $("#toast button");
  if (undo) {
    undo.textContent = t("撤销");
    $("#toast").replaceChildren(t("已归档"), undo);
  } else $("#toast").replaceChildren();
  if (open) shell();
  else welcome(!hasVault);
}
