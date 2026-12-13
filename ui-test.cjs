const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const screenshots = process.argv.includes("--screenshots");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      deviceScaleFactor: screenshots ? 2 : 1,
      viewport: { width: 1140, height: 720 },
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.stack);
    });
    await page.addInitScript(() => {
      let open = true,
        code = "zh-CN";
      window.copies = [];
      const listeners = {};
      window.destinations = [];
      window.runtime = {
        BrowserOpenURL: (url) => window.destinations.push(url),
        EventsOn: (k, f) => (listeners[k] = f),
      };
      const Items = [
        ["deepseek", "Chat completions", "Atlas", "dev"],
        ["github", "Release automation", "Atlas", "prod"],
        ["huoshan", "Object storage", "Studio", "prod"],
        ["figma", "Design library", "Studio", "dev"],
        ["stripe", "Checkout sandbox", "Store", "test"],
        ["cloudflare", "Origin certificate", "Store", "prod"],
        ["anthropic", "Code assistant", "", "dev"],
        ["supabase", "Analytics API", "Atlas", "staging"],
      ].map(([Provider, Label, Project, Env], i) => ({
        ID: String(i + 1),
        Provider,
        Label,
        Project,
        Env,
        Kind: i === 5 ? "pem" : i === 2 ? "pair" : "api",
        Fields: (i === 2
          ? ["ACCESS_KEY_ID", "SECRET_ACCESS_KEY"]
          : i === 5
            ? ["CERTIFICATE", "PRIVATE_KEY"]
            : ["API_KEY"]
        ).map((Name) => ({ Name })),
        Notes: i ? "" : "Local chat integration for the Atlas development team.",
        Pinned: [0, 1, 2, 4, 7].includes(i),
        Updated: 1797100000 - i * 86400,
      }));
      const providers = [
        "openai",
        "deepseek",
        "gemini",
        "wiro",
        "github",
        "vercel",
        "stripe",
        "googlecloud",
        "huggingface",
        "xai",
        "groq",
        "elevenlabs",
        "resend",
        "replicate",
        "supabase",
        "custom",
      ];
      for (let i = 0; i < 39; i++)
        Items.push({
          ...Items[0],
          Pinned: false,
          ID: String(i + 9),
          Provider: providers[i % providers.length],
          Label:
            i === 1
              ? "Studio · Assistant"
              : i === 17
                ? "Production · Chat API"
                : i === 33
                  ? "Embeddings"
                  : i === 15
                    ? "Long".repeat(32)
                    : "Workspace " + (i + 1),
          Env: ["dev", "test", "prod"][i % 3],
          Updated: 1745000000 - i,
        });
      const Inbox = [
        {
          ...Items[0],
          ID: "1234567890abcdef",
          Pinned: false,
          Label: "Local debugger",
        },
      ];
      window.view = { Available: true };
      window.promptVault = (Op) => {
        window.view.Prompt = {
          Token: "test-request",
          Provider: "deepseek",
          Label: "Chat completions",
          Project: "Atlas",
          Env: "dev",
          Field: "API_KEY",
          As: "DEEPSEEK_API_KEY",
          Program: "/usr/local/bin/python3",
          Args: ["app.py", "--mode", "dev"],
          Dir: "/Projects/Atlas",
          Op,
          Count: 4,
        };
        listeners["access-changed"]();
      };
      window.go = {
        main: {
          App: {
            AnswerAccess: async (token, choice) => {
              window.answer = choice;
              window.view.Prompt = null;
            },
            AccessStatus: async () => window.view,
            RevokeAccess: async () => (window.view = { Available: true }),
            SetLocale: async (v) => (code = v),
            Copy: async (id, name) => window.copies.push([id, name]),
            Status: async () => ({
              Locale: code,
              Open: open,
              Exists: true,
              Previews: Object.fromEntries(
                Items.filter((x) => x.Kind === "api" && x.ID !== "99").map(
                  (x) => [x.ID, "sk-D••••" + (7400 + Number(x.ID))],
                ),
              ),
              Items,
              Inbox,
            }),
            Unlock: async () => {
              open = true;
            },
            Lock: async () => {
              open = false;
              listeners.locked();
            },
            Touch: async () => open,
            Put: async (x) => {
              x.ID = String(99 + Items.length - 47);
              Items.unshift({
                ...x,
                Updated: 1890000000,
                Fields: x.Fields.map(({ Name }) => ({ Name })),
              });
              return x.ID;
            },
            Action: async (id, op) => {
              Items.find((x) => x.ID === id).Archived = op === "archive";
            },
            Decide: async () => {
              Inbox.pop();
              return "";
            },
          },
        },
      };
    });
    await page.goto(pathToFileURL(__dirname + "/ui/index.html").href);
    await page.waitForSelector(".detail h1");
    const click = (s) => page.click(s),
      press = (k) => page.keyboard.press(k);
    const shot = async (name) => {
      await page.mouse.move(5, 5);
      await page.screenshot({ path: "build/0.1.9/previews/" + name + ".png" });
    };
    async function checkPinColumn() {
      const rows = await page.locator(".item .side").evaluateAll((sides) =>
        sides.map((side) => {
          const badge = side.querySelector(".env");
          const tag = badge.getBoundingClientRect();
          const pin = side.querySelector("svg")?.getBoundingClientRect();
          return {
            env: badge.textContent,
            left: pin?.left,
            right: tag.right,
            gap: pin && tag.left - pin.right,
          };
        }),
      );
      const pins = rows.filter((row) => row.left !== undefined);
      assert.deepEqual(
        new Set(pins.map((p) => p.env)),
        new Set(["dev", "test", "prod", "staging"]),
      );
      assert.ok(pins.every((p) => p.left === pins[0].left && p.gap >= 6));
      assert.ok(rows.every((r) => r.right === pins[0].right));
    }
    async function size(width, height) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(
        () =>
          document.querySelector(".primary").innerText ===
          (innerWidth < 900 ? t("新建") : t("新建凭据")),
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    async function popup(s) {
      await click(s);
      const box = await page.locator(".popup").boundingBox();
      const v = page.viewportSize();
      assert(
        box &&
          box.y >= 0 &&
          box.x >= 0 &&
          box.x + box.width <= v.width + 1 &&
          box.y + box.height <= v.height + 1,
        s,
      );
    }
    async function language(code) {
      await popup(".lang");
      const name = await page.evaluate(
        (code) => languages.find(([k]) => k === code)[1],
        code,
      );
      await click('.popup [role=option][title="' + name + '"]');
      await page.waitForSelector('html[lang="' + code + '"]');
    }
    const vendor = "[data-vendor=deepseek]";
    if (screenshots) {
      async function capture(name) {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(650);
        assert.doesNotMatch(await page.innerText("body"), /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}]/u);
        await page.screenshot({ path: "docs/images/" + name + ".png" });
      }
      await language("en");
      await page.mouse.move(3, 3);
      await capture("vault");
      await click(vendor);
      await click("[data-act=new]");
      await page.fill("[name=label]", "Evaluation pipeline");
      await popup("#project");
      await page.fill(".menusearch input", "Atlas");
      await press("Enter");
      await page.fill("[name=API_KEY]", "demo-data-for-preview");
      await popup("#environment");
      await capture("add");
      await press("Escape");
      await press("Escape");
      await click("[data-act=discard]");
      await size(560, 510);
      await page.mouse.move(3, 3);
      await capture("quick");
      await size(990, 640);
      await page.evaluate(() => window.promptVault("run"));
      await page.waitForSelector("#allow:enabled");
      await capture("approval");
      await press("Control+l");
      await page.waitForSelector(".welcome");
      await page.mouse.move(185, 225);
      await capture("lock");
      assert.deepEqual(errors, []);
      return;
    }
    const mismatches = await page.evaluate(async () => {
      const fail = [];
      for (const [code, dict] of Object.entries(locales)) {
        if (code === "zh-CN") continue;
        for (const key of Object.keys(English)) {
          if (!dict[key] || dict[key].includes("{n}") !== key.includes("{n}"))
            fail.push([code, key]);
        }
      }
      await Promise.all(
        Object.entries(catalog).map(async ([id, [label, category, file]]) => {
          if (!file) return;
          const img = new Image();
          img.src = "logos/" + file;
          try {
            await img.decode();
          } catch {
            fail.push(id);
          }
        }),
      );
      return fail;
    });
    assert.deepEqual(mismatches, []);
    assert.deepEqual(
      await page.evaluate(() =>
        Object.keys(catalog).filter((id) => !catalog[id][2]),
      ),
      [],
    );
    assert.equal(
      await page.evaluate(
        () => new Set(Object.values(catalog).map((row) => row[2])).size,
      ),
      352,
    );
    const linkErrors = await page.evaluate(() => {
      const failures = [];
      for (const id of Object.keys(catalog)) {
        if (id === "custom") continue;
        for (const kind of Object.keys(types)) {
          for (const env of envs) {
            const [type, url] = providerDestination(id, kind, env);
            const dest = new URL(url);
            if (
              !["keys", "console", "docs"].includes(type) ||
              dest.protocol !== "https:" ||
              dest.username ||
              dest.password ||
              dest.port ||
              !dest.hostname.includes(".") ||
              /[\s~<>]/.test(url)
            )
              failures.push([id, kind, env]);
          }
        }
      }
      for (const id of [
        "custom",
        "https://bad.invalid",
        "__proto__",
        "constructor",
        "toString",
        "unknown",
      ]) {
        if (providerDestination(id, "api", "dev") !== null) failures.push(id);
      }
      if (Object.keys(providerLinks).length !== 351) failures.push("count");
      if (
        providerDestination("stripe", "api", "test")[1] !==
          "https://dashboard.stripe.com/test/apikeys" ||
        providerDestination("stripe", "api", "prod")[1] !==
          "https://dashboard.stripe.com/apikeys"
      )
        failures.push("stripe");
      return failures;
    });
    assert.deepEqual(linkErrors, []);
    assert.deepEqual(await page.evaluate(() => window.destinations), []);
    await click(".detail .provider-link");
    assert.deepEqual(await page.evaluate(() => window.destinations), [
      "https://platform.deepseek.com/api_keys",
    ]);
    await click("[data-act=new]");
    await popup("#provider");
    await page.fill(".menusearch input", "火山引擎");
    await press("Enter");
    await page.fill("[name=label]", "AK");
    await page.fill("[name=API_KEY]", "test-only-value");
    await click("#edit .provider-link");
    assert.equal(
      await page.evaluate(() => window.destinations.at(-1)),
      "https://console.volcengine.com/iam/keymanage/",
    );
    assert.equal(await page.inputValue("[name=API_KEY]"), "test-only-value");
    await page.fill("[name=label]", "Demo");
    await click("#edit .provider-link");
    assert.equal(
      await page.evaluate(() => window.destinations.at(-1)),
      "https://console.volcengine.com/ark/region:cn-beijing/apiKey",
    );
    await shot("新建入口");
    await press("Escape");
    await click("[data-act=discard]");
    await page.waitForSelector("#dialog", { state: "hidden" });
    await checkPinColumn();
    await shot("收藏列");
    await click(vendor);
    assert.equal(await page.locator(".entry").count(), 4);
    assert.equal(
      await page.innerText(".item.active .key-hint"),
      "sk-D••••7401",
    );
    assert.equal(await page.innerText(".secret .key-hint"), "sk-D••••7401");
    await shot("管理窗口");
    await click(vendor);
    assert.equal(await page.locator(".entry").count(), 47);
    await click("[data-act=backup]");
    await page.waitForSelector("[name=local]");
    await click("[data-act=cancel]");
    await page.fill("#query", "nonexistent");
    await page.waitForSelector(".detail .empty");
    await click(vendor);
    assert.equal(await page.inputValue("#query"), "");
    await size(560, 472);
    assert.equal(
      await page.innerText(".item.active .key-hint"),
      "sk-D••••7401",
    );
    await shot("快速查找");
    await page.evaluate(() => window.promptVault("run"));
    await page.waitForSelector("#allow:enabled");
    await shot("运行授权");
    await popup("#duration");
    await press("End");
    await press("Enter");
    await click("#allow");
    assert.equal(await page.evaluate(() => window.answer), "always");
    await page.evaluate(() => window.promptVault("get"));
    await page.waitForSelector("#deny");
    assert.equal(await page.locator("#duration").count(), 0);
    await press("Escape");
    await page.waitForSelector("#access", { state: "hidden" });
    assert.equal(await page.evaluate(() => window.answer), "deny");
    assert(
      await page
        .locator("#brandFilter .fill")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await click("[data-act=new]");
    assert.match(await page.innerText("#provider"), /DeepSeek/);
    await press("Escape");
    await click("[data-vendor=custom]");
    assert(
      await page.locator(".railscroll").evaluate((el) => el.scrollTop > 0),
    );
    await click(vendor);
    await click('[data-quick="1"]');
    assert.deepEqual(await page.evaluate(() => window.copies), [
      ["1", "API_KEY"],
    ]);
    await click("[data-vendor=huoshan]");
    assert.equal(await page.locator('[data-quick="3"]').count(), 0);
    await click('[data-id="3"]');
    await click(".detail .provider-link");
    assert.equal(
      await page.evaluate(() => window.destinations.at(-1)),
      "https://console.volcengine.com/iam/keymanage/",
    );
    await shot("快速管理入口");
    assert.equal(await page.locator(".secret .key-hint").count(), 0);
    assert.equal(await page.locator(".secret .mask").count(), 2);
    await click("[data-act=back]");
    await click('[data-vendor=""]');
    await size(560, 622);
    await checkPinColumn();
    await shot("quick");
    await language("en");
    await shot("quickEN");
    await size(560, 472);
    for (const s of ["#scope", "#env", "#brandFilter", "#order"]) {
      await popup(s);
      await press("Escape");
    }
    await click("[data-act=new]");
    assert.match(await page.innerText("#provider"), /Custom/);
    assert.equal(await page.locator("#edit .provider-link").count(), 0);
    await popup("#provider");
    await page.fill(".menusearch input", "WIRO");
    assert.match(await page.innerText("#opt-0"), /WIRO/i);
    await press("Escape");
    assert(await page.locator("#dialog").isVisible());
    await popup("#project");
    await page.fill(".menusearch input", "Demo project");
    await press("Enter");
    assert.match(await page.innerText("#project"), /Demo project/);
    await popup("#environment");
    await press("ArrowDown");
    await press("Enter");
    assert.match(await page.innerText("#environment"), /Test/);
    await page.fill("[name=API_KEY]", "sample");
    await popup("#type");
    await shot("下拉菜单");
    await press("End");
    await press("Enter");
    await page.waitForSelector("[name=PRIVATE_KEY]");
    await shot("pemEN");
    const save = "dialog [type=submit]";
    let b = await page.locator(save).boundingBox();
    assert(b.y + b.height <= 472);
    await popup("#type");
    await press("Home");
    await press("Enter");
    assert.equal(await page.inputValue("[name=API_KEY]"), "sample");
    await page.fill("[name=label]", "<custom>");
    await click(save);
    await page.waitForSelector('[data-id="99"]');
    await size(930, 580);
    assert.equal(await page.locator('[data-id="99"] .key-hint').count(), 0);
    await shot("narrowEN");
    await click("[data-act=access]");
    await page.waitForSelector("#gate-close");
    await click("#gate-close");
    await click("[data-act=new]");
    await page.fill('[name="label"]', "draft");
    await page.evaluate(() => window.promptVault("list"));
    await click("#deny");
    assert.equal(await page.inputValue('[name="label"]'), "draft");
    await press("Escape");
    await click("[data-act=discard]");
    assert(
      await page
        .locator("nav button")
        .evaluateAll((buttons) =>
          buttons.every((el) => el.scrollWidth <= el.clientWidth),
        ),
    );
    await click("[data-vendor=deepseek]");
    await click('[data-id="10"]');
    await shot("English");
    await click(vendor);
    await click('[data-id="99"]');
    await click("[data-act=edit]");
    await popup("#provider");
    await page.fill(".menusearch input", "wiro");
    await press("Enter");
    await click("[data-act=cancel]");
    await click("[data-act=discard]");
    await click("[data-act=archive]");
    await click("#toast button");
    await page.waitForSelector('[data-id="99"]');
    await click("[data-scope=agent]");
    assert.equal(await page.locator(".key-hint").count(), 0);
    assert.equal(await page.locator(".detail .provider-link").count(), 0);
    await click("[data-act=reject]");
    await page.waitForSelector(".detail .empty");
    await click("[data-scope=all]");
    await size(1140, 720);
    await click("[data-act=new]");
    await popup("#provider");
    await shot("providersEN");
    assert.equal(await page.locator("select,datalist").count(), 0);
    await press("Escape");
    await press("Escape");
    await language("zh-CN");
    await size(930, 580);
    await shot("narrow");
    for (const code of ["zh-TW", "ja", "ko", "es"]) {
      await size(930, 580);
      await language(code);
      const overflow = await page.evaluate(() =>
        Array.from(document.querySelectorAll("nav button,header button"))
          .filter((b) => b.scrollWidth > b.clientWidth + 1)
          .map((b) => b.innerText),
      );
      assert.deepEqual(overflow, [], code + " navigation clipped");
      await shot("main-" + code);
      await size(560, 472);
      await shot("quick-" + code);
      await page.evaluate(() => window.promptVault("run"));
      await page.waitForSelector("#allow:enabled");
      await popup("#duration");
      await press("End");
      await press("Enter");
      await shot("allow-" + code);
      await click("#deny");
      await click("[data-act=new]");
      await popup("#provider");
      await click(".categories");
      assert.equal(await page.locator("#options [role=option]").count(), 21);
      await press("Escape");
      await page.fill(".menusearch input", "可灵");
      await press("Enter");
      assert.match(await page.innerText("#provider"), /Kling/);
      await shot("new-" + code);
      await press("Escape");
      await click("[data-act=discard]");
    }
    await size(930, 580);
    await language("zh-CN");
    await popup(".lang");
    await shot("语言菜单");
    await press("Escape");
    await click("[data-act=new]");
    await popup("#provider");
    await click(".categories");
    await shot("行业分类");
    await press("ArrowDown");
    assert.equal(
      await page.getAttribute(".menusearch input", "aria-activedescendant"),
      "opt-2",
    );
    await press("ArrowRight");
    assert.equal(
      await page.getAttribute(".menusearch input", "aria-activedescendant"),
      "opt-3",
    );
    await click('#options [title="证券与行情"]');
    assert.equal(await page.locator("#options [role=option]").count(), 23);
    await shot("证券与行情");
    await press("Tab");
    await press("Enter");
    await click('#options [title="学术与文献"]');
    assert.equal(await page.locator("#options [role=option]").count(), 14);
    await shot("学术与文献");
    for (const [query, result] of [
      ["金融 IBKR", "盈透证券"],
      ["Quandl", "纳斯达克"],
      ["文献 doi", "Crossref"],
      ["wos", "科睿唯安"],
      ["东方财富", "Choice"],
      ["彭博", "Bloomberg"],
    ]) {
      await page.fill(".menusearch input", query);
      assert.ok((await page.innerText("#opt-0")).includes(result), query);
    }
    await page.fill(".menusearch input", "feishu");
    assert.match(await page.innerText("#opt-0"), /飞书/);
    await shot("飞书");
    await page.fill(".menusearch input", "设计与多媒体");
    await page.evaluate(() => {
      document.querySelector("#options").scrollTop = document
        .querySelector("#options")
        .querySelector('[title="fal.ai"]').offsetTop;
    });
    await shot("新增供应商");
    await page.fill(".menusearch input", "即梦");
    assert.match(await page.innerText("#opt-0"), /Dreamina/);
    await press("Enter");
    await page.fill("[name=label]", "Media Studio");
    await page.evaluate(() => {
      window.motionLog = [];
      document.addEventListener("animationstart", (e) =>
        window.motionLog.push(e.animationName),
      );
    });
    await page.fill("[name=API_KEY]", "sample");
    await click("dialog [type=submit]");
    await page.waitForSelector('h1:text("Media Studio")');
    assert.match(await page.innerText(".heading"), /Dreamina/);
    await page.waitForFunction(() => window.motionLog.includes("saved-row"));
    assert.equal(
      await page.innerText(".item.just-saved .key-hint"),
      "sk-D••••7500",
    );
    await shot("保存反馈");
    await page.evaluate(() => (window.motionLog = []));
    await click("[data-act=new]");
    await page.waitForFunction(() => window.motionLog.includes("editor-in"));
    await press("Escape");
    await page.waitForSelector("#dialog", { state: "hidden" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click("[data-act=new]");
    assert.equal(
      await page.evaluate(
        () =>
          document.querySelector("#dialog").getAnimations({ subtree: true })
            .length,
      ),
      0,
    );
    await press("Escape");
    assert.equal(await page.locator("#dialog[open]").count(), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await click("[data-act=new]");
    await popup("#environment");
    await shot("environment");
    await press("Escape");
    await page.evaluate(() => window.promptVault("run"));
    await page.waitForSelector("#deny");
    await press("Control+l");
    await page.waitForSelector(".welcome");
    await language("en");
    await shot("lockEN");
    assert.equal(await page.locator(".provider-link").count(), 0);
    assert.equal(
      await page.locator(".key-field[aria-hidden=true] .phantom").count(),
      12,
    );
    assert.ok(!(await page.innerText(".welcome")).includes("7401"));
    await page.mouse.move(120, 190);
    await page.waitForSelector(".phantom.bright");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.mouse.move(150, 150);
    await page.waitForSelector(".phantom.bright", { state: "detached" });
    await page.setViewportSize({ width: 560, height: 472 });
    for (const code of ["zh-TW", "ja", "ko", "es", "zh-CN", "en"]) {
      await language(code);
      assert.equal(
        await page.evaluate(() => document.activeElement.name),
        "pass",
      );
      assert.ok(
        await page.evaluate(() => {
          const w = document.querySelector(".welcome");
          return (
            w.scrollWidth === w.clientWidth && w.scrollHeight === w.clientHeight
          );
        }),
      );
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await page.locator("dialog input,.rail").count(), 0);
    assert.equal(await page.locator(".key-hint").count(), 0);
    assert.equal(await page.evaluate(() => all.length), 0);
    await page.fill('[name="pass"]', "test-only");
    await press("Enter");
    await page.waitForSelector(".shell");
    assert.equal(await page.locator(".key-field").count(), 0);
    await press("Control+l");
    await page.waitForSelector(".welcome");
    assert.equal(await page.inputValue('[name="pass"]'), "");
    assert.deepEqual(errors, []);
    console.log(
      "Six locales, catalog, rail, quick copy, menus, draft, archive, agent and lock passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
