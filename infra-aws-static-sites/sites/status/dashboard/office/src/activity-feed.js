// Slow project evidence keeps its own observation clock. Only execution fields
// come from the lightweight feed; polling must never refresh a task or metric.
const runtimeSources = ['sessions', 'openclawSessions', 'hermesSessions', 'residents'];
const empty = { schemaVersion: 1, projects: [], tasks: [], questions: [], repositories: [], strategy: {}, day: {}, sources: {} };

export function composeOfficeSnapshot(base, activity, activityFailed = false) {
  if (!activity) {
    if (!base || !activityFailed) return base;
    return { ...base, sources: Object.fromEntries(Object.entries(base.sources || {}).map(([key, source]) =>
      [key, runtimeSources.includes(key) ? { ...source, state: 'unknown' } : source])) };
  }
  const sources = { ...base?.sources };
  delete sources.codexSessions;
  for (const key of runtimeSources) {
    if (!activity.sources?.[key]) { delete sources[key]; continue; }
    sources[key] = { ...activity.sources[key], staleAfterSeconds: 90,
      ...(activityFailed ? { state: 'unknown' } : {}) };
  }
  const observedAt = Date.parse(base?.observedAt) > Date.parse(activity.observedAt) ? base.observedAt : activity.observedAt;
  return { ...(base || empty), observedAt, cadenceSeconds: 30,
    activityObservedAt: activity.observedAt, activityStaleAfterSeconds: 90,
    residents: activity.residents || [], sessions: activity.sessions || [],
    events: activity.events || [], activity: activity.activity || [], sources };
}
