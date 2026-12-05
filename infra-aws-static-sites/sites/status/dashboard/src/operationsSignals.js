// Group the existing actionable observations once. The original destination is
// retained, so an availability alert still opens Surfaces from the System plane.
function owner(item) {
  if (["source:role_watchers", "source:office"].includes(item.id)) return "agents";
  if (item.view === "output" || ["source:crons", "source:freshness"].includes(item.id)) return "output";
  return "system";
}

const localTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", month: "numeric", day: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
function time(value) {
  const stamp = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(stamp) && stamp > 0 ? localTime.format(stamp) + " KST" : "관측 시각 없음";
}

export function operationsSignals({ data, live, attention, hasLoaded, now = Date.now() }) {
  const issueIds = new Set(attention.map(item => item.id));
  const feedIssue = attention.find(item => item.id === "feed:agents");
  const collected = name => !feedIssue && live?.audit?.sections?.some(row => row.name === name && row.state === "ok");
  const checks = Array.isArray(data?.checks) && data.checks.length ? data.checks : null;
  const watchers = collected("role_watchers") && Array.isArray(live.roleWatchers) ? live.roleWatchers : null;
  const latestActivity = watchers?.map(row => Date.parse(row.lastActivityAt)).filter(Number.isFinite) || [];
  const crons = collected("crons") && Array.isArray(live.crons) ? live.crons : null;
  const enabled = crons?.filter(cron => cron.enabled);
  const next = enabled?.filter(cron => cron.next_run_at_ms > now)
    .sort((a,b) => a.next_run_at_ms - b.next_run_at_ms)[0];
  const successful = crons?.filter(cron => cron.last_status === "ok" && cron.last_run_at_ms > 0 && cron.last_run_at_ms <= now)
    .sort((a,b) => b.last_run_at_ms - a.last_run_at_ms)[0];

  const regions = [
    { id: "system", label: "System", observed: Boolean(checks),
      observations: (checks || []).map(check => ({ name: check.name, state: check.state })),
      value: checks ? `접점 ${checks.length}개` : "점검 결과 대기",
      note: checks ? `정상 응답 ${checks.filter(check => check.state === "ok").length}개` : "서비스 상태 피드 확인",
      details: [
        { label: "서비스 접점", value: checks ? `${checks.length}개 중 ${checks.filter(check => check.state === "ok").length}개 정상 응답` : "점검 결과 없음", view: "surfaces" },
        { label: "최근 배포 점검", value: time(data?.generatedAt) },
      ] },
    { id: "agents", label: "Agents", observed: Boolean(watchers),
      observations: (watchers || []).map(watcher => ({ name: watcher.name, state: watcher.state })),
      value: watchers ? `관찰 역할 ${watchers.length}개` : "관찰 정보 대기",
      note: watchers ? `관찰 신호 정상 ${watchers.filter(watcher => watcher.state === "ok").length}개` : "역할 관찰 피드 확인",
      details: [
        { label: "관찰 대상", value: watchers ? watchers.map(row => row.name).filter(Boolean).join(" · ") || "등록된 역할 없음" : "현재 관찰 정보 없음" },
        { label: "최근 관찰 활동", value: latestActivity.length ? time(Math.max(...latestActivity)) : "관측 시각 없음" },
        { label: "최근 피드 갱신", value: time(live?.generatedAt) },
      ] },
    { id: "output", label: "Loop", observed: Boolean(crons),
      observations: (crons || []).map(cron => ({
        name: cron.name || cron.id,
        state: issueIds.has(`cron:${cron.id || cron.name}`) ? "warn"
          : cron.enabled && cron.last_status === "ok" ? "ok" : "none",
      })),
      nextRun: next ? `${next.name} · ${time(next.next_run_at_ms)}` : null,
      value: crons ? `자동 작업 ${crons.length}개` : "실행 정보 대기",
      note: crons ? `사용 중인 주기 ${enabled.length}개` : "자동 작업 피드 확인",
      details: [
        { label: "최근 성공 실행", value: successful ? `${successful.name} · ${time(successful.last_run_at_ms)}` : crons ? "확인된 성공 실행 없음" : "수집 대기" },
        { label: "다음 실행 예정", value: next ? `${next.name} · ${time(next.next_run_at_ms)}` : crons ? "예정 시각 없음" : "수집 대기" },
        { label: "최근 피드 갱신", value: time(live?.generatedAt) },
      ] },
  ];
  return regions.map(region => {
    const issues = hasLoaded ? attention.filter(item => owner(item) === region.id)
      .sort((a, b) => Number(b.state === "bad") - Number(a.state === "bad")) : [];
    const state = issues.some(item => item.state === "bad") ? "bad" : issues.length ? "warn"
      : hasLoaded && region.observed ? "ok" : "none";
    return { ...region, state,
      value: issues.length ? `확인 필요 ${issues.length}건` : hasLoaded ? region.value : "확인 중",
      note: issues.length ? issues[0].name : hasLoaded ? region.note : "운영 신호 수집 중",
      details: hasLoaded ? [
        ...issues.map(item => ({ label: item.name, value: item.detail,
          view: ["source:role_watchers", "source:office"].includes(item.id) ? "agents" : item.view })),
        ...region.details,
      ] : [{ label: "상태", value: "운영 신호 수집 중" }],
    };
  });
}
