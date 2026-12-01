// 포트폴리오 지식 그래프: data.js에 실제로 적힌 관계만 선으로 연결합니다.
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  // 색만으로 구분하지 않도록 종류마다 모양도 다르게 함
  const TYPES = {
    me: { label: "나", size: 18, shape: "circle" },
    field: { label: "분야·분류", size: 12, shape: "square" },
    project: { label: "프로젝트", size: 11, shape: "circle" },
    tech: { label: "기술", size: 7, shape: "circle" },
    group: { label: "스킬 그룹", size: 10, shape: "diamond" },
  };

  function buildGraph(data) {
    const { profile = {}, fields = [], skills = [], projects = [] } = data;
    const nodes = new Map();
    const links = new Map();
    // 대소문자와 앞뒤 공백만 다른 이름은 하나로 합침
    function node(type, name) {
      const label = String(name || "").trim();
      if (!label) return null;
      const id = `${type}:${label.toLowerCase()}`;
      if (!nodes.has(id)) nodes.set(id, { id, type, label, near: new Set() });
      return nodes.get(id);
    }
    function link(a, b) {
      if (!a || !b || a === b) return;
      const id = [a.id, b.id].sort().join("|");
      if (links.has(id)) return;
      links.set(id, { a, b });
      a.near.add(b);
      b.near.add(a);
    }

    const me = node("me", profile.name || profile.handle || "나");
    fields.forEach((f) => link(me, node("field", f)));
    skills.forEach((g) => {
      if (!g.items?.length) return;
      const group = node("group", g.group || "기타");
      link(me, group);
      g.items.forEach((item) => link(group, node("tech", item)));
    });
    projects.forEach((p) => {
      const project = node("project", p.name);
      link(me, project);
      link(project, node("field", p.category));
      [p.language, ...(p.tags || [])].forEach((t) => link(project, node("tech", t)));
    });
    return { nodes: [...nodes.values()], links: [...links.values()] };
  }

  // 한글은 영문보다 넓으므로 글자 폭을 어림해 겹침을 줄임
  const textWidth = (text) => [...text].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 12 : 6.8), 0);

  // 힘 기반 배치: 서로 밀고, 연결된 것끼리 당김. 난수를 쓰지 않아 항상 같은 모양
  function layout({ nodes, links }) {
    nodes.forEach((n, i) => {
      const angle = i * 2.399963; // 황금각으로 고르게 흩뿌림
      const radius = n.type === "me" ? 0 : 60 + 22 * Math.sqrt(i);
      n.x = radius * Math.cos(angle) * 1.5;
      n.y = radius * Math.sin(angle);
      n.half = Math.max(TYPES[n.type].size, textWidth(n.label) / 2) + 6;
    });
    const steps = 300;
    for (let step = 0; step < steps; step++) {
      const heat = 1 - step / steps;
      for (const n of nodes) { n.dx = -n.x * 0.012; n.dy = -n.y * 0.022; }
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const x = a.x - b.x || 0.1, y = a.y - b.y || 0.1;
          const force = 5200 / Math.max(x * x + y * y, 100);
          a.dx += x * force / 10; a.dy += y * force / 10;
          b.dx -= x * force / 10; b.dy -= y * force / 10;
        }
      }
      for (const { a, b } of links) {
        const x = b.x - a.x, y = b.y - a.y;
        const distance = Math.hypot(x, y) || 1;
        const pull = (distance - 95) / distance * 0.04;
        a.dx += x * pull; a.dy += y * pull;
        b.dx -= x * pull; b.dy -= y * pull;
      }
      for (const n of nodes) {
        const move = Math.hypot(n.dx, n.dy) || 1;
        const limit = Math.min(move, 24 * heat + 1) / move;
        if (n.type !== "me") { n.x += n.dx * limit; n.y += n.dy * limit; }
      }
    }
    // 이름표가 읽히는 크기로 보이도록 화면 폭에 맞춰 압축
    const span = (axis) => Math.max(...nodes.map((n) => n[axis])) - Math.min(...nodes.map((n) => n[axis])) || 1;
    const shrinkX = Math.min(1, 780 / span("x"));
    const shrinkY = Math.min(1, 520 / span("y"));
    for (const n of nodes) { n.x *= shrinkX; n.y *= shrinkY; }
    // 이름표가 겹치면 위아래(필요하면 좌우)로 벌림
    for (let pass = 0; pass < 200; pass++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const overX = a.half + b.half - Math.abs(a.x - b.x);
          const overY = 40 - Math.abs(a.y - b.y);
          if (overX <= 0 || overY <= 0) continue;
          const axis = overY < overX ? "y" : "x";
          const push = (Math.min(overX, overY) / 2 + 0.5) * (a[axis] < b[axis] ? -1 : 1);
          a[axis] += push;
          b[axis] -= push;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  function svg(tag, attributes = {}, ...children) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }

  function shape(type) {
    const { size, shape: kind } = TYPES[type];
    if (kind === "circle") return svg("circle", { r: size, class: "mark" });
    const side = size * 1.7;
    return svg("rect", { x: -side / 2, y: -side / 2, width: side, height: side, rx: 3, class: "mark", ...(kind === "diamond" ? { transform: "rotate(45)" } : {}) });
  }

  window.createKnowledgeGraph = function createKnowledgeGraph(data) {
    const graph = buildGraph(data);
    layout(graph);

    const pad = 12;
    const left = Math.min(...graph.nodes.map((n) => n.x - n.half)) - pad;
    const right = Math.max(...graph.nodes.map((n) => n.x + n.half)) + pad;
    const top = Math.min(...graph.nodes.map((n) => n.y)) - 30;
    const bottom = Math.max(...graph.nodes.map((n) => n.y)) + 40;
    const width = Math.max(right - left, 600);
    const canvas = svg("svg", { viewBox: `${(left + right - width) / 2} ${top} ${width} ${bottom - top}`, class: "graph-canvas", role: "group", "aria-label": "포트폴리오 지식 그래프" });

    for (const edge of graph.links) edge.line = svg("line", { class: "edge" });
    const place = () => {
      for (const { a, b, line } of graph.links) {
        line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
        line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
      }
      for (const n of graph.nodes) n.element.setAttribute("transform", `translate(${n.x} ${n.y})`);
    };

    const hint = "항목에 커서를 올리거나 누르면 연결된 것만 보입니다. 끌어서 위치를 옮길 수 있습니다.";
    const info = Object.assign(document.createElement("p"), { className: "graph-info", textContent: hint });
    info.setAttribute("aria-live", "polite");
    let pinned = null;

    // 선택한 항목과 바로 연결된 것만 또렷하게
    function focusOn(target) {
      canvas.classList.toggle("focused", !!target);
      for (const n of graph.nodes) n.element.classList.toggle("on", !!target && (n === target || target.near.has(n)));
      for (const { a, b, line } of graph.links) line.classList.toggle("on", !!target && (a === target || b === target));
      info.textContent = target
        ? `${TYPES[target.type].label} "${target.label}" 연결 ${target.near.size}개: ${[...target.near].map((n) => n.label).join(", ") || "없음"}`
        : hint;
    }

    for (const n of graph.nodes) {
      const text = svg("text", { y: TYPES[n.type].size + 14, "text-anchor": "middle" });
      text.textContent = n.label;
      n.element = svg("g", { class: `node ${n.type}`, tabindex: 0, role: "button", "aria-label": `${TYPES[n.type].label} ${n.label}, 연결 ${n.near.size}개` },
        svg("circle", { r: Math.max(TYPES[n.type].size + 6, 16), class: "hit" }), shape(n.type), text);

      let drag = null;
      const point = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(canvas.getScreenCTM().inverse());
      n.element.addEventListener("pointerdown", (e) => {
        const p = point(e);
        drag = { x: p.x - n.x, y: p.y - n.y, startX: e.clientX, startY: e.clientY, moved: false };
        n.element.setPointerCapture(e.pointerId);
      });
      n.element.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
        if (!drag.moved) return;
        const p = point(e);
        n.x = p.x - drag.x;
        n.y = p.y - drag.y;
        place();
      });
      n.element.addEventListener("pointerup", () => {
        if (drag && !drag.moved) { pinned = pinned === n ? null : n; focusOn(pinned || n); }
        drag = null;
      });
      n.element.addEventListener("pointercancel", () => { drag = null; });
      n.element.addEventListener("pointerenter", () => focusOn(n));
      n.element.addEventListener("pointerleave", () => focusOn(pinned));
      n.element.addEventListener("focus", () => focusOn(n));
      n.element.addEventListener("blur", () => focusOn(pinned));
      n.element.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        pinned = pinned === n ? null : n;
        focusOn(pinned);
      });
    }
    canvas.style.minWidth = `${Math.round(width * 0.85)}px`; // 좁은 화면에서는 가로로 밀어서 봄
    canvas.append(svg("g", {}, ...graph.links.map((l) => l.line)), svg("g", {}, ...graph.nodes.map((n) => n.element)));
    canvas.addEventListener("click", (e) => { if (e.target === canvas) { pinned = null; focusOn(null); } });
    place();

    const legend = document.createElement("ul");
    legend.className = "graph-legend";
    for (const [type, { label }] of Object.entries(TYPES)) {
      if (!graph.nodes.some((n) => n.type === type)) continue;
      const item = document.createElement("li");
      item.append(svg("svg", { viewBox: "-20 -20 40 40", class: `node ${type}`, "aria-hidden": "true" }, shape(type)), label);
      legend.append(item);
    }

    const box = document.createElement("div");
    box.className = "graph";
    const scroll = Object.assign(document.createElement("div"), { className: "graph-scroll" });
    scroll.append(canvas);
    box.append(legend, scroll, info);
    return box;
  };
})();
