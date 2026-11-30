export function outputDates(now = Date.now()) {
  return Array.from({ length: 7 }, (_, day) => new Date(now + 9 * 3600000 - day * 86400000).toISOString().slice(0, 10));
}

export function outputRows(payload, date, now = Date.now()) {
  if (!Array.isArray(payload?.agents)) return [];
  const age = now - Date.parse(payload.observedAt);
  const fresh = Number.isFinite(age) && age >= -60000 && age <= 2 * 3600000;
  return payload.agents.filter(row => row && typeof row.agentId === "string").map(row => {
    const count = row.counts?.[date];
    const available = fresh && Array.isArray(payload.dates) && payload.dates.includes(date) && row.status === "ok" && Number.isInteger(count) && count >= 0;
    return {
      id: row.agentId, name: typeof row.name === "string" && row.name ? row.name : row.agentId,
      count: available ? count : null,
      value: row.status === "unconnected" ? "연결 필요" : !fresh ? "갱신 필요" : available ? `${count.toLocaleString("ko-KR")}개` : "미수집",
    };
  });
}
