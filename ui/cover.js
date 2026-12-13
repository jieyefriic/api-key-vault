"use strict";

// Public, decorative examples. The cover never takes a vault snapshot or input.
function mountCover(screen) {
  const field = screen.querySelector(".key-field");
  const canvas = field.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const samples = [
    ["github", "ghp_", "A8CF"],
    ["openai", "sk-", "7K9X"],
    ["stripe", "pk_", "42VQ"],
    ["figma", "figd_", "N5Q8"],
    ["supabase", "sb_", "P2MJ"],
    ["vercel", "vc_", "9XTB"],
    ["discord", "bot_", "Y3LA"],
    ["deepseek", "sk-", "R7M4"],
    ["cloudflare", "cf_", "Z4Q2"],
    ["anthropic", "sk-ant-", "8M3P"],
    ["slack", "xoxb-", "J5VF"],
    ["gitlab", "glpat-", "B7NY"],
  ];
  const nodes = samples.map(([provider, prefix, end]) => {
    const el = document.createElement("span");
    el.className = "phantom";
    el.innerHTML =
      logo(provider) + "<code>" + prefix + "••••<b>" + end + "</b></code>";
    field.append(el);
    return { el, end, suffix: el.querySelector("b") };
  });
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width,
    height,
    frame = 0,
    x,
    y,
    target;

  // Two bundles of filaments sweep around the clear area for the form.
  // Rasterise only on resize. Mouse movement composites the light and text.
  function draw() {
    width = field.clientWidth;
    height = field.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio, 2, 3000 / Math.max(width, height));
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const compact = width < 800;
    const side = compact ? width * 0.37 : Math.max(240, width / 2 - 125);
    let seed = 157;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (width * height) / 560; i++) {
      ctx.fillStyle = "rgba(202,240,160," + random() * 0.36 + ")";
      const d = 0.35 + random() * 0.95;
      ctx.fillRect(width * random(), height * random(), d, d);
    }
    for (const right of [false, true]) {
      ctx.save();
      if (right) {
        ctx.translate(width, height);
        ctx.rotate(Math.PI);
      }
      const gradient = ctx.createLinearGradient(0, 0, side, 0);
      gradient.addColorStop(0, "#84dc9b");
      gradient.addColorStop(0.36, "#c5f82a");
      gradient.addColorStop(0.75, "#bbfd48");
      gradient.addColorStop(1, "#b6ec2b00");
      ctx.strokeStyle = gradient;
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 94; i++) {
        const t = i / 93;
        ctx.globalAlpha =
          (0.13 + 0.52 * Math.pow(1 - t, 4)) * (compact ? 0.76 : 1);
        ctx.lineWidth = i % 12 === 0 ? 1.1 : 0.55;
        ctx.beginPath();
        ctx.moveTo(-5, height * (0.27 + t * 0.62));
        ctx.bezierCurveTo(
          side * 0.33,
          height * (0.35 + t * 0.72),
          side * 0.5,
          height * (1.13 - t * 1.14),
          side,
          height * (0.58 - t * 0.43),
        );
        ctx.stroke();
      }
      for (let i = 0; i < 42; i++) {
        const t = i / 41;
        ctx.globalAlpha = 0.04 + 0.18 * t * t;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(-5, height * (0.88 - 0.46 * t));
        ctx.bezierCurveTo(
          side * 0.4,
          height * (0.5 - 0.35 * t),
          side * 0.55,
          height * (0.21 + t * 0.65),
          side,
          height * (0.37 + t * 0.53),
        );
        ctx.stroke();
      }
      ctx.restore();
    }
    // Coordinates run from each outer edge towards the form.
    const places = [
      [0.47, 0.14],
      [0.66, 0.31],
      [0.32, 0.455],
      [0.55, 0.6],
      [0.27, 0.765],
      [0.68, 0.875],
    ];
    nodes.forEach((node, i) => {
      const [u, v] = places[i % 6];
      const right = i >= 6;
      const margin = compact ? 45 + u * 24 : 68 + u * (width / 2 - 312);
      node.x = right ? width - margin : margin;
      node.y = height * (right ? 1 - v : v);
      node.el.hidden = compact && i % 6 === 5;
      node.rest = [1, 4, 7, 10].includes(i) ? 0.55 : 0.095;
      node.el.style.left = node.x + "px";
      node.el.style.top = node.y + "px";
    });
    reset();
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    target = null;
    field.classList.remove("lit");
    canvas.style.transform = "";
    for (const node of nodes) {
      node.el.style.opacity = node.rest;
      node.el.style.transform = "";
      node.el.classList.remove("bright");
      node.suffix.textContent = node.end;
    }
  }
  function light() {
    frame = 0;
    x += (target.x - x) * 0.18;
    y += (target.y - y) * 0.18;
    field.style.setProperty("--light-x", x + "px");
    field.style.setProperty("--light-y", y + "px");
    canvas.style.transform =
      "translate(" +
      (x / width - 0.5) * 15 +
      "px," +
      (y / height - 0.5) * 26 +
      "px) scale(1.04)";
    const radius = Math.min(320, height * 0.42);
    for (const node of nodes) {
      const dx = x - node.x,
        dy = y - node.y;
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / radius);
      const active = near > 0.24;
      if (active && !node.el.classList.contains("bright"))
        node.start = performance.now();
      node.el.classList.toggle("bright", active);
      const reveal = Math.min(1, near * 1.75);
      node.el.style.opacity = node.rest + (1 - node.rest) * reveal;
      node.el.style.transform =
        "translate(" +
        dx * near * 0.16 +
        "px," +
        (dy * near * 0.16 - 6 * near) +
        "px)";
      const n = active ? Math.floor((performance.now() - node.start) / 45) : 4;
      const next =
        n < 4 ? node.end.slice(0, n) + "8FK2QX4".slice(0, 4 - n) : node.end;
      if (node.suffix.textContent !== next) node.suffix.textContent = next;
    }
    if (
      Math.abs(x - target.x) + Math.abs(y - target.y) > 0.5 ||
      nodes.some((n) => performance.now() - n.start < 190)
    )
      frame = requestAnimationFrame(light);
  }
  function move(e) {
    if (!width || !height || motion.matches || e.pointerType === "touch")
      return;
    if (!target) {
      x = e.clientX;
      y = e.clientY;
    }
    target = { x: e.clientX, y: e.clientY };
    field.classList.add("lit");
    if (!frame) frame = requestAnimationFrame(light);
  }
  const observer = new ResizeObserver(draw);
  observer.observe(field);
  screen.addEventListener("pointermove", move);
  screen.addEventListener("pointerleave", reset);
  window.addEventListener("blur", reset);
  motion.addEventListener("change", reset);
  return () => {
    reset();
    observer.disconnect();
    screen.removeEventListener("pointermove", move);
    screen.removeEventListener("pointerleave", reset);
    window.removeEventListener("blur", reset);
    motion.removeEventListener("change", reset);
  };
}
