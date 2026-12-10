// 국산 어디있어: 댓글 본문에서 지역·판매처·특징을 뽑는 공용 규칙 (브라우저와 빌드 스크립트가 함께 씀)
(function (g) {
const REGIONS = "서울 경기 인천 부산 대구 광주 대전 울산 세종 강원 충북 충남 충청 전북 전남 전라 경북 경남 경상 제주 여주 포천 홍천 영주 의성 진주 목포 완도 구룡포 삼천포 신안 청도 용인 울주 성북동 창신동 문래동 신설동 동대문 지리산 가평 김천 영광 임실 공주 경산 여수 다대포 고흥 순창".split(" ");
const TAGS = [[/국내\s*(생산|제조|제작|공장)|국내공장|made\s*in\s*korea|메이드\s*인\s*코리아|국내산/i, "국내 생산"], [/100\s*%?\s*국산|국산\s*100|국산1000/, "100% 국산 재료"], [/수제|핸드메이드|수작업|손으로|직접\s*(만|제작|그려)/, "직접 만듦"], [/농장|농사|직접\s*(키운|재배|잡은|뜯은|줍)|농부|산지/, "산지 직접"], [/haccp/i, "HACCP"], [/kc\s*(인증|안전)|kc다/i, "KC 인증"], [/무첨가|첨가물\s*0|첨가제\s*없|무항생제|방부제|조미료/, "무첨가"], [/특허/, "특허"], [/\d+\s*년(째|간|\s*넘게|동안)|업력|대째/, "오래된 업력"], [/무료배송|무배/, "무료배송"], [/할인|이벤트|특가|쿠폰|증정/, "할인·이벤트"], [/선물/, "선물용"]];
const CHANNELS = [[/smartstore|스마트스토어|mkt\.shopping\.naver|naver\.me/i, "네이버 스마트스토어"], [/coupang|쿠팡/i, "쿠팡"], [/w컨셉|wconcept/i, "W컨셉"], [/백화점/, "백화점 납품"], [/팝업/, "팝업 스토어"], [/배달/, "배달"], [/택배|발송|배송/, "택배 배송"]];
const LINKISH = /^(https?:\/\/)?([a-z0-9-]+\.)+(com|kr|net|dev|me|in)(\/\S*)?…?$/i;
function describe(s) {
  const text = s.text || "";
  const lines = text.split("\n").map((l) => l.trim());
  const domains = [];
  const kept = lines.filter((l) => { if (LINKISH.test(l)) { domains.push(l); return false; } return true; });
  const paras = kept.join("\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const first = paras.shift() || "사진으로 소개한 가게예요.";
  const regions = [...new Set(REGIONS.filter((r) => text.includes(r)))].slice(0, 3);
  const tags = TAGS.filter(([re]) => re.test(text)).map(([, l]) => l);
  const chans = [...new Set(CHANNELS.filter(([re]) => re.test(text)).map(([, l]) => l))];
  const sites = [...new Set((text.match(/\b([a-z0-9-]+\.)+(co\.kr|com|kr|net|dev)\b(?!…)/gi) || []).filter((d) => !/naver|coupang|instagram|threads|linktw/i.test(d)))].slice(0, 2);
  return { first, rest: paras, regions, tags, chans, sites };
}
g.koreaDescribe = describe;
})(typeof window !== "undefined" ? window : globalThis);
