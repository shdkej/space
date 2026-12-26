import * as React from "react";

/** Tailwind `lg`와 같은 기준. 이 폭부터 우측 고정 패널과 사이드바를 쓴다. */
export const DESKTOP_QUERY = "(min-width: 1024px)";

/** 모바일 목록에서 한 번에 그리는 카드 수 */
export const MOBILE_PAGE_SIZE = 20;

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(() => window.matchMedia(query).matches);
  React.useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

let pendingBack: number | undefined;

/** onClose가 true를 돌려주면 아래에 창이 더 있다는 뜻이라 기록을 다시 채운다.
 * 열린 동안 기록 한 칸을 추가해, 휴대폰 뒤로 가기가 사이트를 나가지 않고 창만 닫게 한다. */
export function useBackToClose(open: boolean, onClose: () => boolean | void) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    window.clearTimeout(pendingBack);
    // 뒤로 갈 때 브라우저가 옛 스크롤 위치로 되돌리면 방금 본 카드를 놓친다
    window.history.scrollRestoration = "manual";
    if (!window.history.state?.snsOverlay) {
      window.history.pushState({ snsOverlay: true }, "");
    }
    let closedByBack = false;
    const onPop = () => {
      if (onCloseRef.current() === true) {
        window.history.pushState({ snsOverlay: true }, "");
      } else {
        closedByBack = true;
      }
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (closedByBack) return;
      pendingBack = window.setTimeout(() => {
        if (window.history.state?.snsOverlay) window.history.back();
      }, 0);
    };
  }, [open]);
}
