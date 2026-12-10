"""replies.json -> stores.json (가게 소개 댓글만, 카테고리 분류). 규칙 기반 + 수동 보정(overrides.json)."""
import json, re, os, sys

SRC = "/home/sam/workspace/outputs/managed/2026-12-10/local-threads-issueha2-replies-notion/replies.json"
HERE = os.path.dirname(os.path.abspath(__file__))
OP = "issueha2"

CATS = [
    ("food", "먹거리", r"김치|겉절이|떡|쌀|참기름|들기름|꿀|고추장|된장|간장|액젓|젓갈|회\b|자연산|한우|흑돼지|돼지|고기|육포|곰탕|과일|딸기|사과|배\b|귤|감귤|마늘|반찬|빵|베이커리|과자|약과|쿠키|차\b|커피|원두|청\b|요거트|두부|콩물|콩\b|청국장|잣|페스토|소스|양념|밀키트|도시락|만두|국수|면\b|라면|어묵|김\b|미역|멸치|전복|새우|굴비|생선|수산|농산|농장|감자|고구마|당근|버섯|계란|달걀|난각|우유|치즈|아이스크림|디저트|식혜|막걸리|술\b|와인|전통주|소주|식품|먹거리|간식|캐비아|쌍화|홍삼|배즙|즙\b|잼|조청|한과|누룽지|곡물|미숫|흑미|서리태|선물세트|배달전문|맛집|식당|카페|갈치|오징어|조기|복숭아|설숭아|토마토|고추|고춧가루|약밥|국밥|팥|오리|생강|다시팩|맥문동|흑마늘|떡방앗간|들깨|참깨"),
    ("baby", "아이·육아", r"아기|아이들|아이\b|유아|키즈|신생아|아동|육아|이유식|출산|베이비|어린이|돌\b|기저귀|수유|빕\b|턱받이|아이방"),
    ("pet", "반려동물", r"강아지|고양이|반려|펫|애견|애묘"),
    ("beauty", "뷰티·건강", r"화장품|스킨|로션|세럼|크림|샴푸|비누|헤어|두피|탈모|향수|네일|마사지|괄사|저주파|건강|영양|효소|진액|흑염소|침향|스프레이|파스|찜질팩|황토|한방|약초|환\b|울금|쑥|코스메틱|피부|선크림|립|치약"),
    ("fashion", "패션·잡화", r"가방|옷|의류|티셔츠|니트|양말|신발|구두|운동화|모자|머리끈|우산|양산|주얼리|액세서리|반지|목걸이|귀걸이|지갑|가죽|스카프|원단|후드|맨투맨|셔츠|바지|청바지|코트|자켓|속옷|잠옷|파자마|레깅스|기모|하객룩|봉제|부자재|안경|시계|키링|패션|도장|파우치|필통|팔찌|고쟁이|에슬레저|애슬레저|토트백|핀\b|깔창|악세|빤쮸|팬티"),
    ("living", "생활·리빙", r"소파|매트리스|매트\b|온수매트|베개|이불|침구|러그|커튼|의자|책상|가구|히터|난방|전기|찜질기|제습|곰팡이|세제|청소|수건|타월|그릇|도자기|식판|밥솥|주방|냄비|프라이팬|칼\b|도마|조명|스탠드|무드등|액자|인테리어|디퓨저|캔들|방향제|탈취|멀티탭|수납|선반|트레이|오브제|생활|살림|욕실|방석|담요|커트러리|수저|접시|곰솥|행거|집기|배수구|대문|문패|스티커|보냉백|탄소매트|온풍기|마킹기|레이저|CNC|달항아리|그림|뜨개"),
]
OTHER = ("etc", "서비스·기타")

PROMO = re.compile(r"만들고|만드는|만들어|제작|판매|팔고|운영|브랜드|스토어|smartstore|naver\.me|구경\s*와|놀러\s*와|들려|공장|생산|제조|프로필|저희|우리\s*(가게|집|회사|제품|브랜드|아빠|엄마)|입점|매장|배송|발송|출시|런칭|수제|무료배송|할인|\.com|\.kr|shop", re.I)

def norm(t):
    return re.sub(r"\s+", " ", t).strip()

def categorize(text):
    scores = []
    for key, label, pat in CATS:
        n = len(re.findall(pat, text))
        if n: scores.append((n, key, label))
    if not scores: return OTHER
    scores.sort(key=lambda x: -x[0])
    return scores[0][1], scores[0][2]

def num(s):
    s = (s or "").replace(",", "").strip()
    m = re.match(r"^([\d.]+)\s*(만|천)?$", s)
    if not m: return 0
    v = float(m.group(1)); u = m.group(2)
    return int(round(v * (10000 if u == "만" else 1000 if u == "천" else 1)))

data = json.load(open(SRC))
ov_p = os.path.join(HERE, "overrides.json")
ov = json.load(open(ov_p)) if os.path.exists(ov_p) else {}
out, skipped = [], []
for i, r in enumerate(data):
    pid = r["url"].rstrip("/").split("/")[-1]
    text = r["text"].replace("issueha2님에게 답글 남기기...", "").strip()
    o = ov.get(pid, {})
    if r["author"] == OP or o.get("skip"):
        skipped.append((pid, r["author"], norm(text)[:70], "op/override")); continue
    promo = bool(PROMO.search(text)) or bool(r["imgs"])
    if not promo and not o.get("keep"):
        skipped.append((pid, r["author"], norm(text)[:70], "not-promo")); continue
    key, label = categorize(text)
    if o.get("cat"):
        key = o["cat"]; label = dict((k, l) for k, l, _ in CATS + [(OTHER[0], OTHER[1], "")])[key]
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    out.append({
        "id": pid, "handle": r["author"], "cat": key,
        "text": text, "likes": num(r["counts"].get("likes")), "replies": num(r["counts"].get("replies")),
        "date": r["datetime"], "url": r["url"], "order": i,
        "nimg": len(r["imgs"]), "video": bool(r["videos"]), "src_index": i,
    })

json.dump({"cats": [{"key": k, "label": l} for k, l, _ in CATS] + [{"key": OTHER[0], "label": OTHER[1]}], "stores": out},
          open(os.path.join(HERE, "stores.raw.json"), "w"), ensure_ascii=False, indent=1)
from collections import Counter
print("stores", len(out), "skipped", len(skipped))
print(Counter(s["cat"] for s in out))
if "-v" in sys.argv:
    print("\n## SKIPPED"); [print(" ", *x) for x in skipped]
    print("\n## ETC"); [print(" ", s["id"], s["handle"], norm(s["text"])[:80]) for s in out if s["cat"] == "etc"]
