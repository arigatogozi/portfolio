// 포트폴리오 시각화 ("분야 & 스킬" 영역 안): data.js의 내용을 개수로 보여줍니다 (숙련도가 아닌 개수).
function renderOverview(data) {
  "use strict";
  const section = document.getElementById("skills");
  if (!section) return;
  section.querySelectorAll("#overview-toggle, #overview-body").forEach((node) => node.remove());
  const { fields = [], skills = [], projects = [] } = data;
  const MAX_ROWS = 8;

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  // [이름, 해당 항목 목록] 쌍으로 모음
  function collect(pairs) {
    const map = new Map();
    for (const [name, item] of pairs) {
      if (!map.has(name)) map.set(name, new Set());
      map.get(name).add(item);
    }
    return [...map].map(([name, items]) => ({ name, items: [...items], count: items.size }));
  }
  const byCount = (rows) => rows.sort((a, b) => b.count - a.count);
  const title = (p) => p.name || "(이름 없음)";

  const categories = byCount(collect(projects.map((p) => [(p.category || "").trim() || "분류 없음", title(p)])));
  const languages = byCount(collect(projects.filter((p) => p.language).map((p) => [p.language, title(p)])));
  // 같은 프로젝트에서 언어와 태그에 함께 적힌 기술은 한 번만 셈
  const used = byCount(collect(projects.flatMap((p) => [...new Set([p.language, ...(p.tags || [])].filter(Boolean))].map((t) => [t, title(p)]))));
  const groups = skills.filter((g) => g.items?.length).map((g) => ({ name: g.group || "기타", items: g.items, count: new Set(g.items).size }));
  const skillCount = new Set(skills.flatMap((g) => g.items || [])).size;

  // 시각화는 버튼을 눌렀을 때만 보여줌
  const body = el("div", { id: "overview-body", hidden: true });
  const toggle = el("button", { type: "button", id: "overview-toggle", className: "btn btn-small", textContent: "시각화 펼치기" });
  toggle.setAttribute("aria-controls", body.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => {
    body.hidden = !body.hidden;
    tip.hidden = true;
    toggle.textContent = body.hidden ? "시각화 펼치기" : "시각화 접기";
    toggle.setAttribute("aria-expanded", String(!body.hidden));
  };

  // ---- 설명 풍선 ----
  const tip = el("div", { className: "chart-tip", hidden: true });
  tip.setAttribute("aria-hidden", "true");
  function showTip(row, text) {
    tip.textContent = text;
    tip.hidden = false;
    // 영역 밖으로 잘리지 않도록 줄의 위쪽에 표시
    const box = body.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    tip.style.left = `${r.left - box.left}px`;
    tip.style.top = `${r.top - box.top - tip.offsetHeight - 4}px`;
  }

  function chart(heading, rows, unit) {
    if (!rows.length) return null;
    let shown = rows;
    if (rows.length > MAX_ROWS) {
      const rest = rows.slice(MAX_ROWS - 1);
      shown = [...rows.slice(0, MAX_ROWS - 1), { name: `그 외 ${rest.length}개`, items: rest.map((r) => r.name), count: rest.reduce((n, r) => n + r.count, 0) }];
    }
    const max = Math.max(...shown.map((r) => r.count));
    return el("figure", { className: "chart" },
      el("figcaption", { textContent: heading }),
      el("ul", {}, ...shown.map((r) => {
        const bar = el("span", { className: "bar" });
        bar.style.width = `${(r.count / max) * 100}%`;
        const detail = `${r.name} ${r.count}${unit}: ${r.items.join(", ")}`;
        const row = el("li", { tabIndex: 0 },
          el("span", { className: "chart-label", textContent: r.name }),
          el("span", { className: "track" }, bar),
          el("span", { className: "chart-value", textContent: r.count }));
        row.setAttribute("aria-label", detail);
        row.onpointerenter = row.onfocus = () => showTip(row, detail);
        row.onpointerleave = row.onblur = () => { tip.hidden = true; };
        return row;
      })));
  }

  const tiles = [["프로젝트", projects.length], ["분야", fields.length], ["보유 스킬", skillCount], ["프로젝트에 쓴 기술", used.length]];
  const charts = [
    chart("분류별 프로젝트", categories, "개"),
    chart("주 언어별 프로젝트", languages, "개"),
    chart("스킬 그룹별 스킬 수", groups, "개"),
    chart("많이 쓴 기술 (프로젝트 수)", used, "개"),
  ].filter(Boolean);

  if (!projects.length && !skillCount && !fields.length) return;
  section.hidden = false;
  section.querySelector(".panel-head").append(toggle);
  // 차트와 지식 그래프 전환. 그래프는 처음 선택할 때 만듦
  const chartView = el("div", { id: "chart-view" });
  const graphView = el("div", { id: "graph-view", hidden: true });
  const modes = window.createKnowledgeGraph && el("div", { className: "view-switch", role: "group", ariaLabel: "시각화 방식" },
    ...[["차트", chartView], ["지식 그래프", graphView]].map(([label, view]) => {
      const button = el("button", { type: "button", className: "filter", textContent: label });
      button.setAttribute("aria-pressed", String(view === chartView));
      button.onclick = () => {
        if (view === graphView && !graphView.firstChild) graphView.append(window.createKnowledgeGraph(data));
        chartView.hidden = view !== chartView;
        graphView.hidden = view !== graphView;
        tip.hidden = true;
        [...modes.children].forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      };
      return button;
    }));
  chartView.append(
    el("dl", { className: "tiles" }, ...tiles.map(([label, value]) => el("div", { className: "tile" }, el("dt", { textContent: label }), el("dd", { textContent: value })))),
    el("div", { className: "charts" }, ...charts));
  if (modes) body.append(modes);
  body.append(chartView, graphView, tip);
  section.querySelector(".panel-body").append(body);
}
