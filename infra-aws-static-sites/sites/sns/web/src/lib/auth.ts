import { createClient } from "@supabase/supabase-js";

// 모두 브라우저에 공개되는 값이다. 저장 권한은 sns-triage-api가 확인한다.
export const GOOGLE_CLIENT_ID = "566198650415-suthgvmsm00rue1fc88c40aictn7ek14.apps.googleusercontent.com";
const SUPABASE_URL = "https://vtndpjvfbmbkpvbahlxx.supabase.co";
const SUPABASE_KEY = "sb_publishable_TQVOYghq7tFgqx6XzJVO3w_iM8RKN6K";
const SESSION_KEY = "sns-auth-v1";
const PIN_KEY = "sns-owner-pin-v1";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storageKey: SESSION_KEY, detectSessionInUrl: false },
});

const read = (key: string) => {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

/** 저장된 로그인이나 PIN이 있는지. 유효한지는 서버가 판단한다. */
export const hasCredential = () => !!(read(SESSION_KEY) || read(PIN_KEY));

export const savePin = (pin: string) => {
  try {
    localStorage.setItem(PIN_KEY, pin);
  } catch {
    // ignore
  }
};

/** 오너 권한이 필요한 요청. 구글 로그인 토큰(만료되면 자동 갱신)과 PIN 중 있는 것을 보낸다. */
export async function ownerFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const { data } = await supabase.auth.getSession();
  if (data.session) headers.set("X-Session-Token", data.session.access_token);
  const pin = read(PIN_KEY);
  if (pin && !headers.has("X-Owner-Pin")) headers.set("X-Owner-Pin", pin);
  return fetch(url, { ...init, headers });
}

export async function signOut() {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {
    // ignore
  }
  await supabase.auth.signOut({ scope: "local" });
}
