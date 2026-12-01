// 포트폴리오를 Vector Store에 넣기 좋은 조각(문서)으로 변환해 파일로 저장합니다.
// 원하면 OpenAI 호환 임베딩 API로 벡터를 만들어 함께 저장합니다. API 키는 저장하지 않습니다.
(() => {
  const button = document.getElementById("export-open");
  const editor = window.portfolioEditor; // 편집기에서는 저장 전 내용까지 반영
  if (!button || location.search === "?preview" || !(editor || window.PORTFOLIO)) return;

  const $ = (id) => document.getElementById(id);
  const getData = () => (editor ? editor.getData() : window.PORTFOLIO);

  // ---- 변환 ----
  const join = (list) => (list || []).filter(Boolean).join(", ");
  // 값이 있는 줄만 "이름: 값" 형태로
  const lines = (pairs) => pairs.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n");
  // 대부분의 Vector Store가 받는 단순한 값만 남김
  const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== "" && v !== undefined && v !== null));

  function toDocuments(data, includeContact) {
    const { profile = {}, contact = {}, socials = [], fields = [], skills = [], projects = [] } = data;
    const owner = profile.name || profile.handle || "포트폴리오";
    const slug = (text) => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    const prefix = slug(profile.handle || profile.name) || "portfolio";
    const used = new Set();
    const documents = [];

    function add(type, key, title, body, metadata = {}) {
      if (!body) return;
      const base = [prefix, type, slug(key)].filter(Boolean).join("-");
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      // 조각 하나만 검색돼도 누구의 어떤 내용인지 알 수 있게 제목을 본문에 포함
      documents.push({ id, text: `${owner} - ${title}\n${body}`, metadata: compact({ owner, type, title, ...metadata }) });
    }

    add("profile", "", "프로필", lines([["이름", profile.name], ["아이디", profile.handle], ["직무", profile.role], ["지역", profile.location], ["상태", profile.status], ["소개", profile.bio]]));

    const links = socials.filter((s) => s.url).map((s) => [s.label || s.type, s.url]);
    const direct = includeContact ? [["이메일", contact.email], ["전화번호", contact.phone]] : [];
    add("contact", "", "연락처와 링크", lines([...direct, ...links]));

    add("skills", "", "분야와 스킬", lines([["분야", join(fields)], ...skills.map((g) => [g.group || "기타", join(g.items)])]));

    add("project-list", "", "프로젝트 목록", projects.filter((p) => p.name).map((p) => `- ${p.name}${p.category ? ` (${p.category})` : ""}`).join("\n"), { count: projects.length });

    projects.forEach((p, i) => {
      const name = p.name || `프로젝트 ${i + 1}`;
      add("project", name, `프로젝트: ${name}`,
        lines([["설명", p.description], ["분류", p.category], ["주 언어", p.language], ["기술 태그", join(p.tags)], ["기간", p.period], ["대표 프로젝트", p.featured ? "예" : ""], ["코드", p.repo], ["데모", p.demo], ["영상", p.video], ["웹사이트", p.page]]) || "등록된 설명이 없습니다.",
        { name, category: p.category, language: p.language, tags: join(p.tags), period: p.period, repo: p.repo, demo: p.demo, video: p.video, page: p.page, featured: !!p.featured });
    });
    return documents;
  }

  const FORMATS = {
    jsonl: { label: "JSONL: 한 줄에 문서 하나 (Chroma, Pinecone, Qdrant, LangChain 등에 코드로 넣기)", file: "portfolio-vectors.jsonl", type: "application/jsonl", convert: (docs) => docs.map((d) => JSON.stringify(d)).join("\n") + "\n" },
    json: { label: "JSON 배열: 문서 목록 전체", file: "portfolio-vectors.json", type: "application/json", convert: (docs) => JSON.stringify(docs, null, 2) + "\n" },
    markdown: { label: "Markdown: 파일 업로드 방식 (OpenAI Vector Store 등)", file: "portfolio-vectors.md", type: "text/markdown", convert: (docs) => docs.map((d) => `## ${d.metadata.title}\n\n${d.text.replace(/\n/g, "  \n")}\n`).join("\n") },
  };

  // ---- 임베딩 ----
  const EMBEDDERS = {
    openai: { label: "OpenAI", url: "https://api.openai.com/v1", model: "text-embedding-3-small", needsKey: true },
    ollama: { label: "Ollama (내 컴퓨터, 무료)", url: "http://localhost:11434/v1", model: "bge-m3", needsKey: false },
    custom: { label: "직접 입력 (OpenAI 호환 /embeddings)", url: "", model: "", needsKey: false },
  };

  async function requestEmbeddings({ url, model, key }, texts, signal) {
    const vectors = [];
    for (let start = 0; start < texts.length; start += 100) {
      const input = texts.slice(start, start + 100);
      let response;
      try {
        response = await fetch(`${url}/embeddings`, {
          method: "POST",
          headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
          body: JSON.stringify({ model, input }),
          signal,
        });
      } catch (e) {
        if (e.name === "AbortError") throw e;
        throw new Error("서버에 연결하지 못했습니다. 주소, 서버 실행 여부, 브라우저 접속(CORS) 허용 설정을 확인해주세요.");
      }
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const hints = { 401: "API 키를 확인해주세요.", 404: "모델 이름과 API 주소를 확인해주세요.", 429: "요청 한도를 넘었습니다. 잠시 후 다시 시도해주세요." };
        throw new Error(`요청 실패 (${response.status}) ${hints[response.status] || ""} ${result?.error?.message || ""}`.trim());
      }
      // 응답 순서가 바뀌어도 index 순서대로 문서에 연결
      const items = Array.isArray(result?.data) ? [...result.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)) : [];
      if (items.length !== input.length) throw new Error("응답의 임베딩 개수가 문서 수와 다릅니다.");
      vectors.push(...items.map((item) => item.embedding));
    }
    const size = vectors[0]?.length;
    const valid = size > 0 && vectors.every((v) => Array.isArray(v) && v.length === size && v.every(Number.isFinite));
    if (!valid) throw new Error("응답이 올바른 임베딩 형식이 아닙니다.");
    return vectors;
  }

  // ---- 화면 ----
  document.body.insertAdjacentHTML("beforeend", `
    <dialog id="export-dialog" class="ai-dialog" aria-label="Vector Store 내보내기">
      <div class="preview-bar">
        <strong>Vector Store 내보내기</strong>
        <button id="export-close" class="btn btn-small" type="button">닫기</button>
      </div>
      <div class="ai-body">
        <section class="mcp-promo">
          <div class="mcp-head">
            <span><span class="beta">NEW</span> <strong>임베딩</strong> · 단어가 달라도, 의미로 나를 찾을 수 있게.</span>
            <button id="embed-help" class="help-button" type="button" aria-expanded="false" aria-controls="embed-detail" aria-label="임베딩 내보내기 설명 보기" title="설명 보기">?</button>
          </div>
          <div id="embed-detail" class="mcp-detail" hidden>
            <p><strong>포트폴리오에 담긴 경험의 의미를 벡터로 옮깁니다. 이 파일을 검색 시스템에 넣으면, 정확한 단어를 몰라도 관련 경험으로 나를 찾을 수 있습니다.</strong></p>
            <p>임베딩은 글의 뜻을 숫자 목록(벡터)으로 바꾼 것입니다. 뜻이 비슷한 글은 벡터도 가깝습니다.</p>
            <h3>이런 점이 좋아요</h3>
            <ul>
              <li><strong>뜻으로 검색:</strong> 단어가 달라도 관련 내용을 찾을 수 있습니다. 예: "실시간 채팅 경험"으로 WebSocket 프로젝트 찾기</li>
              <li><strong>바로 넣기:</strong> Chroma, Pinecone, Qdrant 등에 벡터를 함께 넣을 수 있어 문서를 다시 임베딩하지 않아도 됩니다.</li>
              <li><strong>AI 챗봇의 자료:</strong> 질문과 가까운 프로젝트를 골라 LLM에 전달하는 검색 증강 생성(RAG)에 씁니다.</li>
              <li><strong>한 번 만들어 재사용:</strong> 저장한 파일을 다시 쓰면 같은 문서의 임베딩 비용이 다시 들지 않습니다.</li>
              <li><strong>내 컴퓨터에서도 가능:</strong> Ollama를 쓰면 내용을 외부로 보내지 않고 만들 수 있습니다.</li>
            </ul>
            <h3>알아두기</h3>
            <ul>
              <li>검색할 때도 <strong>같은 임베딩 모델</strong>을 써야 하며, 저장소의 벡터 크기(차원)도 같아야 합니다.</li>
              <li>외부 서비스를 쓰면 내용이 전송되고 요금이 청구될 수 있습니다.</li>
              <li>OpenAI Vector Store처럼 파일을 올리면 알아서 임베딩하는 서비스에는 Markdown 형식만으로 충분합니다.</li>
              <li>Claude API는 임베딩을 제공하지 않아 목록에 없습니다.</li>
            </ul>
          </div>
        </section>

        <label class="field check"><input id="export-embed" type="checkbox">임베딩 포함해서 내보내기</label>
        <div id="embed-settings" class="fieldset" hidden>
          <label class="field wide">임베딩 서비스<select id="embed-provider"></select></label>
          <label class="field wide">API 주소<input id="embed-url" type="url" spellcheck="false"></label>
          <label class="field">임베딩 모델<input id="embed-model" type="text" spellcheck="false"></label>
          <label class="field">API 키<input id="embed-key" type="password" autocomplete="off">
            <small>저장하지 않으며 위 주소로만 보냅니다.</small>
          </label>
        </div>
        <label class="field">저장 형식<select id="export-format"></select></label>
        <label class="field check"><input id="export-contact" type="checkbox">이메일·전화번호 포함</label>
        <p id="export-count" class="ai-note"></p>
        <label class="field">미리보기<textarea id="export-preview" rows="10" readonly spellcheck="false"></textarea></label>
        <div class="ai-actions">
          <button id="embed-run" class="btn btn-primary" type="button" hidden>임베딩 생성</button>
          <button id="embed-cancel" class="btn" type="button" hidden>취소</button>
          <button id="export-save" class="btn btn-primary" type="button">파일로 저장</button>
        </div>
        <p id="export-status" class="ai-status" role="status"></p>
      </div>
    </dialog>`);

  const option = ([value, item]) => Object.assign(document.createElement("option"), { value, textContent: item.label });
  $("export-format").append(...Object.entries(FORMATS).map(option));
  $("embed-provider").append(...Object.entries(EMBEDDERS).map(option));

  let output = "";
  let embedded = null; // { signature, vectors, model }
  let controller = null;

  const status = (message, isError = false) => {
    $("export-status").textContent = message;
    $("export-status").classList.toggle("error", isError);
  };
  const settings = () => ({ url: $("embed-url").value.trim().replace(/\/+$/, ""), model: $("embed-model").value.trim(), key: $("embed-key").value.trim() });
  const documentsNow = () => toDocuments(getData(), $("export-contact").checked);
  // 내용이나 모델이 바뀌면 이전 벡터를 쓰지 않기 위한 식별값
  const signatureOf = (documents) => JSON.stringify([settings().url, settings().model, documents.map((d) => [d.id, d.text])]);

  function update() {
    const withVectors = $("export-embed").checked;
    // Markdown은 벡터를 담지 않는 형식
    $("export-format").querySelector('[value="markdown"]').disabled = withVectors;
    if (withVectors && $("export-format").value === "markdown") $("export-format").value = "jsonl";

    const documents = documentsNow();
    const ready = withVectors && embedded?.signature === signatureOf(documents);
    const format = FORMATS[$("export-format").value];
    const full = ready ? documents.map((d, i) => ({ ...d, metadata: { ...d.metadata, embedding_model: embedded.model }, embedding: embedded.vectors[i] })) : documents;
    output = documents.length && (!withVectors || ready) ? format.convert(full) : "";
    // 미리보기에서는 긴 벡터를 줄여서 표시
    const short = ready ? full.map((d) => ({ ...d, embedding: [...d.embedding.slice(0, 3), `… 총 ${d.embedding.length}개`] })) : documents;
    $("export-preview").value = documents.length ? format.convert(short) : "";

    $("export-count").textContent = !withVectors
      ? `문서 ${documents.length}개로 나눴습니다. 임베딩 없이 저장합니다.`
      : ready ? `문서 ${documents.length}개의 임베딩(${embedded.vectors[0].length}차원)이 준비됐습니다.`
        : `문서 ${documents.length}개입니다. 저장하려면 먼저 임베딩을 생성하세요.`;
    $("embed-settings").hidden = !withVectors;
    $("embed-run").hidden = !withVectors || ready || !!controller;
    $("embed-cancel").hidden = !controller;
    $("export-save").disabled = !output;
    status("");
  }

  function stop() {
    controller?.abort();
    controller = null;
  }

  async function generate() {
    const config = settings();
    const documents = documentsNow();
    if (!config.url || !config.model) return status("API 주소와 임베딩 모델을 입력해주세요.", true);
    if (EMBEDDERS[$("embed-provider").value].needsKey && !config.key) return status("API 키를 입력해주세요.", true);
    if (!documents.length) return status("내보낼 내용이 없습니다.", true);
    const signature = signatureOf(documents);
    const current = (controller = new AbortController());
    update();
    status("임베딩을 만드는 중…");
    try {
      const vectors = await requestEmbeddings(config, documents.map((d) => d.text), current.signal);
      if (controller !== current) return; // 취소했거나 설정이 바뀜
      embedded = { signature, vectors, model: config.model };
      controller = null;
      update();
    } catch (e) {
      if (controller !== current) return;
      controller = null;
      update();
      status(e.message, true);
    }
  }

  // 설정이 바뀌면 진행 중인 요청을 멈추고 화면을 갱신
  const reset = () => { stop(); update(); };

  function showProvider() {
    const preset = EMBEDDERS[$("embed-provider").value];
    $("embed-url").value = preset.url;
    $("embed-model").value = preset.model;
    $("embed-url").readOnly = $("embed-provider").value === "openai";
    $("embed-key").value = ""; // 다른 서비스로 키가 전송되지 않도록 비움
  }

  function showHelp(show) {
    $("embed-detail").hidden = !show;
    $("embed-help").setAttribute("aria-expanded", String(show));
  }

  showProvider();
  button.hidden = false;
  button.disabled = false;
  button.onclick = () => {
    $("export-contact").checked = false;
    showHelp(false); // 열 때마다 설명은 접힌 상태
    reset();
    $("export-dialog").showModal();
    $("export-dialog").querySelector(".ai-body").scrollTop = 0;
  };
  $("export-close").onclick = () => $("export-dialog").close();
  $("export-dialog").onclose = stop;
  $("embed-help").onclick = () => showHelp($("embed-detail").hidden);
  $("export-format").onchange = update;
  $("export-contact").onchange = reset;
  $("export-embed").onchange = reset;
  $("embed-provider").onchange = () => { showProvider(); reset(); };
  $("embed-url").onchange = () => { $("embed-key").value = ""; reset(); };
  $("embed-model").onchange = reset;
  $("embed-run").onclick = generate;
  $("embed-cancel").onclick = () => { reset(); status("임베딩 생성을 취소했습니다."); };
  $("export-save").onclick = () => {
    update(); // 저장 직전 내용 기준으로 다시 확인
    if (!output) return;
    const format = FORMATS[$("export-format").value];
    const file = $("export-embed").checked ? format.file.replace("vectors", "embeddings") : format.file;
    const url = URL.createObjectURL(new Blob([output], { type: `${format.type};charset=utf-8` }));
    Object.assign(document.createElement("a"), { href: url, download: file }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status(`${file} 파일을 다운로드 폴더에 저장했습니다.`);
  };
})();
