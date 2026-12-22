// `node --test server/test` (Node 24 는 폴더 인자를 모듈로 해석) 를 위한 진입점
import './unit.test.mjs';
import './runtime.test.mjs';
import './http.test.mjs';
import './replay.test.mjs';
import './projects.test.mjs';
import './overview.test.mjs';
import './limits.test.mjs';
import './statusline.test.mjs';
import './match.test.mjs';
import './replay-idle.test.mjs';
import './ccviz-cli.test.mjs';
import './stopped.test.mjs';
import './brief.test.mjs';
import './ctx.test.mjs';
import './sessions-sort.test.mjs';
import './launcher.test.mjs';
import './panel.test.mjs';
import './archive.test.mjs';
import './archive-cli.test.mjs';
import './runner.test.mjs';
import './archive-extras.test.mjs';
import './multi.test.mjs';
import './shell-targets.test.mjs';
import './interactions.test.mjs';
import './succession.test.mjs';
import './artifacts.test.mjs';
import './plans.test.mjs';
import './version.test.mjs';
import './update.test.mjs';
import './procs.test.mjs';
import './jobs.test.mjs'; // (목록에서 빠져 있던 것)
import './home.test.mjs';
import './control.test.mjs'; // 화면 원격 조작
import './longrun.test.mjs';
import './sse-out.test.mjs'; // 이벤트 몰림 조절
import './extjobs.test.mjs'; // 외부 작업 등록부
import './clear-head.test.mjs';
import './clear-quiet-cycle.test.mjs';
import './auto-turn.test.mjs';
import './plan-format.test.mjs';
import './loop-axes.test.mjs';
import './loop-resume.test.mjs';
import './loop-wait.test.mjs';
import './launch-check.test.mjs';
import './heredoc-launch.test.mjs';
import './jobs-keep.test.mjs'; // keepEnded
// 목록에서 빠져 있던 것(따로 돌리면 통과) — npm test 가 이 파일만 돌린다
import './clear-launcher.test.mjs';
import './jobs-files.test.mjs';
import './session-end.test.mjs';
import './bg-end.test.mjs';
import './wf-agent-end.test.mjs'; // 워크플로 에이전트 끝 경합
import './sse-burst.test.mjs';
import './sysmem.test.mjs'; // 시스템 메모리 게이지
import './interact.test.mjs'; // Interactive 패널
import './md-full.test.mjs';
import './ask-card.test.mjs'; // (빠져 있던 등록)
import './live-md.test.mjs'; // (빠져 있던 등록)
import './interact-feed.test.mjs'; // (빠져 있던 등록)
import './wait.test.mjs'; // 입력 대기 배지
import './rc-answer.test.mjs'; // (빠져 있던 등록)
import './rc-perm.test.mjs'; // 계획 승인·권한 확인 창
import './effort-req.test.mjs'; // (빠져 있던 등록)
import './orphan-agents.test.mjs'; // 강제 종료 회차의 고아 서브에이전트
import './replay-runner-spawn.test.mjs'; // 재생: 러너 시작 시각
import './launcher-fg-timeout.test.mjs'; // 시간 한도로 넘어간 대기가 둘째 기동기로
import './share.test.mjs'; // 범위 제한 공유 링크
import './share-details.test.mjs'; // 잠금 등급 details
import './fg-output.test.mjs'; // 포그라운드 셸 실시간 출력 (등록 누락 수리 11.15.)
import './music-worker.test.mjs'; // 배경음악 CDN Worker (등록 누락 수리 11.15.)
import './web-build.test.mjs'; // 웹 빌드 지문·자동 새로고침 알림
import './startup-speed.test.mjs'; // 첫 기동 속도(허브 budget·shellLines)
