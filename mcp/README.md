# 포트폴리오 MCP 서버 (시연용)

AI 도구에서 대화로 `data.js`를 읽고 편집합니다. Node.js만 있으면 되고 설치할 패키지는 없습니다.

## 동작 확인

    node mcp/demo.mjs

임시 사본으로 시험하므로 원본 `data.js`는 바뀌지 않습니다.

## Claude Code에 연결

    claude mcp add portfolio -- node "C:/Users/내계정/.../포트폴리오/mcp/server.mjs"

`claude` 안에서 `/mcp`를 입력해 연결 상태를 확인합니다.

## Claude Desktop에 연결

설정 → 개발자 → 구성 편집에서 `claude_desktop_config.json`에 추가한 뒤 앱을 다시 시작합니다.

    {
      "mcpServers": {
        "portfolio": {
          "command": "node",
          "args": ["C:/Users/내계정/.../포트폴리오/mcp/server.mjs"]
        }
      }
    }

## 도구

| 이름 | 기능 |
|---|---|
| `get_portfolio` | 전체 읽기 (이메일·전화번호는 `include_contact`일 때만) |
| `search_projects` | 프로젝트 검색 |
| `add_project` | 프로젝트 추가 |
| `update_project` | 프로젝트 수정 |
| `update_profile` | 프로필 수정 |

## 주의

- 수정하기 직전 내용은 `data.backup.js`에 저장됩니다. 마지막 한 번만 보관합니다.
- 수정 후에는 열려 있는 `index.html`, `edit.html`을 새로고침하세요. 이전에 열어둔 편집기에서 저장하면 MCP 변경 내용을 덮어씁니다.
- 다른 파일을 대상으로 하려면 환경 변수 `PORTFOLIO_DATA`에 경로를 지정합니다. 이 파일은 실행해서 읽으므로 직접 관리하는 파일만 지정하세요.
- `data.backup.js`에는 개인 정보가 있으니 웹에 올리지 마세요.
