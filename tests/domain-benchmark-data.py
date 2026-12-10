"""Download shared candidate pools from Crossref for the domain benchmark."""

import argparse
import hashlib
import html
import json
from pathlib import Path
import re
import time
import urllib.error
import urllib.parse
import urllib.request


def plain(value):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", value or "")).split())


def fetch_pool(topic, query):
    fields = "DOI,title,abstract,type,container-title"
    params = urllib.parse.urlencode({
        "query.bibliographic": query,
        "filter": "has-abstract:true",
        "rows": 32,
        "select": fields,
    })
    request = urllib.request.Request(
        f"https://api.crossref.org/works?{params}",
        headers={"User-Agent": "PaperScope-domain-benchmark/1.0 (academic retrieval evaluation)"},
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as reply:
                records = json.load(reply)["message"]["items"]
            break
        except urllib.error.HTTPError as failure:
            if failure.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
            try:
                delay = int(failure.headers.get("Retry-After", ""))
            except ValueError:
                delay = 2 ** (attempt + 1)
            time.sleep(max(2, delay))
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** (attempt + 1))
    rows = []
    for raw in records:
        title = plain((raw.get("title") or [""])[0])
        abstract = plain(raw.get("abstract"))
        if title and abstract and raw.get("DOI"):
            rows.append({
                "id": raw["DOI"].lower(), "title": title, "abstract": abstract,
                "type": raw["type"], "source": plain((raw.get("container-title") or [""])[0]),
            })
    return topic, rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--partition", choices=("main", "unseen"), default="main")
    args = parser.parse_args()
    topics = json.loads(Path(__file__).with_name("domain-topics.json").read_text(encoding="utf-8"))
    topics = [row for row in topics if (row[8] if len(row) > 8 else "main") == args.partition]
    tasks = [(row[1], query) for row in topics for query in row[2:4]]
    rows_by_topic = {row[1]: {} for row in topics}
    for expected_topic, query in tasks:
        topic, records = fetch_pool(expected_topic, query)
        rows_by_topic[topic].update((record["id"], record) for record in records)
        time.sleep(1.1)
    result = {topic: list(records.values()) for topic, records in rows_by_topic.items()}
    content = json.dumps(result, ensure_ascii=False, indent=2).encode()
    args.output.write_bytes(content)
    print(json.dumps({
        "pool_sizes": {topic: len(rows) for topic, rows in result.items()},
        "unique_papers": len({row["id"] for rows in result.values() for row in rows}),
        "sha256": hashlib.sha256(content).hexdigest(),
    }))


if __name__ == "__main__":
    main()
