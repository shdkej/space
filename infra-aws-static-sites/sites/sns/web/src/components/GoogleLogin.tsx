import * as React from "react";
import { GOOGLE_CLIENT_ID, supabase } from "@/lib/auth";

interface GoogleId {
  initialize: (options: Record<string, unknown>) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

let scriptLoad: Promise<GoogleId> | null = null;
function loadGoogle() {
  scriptLoad ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client?hl=ko";
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error("load")));
    script.onerror = () => {
      script.remove();
      scriptLoad = null; // 창을 다시 열면 다시 시도한다
      reject(new Error("load"));
    };
    document.head.appendChild(script);
  });
  return scriptLoad;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

interface GoogleLoginProps {
  onSignedIn: () => Promise<void>;
  onError: (msg: string) => void;
}

/** 구글이 그리는 로그인 버튼. 받은 토큰을 Supabase 로그인으로 바꾼다. */
export function GoogleLogin({ onSignedIn, onError }: GoogleLoginProps) {
  const holder = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState(false);
  const handlers = React.useRef({ onSignedIn, onError });
  handlers.current = { onSignedIn, onError };

  React.useEffect(() => {
    let closed = false;
    (async () => {
      try {
        // 구글에는 해시를, Supabase에는 원래 값을 보내 다른 곳에서 받은 토큰을 쓰지 못하게 한다
        const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
        const hashed = hex(
          new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)))
        );
        const id = await loadGoogle();
        if (closed || !holder.current) return;
        id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          callback: async ({ credential }: { credential: string }) => {
            if (closed) return;
            setBusy(true);
            handlers.current.onError("");
            try {
              const { error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: credential,
                nonce,
              });
              if (error) {
                console.error("google_login", error.code, error.message);
                handlers.current.onError("구글 로그인을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.");
              } else await handlers.current.onSignedIn();
            } finally {
              setBusy(false);
            }
          },
        });
        id.renderButton(holder.current, { theme: "outline", size: "large", text: "signin_with", locale: "ko", width: 280 });
      } catch {
        if (!closed) handlers.current.onError("구글 로그인 버튼을 불러오지 못했습니다. 창을 닫았다가 다시 열어 주세요.");
      }
    })();
    return () => {
      closed = true;
    };
  }, []);

  return (
    <div className="flex min-h-11 items-center justify-center" aria-busy={busy}>
      <div ref={holder} className={busy ? "hidden" : ""} />
      {busy && <span className="text-xs text-zinc-500">로그인 확인 중...</span>}
    </div>
  );
}
