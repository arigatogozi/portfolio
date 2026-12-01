function renderPortfolio(data) {
  "use strict";
  const $ = (id) => document.getElementById(id);

  if (!data) {
    $("name").textContent = "data.js를 불러오지 못했습니다. 문법 오류가 없는지 확인해주세요.";
    return;
  }

  const { profile = {}, contact = {}, socials = [], fields = [], skills = [], projects = [] } = data;

  // 요소 생성 도우미 (문자열은 항상 텍스트로 삽입)
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  // 아이콘
  const ICONS = {
    github: { solid: true, d: "M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" },
    linkedin: { solid: true, d: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3zM9.5 9.75h3.8v1.54h.05c.53-.95 1.83-1.95 3.76-1.95 4.02 0 4.76 2.5 4.76 5.76V21h-4v-5.24c0-1.25-.02-2.86-1.8-2.86-1.8 0-2.07 1.36-2.07 2.77V21h-4z" },
    instagram: { d: "M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17.5 6.5h.01" },
    x: { d: "M4 4l16 16M20 4L4 20" },
    youtube: { d: "M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM10 9l5 3-5 3z" },
    blog: { d: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4" },
    mail: { d: "M3 5h18v14H3zM3 6l9 7 9-7" },
    phone: { d: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" },
    pin: { d: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z" },
    copy: { d: "M9 9h11v11H9zM5 15H4V4h11v1" },
    file: { d: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7" },
    link: { d: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" },
    play: { solid: true, d: "M7 4.5v15l13-7.5z" },
    window: { d: "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01" },
    repo: { d: "M5 4a2 2 0 0 1 2-2h12v16H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 2h12v-4" },
  };

  function icon(name) {
    const def = ICONS[name] || ICONS.link;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", def.solid ? "icon solid" : "icon");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", def.d);
    svg.append(path);
    return svg;
  }

  function externalLink(url, className, iconName, label) {
    return el("a", { href: url, className, target: "_blank", rel: "noopener noreferrer" }, icon(iconName), label);
  }

  // 알림 & 복사
  let toastTimer;
  function toast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 1800);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("복사했습니다: " + text);
    } catch (e) {
      toast("복사하지 못했습니다. 직접 선택해 복사해주세요.");
    }
  }

  // 프로필
  const displayName = profile.name || profile.handle || "Portfolio";
  document.title = `${displayName} · Portfolio`;
  $("brand-handle").textContent = profile.handle || displayName;
  $("name").textContent = displayName;
  $("handle").textContent = profile.handle ? "@" + profile.handle : "";
  $("role").textContent = profile.role || "";
  $("bio").textContent = profile.bio || "";
  $("status").textContent = profile.status || "";
  $("status").hidden = !profile.status;

  const initial = [...displayName][0];
  if (profile.avatar) {
    const img = el("img", { src: profile.avatar, alt: displayName + " 프로필 사진" });
    img.onerror = () => $("avatar").replaceChildren(initial);
    $("avatar").append(img);
  } else {
    $("avatar").textContent = initial;
  }

  // 연락처
  function contactItem(iconName, text, href) {
    const copyButton = href && el("button", { type: "button", className: "copy", title: "복사", ariaLabel: text + " 복사", onclick: () => copy(text) }, icon("copy"));
    $("contacts").append(el("li", {}, icon(iconName), href ? el("a", { href, textContent: text }) : el("span", { textContent: text }), copyButton));
  }
  if (contact.email) contactItem("mail", contact.email, "mailto:" + contact.email);
  if (contact.phone) contactItem("phone", contact.phone, "tel:" + contact.phone.replace(/[^\d+]/g, ""));
  if (profile.location) contactItem("pin", profile.location);

  // SNS
  if (contact.email) $("socials").append(el("a", { href: "mailto:" + contact.email, className: "btn btn-primary" }, icon("mail"), "메일 보내기"));
  socials.filter((s) => s.url).forEach((s) => $("socials").append(externalLink(s.url, "btn", s.type, s.label || s.type)));
  if (contact.resume) $("socials").append(externalLink(contact.resume, "btn", "file", "이력서"));

  // 언어/스킬 색상 (GitHub 언어 색)
  const COLORS = {
    JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572a5", Java: "#b07219", Kotlin: "#a97bff",
    Swift: "#f05138", Go: "#00add8", Rust: "#dea584", "C++": "#f34b7d", C: "#555555", "C#": "#178600",
    HTML: "#e34c26", CSS: "#663399", PHP: "#4f5d95", Ruby: "#701516", Dart: "#00b4ab",
    React: "#61dafb", "Next.js": "#888888", "Tailwind CSS": "#38bdf8", "Node.js": "#5fa04e",
    FastAPI: "#009688", PostgreSQL: "#336791", Git: "#f05032", Docker: "#2496ed", Figma: "#a259ff",
  };
  function dot(name) {
    const node = el("span", { className: "dot" });
    if (COLORS[name]) node.style.background = COLORS[name];
    return node;
  }

  // 분야 & 스킬
  fields.forEach((f) => $("fields").append(el("span", { className: "badge", textContent: f })));
  skills.filter((g) => g.items?.length).forEach((g) => {
    $("skill-groups").append(el("div", { className: "skill-row" },
      el("h3", { textContent: g.group }),
      el("div", { className: "badges" }, ...g.items.map((s) => el("span", { className: "badge" }, dot(s), s)))
    ));
  });
  $("skills").hidden = !fields.length && !$("skill-groups").children.length;

  // ---- 프로젝트 영상 ----
  // 주소를 보고 재생 방법을 정함. 재생할 수 없는 값이면 null
  function videoSource(value) {
    const src = String(value || "").trim();
    if (!src) return null;
    if (!/^[^/?#]*:/.test(src)) return { type: "file", src, link: src }; // 폴더 안의 파일
    if (!/^https?:\/\//i.test(src)) return null;
    let url;
    try { url = new URL(src); } catch (e) { return null; }
    const host = url.hostname.replace(/^(www|m)\./, "");
    let id;
    if (host === "youtu.be") id = url.pathname.slice(1);
    else if (host === "youtube.com") id = url.searchParams.get("v") || url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    if (id && /^[\w-]{6,}$/.test(id)) return { type: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, link: src };
    const vimeo = host === "vimeo.com" && url.pathname.match(/^\/(\d+)/)?.[1];
    if (vimeo) return { type: "vimeo", src: `https://player.vimeo.com/video/${vimeo}?autoplay=1`, link: src };
    return { type: "file", src, link: src };
  }

  // 폴더 안의 HTML 파일만 팝업으로 열 수 있음
  function pageSource(value) {
    const src = String(value || "").trim();
    return !/^[^/?#]*:/.test(src) && !/^[/\\]{2}/.test(src) && /\.html?([?#].*)?$/i.test(src) ? src : null;
  }

  const videoStage = el("div", { className: "video-stage" });
  const videoTitle = el("strong");
  const videoNote = el("p", { className: "video-note" });
  const videoLink = el("a", { target: "_blank", rel: "noopener noreferrer", textContent: "새 창에서 열기" });
  const videoDialog = el("dialog", { className: "video-dialog" },
    el("div", { className: "video-bar" }, videoTitle,
      el("button", { type: "button", className: "btn btn-small", textContent: "닫기", onclick: () => videoDialog.close() })),
    videoStage,
    el("div", { className: "video-foot" }, videoNote, videoLink));
  videoDialog.setAttribute("aria-label", "프로젝트 영상");
  videoDialog.onclose = () => videoStage.replaceChildren(); // 닫으면 재생 중지
  videoDialog.onclick = (e) => { if (e.target === videoDialog) videoDialog.close(); }; // 바깥 클릭
  document.body.append(videoDialog);

  function openPage(name, src) {
    videoTitle.textContent = name;
    videoLink.href = src;
    videoDialog.setAttribute("aria-label", "프로젝트 웹사이트");
    videoDialog.classList.add("site");
    videoStage.hidden = false;
    videoNote.textContent = "화면이 비어 있으면 파일 위치를 확인하거나 새 창에서 열어보세요.";
    // 상위 화면 이동은 막음. 저장 기능(localStorage)을 쓰는 앱이 동작하도록 같은 출처는 허용
    const frame = el("iframe", { title: name + " 웹사이트" });
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-modals allow-popups");
    frame.src = src;
    videoStage.replaceChildren(frame);
    videoDialog.showModal();
  }

  function playVideo(name, video) {
    videoDialog.setAttribute("aria-label", "프로젝트 영상");
    videoDialog.classList.remove("site");
    videoTitle.textContent = name;
    videoLink.href = video.link;
    videoNote.textContent = "";
    videoStage.hidden = false;
    if (video.type === "file") {
      const player = el("video", { src: video.src, controls: true, autoplay: true, playsInline: true });
      player.onerror = () => {
        videoStage.hidden = true;
        videoNote.textContent = "영상을 재생할 수 없습니다. 파일 위치와 형식(mp4, webm 권장)을 확인해주세요.";
      };
      videoStage.replaceChildren(player);
    } else if (video.type === "youtube" && location.protocol === "file:") {
      // YouTube는 파일로 직접 연 페이지 안에서는 재생을 막음
      videoStage.hidden = true;
      videoNote.textContent = "파일로 직접 연 화면에서는 YouTube를 재생할 수 없습니다. 웹에 올리면 여기서 재생됩니다.";
    } else {
      const frame = el("iframe", { src: video.src, title: name + " 영상", allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
      videoStage.replaceChildren(frame);
    }
    videoDialog.showModal();
  }

  // 프로젝트
  function projectCard(p) {
    const video = videoSource(p.video);
    const page = pageSource(p.page);
    const image = p.image && el("img", { src: p.image, alt: p.name + " 화면", loading: "lazy" });
    if (image) image.onerror = () => image.remove();

    return el("article", { className: "card" },
      image,
      el("div", { className: "card-body" },
        el("div", { className: "card-title" },
          icon("repo"),
          el("h3", { textContent: p.name }),
          p.featured && el("span", { className: "pill", textContent: "대표" })
        ),
        el("p", { textContent: p.description || "" }),
        p.tags?.length && el("div", { className: "badges" }, ...p.tags.map((t) => el("span", { className: "tag", textContent: t }))),
        el("div", { className: "meta" },
          p.language && el("span", {}, dot(p.language), p.language),
          p.category && el("span", { textContent: p.category }),
          p.period && el("span", { textContent: p.period })
        ),
        (video || page || p.repo || p.demo) && el("div", { className: "actions" },
          page && el("button", { type: "button", className: "btn btn-small btn-primary open-page", onclick: () => openPage(p.name, page) }, icon("window"), "웹사이트 열기"),
          video && el("button", { type: "button", className: "btn btn-small btn-primary play", onclick: () => playVideo(p.name, video) }, icon("play"), "재생"),
          p.repo && externalLink(p.repo, "btn btn-small", "github", "코드"),
          p.demo && externalLink(p.demo, "btn btn-small", "link", "데모")
        )
      )
    );
  }

  const ALL = "전체";
  let activeCategory = ALL;
  // 대표 프로젝트를 앞으로
  const sorted = [...projects].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));

  function renderProjects() {
    const query = $("search").value.trim().toLowerCase();
    const visible = sorted.filter((p) => {
      if (activeCategory !== ALL && p.category !== activeCategory) return false;
      const haystack = [p.name, p.description, p.language, p.category, ...(p.tags || [])].join(" ").toLowerCase();
      return haystack.includes(query);
    });
    $("project-grid").replaceChildren(...visible.map(projectCard));
    $("project-count").textContent = visible.length;
    $("empty").hidden = visible.length > 0;
  }

  const categories = [...new Set(projects.map((p) => p.category).filter(Boolean))];
  if (categories.length) {
    [ALL, ...categories].forEach((category) => {
      const button = el("button", { type: "button", className: "filter", textContent: category });
      button.setAttribute("aria-pressed", String(category === ALL));
      button.onclick = () => {
        activeCategory = category;
        [...$("filters").children].forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        renderProjects();
      };
      $("filters").append(button);
    });
  }
  $("search").addEventListener("input", renderProjects);
  renderProjects();

  // 테마 전환
  $("theme-toggle").onclick = () => {
    const root = document.documentElement;
    const current = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    root.dataset.theme = current === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {}
  };

  $("footer-text").textContent = `© ${new Date().getFullYear()} ${displayName}`;

  window.renderOverview?.(data); // 요약 차트 (stats.js)

  // 편집 링크는 내 컴퓨터에서 열었을 때만 표시
  $("edit-link").hidden = !(location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname));
}

// 편집기의 미리보기라면 편집 중인 내용을 받아서 그림 (같은 출처의 부모 창만 허용)
if (location.search === "?preview" && window.parent !== window) {
  const expectedOrigin = location.protocol === "file:" ? "null" : location.origin;
  window.addEventListener("message", function onPreview(e) {
    if (e.source !== window.parent || e.origin !== expectedOrigin || e.data?.type !== "portfolio-preview") return;
    window.removeEventListener("message", onPreview);
    renderPortfolio(e.data.data);
    document.getElementById("edit-link").hidden = true;
  });
} else {
  renderPortfolio(window.PORTFOLIO);
}
