import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeSnapshot, officeSnapshot, mergeSnapshot, advanceSnapshot, timestamp } from './model.js';
import { composeOfficeSnapshot } from './activity-feed.js';

// Static evidence and runtime activity have separate owners and polling clocks.
export function useOfficeFeed() {
  const [data, setData] = useState(null);
  const [connection, setConnection] = useState('loading');
  const [error, setError] = useState('');
  const [eventBatch, setEventBatch] = useState({ events: [], sessions: [], reset: false, resetSources: [] });
  const state = useRef({ base: null, activity: null, fullAttempt: 0, ledger: null, busy: false, mounted: true, controllers: [] });
  const refresh = useCallback(async (force = true) => {
    const s = state.current;
    if (s.busy) return;
    s.busy = true;
    const fetchSnapshot = async path => {
      const controller = new AbortController();
      s.controllers.push(controller);
      const timer = setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch(path, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 404 ? 'missing' : 'unavailable');
        const next = normalizeSnapshot(await response.json());
        if (!next) throw new Error('invalid');
        return next;
      } finally { clearTimeout(timer); }
    };
    try {
      const loadFull = force || !s.base || Date.now() - s.fullAttempt >= 60_000;
      if (loadFull) s.fullAttempt = Date.now();
      const [full, fast] = await Promise.allSettled([
        loadFull ? fetchSnapshot('/office-live.json') : Promise.resolve(s.base),
        fetchSnapshot('/office-activity.json'),
      ]);
      if (!s.mounted) return;
      if (full.status === 'fulfilled' && (!s.base || timestamp(full.value.observedAt) >= timestamp(s.base.observedAt))) s.base = full.value;
      if (fast.status === 'fulfilled' && (!s.activity || timestamp(fast.value.observedAt) >= timestamp(s.activity.observedAt))) s.activity = fast.value;
      const activityFailed = fast.status === 'rejected';
      const next = officeSnapshot(composeOfficeSnapshot(s.base, s.activity, activityFailed));
      if (!next) throw new Error('수집된 사무실 정보를 기다리고 있어요.');
      const update = advanceSnapshot(s.ledger, next);
      if (!s.ledger || timestamp(next.activityObservedAt || next.observedAt) >= s.ledger.time) setData(previous => mergeSnapshot(previous, next));
      s.ledger = update.ledger;
      if (update.events.length || update.reset || update.resetSources?.length) {
        setEventBatch({ events: update.events, sessions: next.sessions, reset: !!update.reset, resetSources: update.resetSources || [] });
      }
      setConnection('ok');
      setError(activityFailed ? '실행 상태 연결을 확인하고 있어요.'
        : full.status === 'rejected' ? '업무 보드 갱신이 늦어지고 있어요.' : '');
    } catch (reason) {
      if (s.mounted) {
        if (s.ledger) s.ledger = { ...s.ledger, live: false };
        setConnection('error');
        setError(reason.message);
      }
    } finally { s.busy = false; s.controllers = []; }
  }, []);
  useEffect(() => {
    const s = state.current;
    s.mounted = true;
    refresh();
    const visibleRefresh = () => { if (!document.hidden) refresh(false); };
    const timer = setInterval(visibleRefresh, 10_000);
    document.addEventListener('visibilitychange', visibleRefresh);
    return () => { s.mounted = false; clearInterval(timer); document.removeEventListener('visibilitychange', visibleRefresh); s.controllers.forEach(c => c.abort()); };
  }, [refresh]);
  return { data, connection, error, eventBatch, refresh };
}
