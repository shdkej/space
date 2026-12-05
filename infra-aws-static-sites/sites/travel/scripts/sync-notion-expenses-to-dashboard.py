#!/usr/bin/env python3
"""Overlay the authoritative Notion travel expense ledger on dashboard data."""
import argparse
import collections
import json
import os
import subprocess
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path

DATA_SOURCE_ID = "03575be1-b280-4dfe-b072-0dcd85511819"
# Current master itinerary, plans/2026-03-eurafrica-americas-trip.md (updated 2026-08-29).
# End dates are exclusive, so each transaction is assigned to its stay on that date.
COUNTRY_INTERVALS = [
    ("Germany", "2026-07-07", "2026-07-14"),
    ("Czechia", "2026-07-14", "2026-07-17"),
    ("Austria", "2026-07-17", "2026-07-20"),
    ("Hungary", "2026-07-20", "2026-07-23"),
    ("Croatia", "2026-07-23", "2026-07-29"),
    ("Greece", "2026-07-29", "2026-08-04"),
    ("Turkey", "2026-08-04", "2026-08-08"),
    ("Egypt", "2026-08-08", "2026-09-03"),
    ("Italy", "2026-09-03", "2026-10-03"),
    ("Switzerland", "2026-10-03", "2026-10-06"),
    ("Spain", "2026-10-06", "2026-10-10"),
    ("Portugal", "2026-10-10", "2026-10-13"),
    ("France", "2026-10-13", "2026-10-18"),
    ("United Kingdom", "2026-10-18", "2026-10-22"),
    ("Denmark", "2026-10-22", "2026-10-24"),
    ("Iceland", "2026-10-24", "2026-11-01"),
]
COUNTRY_ALIASES = {
    "독일": "Germany", "체코": "Czechia", "오스트리아": "Austria", "헝가리": "Hungary",
    "크로아티아": "Croatia", "그리스": "Greece", "튀르키예": "Turkey", "터키": "Turkey",
    "이집트": "Egypt", "이탈리아": "Italy", "스위스": "Switzerland", "스페인": "Spain",
    "포르투갈": "Portugal", "프랑스": "France", "영국": "United Kingdom", "덴마크": "Denmark",
    "아이슬란드": "Iceland", "미국": "United States", "페루": "Peru", "볼리비아": "Bolivia",
    "아르헨티나": "Argentina", "모로코": "Morocco", "South Korea": "South Korea",
    "Germany": "Germany", "Czechia": "Czechia", "Austria": "Austria", "Hungary": "Hungary",
    "Croatia": "Croatia", "Greece": "Greece", "Turkey": "Turkey", "Egypt": "Egypt",
    "Italy": "Italy", "Switzerland": "Switzerland", "Spain": "Spain", "Portugal": "Portugal",
    "France": "France", "United Kingdom": "United Kingdom", "Denmark": "Denmark", "Iceland": "Iceland",
}
CATEGORY_MAP = {
    "숙소": "stay", "준비물/장비": "gear", "의료/보험": "medical", "교통": "transport",
    "외식": "food", "외식/배달": "food", "장보기": "groceries", "cafe": "cafe",
    "비자": "visa", "비자/입국": "visa", "항공": "flight", "입장권": "입장권",
    "체험": "체험", "간식/물": "간식/물", "멍청비용": "멍청비용", "기타": "other",
}

def plain_text(prop, field):
    return "".join(item.get("plain_text", "") for item in prop.get(field, []))

def fetch_notion_rows():
    env = os.environ.copy()
    token = env.get("NOTION_API_TOKEN") or env.get("NOTION_KIMNOZ_TRAVEL_API_KEY")
    if not token:
        raise RuntimeError("NOTION_API_TOKEN or NOTION_KIMNOZ_TRAVEL_API_KEY is required")
    env["NOTION_API_TOKEN"] = token
    result = subprocess.run(
        ["ntn", "datasources", "query", DATA_SOURCE_ID, "--limit", "1000", "--json"],
        check=True, capture_output=True, text=True, env=env,
    )
    payload = json.loads(result.stdout)
    if payload.get("has_more"):
        raise RuntimeError("Notion returned more than the requested 1000 rows; refusing partial sync")
    return payload.get("results", [])

def country_for(day, segment, route):
    if segment.strip() == "여행 준비":
        return "여행 준비"
    if day:
        if day < "2026-07-07":
            return "여행 준비"
        if day < "2026-11-01":
            for country, start, end in COUNTRY_INTERVALS:
                if start <= day < end:
                    return country
        else:
            # Use the latest builder route for the Americas, whose dates are maintained
            # alongside the live itinerary rather than guessed from old route intervals.
            for stop in route:
                start, end = stop.get("startDate"), stop.get("endDate")
                if start and start <= day <= (end or start):
                    return stop.get("country") or COUNTRY_ALIASES.get(segment.strip(), "국가 미확인 예약")
    return COUNTRY_ALIASES.get(segment.strip(), "국가 미확인 예약")

def build_expenses(rows, route):
    expenses = []
    for page in rows:
        props = page.get("properties", {})
        amount = props.get("금액", {}).get("number")
        if amount is None:
            continue
        day = (props.get("날짜", {}).get("date") or {}).get("start") or ""
        title = plain_text(props.get("항목", {}), "title").strip() or "미확인 비용"
        source_category = (props.get("카테고리", {}).get("select") or {}).get("name", "기타")
        segment = plain_text(props.get("국가/구간", {}), "rich_text").strip()
        country = country_for(day, segment, route)
        expenses.append({
            "id": f"notion:{page['id']}", "date": day, "time": "", "amount": int(amount),
            "merchant": title, "category": CATEGORY_MAP.get(source_category, "other"),
            # Keep dashboard detail coarse; do not publish Notion notes or full transaction locations.
            "location": "여행 준비" if country == "여행 준비" else (country if country != "국가 미확인 예약" else ""),
            "travel": True, "country": country, "note": None,
        })
    return sorted(expenses, key=lambda item: (item["date"], item["time"]), reverse=True)

def apply_ledger(data, expenses):
    categories = collections.Counter()
    countries = collections.defaultdict(collections.Counter)
    daily = collections.Counter()
    for item in expenses:
        amount, category, country = item["amount"], item["category"], item["country"]
        categories[category] += amount
        countries[country][category] += amount
        if item["date"]:
            daily[item["date"]] += amount
    data["generatedAt"] = datetime.now(timezone.utc).isoformat()
    data["travelExpenses"] = expenses
    data["expenses"] = list(expenses)
    data["categoryTotals"] = dict(sorted(categories.items(), key=lambda pair: pair[1], reverse=True))
    data["travelCategoryTotals"] = dict(data["categoryTotals"])
    data["countryCategoryTotals"] = [
        {"country": country, "total": sum(values.values()),
         "categories": dict(sorted(values.items(), key=lambda pair: pair[1], reverse=True))}
        for country, values in sorted(countries.items(), key=lambda pair: sum(pair[1].values()), reverse=True)
    ]
    data["dailyTotals"] = [{"date": day, "amount": value} for day, value in sorted(daily.items())]
    total = sum(categories.values())
    dates = [item["date"] for item in expenses if item["date"]]
    first = min(dates) if dates else None
    latest = max(dates) if dates else None
    span = (date.fromisoformat(latest) - date.fromisoformat(first)).days + 1 if first and latest else 0
    budget = data.setdefault("budget", {})
    budget.update({
        "loggedKrw": total, "travelLoggedKrw": total,
        "remainingMinKrw": max(0, 30000000-total), "remainingMaxKrw": max(0, 40000000-total),
        "reservedPctMin": round(total/30000000*100, 1),
        "reserveBurnKrw": round(total/span) if span else 0,
        "firstTravelExpenseDate": first,
    })

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    rows = fetch_notion_rows()
    if len(rows) >= 1000:
        raise RuntimeError("Notion result hit page limit; refusing partial sync")
    data = json.loads(Path(args.input).read_text(encoding="utf-8"))
    expenses = build_expenses(rows, data.get("route", []))
    apply_ledger(data, expenses)
    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=target.parent, delete=False) as tmp:
        json.dump(data, tmp, ensure_ascii=False, separators=(",", ":"))
        tmp.write("\n")
        temp_name = tmp.name
    Path(temp_name).replace(target)
    print(f"Notion expense sync: {len(expenses)} rows, {sum(item['amount'] for item in expenses):,} KRW; {sum(not item['date'] for item in expenses)} undated rows")

if __name__ == "__main__":
    main()
