#!/usr/bin/env python3
"""Sync GitHub contribution calendar and WakaTime all-time hours into assets/data/activity.json.

Uses only the Python standard library so it runs without extra packages in
GitHub Actions and local environments.
"""

from __future__ import annotations

import base64
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT / "assets" / "data" / "activity.json"
DEFAULT_GITHUB_USERNAME = "wildanjr19"
USER_AGENT = "wildanjr19-portfolio-activity-sync"

GRAPHQL_LEVEL_MAP = {
    "NONE": 0,
    "FIRST_QUARTILE": 1,
    "SECOND_QUARTILE": 2,
    "THIRD_QUARTILE": 3,
    "FOURTH_QUARTILE": 4,
}

GRAPHQL_QUERY = """
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
"""


def load_existing(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def http_json(url: str, *, headers: dict[str, str], payload: dict[str, Any] | None = None) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            body_text = exc.read().decode("utf-8", errors="replace").strip()
            if body_text:
                detail = f" | body: {body_text[:300]}"
        except Exception:  # noqa: BLE001
            pass
        raise RuntimeError(f"HTTP {exc.code} {exc.reason}{detail}") from exc


def fetch_github_graphql(username: str, token: str) -> dict[str, Any]:
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
    }
    body = http_json(
        "https://api.github.com/graphql",
        headers=headers,
        payload={"query": GRAPHQL_QUERY, "variables": {"login": username}},
    )
    if body.get("errors"):
        raise RuntimeError(f"GitHub GraphQL error: {body['errors']}")

    calendar = body["data"]["user"]["contributionsCollection"]["contributionCalendar"]
    weeks: list[list[dict[str, Any]]] = []
    dates: list[str] = []

    for week in calendar["weeks"]:
        days: list[dict[str, Any]] = []
        for day in week["contributionDays"]:
            date_str = day["date"]
            dates.append(date_str)
            days.append(
                {
                    "date": date_str,
                    "count": int(day["contributionCount"]),
                    "level": GRAPHQL_LEVEL_MAP.get(day["contributionLevel"], 0),
                }
            )
        if days:
            weeks.append(days)

    return {
        "username": username,
        "source": "graphql",
        "total_contributions": int(calendar["totalContributions"]),
        "range": {
            "from": dates[0] if dates else None,
            "to": dates[-1] if dates else None,
        },
        "weeks": weeks,
    }


def fetch_github_public_html(username: str) -> dict[str, Any]:
    url = f"https://github.com/users/{username}/contributions"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=20) as resp:
        page = resp.read().decode("utf-8")

    tooltip_map: dict[str, str] = {}
    for comp_id, tip_text in re.findall(
        r'<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)</tool-tip>',
        page,
    ):
        tooltip_map[comp_id] = html.unescape(tip_text.strip())

    day_entries: list[dict[str, Any]] = []
    for tag in re.findall(r"<td\b[^>]*data-date=\"\d{4}-\d{2}-\d{2}\"[^>]*>", page):
        date_m = re.search(r'data-date="(\d{4}-\d{2}-\d{2})"', tag)
        level_m = re.search(r'data-level="(\d)"', tag)
        id_m = re.search(r'id="([^"]+)"', tag)
        if not date_m or not level_m:
            continue

        date_str = date_m.group(1)
        level = int(level_m.group(1))
        count = 0
        if id_m and id_m.group(1) in tooltip_map:
            tip = tooltip_map[id_m.group(1)]
            num_m = re.match(r"^(\d[\d,]*)\s+contribution", tip)
            if num_m:
                count = int(num_m.group(1).replace(",", ""))

        day_entries.append({"date": date_str, "count": count, "level": level})

    if not day_entries:
        raise RuntimeError("No contribution cells found in public GitHub profile response.")

    day_entries.sort(key=lambda item: item["date"])

    weeks: list[list[dict[str, Any]]] = []
    current_week: list[dict[str, Any]] = []
    for item in day_entries:
        parsed = dt.date.fromisoformat(item["date"])
        # GitHub weeks start on Sunday (weekday() == 6 in Python)
        if parsed.weekday() == 6 and current_week:
            weeks.append(current_week)
            current_week = []
        current_week.append(item)
    if current_week:
        weeks.append(current_week)

    total_m = re.search(r"(\d[\d,]*)\s+contributions?\s+in the last year", page)
    total = int(total_m.group(1).replace(",", "")) if total_m else sum(d["count"] for d in day_entries)

    return {
        "username": username,
        "source": "public_profile",
        "total_contributions": total,
        "range": {
            "from": day_entries[0]["date"],
            "to": day_entries[-1]["date"],
        },
        "weeks": weeks,
    }


def fetch_github(username: str, token: str | None) -> dict[str, Any]:
    if token:
        try:
            return fetch_github_graphql(username, token)
        except Exception as exc:  # noqa: BLE001
            print(f"[warn] GitHub GraphQL failed ({exc}); falling back to public profile.", file=sys.stderr)
    return fetch_github_public_html(username)


def fetch_wakatime_all_time(token: str) -> dict[str, Any]:
    raw = token.strip()
    if raw.lower().startswith("bearer "):
        raw = raw[7:].strip()

    url = "https://api.wakatime.com/api/v1/users/current/all_time_since_today"
    base_headers = {
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    }

    # WakaTime requires Personal OAuth Tokens (Bearer) for reading stats;
    # fall back to Basic only if Bearer returns 401.
    try:
        body = http_json(url, headers={**base_headers, "Authorization": f"Bearer {raw}"})
    except RuntimeError as exc:
        if "HTTP 401" not in str(exc):
            raise
        encoded = base64.b64encode(raw.encode("utf-8")).decode("ascii")
        body = http_json(url, headers={**base_headers, "Authorization": f"Basic {encoded}"})

    data = body.get("data")
    if not isinstance(data, dict) or data.get("total_seconds") is None:
        raise RuntimeError(f"Unexpected WakaTime response: {body}")

    total_seconds = float(data["total_seconds"])
    hours = round(total_seconds / 3600.0, 1)
    rng = data.get("range") or {}

    return {
        "total_seconds": int(round(total_seconds)),
        "hours": hours,
        "text": str(data.get("text") or ""),
        "range_start": rng.get("start_date"),
        "range_end": rng.get("end_date"),
        "is_up_to_date": bool(data.get("is_up_to_date", True)),
    }


def main() -> int:
    username = os.environ.get("GITHUB_USERNAME", DEFAULT_GITHUB_USERNAME).strip() or DEFAULT_GITHUB_USERNAME
    gh_token = (os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or "").strip() or None
    wakatime_token = (
        os.environ.get("WAKATIME_OAUTH_TOKEN")
        or os.environ.get("WAKATIME_API_KEY")
        or ""
    ).strip() or None

    existing = load_existing(OUTPUT_PATH)

    github_data = existing.get("github")
    try:
        github_data = fetch_github(username, gh_token)
        print(
            f"[ok] GitHub ({github_data['source']}): "
            f"{github_data['total_contributions']} contributions "
            f"({github_data['range']['from']} to {github_data['range']['to']})"
        )
    except Exception as exc:  # noqa: BLE001
        print(f"[error] Failed to fetch GitHub contributions: {exc}", file=sys.stderr)
        if not github_data:
            return 1

    wakatime_data = existing.get("wakatime")
    if wakatime_token:
        try:
            wakatime_data = fetch_wakatime_all_time(wakatime_token)
            print(f"[ok] WakaTime: {wakatime_data['hours']} hrs ({wakatime_data['text']})")
        except Exception as exc:  # noqa: BLE001
            print(f"[warn] Failed to fetch WakaTime all-time stats: {exc}", file=sys.stderr)
    else:
        print("[info] WAKATIME_OAUTH_TOKEN / WAKATIME_API_KEY not set; keeping existing wakatime field.")

    if (
        OUTPUT_PATH.exists()
        and existing.get("github") == github_data
        and existing.get("wakatime") == wakatime_data
    ):
        print("[ok] Activity data unchanged; skipping write.")
        return 0

    payload = {
        "generated_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "github": github_data,
        "wakatime": wakatime_data,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"[ok] Wrote {OUTPUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
