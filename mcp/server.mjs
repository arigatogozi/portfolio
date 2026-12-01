// 포트폴리오 MCP 서버 (시연용, 외부 패키지 없음)
// stdio로 줄 단위 JSON-RPC 메시지를 주고받습니다. 로그는 반드시 stderr로만 출력합니다.
import { readFileSync, writeFileSync, copyFileSync, renameSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const DATA_PATH = process.env.PORTFOLIO_DATA || fileURLToPath(new URL("../data.js", import.meta.url));
const BACKUP_PATH = DATA_PATH.replace(/\.js$/, "") + ".backup.js";
const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// ---- data.js 읽기/쓰기 ----
// data.js는 자바스크립트 파일이므로 실행해서 읽습니다. 직접 관리하는 파일만 지정하세요.
function load() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(DATA_PATH, "utf8"), sandbox, { timeout: 1000 });
  if (!sandbox.window.PORTFOLIO) throw new Error("data.js에서 PORTFOLIO를 찾지 못했습니다.");
  const data = JSON.parse(JSON.stringify(sandbox.window.PORTFOLIO));
  data.profile ||= {};
  data.contact ||= {};
  for (const key of ["socials", "fields", "skills", "projects"]) data[key] ||= [];
  return data;
}

function save(data) {
  copyFileSync(DATA_PATH, BACKUP_PATH); // 직전 내용 백업
  const temp = DATA_PATH + ".tmp";
  writeFileSync(temp, `// 포트폴리오 내용입니다. edit.html에서 편집하거나 직접 수정하세요.\nwindow.PORTFOLIO = ${JSON.stringify(data, null, 2)};\n`, "utf8");
  renameSync(temp, DATA_PATH);
}

// ---- 입력 정의와 검사 ----
const text = (description) => ({ type: "string", description });
const PROFILE_FIELDS = {
  name: text("이름"), handle: text("아이디"), role: text("직무"), bio: text("소개"),
  location: text("지역"), status: text("상태 문구"),
};
const PROJECT_FIELDS = {
  name: text("프로젝트 이름"), description: text("설명"), category: text("분류"), language: text("주 언어"),
  tags: { type: "array", items: { type: "string" }, description: "기술 태그" },
  period: text("기간. 예: 2026.07 – 2026.10"),
  image: text("이미지 경로"), repo: text("코드 주소"), demo: text("데모 주소"),
  video: text("영상 경로 또는 YouTube·Vimeo 주소"),
  page: text("팝업으로 열 HTML 파일의 상대 경로"),
  featured: { type: "boolean", description: "대표 프로젝트 여부" },
};
const URL_KEYS = ["image", "repo", "demo", "video", "page"];

function checkValues(values, fields) {
  if (values === null || typeof values !== "object" || Array.isArray(values)) throw new Error("입력은 객체여야 합니다.");
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(fields, key)) throw new Error(`알 수 없는 항목입니다: ${key}`);
    const { type } = fields[key];
    const ok = type === "array" ? Array.isArray(value) && value.every((v) => typeof v === "string") : typeof value === type;
    if (!ok) throw new Error(`${key} 값의 형식이 잘못되었습니다 (${type} 필요).`);
    // http(s) 주소나 상대 경로만 허용
    if (URL_KEYS.includes(key) && !/^https?:\/\//i.test(value.trim()) && /^[^/?#]*:/.test(value.trim())) {
      throw new Error(`${key}에는 http(s) 주소나 상대 경로만 넣을 수 있습니다.`);
    }
  }
  return values;
}

const findProject = (data, name) => {
  const matches = data.projects.filter((p) => String(p.name).toLowerCase() === String(name).toLowerCase());
  if (matches.length !== 1) {
    const names = data.projects.map((p) => p.name).join(", ");
    throw new Error(`"${name}" 이름의 프로젝트가 ${matches.length}개입니다. 현재 프로젝트: ${names}`);
  }
  return matches[0];
};

// ---- 도구 ----
const schema = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });

const TOOLS = [
  {
    name: "get_portfolio",
    description: "포트폴리오 전체를 읽습니다. 이메일과 전화번호는 include_contact가 true일 때만 포함합니다.",
    inputSchema: schema({ include_contact: { type: "boolean" } }),
    annotations: { readOnlyHint: true },
    run({ include_contact }) {
      const data = load();
      if (include_contact !== true) delete data.contact;
      return data;
    },
  },
  {
    name: "search_projects",
    description: "이름, 설명, 분류, 언어, 태그에서 프로젝트를 검색합니다.",
    inputSchema: schema({ query: text("검색어") }, ["query"]),
    annotations: { readOnlyHint: true },
    run({ query }) {
      if (typeof query !== "string") throw new Error("query가 필요합니다.");
      const q = query.toLowerCase();
      return load().projects.filter((p) =>
        [p.name, p.description, p.category, p.language, ...(p.tags || [])].join(" ").toLowerCase().includes(q));
    },
  },
  {
    name: "add_project",
    description: "새 프로젝트를 추가합니다. 사용자가 알려주지 않은 값은 지어내지 말고 생략하세요.",
    inputSchema: schema(PROJECT_FIELDS, ["name"]),
    run(args) {
      checkValues(args, PROJECT_FIELDS);
      if (!args.name?.trim()) throw new Error("name이 필요합니다.");
      const data = load();
      if (data.projects.some((p) => String(p.name).toLowerCase() === args.name.toLowerCase())) {
        throw new Error("같은 이름의 프로젝트가 이미 있습니다. update_project를 사용하세요.");
      }
      const project = { name: "", description: "", category: "", language: "", tags: [], period: "", image: "", repo: "", demo: "", video: "", page: "", featured: false, ...args };
      data.projects.push(project);
      save(data);
      return { added: project };
    },
  },
  {
    name: "update_project",
    description: "이름으로 프로젝트를 찾아 지정한 항목만 수정합니다.",
    inputSchema: schema({ name: text("수정할 프로젝트의 현재 이름"), changes: schema(PROJECT_FIELDS) }, ["name", "changes"]),
    run({ name, changes }) {
      checkValues(changes, PROJECT_FIELDS);
      const data = load();
      const project = findProject(data, name);
      Object.assign(project, changes);
      save(data);
      return { updated: project };
    },
  },
  {
    name: "update_profile",
    description: "프로필에서 지정한 항목만 수정합니다.",
    inputSchema: schema(PROFILE_FIELDS),
    run(args) {
      checkValues(args, PROFILE_FIELDS);
      const data = load();
      Object.assign(data.profile, args);
      save(data);
      return { profile: data.profile };
    },
  },
];

// ---- MCP 메시지 처리 ----
const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

function handle({ id, method, params = {} }) {
  if (id === undefined) return; // 알림에는 응답하지 않음
  if (method === "initialize") {
    const protocolVersion = PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0];
    return send({ id, result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "portfolio", version: "0.1.0" } } });
  }
  if (method === "ping") return send({ id, result: {} });
  if (method === "tools/list") return send({ id, result: { tools: TOOLS.map(({ run, ...tool }) => tool) } });
  if (method === "tools/call") {
    const tool = TOOLS.find((t) => t.name === params.name);
    if (!tool) return send({ id, error: { code: -32602, message: `없는 도구입니다: ${params.name}` } });
    try {
      const result = tool.run(params.arguments || {});
      return send({ id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] } });
    } catch (e) {
      return send({ id, result: { content: [{ type: "text", text: e.message }], isError: true } });
    }
  }
  send({ id, error: { code: -32601, message: `지원하지 않는 요청입니다: ${method}` } });
}

createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch (e) {
    return send({ id: null, error: { code: -32700, message: "JSON을 읽지 못했습니다." } });
  }
  handle(message);
});
console.error(`portfolio MCP 서버 시작: ${DATA_PATH}`);
