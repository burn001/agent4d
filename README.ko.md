# Agent4D

[![Agent4D 시연: 흐름, Planet, 복셀 오피스, 복셀 연구소, 폴리 스튜디오, 프롬프트 근접, 라이트 테마(누르면 30초 소개 영상)](docs/media/demo.gif)](https://github.com/burn001/agent4d/releases/download/v0.7.12/agent4d-intro-v0.7.12.mp4)

**Agent4D — 코딩 에이전트를 3D 공간 + 시간으로**

*외로운 바이브코더의 친구*

> 영문 README가 정본입니다(English is canonical). 이 문서는 [README.md](README.md)의 한국어 번역본이며, 내용이 다르면 영문을 따릅니다.

[![GitHub stars](https://img.shields.io/github/stars/burn001/agent4d?style=social)](https://github.com/burn001/agent4d/stargazers) [![version](https://img.shields.io/github/v/release/burn001/agent4d?label=version)](CHANGELOG.md) [![license](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

[English](README.md) · **한국어**

Claude Code 에이전트가 지금 무엇을 하는지 브라우저 3D 화면으로 실시간 보여 주고, 나중에 다시 재생합니다. Agent4D 는 메인 에이전트와 서브에이전트, 워크플로 에이전트, 안에서 띄운 `claude -p` 실행, 백그라운드 셸·모니터를 하나의 살아 있는 트리로 그리는 로컬·읽기 전용 뷰어입니다. 공간 3차원에 실시간 스트리밍·재생이라는 시간 축을 더했습니다. 명령줄 도구 이름은 `agent4d` 이고, 예전 이름 `ccviz` 도 그대로 동작합니다.

▶ **[30초 소개 영상 보기(MP4)](https://github.com/burn001/agent4d/releases/download/v0.7.12/agent4d-intro-v0.7.12.mp4)**

## 빠른 시작

**Node.js 22.18 이상**과 Claude Code 를 쓰는 PC 면 됩니다(`~/.claude/projects/` 아래 세션 기록을 읽습니다). `npm install` 할 것은 없습니다.

```bash
git clone https://github.com/burn001/agent4d
node agent4d/bin/agent4d.mjs start    # 로컬 링크 출력: http://127.0.0.1:7788/?t=<토큰>
```

출력된 링크를 브라우저로 여세요. Claude Code 에게 "agent4d 열어" 라고 시키려면 함께 든 스킬을 설치합니다: [Claude Code 에서 쓰기(스킬)](#claude-code-에서-쓰기스킬). 아직 Claude Code 기록이 없으면 클론 안에서 `npm run demo` 로 먼저 볼 수 있습니다([실행](#실행)).

## 왜 쓰나

- **모든 에이전트가 지금 하는 일** — 메인 에이전트·서브에이전트·워크플로 에이전트·안에서 띄운 `claude -p` 실행을 하나의 살아 있는 트리로, 각자 옆에 지금 쓰는 도구까지.
- **재생** — 지난 세션·진행 중인 세션을 0.5～32배속으로, 쉬는 구간은 줄여서.
- **로컬·읽기 전용** — Claude Code 가 이미 쓰는 기록을 읽기만 하고, 선택 기능인 원격 링크를 켜지 않는 한 아무것도 올리지 않습니다.
- **의존성 거의 없음** — 서버·CLI 는 Node 내장 모듈만 씁니다.
- **다섯 가지 표현** — 흐름·Planet·복셀 오피스·복셀 연구소·폴리 스튜디오, 3D. 흐름·Planet 은 저사양 PC 용 가벼운 2D 도 있습니다.

<!-- 소개 영상(20～30초, H.264): agent4d-intro.mp4 를 GitHub 댓글·릴리스 편집 창에 끌어다 놓은 뒤, 나온 user-attachments 주소를 이 자리에 한 줄로 붙이면 플레이어로 보입니다. -->

> **비공식 프로젝트입니다.** Agent4D 는 Anthropic 이 만들거나 보증·지원하는 도구가 아닙니다. "Claude", "Claude Code" 는 Anthropic, PBC 의 상표이며, 여기서는 이 도구가 무엇과 함께 동작하는지 설명하는 데만 씁니다.

## 표현

### 흐름(Flow)

기본 표현입니다. 육각 노드, 끝이 가늘어지는 곡선 빔, 빔을 따라 흐르는 패킷.

| 움직이는 화면 | 다크 | 라이트 |
|---|---|---|
| ![흐름 루프: 작업 대상 층에서 편집·push](docs/media/flow.gif) | ![전체 프로젝트, 흐름, 다크](docs/screenshots/flow-dark.png) | ![세션 하나, 흐름, 라이트, 작업 대상 층](docs/screenshots/flow-light.png) |

### Planet

메인 에이전트는 자이로 뚜르비용입니다. 면취한 스틸 브리지 케이지가 고정된 금빛 4번 휠 위를 돌고, 케이지의 이스케이프 피니언이 그 휠 위를 구르며 박마다 째깍 끊어 돌고, 기운 안쪽 케이지 속에서 밸런스 휠이 진동합니다. 서브에이전트는 더 단순한 케이지를 두른 행성이고, 프로젝트마다 둥근 궤도계로 그립니다.

| 움직이는 화면 | 다크 | 라이트 |
|---|---|---|
| ![Planet 루프: 카메라가 메인으로 옮겨 간 뒤 작업 장면](docs/media/planet.gif) | ![세션 하나, Planet, 다크 — 뚜르비용 메인](docs/screenshots/planet-dark.png) | ![전체 프로젝트, Planet, 라이트 — 원형 궤도계 섬](docs/screenshots/planet-light.png) |

### 복셀 오피스

에이전트가 책상·서가·단말 앞의 사무실 직원으로 일합니다.

| 움직이는 화면 | 다크 | 라이트 |
|---|---|---|
| ![복셀 루프: 일하는 팀장과 직원들](docs/media/voxel.gif) | ![전체 프로젝트, 복셀 오피스, 다크](docs/screenshots/voxel-dark.png) | ![세션 하나, 복셀 오피스, 라이트](docs/screenshots/voxel-light.png) |

### 복셀 연구소

둥근 연구동입니다. 작업 중인 파일은 가운데 플랫폼에, 백그라운드 작업은 둘레 고리의 기자재로, 서브에이전트는 플랫폼을 향한 말굽 책상에, 메인 에이전트는 높은 브리지에 있습니다. 전체 보기에서는 프로젝트마다 연구동이 하나씩 서고, 쉬는 연구동은 돔으로 덮입니다.

| 움직이는 화면 | 다크 | 라이트 |
|---|---|---|
| ![복셀 연구소 루프: 가운데 플랫폼에서 편집·새 파일 출력](docs/media/lab.gif) | ![세션 하나, 복셀 연구소, 다크 — 고리의 기자재, 브리지의 메인](docs/screenshots/lab-dark.png) | ![전체 프로젝트, 복셀 연구소, 라이트 — 프로젝트마다 연구동, 쉬는 곳은 돔](docs/screenshots/lab-light.png) |

### 폴리 스튜디오

복셀 오피스와 같은 사무실에서 다른 직원들이 일합니다. 에이전트마다 동물 주민 하나로, 25종이 저마다 체형·걸음새·옷차림·습관이 다릅니다. 읽을 때는 서가로 걸어가고, 일을 마치면 팀장에게 서류를 가져가고, 쉴 때는 수다를 떨고, 오류를 만난 동료는 토닥여 줍니다. 사람 직원이 좋으면 ⚙ → 폴리 스튜디오 → `직원: 사람` 을 고르십시오(또는 `&cast=people`). 다크 테마에서는 일하는 책상마다 스탠드가 켜집니다. 표현 메뉴나 `&view=studio` 로 엽니다.

| 동물, 다크 | 사람, 라이트 |
|---|---|
| ![세션 하나, 폴리 스튜디오, 다크 — 스탠드를 켠 책상의 동물 직원들](docs/screenshots/studio-dark.png) | ![세션 하나, 폴리 스튜디오, 라이트 — 사람 직원들](docs/screenshots/studio-light.png) |

| 메인 옆 콘솔로 그린 나 | Planet 아래 작업 대상 층 | 저사양용 2D |
|---|---|---|
| ![사용자 콘솔과 상세 카드: 나에게 온 질문·최근 메시지·마지막 최종 답변](docs/screenshots/user-console-dark.png) | ![편집·새 파일·push 장면](docs/screenshots/work-targets-planet-dark.png) | ![흐름 2D](docs/screenshots/flow-2d-dark.png) |

_스크린샷과 움직이는 화면은 모두 내장 가짜 데이터(`?mock=1&lang=en`)로 찍었습니다. 프로젝트 이름과 라벨은 지어낸 것입니다. 한국어 화면은 `lang=ko` 또는 한국어 브라우저에서 볼 수 있습니다._

## 목차

- [빠른 시작](#빠른-시작)
- [왜 쓰나](#왜-쓰나)
- [표현](#표현)
- [기능](#기능)
- [요구 사항](#요구-사항)
- [설치](#설치)
- [실행](#실행)
- [Claude Code 에서 쓰기(스킬)](#claude-code-에서-쓰기스킬)
- [업데이트](#업데이트)
- [배경음악](#배경음악)
- [원격 접속(선택)](#원격-접속선택)
- [사용 한도 게이지(옵트인)](#사용-한도-게이지옵트인)
- [Interactive 패널(옵트인, 기본 꺼짐)](#interactive-패널옵트인-기본-꺼짐)
- [보안·개인정보 주의](#보안개인정보-주의)
- [구성](#구성)
- [자주 묻는 질문·문제 해결](#자주-묻는-질문문제-해결)
- [개발](#개발)
- [크레딧](#크레딧)
- [라이선스](#라이선스)

## 기능

서버는 Claude Code 가 이미 `~/.claude/projects/` 아래에 남기는 transcript(와 백그라운드 작업 출력 파일)를 따라 읽고, 요약한 이벤트를 Server-Sent Events 로 브라우저에 보냅니다. 그 파일들에는 아무것도 쓰지 않습니다.

- **표현 다섯 가지.** **흐름(Flow)**(기본: 육각 노드·곡선 빔·빔을 따라 흐르는 패킷), **Planet**(메인은 기계 행성, 서브에이전트는 가스 거인·용암·얼음·고리·쌍성·혜성 등 여덟 가지 행성, 노드마다 자기 궤도와 위성이 돌고 일할 때 빨라짐, 도구 홀로그램은 궤도 링에서 투사, 프로젝트는 둥근 궤도계), **복셀 오피스**(에이전트가 책상·서가·단말로 오가는 사무실 직원, 메인 에이전트의 눈으로 보기도 가능), **복셀 연구소**(둥근 연구동: 가운데 플랫폼에 작업 대상, 둘레 고리에 백그라운드 작업 기자재, 플랫폼을 향한 말굽 책상에 서브에이전트, 뒤쪽 높은 브리지에 메인 에이전트), **폴리 스튜디오**(같은 사무실에서 동물 주민 25종 또는 작은 사람 직원이 일함). 모든 표현은 **3D** 이고, 흐름·Planet 에는 저사양용 **2D** 도 있습니다. WebGL 이 없으면 2D 로 자동 전환합니다.
- **전체 또는 한 프로젝트.** 첫 화면은 이 PC 의 모든 활성 Claude Code 세션을 프로젝트마다 섬(또는 건물)으로 보여 주고, 카메라가 활동 중인 곳을 자동으로 돕니다. 사이드 패널에서 프로젝트나 세션 하나로 좁힐 수 있습니다.
- **장면 속의 나.** 메인 에이전트마다 작은 **사용자 콘솔**이 있습니다(흐름: 섬 위 단말, Planet: 지상 관제소, 복셀 오피스: 사무실 벽 의뢰인 스크린). 평소에도 마지막으로 보낸 말의 첫 몇 단어와 지금 상태("메인 작업 중 · 2분", "5분 전 답함", "나에게 질문 · 선택지 3")를 보여 주고, 메시지는 금빛 빔으로 메인에 닿고 답은 콘솔로 돌아옵니다. 마우스를 올리면 요약, 누르면 최근 메시지·나에게 온 질문·마지막 최종 답변 카드. 프롬프트를 보내면 받는 메인으로 카메라가 옮겨 갑니다(⚙ **내 입력 따라가기**, 기본 켬, 카메라를 직접 조작 중이면 건너뜀).
- **도구 실황.** 노드 옆 패널에 지금 쓰는 도구(셸·읽기·편집·검색·웹·에이전트·스킬 등)와 한 줄 요약이 뜨고, 접는 사이드 패널에 실황 텍스트가 흐릅니다.
- **재생.** 지난 세션이나 진행 중인 세션을 처음부터 0.5～32배속으로 다시 봅니다. 쉬는 구간 압축, 타임라인 스크럽, 볼거리 표시, 연속 재생을 지원합니다. Alt 를 누르고 있으면 조작부 옆에 단축키 안내가 뜹니다. 선택 사항인 읽기 전용 **보관함** 폴더에 transcript 를 남겨 두면 원본이 지워진 뒤에도 재생할 수 있습니다(`agent4d archive add`).
- **게이지.** 세션별 **컨텍스트 사용률** 게이지와 — 에이전트(메인·서브에이전트·`claude -p`)마다 자기 컨텍스트 창이 찰수록 달아오르는 모습(30% 데움·70% 과열·90% 위험, compact 하면 식음) — 옵트인 **사용 한도** 게이지(5시간·7일)가 있습니다.
- **소리**(켜기 전에는 꺼져 있음). 코드로 합성한 배경음악 65곡과, 브라우저에서 실시간 합성하는 효과음. ♪ 패널은 재생 목록(표현별·전체 곡)이고, 다음 곡 고르기는 작업 상태(기본)·무작위·순서 반복·분위기 고정·시간대별 분위기 중에서 고릅니다.
- **언어.** 웹 화면과 CLI 모두 기본은 영어이고, 한국어 로케일이면 한국어로 나옵니다. 둘 다 강제로 고를 수 있습니다([자주 묻는 질문](#자주-묻는-질문문제-해결) 참고).
- **원격 접속**(선택). Cloudflare quick tunnel 과 작은 Cloudflare Worker 로, 재시작해도 바뀌지 않는 토큰 보호 고정 링크를 만듭니다.

## 지원 하네스

지금은 **Claude Code** 만 읽습니다. 다른 에이전트 하네스(Codex CLI·Gemini CLI·OpenClaw·Hermes 등) 어댑터는 커뮤니티 PR 로 받습니다 — 표와 이슈 링크는 [영어 README](README.md#supported-harnesses), 구현 안내는 [docs/ADAPTERS.md](docs/ADAPTERS.md)(영어).

## 요구 사항

- **Node.js 22.18 이상.** 서버와 CLI 는 Node 내장 모듈만 쓰므로 로컬 사용에는 `npm install` 이 필요 없습니다.
- 데스크톱 브라우저. 3D 는 WebGL 이 필요하고 2D 는 없어도 됩니다.
- **Windows 에서만 검증했습니다.** POSIX 분기(프로세스 처리, `bin/agent4d` 셸 래퍼)는 있지만 macOS·Linux 는 아직 확인하지 못했습니다. `autostart` 는 Windows 전용(작업 스케줄러)입니다.
- 원격 접속을 쓸 때만: [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), 고정 링크까지 쓰려면 Cloudflare 계정과 `cf` CLI.
- 배경음악을 직접 만들 때만: Python 3 와 `numpy`·`lameenc`(`music/requirements.txt`).

## 설치

```bash
git clone https://github.com/burn001/agent4d.git
cd agent4d
# 선택: 배경음악(아래 참고)
gh release download --pattern "*.mp3" --dir web/assets
```

실행만 하려면 [빠른 시작](#빠른-시작)으로 충분하고, 음악 내려받기는 선택입니다. `bin/agent4d`(sh)·`bin/agent4d.cmd`(Windows)는 `node bin/agent4d.mjs` 를 부르는 얇은 래퍼라, `bin/` 을 `PATH` 에 넣으면 `agent4d` 로 바로 쓸 수 있습니다. 예전 이름 `ccviz`(`bin/ccviz`·`bin/ccviz.cmd`·`bin/ccviz.mjs`)도 별칭으로 그대로 동작합니다.

## 실행

```bash
node bin/agent4d.mjs start      # 127.0.0.1:7788 에서 서버 시작, 로컬 링크 출력
node bin/agent4d.mjs url        # 링크 다시 출력(보기 토큰 포함)
node bin/agent4d.mjs status     # 서버·터널·Worker 상태
node bin/agent4d.mjs stop       # start 가 띄운 것 모두 종료
node bin/agent4d.mjs help       # 명령·옵션 전체
```

처음 실행하면 무작위 토큰이 든 설정 파일을 만듭니다([구성](#구성) 참고). `url` 이 출력하는 링크 끝에는 `?t=<토큰>` 이 붙습니다. 한 번 접속하면 브라우저가 쿠키를 받고 주소창에서 토큰이 사라집니다.

`start` 는 따로 요청하지 않으면 로컬에만 머뭅니다. 공개 Cloudflare 터널은 `--tunnel` 을 주거나, 설정에 `"remote": true` 또는 배포된 `workerUrl` 이 있을 때만 엽니다. `--no-tunnel` 은 언제나 로컬 전용입니다. `--watch` 를 붙이면 서버가 죽었을 때 다시 띄우는 감시 프로세스도 함께 둡니다.

**Claude Code 밖에서 따로 띄운 오래 도는 작업**(분리 실행한 측정, 배치 스크립트)도 프로젝트 옆에 보이게 할 수 있습니다: `node bin/agent4d.mjs job add --log run.log [--pid N] [--pattern 정규식] [--end done.flag] [--expect 2h]`. 서버가 로그를 따라 읽어 진행률·속도·남은 시간과 함께 그립니다(실시간 전용). 관리는 `job list`·`job find`·`job rm`·`job prune`.

**내 데이터 없이 써 보기:**

```bash
npm run demo        # 합성 세션 트리 — transcript 를 읽지 않고 네트워크도 쓰지 않음
```

그다음 `http://127.0.0.1:7788/?t=<viewToken>` 을 엽니다(토큰은 설정 파일의 `viewToken`). 서버가 떠 있으면 링크에 `&mock=1`(세션 하나) 또는 `&mock=1&scope=all`(전체 프로젝트)을 붙여 내장 가짜 데이터로 화면을 움직일 수 있고, `&view=planet`·`&view=voxel`·`&view=lab` 으로 표현을 고를 수 있습니다.

## Claude Code 에서 쓰기(스킬)

레포의 `skills/agent4d/` 에 Claude Code 스킬이 들어 있습니다. 개인 스킬 폴더에 넣으면 Claude Code 에게 "open agent4d", "show my agents in 3D", "agent4d 열어줘", "agent4d 업데이트", "agent4d 꺼줘" 같은 말로 부탁할 수 있습니다. 스킬은 설치 위치를 찾고(`AGENT4D_HOME` → `~/agent4d` → `PATH` 의 `agent4d`), 필요하면 로컬 서버를 켠 뒤 링크를 보여 줍니다. 공개 터널은 사용자가 요청할 때만 엽니다.

복사보다 링크를 권합니다. 그러면 스킬이 늘 클론과 같습니다.

```bash
# macOS·Linux (클론이 ~/agent4d 일 때)
mkdir -p ~/.claude/skills && ln -s ~/agent4d/skills/agent4d ~/.claude/skills/agent4d
```

```bat
:: Windows (cmd), 클론이 %USERPROFILE%\agent4d 일 때 — 정션은 관리자 권한이 필요 없습니다
mkdir "%USERPROFILE%\.claude\skills" 2>nul
mklink /J "%USERPROFILE%\.claude\skills\agent4d" "%USERPROFILE%\agent4d\skills\agent4d"
```

그냥 복사해도 됩니다(`cp -r skills/agent4d ~/.claude/skills/`, PowerShell 은 `Copy-Item -Recurse`). 복사본이 클론과 다르면 `agent4d update` 가 갱신하고 이전 파일은 `*.bak` 으로 남깁니다.

클론이 `~/agent4d` 가 아니면 `AGENT4D_HOME` 을 그 폴더로 지정하십시오. 설치한 뒤 Claude Code 세션을 새로 시작해야 스킬이 잡힙니다.

## 업데이트

```bash
node bin/agent4d.mjs update --check   # 새 릴리스가 있는지(24시간 캐시)
node bin/agent4d.mjs update           # 할 일을 보여 주고 물은 뒤 갱신
node bin/agent4d.mjs update --yes     # 묻지 않고 갱신
```

`update` 는 git 클론에서 동작합니다. 클론에 고친 파일이 있거나, `main` 브랜치가 아니거나, `origin/main` 으로 fast-forward 할 수 없으면 이유를 말하고 멈춥니다. 그렇지 않으면 `git pull --ff-only`(태그 포함)를 하고, 복사해 둔 스킬을 갱신하고(링크면 할 일 없음), 서버가 떠 있었으면 같은 옵션으로 다시 띄웁니다. git 클론이 아닌 설치본에는 Releases 페이지만 안내합니다. `origin` 이 이 저장소가 아닌 클론(포크·개발 클론)은 건드리지 않습니다.

서버는 켜질 때와 그 뒤 하루에 한 번 새 릴리스를 확인합니다(결과는 `update-check.json` 에 캐시). 새 버전이 있으면 ⚙ 메뉴의 버전 옆에 작은 점과 "새 버전 vX.Y.Z" 링크(릴리스 페이지)가 나옵니다. 스킬을 설치했다면 Agent4D 를 열 때 Claude Code 도 새 버전을 알려 주고, 갱신 전에 묻습니다(`AGENT4D_AUTO_UPDATE=1` 이면 묻지 않고 갱신).

확인을 끄려면 `config.json` 에 `"updateCheck": false` 를 넣거나 환경 변수 `AGENT4D_NO_UPDATE_CHECK=1` 을 정하십시오. 그러면 네트워크 요청이 전혀 없습니다.

## 배경음악

65곡(`bgm-aurora.mp3`, `bgm-bossa.mp3`, `bgm-caper.mp3`, `bgm-centrifuge.mp3`, `bgm-chillhop.mp3`, `bgm-circuit.mp3`, `bgm-city.mp3`, `bgm-cleanroom.mp3`, `bgm-collider.mp3`, `bgm-comet.mp3`, `bgm-coolant.mp3`, `bgm-copier.mp3`, `bgm-cursor.mp3`, `bgm-datalog.mp3`, `bgm-dawn.mp3`, `bgm-deadline.mp3`, `bgm-deepfield.mp3`, `bgm-deephouse.mp3`, `bgm-drive.mp3`, `bgm-dubroom.mp3`, `bgm-espresso.mp3`, `bgm-filingwaltz.mp3`, `bgm-fivetubes.mp3`, `bgm-funk.mp3`, `bgm-gelrun.mp3`, `bgm-glacier.mp3`, `bgm-gravity.mp3`, `bgm-hotfix.mp3`, `bgm-hyperspace.mp3`, `bgm-ionstorm.mp3`, `bgm-jazz.mp3`, `bgm-liquid.mp3`, `bgm-lofi.mp3`, `bgm-mambo.mp3`, `bgm-meeting.mp3`, `bgm-microscope.mp3`, `bgm-nebula.mp3`, `bgm-orbit.mp3`, `bgm-oscillo.mp3`, `bgm-overclock.mp3`, `bgm-pantry.mp3`, `bgm-parkbench.mp3`, `bgm-pentameter.mp3`, `bgm-petri.mp3`, `bgm-pulsar.mp3`, `bgm-pulse.mp3`, `bgm-queue.mp3`, `bgm-rainwindow.mp3`, `bgm-reactor.mp3`, `bgm-refactor.mp3`, `bgm-satellite.mp3`, `bgm-spectro.mp3`, `bgm-sprint.mp3`, `bgm-stack.mp3`, `bgm-stardust.mp3`, `bgm-sunlitdesk.mp3`, `bgm-supernova.mp3`, `bgm-swing.mp3`, `bgm-teatime.mp3`, `bgm-tidelock.mp3`, `bgm-titration.mp3`, `bgm-typewriter.mp3`, `bgm-uplift.mp3`, `bgm-warp.mp3`, `bgm.mp3`, 곡당 약 4.6MB)은 레포가 아니라 [최신 릴리스](https://github.com/burn001/agent4d/releases/latest) 자산으로 올려 두었습니다. `web/assets/` 에 넣으면 됩니다. 없어도 화면은 그대로 동작하고 음악만 나오지 않습니다(효과음은 나옴).

```bash
# 클론 안에서 GitHub CLI 로
gh release download --pattern "*.mp3" --dir web/assets

# 또는 curl 로 한 곡씩
curl -L -o web/assets/bgm-lofi.mp3 https://github.com/burn001/agent4d/releases/latest/download/bgm-lofi.mp3
```

직접 만들 수도 있습니다. 결과는 결정적이며 곡당 약 2～4분, 메모리 최대 1.5GB 가 듭니다.

```bash
python -m pip install -r music/requirements.txt
python music/compose.py                                   # web/assets/bgm.mp3
python music/compose_lofi.py --out <tmp>/bgm-lofi.mp3     # jazz, city, chillhop, dawn … 도 같은 방식
python music/tracks.py copy lofi --from <tmp>             # mp3 + json 을 web/assets/ 로 복사
```

자세한 내용은 `music/README.md` 를 보십시오.

## 원격 접속(선택)

모두 **자기 Cloudflare 계정**에서 동작합니다. 이 레포에는 공용 배포를 가리키는 값이 없습니다.

```
브라우저 ─▶ https://cc-agent-viz.<내 subdomain>.workers.dev/?t=<토큰>   (고정 링크)
             Worker: 토큰 확인 → 쿠키 → KV 에서 현재 origin 조회 → 프록시(SSE 스트리밍)
               ─▶ https://<무작위>.trycloudflare.com                   (quick tunnel, 재시작마다 바뀜)
                    ─▶ 릴레이 :7789 ─▶ 서버 :7788 (127.0.0.1)
```

1. `cloudflared` 를 설치합니다. Windows 기본 경로는 `C:/Program Files (x86)/cloudflared/cloudflared.exe` 이고, 다른 OS 는 `PATH` 에서 찾습니다. 설정의 `cloudflaredPath` 로 바꿀 수 있습니다.
2. Cloudflare `cf` CLI 를 설치하고 로그인합니다(`cf auth login`). Worker 설정은 `cloudflare/cloudflare.config.ts` 에 있고 Wrangler 파일은 쓰지 않습니다.
3. `node bin/agent4d.mjs deploy` — KV 네임스페이스를 만들거나 재사용하고, Worker(이름은 `workerName`, 기본 `cc-agent-viz`)를 배포하고, `VIEW_TOKEN`·`ADMIN_SECRET` 시크릿을 넣고, 내 `workers.dev` 주소를 설정에 저장합니다. KV 네임스페이스 ID 는 배포 때만 넘기고 레포에 쓰지 않습니다.
4. `node bin/agent4d.mjs start --tunnel --watch` — 서버·릴레이·터널을 띄우고 터널 주소를 Worker 에 등록하며, 끊기면 다시 띄우고 재등록하는 감시 프로세스를 둡니다. `deploy` 가 `workerUrl` 을 저장한 뒤에는 그냥 `start` 해도 원격으로 엽니다. 로컬에만 두려면 설정에 `"remote": false` 를 넣거나 `--no-tunnel` 을 주십시오.
5. `node bin/agent4d.mjs rotate-token` — 보기 토큰을 새로 만들고 Worker 시크릿을 바꿉니다. 예전 링크는 열리지 않습니다.

쓸 만한 옵션: `start --project <인코딩된 프로젝트 폴더>` 는 링크로 볼 수 있는 범위를 프로젝트 하나로 줄이고, `start --session <id>` 는 링크를 세션 하나에 고정합니다.

### 범위 제한 공유 링크

다른 사람에게 한 프로젝트에서 에이전트가 일하는 모습을 정해진 기간 동안만 보여 주려면, 보기 토큰을 건네지 말고 공유 링크를 따로 발급하십시오. 위의 원격 구성(배포된 Worker 와 떠 있는 터널)이 있어야 하며, PC 나 서버가 꺼지면 링크도 열리지 않습니다.

```bash
node bin/agent4d.mjs share create --alias demo-week --project /path/to/project --days 7   # --hours·--minutes·--expires <시각>·--name·--embed <출처> 도 가능
node bin/agent4d.mjs share list                 # 별칭·범위·발급/만료 시각·잠금·상태
node bin/agent4d.mjs share url <별칭|id>         # 유효한 링크 다시 출력
node bin/agent4d.mjs share revoke <별칭|id>      # 서버가 바로 거부하고 Worker 에서도 지움
node bin/agent4d.mjs share set <별칭|id> --replay <세션>@<시각> [--until <시각>] [--speed 4] [--loop]   # 열면 재생(--replay off = 실시간)
node bin/agent4d.mjs share set <별칭|id> --redact details   # 또는 full(기본)
node bin/agent4d.mjs share set <별칭|id> --embed https://you.github.io,file:   # 이 사이트들이 iframe 으로 띄울 수 있게(--embed off = 없음)
```

- 링크마다 토큰과 기한이 따로 있고, Worker 와 로컬 서버가 둘 다 기한을 확인합니다. 기한이 지나거나 폐기하면 열린 스트림도 끊깁니다.
- 링크로는 그 프로젝트의 세션만 보입니다. 서버가 내보내기 전에 내용을 뺍니다. 기본 잠금 `full` 은 경로·명령·도구 입출력·프롬프트·답변·제목·패널 글 없이 움직임(노드·상태·시각·도구 종류)만 보여 주고, `details` 잠금은 프로젝트·세션 제목, 서브에이전트 설명, 스킬 이름, 도구 호출마다 일반 문장 한 줄을 더 보여 주되 그 안의 경로·명령·코드·커밋 해시·이름·이메일은 자리표시로 바꿉니다.
- 실황·Interactive·사용 한도·메모리 게이지·보관함·원격 조작은 공유 링크에서 거부됩니다.
- `--replay` 를 주면 링크를 열었을 때 세션의 정해 둔 구간을 재생합니다(반복 가능). 보는 사람은 실시간 보기로 바꿀 수 있습니다.
- `--expires <시각>` 은 `--days`/`--hours`/`--minutes` 대신 만료 시각을 정확히 정합니다(ISO, 오프셋이 없으면 KST 로 읽음).
- `--embed <출처>` 를 주면 적어 둔 사이트가 링크를 `<iframe>`(예: 슬라이드)으로 띄울 수 있습니다. Worker 와 서버가 그 링크에 `Content-Security-Policy: frame-ancestors` 를 보내고(`*` 하나만은 거부), 다른 사이트의 iframe 안에서는 토큰을 분할(partitioned) 쿠키에 둡니다. 이 옵션이 없는 링크는 여전히 iframe 에 넣을 수 없습니다. 업그레이드 뒤 `agent4d deploy` 를 한 번 돌려 Worker 를 갱신하십시오. URL 에 `&theme=dark`·`light`·`auto` 를 붙이면 그 접속에서만 테마를 고릅니다(iframe 의 저장소는 브라우저와 따로입니다).

## 사용 한도 게이지(옵트인)

5시간·7일 한도 게이지는 작은 수집기가 채웁니다. 수집기는 `~/.claude/.credentials.json` 의 Claude Code OAuth 액세스 토큰으로 `https://api.anthropic.com/api/oauth/usage` 를 부릅니다. **문서화되지 않은 비공식 엔드포인트**라 언제든 바뀌거나 막힐 수 있습니다.

- 180초마다(사용률 80% 이상이면 60초) 조회하고, 결과는 60초 캐시하며, 토큰을 갱신하지 않습니다.
- 브라우저로는 사용률과 재설정 시각만 보냅니다. 토큰은 로그에 남기거나 다른 곳으로 보내지 않습니다.
- User-Agent 는 `agent4d/<버전>` 으로 밝힙니다.

**기본은 꺼져 있습니다.** 켜려면 `node bin/agent4d.mjs start --limits` 를 한 번 실행합니다. 설정에 `"limits": { "source": "oauth" }` 가 저장됩니다(이미 떠 있는 서버는 `stop` 후 `start`). 다시 끄려면 `start --no-limits`. `node bin/agent4d.mjs limits --once` 로 명령줄에서 한 번만 조회할 수도 있습니다. 판단은 각자에게 맡깁니다.

## Interactive 패널(옵트인, 기본 꺼짐)

사이드 패널을 **실황**에서 **대화(Interactive)** 로 바꿀 수 있습니다. 떠 있는 Claude Code 세션을 고르고(고른 노드를 따라감) 메시지를 쓰면, 그 세션의 대화 전체(터미널·Claude 앱에서 넣은 프롬프트, 다른 세션이 보낸 메시지, 응답)가 아래에 이어서 나옵니다. Agent4D 가 모델을 직접 띄우지는 않습니다. 이미 떠 있는 세션에 Claude Code 의 로컬 교차 세션 수신함으로 메시지를 넘길 뿐입니다. 세션이 내 답을 기다리면 패널 머리의 「입력 대기」 배지로 그 카드에 바로 갈 수 있습니다.

> **주의.** 승인된 기기를 쓸 수 있는 사람은 누구나 내 세션에 글을 넣을 수 있고, 그 세션은 이 PC 에서 도구를 실행할 수 있습니다. 내 기기만 승인하고, 다 쓰면 취소하십시오.

- **기본은 꺼져 있습니다.** `node bin/agent4d.mjs interact on`(끄기는 `off`)으로 켭니다. 꺼져 있으면 등록도 전송도 하지 않습니다.
- **승인된 기기만.** 브라우저가 처음 Interactive 를 열면 기기 키를 만들고(개인키는 브라우저 밖으로 나가지 않음) `푸른하늘의고양이` 같은 별칭으로 *승인 대기*가 됩니다. PC 에서 `interact allow <별칭>` 으로 승인하고, `interact list`·`revoke`·`remove` 로 관리합니다. 모든 요청은 기기 키 서명과 보기 토큰을 함께 요구하며, 승인은 그 PC 에서만 할 수 있습니다(터널 경유 불가).
- **감사 기록.** 등록·승인과 보낸 메시지마다(시각·기기·대상 세션·앞 80자) `~/.cc-agent-viz/interact/audit.jsonl` 에 남깁니다(`interact audit`).
- **질문창·계획 승인·권한 확인 창에 답하기.** 세션이 Remote Control(claude.ai/code)에 연결돼 있으면, 승인된 기기는 Interactive 패널에서 그 세션의 질문창(AskUserQuestion, 기타(직접 입력)·복수 선택 포함)에 답하고, 계획을 승인·거부하고, 도구 호출 한 번을 허용·거부할 수 있습니다. 답은 Claude 앱이 답하는 것과 같은 길, 곧 그 세션의 Remote Control 연결로 들어가므로 터미널의 창도 그 답으로 닫히며, 먼저 들어간 답이 쓰입니다. 이때 이 PC 의 Claude 로그인(`~/.claude/.credentials.json`)을 씁니다. 토큰은 갱신하지 않고, 로그에 남기지 않으며, Anthropic API 말고는 어디에도 보내지 않습니다. '항상 허용' 규칙은 저장하지 않고, 위험한 명령(삭제·force push·`reset --hard`·내려받은 것을 셸로 바로 실행 등)은 두 번 눌러야 하며 서버가 다시 확인합니다. 답할 때마다 감사 기록에 남깁니다. 공개되지 않은 Claude Code 인터페이스를 쓰므로 이후 판에서 동작하지 않을 수 있으며, 대기 카드마다 Claude 앱의 그 세션으로 가는 링크도 붙습니다. Remote Control 이 없는 세션에는 메시지만 보낼 수 있고, 그 메시지는 터미널에서 창에 답한 뒤에 도착합니다.
- **비공식 규약.** 수신함 형식은 Claude Code 내부 규약이라(2.1.318 에서 확인) 바뀔 수 있으며, 형식이 맞지 않으면 보내지 않습니다. 권한 확인을 건너뛰는 모드로 도는 세션은 `crossSessionInbound` 설정이 따로 없으면, 그 세션 터미널에서 승인할 때까지 메시지를 보류합니다.

## 보안·개인정보 주의

링크를 남과 나누기 전에 꼭 읽어 주십시오.

- **화면에 세션 내용이 나옵니다.** 프롬프트, 어시스턴트 메시지, 파일 경로, 셸 명령과 출력이 (요약·잘림을 거쳐도) 실제 내용 그대로 보입니다. 유효한 링크를 가진 사람은 누구나 볼 수 있습니다.
- **잠금은 토큰 하나뿐입니다.** 모든 요청에 보기 토큰(쿼리 `t`, 쿠키, `X-CCVIZ-Token` 헤더)이 필요하며 localhost 도 예외가 없습니다. `?t=` 가 든 링크는 비밀번호처럼 다루고 대화방·이슈·스크린샷에 붙이지 마십시오. 새어 나갔다면 `rotate-token` 을 실행하십시오.
- **공유 링크는 덜 보여 줍니다.** [범위 제한 공유 링크](#범위-제한-공유-링크)는 프로젝트 하나만 보고, 기한이 지나면 스스로 닫히며, 서버에서 내용을 뺍니다. 남에게는 보기 토큰 대신 이 링크를 주십시오.
- **기본으로 모든 프로젝트가 보입니다.** `project`(또는 `start --project`)를 정하지 않으면 토큰을 가진 사람이 이 PC 의 모든 Claude Code 세션을 고를 수 있습니다. 남에게 링크를 줄 때는 먼저 프로젝트 하나로 제한하십시오.
- **기본은 로컬 전용입니다.** 서버는 `127.0.0.1` 에만 바인드합니다. 인터넷 노출은 직접 켜는 선택 기능(터널·Worker: `--tunnel`, `"remote": true`, 배포된 Worker)으로만 일어납니다.
- **읽기 전용입니다(Interactive 를 켜지 않는 한).** 서버는 transcript 와 작업 출력을 읽기만 합니다. 선택 기능 [Interactive 패널](#interactive-패널옵트인-기본-꺼짐)만 예외로, 켜면 승인된 기기가 떠 있는 세션에 메시지를 넣을 수 있고, Remote Control 에 연결된 세션이면 질문창·계획 승인·권한 확인 창에 답할 수도 있습니다(위 참고). 보관함 기능은 내가 고른 보관 폴더에만, `agent4d archive add` 를 실행할 때만 씁니다.
- **마스킹은 최선의 노력입니다.** 모든 글은 `server/redact.mjs` 를 거쳐 API 키·Bearer 토큰·JWT·PEM·URL 속 자격 증명·`password=` 꼴·이메일·전화·주민번호 꼴·긴 무작위 문자열을 가립니다. thinking 내용과 도구 입력 전문은 보내지 않습니다. `"privacy": "minimal"` 이면 더 적게 보냅니다. 그래도 모든 것을 잡지는 못하니 민감한 작업에는 기대지 마십시오.
- **토큰은 로그 파일에 남지 않습니다.** 토큰이 든 링크는 콘솔에만 출력합니다.
- **업데이트 확인.** 서버와 `agent4d update --check` 는 하루에 많아야 한 번 GitHub API(`api.github.com/repos/burn001/agent4d/releases/latest`)에 인증 없는 요청을 하나 보냅니다. 그 밖에는 보내지 않습니다. 세션 데이터·경로·토큰·식별자 없이 보통의 HTTP 헤더(`User-Agent: agent4d/<버전>`)만 갑니다. 끄려면 `"updateCheck": false` 또는 `AGENT4D_NO_UPDATE_CHECK=1`.

## 구성

상태와 비밀은 레포 밖 `~/.cc-agent-viz/` 에 둡니다(폴더 이름은 당분간 예전 이름을 유지합니다). 예전 버전을 써서 `~/.cc-session-viz/` 가 이미 있으면 그 폴더를 계속 씁니다. 다른 폴더를 쓰려면 `CCVIZ_HOME` 을 정하십시오. OS 가 허용하면 소유자만 읽고 쓸 수 있게 만듭니다.

| 파일 | 내용 |
|---|---|
| `config.json` | `viewToken`, `adminSecret`, `port`(7788), `privacy`(`summary`/`minimal`), `project`, `linkSession`, `remote`(`true`/`false`, 없으면 `workerUrl` 이 있을 때만 원격), `cloudflaredPath`, `tunnelProtocol`(`http2`), `workerName`(`cc-agent-viz`), `workerUrl`, `kvNamespaceId`, `limits{ source: off(기본)/oauth/auto/statusline, … }`, `overviewMaxRoots`, `archiveDir`, `serviceScripts`, `updateCheck`(기본 `true`, `false` 면 업데이트 확인 안 함) |
| `usage-cache.json` | 마지막 사용 한도 값(사용률·재설정 시각만) |
| `update-check.json` | 마지막 업데이트 확인: 시각, 설치·최신 버전, 릴리스 링크, 한 줄 요약 |
| `state.json` | 서버·릴레이·터널·감시 프로세스 ID, 현재 터널 주소 |
| `logs/` | `server.log`, `relay.log`, `cloudflared.log`, `watch.log` |

Claude Code 데이터는 `~/.claude`(또는 `CLAUDE_CONFIG_DIR`)에서 읽습니다. 보관함 폴더는 `archiveDir`, `CCVIZ_ARCHIVE`, `--dir` 로 정하며 기본값은 없습니다.

`serviceScripts` 는 '작업 대상' 층에서 내 보조 스크립트를 외부 서비스로 표시하게 합니다. 예: `[{ "pattern": "my-mail-cli\\.mjs", "name": "Mail" }]`(`node`·`python`·`bash` 인자에 대소문자 무시 정규식으로 맞춤). 잘 알려진 CLI(`gws`, `aws`, `gcloud`, `cf`, `docker` 등)는 설정 없이 알아봅니다.

## 자주 묻는 질문·문제 해결

**화면이 비어 있거나 세션을 기다린다고 나옵니다.**
Claude Code 가 `~/.claude/projects/` 에 기록한 세션만 보입니다. Claude Code 세션을 시작하거나 이어 가면 몇 초 안에 나타납니다. Claude Code 데이터가 다른 곳에 있으면 `start` 전에 `CLAUDE_CONFIG_DIR` 을 정하십시오.

**"401" 또는 "unauthorized" 가 나옵니다.**
링크에 보기 토큰이 있어야 합니다. `node bin/agent4d.mjs url` 로 받은 링크를 한 번 열면 브라우저가 쿠키를 받습니다. `rotate-token` 뒤에는 예전 링크와 쿠키가 모두 막힙니다.

**7788 포트를 이미 쓰고 있습니다.**
`start --port 7790` 처럼 바꾸거나 설정의 `port` 를 고치십시오. `status` 는 `agent4d` 가 띄운 것을, `stop` 은 그것을 끕니다.

**3D 가 비거나 검거나 아주 느립니다.**
상단 바의 3D/2D 단추로 2D 로 바꾸십시오(링크에 `&dim=2d` 를 붙여도 됨). 2D 는 흐름·Planet 에만 있고, 복셀 오피스·복셀 연구소·폴리 스튜디오는 3D 만 됩니다. three.js 는 jsDelivr CDN 에서 받으므로 CDN 이 막힌 망에서는 2D 만 동작합니다.

**음악이 나오지 않습니다.**
MP3 파일은 레포에 없습니다. [배경음악](#배경음악)을 보십시오. 또 브라우저는 페이지를 한 번 누르기 전까지 소리를 막으니, 소리를 켠 뒤 화면을 한 번 눌러 주십시오.

**사용 한도 게이지가 비어 있습니다.**
기본은 꺼져 있습니다. `start --limits` 로 켜고, Claude Code 에 구독 계정으로 로그인했는지 확인하십시오(수집기는 `~/.claude/.credentials.json` 을 읽음). 비공식 엔드포인트라 동작하지 않을 수도 있습니다.

**언어를 바꾸려면?**
웹 화면: ⚙ 설정 메뉴의 언어 줄, 또는 링크에 `?lang=en`·`?lang=ko`. CLI: `--lang en|ko` 또는 환경 변수 `CCVIZ_LANG`. 없으면 `LC_ALL`·`LC_MESSAGES`·`LANG`, 그다음 시스템 로케일로 정하고 마지막 기본은 영어입니다.

**내 데이터를 어딘가로 보내나요?**
기본 로컬 모드에서는 보내지 않습니다. 선택 기능인 원격 모드만 내 Cloudflare 터널·Worker 를 거쳐 화면 스트림을 보내고, 옵트인 사용 한도 수집기만 (내 사용량을 읽으려고) Anthropic API 를 부릅니다.

**Claude Code 와 같이 돌려도 안전한가요?**
네. Claude Code 가 쓰는 파일을 읽기만 하고 고치지 않으며, Claude Code 프로세스와 통신하지 않습니다.

## 개발

```bash
npm test            # server/·web/ 의 node --test
```

코드 주석은 대부분 한국어입니다. 버그 제보와 풀 리퀘스트를 환영합니다. OS·Node 버전·브라우저를 적어 주시고, `?t=` 가 든 링크는 절대 붙이지 마십시오.

## 크레딧

- **흐름(Flow)** 표현의 시각 언어(짙은 남색 공간, 육각 노드, 끝이 가는 곡선 빔, 혜성 같은 패킷, 말풍선)는 [patoles/agent-flow](https://github.com/patoles/agent-flow)(Apache-2.0)를 참고했습니다. 이 프로젝트와 관계는 없습니다.
- [three.js](https://threejs.org/) r170(MIT) — 실행 시 jsDelivr CDN 에서 Subresource Integrity 해시와 함께 받습니다. 2D 모드는 받지 않습니다.
- 배경음악은 `music/` 의 스크립트가 [numpy](https://numpy.org/) 로 합성하고 [lameenc](https://github.com/chrisstaite/lameenc) 로 인코딩합니다. 세 곡(lofi·jazz·city)은 작성자의 이전 프로젝트에서 가져온 편곡이고 나머지는 새로 만든 곡입니다.
- 폴리 스튜디오의 사람 직원은 [Kenney](https://www.kenney.nl) 의 [Mini Characters 1](https://kenney.nl/assets/mini-characters-1)(CC0)이고 `web/assets/people/` 에 있습니다.
- 원격 접속은 [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)(`cloudflared`)과 [Cloudflare Workers](https://workers.cloudflare.com/)·KV 를 씁니다.

## 라이선스

[Apache License 2.0](LICENSE) © 2026 burn001 (Dr. Cho, Sangkyu). See [NOTICE](NOTICE). Uses [three.js](https://threejs.org) (MIT).
