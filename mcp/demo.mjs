// 시연 스크립트: AI 클라이언트 대신 서버를 호출해 봅니다.
// data.js의 임시 사본을 사용하므로 원본은 바뀌지 않습니다.  실행: node mcp/demo.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const folder = mkdtempSync(path.join(tmpdir(), "portfolio-mcp-"));
const copy = path.join(folder, "data.js");
copyFileSync(fileURLToPath(new URL("../data.js", import.meta.url)), copy);

const server = spawn(process.execPath, [fileURLToPath(new URL("server.mjs", import.meta.url))], {
  env: { ...process.env, PORTFOLIO_DATA: copy }, stdio: ["pipe", "pipe", "ignore"],
});
const waiting = new Map();
createInterface({ input: server.stdout }).on("line", (line) => {
  const message = JSON.parse(line);
  waiting.get(message.id)?.(message);
});
let nextId = 0;
const request = (method, params) => new Promise((resolve, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => reject(new Error("응답 시간 초과: " + method)), 5000);
  waiting.set(id, (message) => { clearTimeout(timer); resolve(message); });
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
});
const call = async (name, args = {}) => (await request("tools/call", { name, arguments: args })).result;

let failed = 0;
function check(label, ok) {
  console.log(ok ? "성공" : "실패", "-", label);
  if (!ok) failed++;
}
const body = (result) => JSON.parse(result.content[0].text);

try {
  const init = await request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "demo", version: "1" } });
  check("연결", init.result.serverInfo.name === "portfolio");
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  const { tools } = (await request("tools/list")).result;
  check("도구 목록: " + tools.map((t) => t.name).join(", "), tools.length === 5);

  const before = body(await call("get_portfolio"));
  check(`읽기 (${before.profile.name}, 프로젝트 ${before.projects.length}개, 연락처 제외)`, !("contact" in before));
  check("연락처 포함 요청", "contact" in body(await call("get_portfolio", { include_contact: true })));

  check("프로젝트 추가", !(await call("add_project", { name: "mcp-demo", category: "AI", tags: ["MCP"] })).isError);
  check("검색", body(await call("search_projects", { query: "mcp-demo" })).length === 1);
  check("프로젝트 수정", body(await call("update_project", { name: "mcp-demo", changes: { description: "MCP로 추가함" } })).updated.description === "MCP로 추가함");
  check("프로필 수정", body(await call("update_profile", { bio: "MCP 시연" })).profile.bio === "MCP 시연");
  const after = body(await call("get_portfolio", { include_contact: true }));
  check("파일에 저장됨, 다른 내용 유지", after.projects.length === before.projects.length + 1 && after.profile.name === before.profile.name);

  check("중복 이름 거부", (await call("add_project", { name: "MCP-DEMO" })).isError === true);
  check("위험한 주소 거부", (await call("update_project", { name: "mcp-demo", changes: { repo: "javascript:alert(1)" } })).isError === true);
  check("알 수 없는 항목 거부", (await call("update_profile", { password: "x" })).isError === true);
} catch (e) {
  console.error(e.message);
  failed++;
} finally {
  server.kill();
  server.on("exit", () => rmSync(folder, { recursive: true, force: true }));
  process.exitCode = failed ? 1 : 0;
}
