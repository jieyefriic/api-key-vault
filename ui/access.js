"use strict";
// This dialog is separate so an incoming request never replaces an editor.
const gate = $("#access");
let gateToken = "",
  gateSeq = 0,
  gateTimer;
function closeGate() {
  clearTimeout(gateTimer);
  gateToken = "";
  gate.close();
  gate.replaceChildren();
}
function accessLine(label, value) {
  return (
    "<div><dt>" +
    esc(label) +
    '</dt><dd dir="ltr">' +
    esc(value) +
    "</dd></div>"
  );
}
function showPrompt(p) {
  closeMenu();
  gateToken = p.Token;
  const run = p.Op === "run",
    listMode = p.Op === "list";
  const title = run
    ? t("允许程序使用凭据？")
    : listMode
      ? t("允许查看凭据列表？")
      : t("允许输出明文？");
  let info = accessLine(t("工作目录"), p.Dir);
  if (listMode) {
    if (p.Provider) info += accessLine(t("供应商"), provider(p.Provider));
    if (p.Project) info += accessLine(t("项目"), p.Project);
    if (p.Env) info += accessLine(t("环境"), p.Env);
    info += accessLine(t("匹配数量"), String(p.Count));
  } else {
    info +=
      accessLine(t("项目"), p.Project || t("未分配")) +
      accessLine(t("字段"), p.Field + (run ? " → " + p.As : ""));
  }
  if (run)
    info +=
      accessLine(t("程序"), p.Program) +
      accessLine(t("参数"), JSON.stringify(p.Args || []));
  gate.innerHTML =
    '<div class="gatehead"><span class="micro">' +
    icon("agent") +
    " vault " +
    esc(p.Op) +
    '</span><h2 id="gate-title">' +
    title +
    "</h2></div>" +
    '<section class="gatebody scroll">' +
    (listMode
      ? ""
      : '<div class="row credential">' +
        logo(p.Provider) +
        '<div class="fill"><b>' +
        esc(p.Label) +
        "</b><p>" +
        esc(provider(p.Provider)) +
        "</p></div>" +
        badge(p) +
        "</div>") +
    "<dl>" +
    info +
    '</dl><p class="' +
    (run || listMode ? "" : "dangerText") +
    '">' +
    (run
      ? t(
          "程序及其子进程可以读取此字段。请检查命令、项目代码和依赖，只运行可信程序。",
        )
      : listMode
        ? t(
            "仅共享匹配的凭据元数据，不含值和备注。会话授权将允许此目录查看全部凭据的元数据，锁定后失效。",
          )
        : t(
            "调用方将直接收到明文，可能保存到终端或日志。此操作只能单次授权。",
          )) +
    '</p></section><div class="gatefoot">' +
    (run || listMode
      ? pickButton("duration", t("授权范围"))
      : '<span class="fill"></span>') +
    '<button type="button" class="outline" id="deny">' +
    t("拒绝") +
    '</button><button disabled type="button" class="' +
    (listMode || run ? "primary" : "danger outline") +
    '" id="allow">' +
    (listMode || run ? t("允许") : t("允许本次读取")) +
    "</button></div>";
  if (!gate.open) gate.showModal();
  let choice = "once";
  if (run || listMode) {
    const rows = [
      ["once", t("仅本次")],
      ["session", t("本次解锁期间")],
    ];
    if (run) rows.push(["always", t("始终允许此命令")]);
    const bind = () =>
      bindPick(
        "duration",
        t("授权范围"),
        rows,
        choice,
        (v) => {
          choice = v;
          bind();
        },
        { width: 226 },
      );
    bind();
  }
  $("#deny").onclick = () => respond("deny");
  $("#allow").onclick = () => respond(choice);
  $("#deny").focus({ preventScroll: true });
  clearTimeout(gateTimer);
  gateTimer = setTimeout(() => {
    if (gateToken === p.Token) $("#allow").disabled = false;
  }, 650);
}
async function respond(choice) {
  const token = gateToken;
  if (!token) return;
  clearTimeout(gateTimer);
  gate.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    await api.AnswerAccess(token, choice);
  } catch (e) {
    toast(uiError(e));
  }
  if (gateToken === token) {
    closeMenu();
    closeGate();
  }
}
function showGrants(v) {
  const grants = [
    ...(v.Session || []).map((g) => [g, t("本次解锁期间")]),
    ...(v.Persistent || []).map((g) => [g, t("长期授权")]),
  ];
  const any = grants.length || v.Listing;
  gate.innerHTML =
    '<div class="gatehead"><h2 id="gate-title">' +
    t("Agent 授权") +
    '</h2></div><section class="gatebody scroll">' +
    (!v.Available
      ? '<p class="dangerText">' +
        t("接口不可用，请检查桌面程序与命令行版本。") +
        "</p>"
      : "") +
    "<p>" +
    t(
      "在终端用 vault list 查找凭据，用 vault run 启动程序。仅本次的授权不会保留。",
    ) +
    "</p>" +
    (v.Listing
      ? '<p class="notice">' +
        t("凭据元数据已开放至下次锁定。") +
        " " +
        esc(v.Listing) +
        "</p>"
      : "") +
    grants
      .map(([g, mode]) => {
        const item = all.find((x) => x.ID === g.ID);
        return (
          '<div class="grant"><div class="row spread"><b>' +
          esc(item?.Label || g.ID) +
          "</b><small>" +
          mode +
          "</small></div><dl>" +
          accessLine(t("字段"), g.Field + " → " + g.As) +
          accessLine(t("工作目录"), g.Dir) +
          accessLine(t("程序"), g.Program) +
          '</dl><button class="outline" data-revoke="' +
          esc(g.ID) +
          '">' +
          t("撤销此凭据的授权") +
          "</button></div>"
        );
      })
      .join("") +
    (!any
      ? '<div class="no-options">' + t("当前没有保留的授权") + "</div>"
      : "") +
    '</section><div class="gatefoot">' +
    (any
      ? '<button class="danger" data-revoke="">' + t("撤销全部") + "</button>"
      : "") +
    '<span class="fill"></span><button id="gate-close" class="outline">' +
    t("关闭") +
    "</button></div>";
  $("#gate-close").onclick = closeGate;
  for (const b of gate.querySelectorAll("[data-revoke]")) {
    b.onclick = async () => {
      try {
        await api.RevokeAccess(b.dataset.revoke);
        await syncAccess(true);
      } catch (e) {
        closeGate();
        error(e);
      }
    };
  }
  if (!gate.open) gate.showModal();
  $("#gate-close").focus();
}
async function syncAccess(manage = false) {
  if (!open || !api?.AccessStatus) return;
  const seq = ++gateSeq;
  const v = await api.AccessStatus();
  if (seq !== gateSeq || !open) return;
  if (v.Prompt) {
    if (gateToken !== v.Prompt.Token) showPrompt(v.Prompt);
  } else if (manage) showGrants(v);
  else if (gateToken) {
    closeMenu();
    closeGate();
  }
}
gate.oncancel = (e) => {
  e.preventDefault();
  if (menu) closeMenu(true);
  else if (gateToken) respond("deny");
  else closeGate();
};
if (api)
  window.runtime.EventsOn("access-changed", () => syncAccess().catch(error));
