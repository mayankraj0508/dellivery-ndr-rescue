"""Inspect public challenge material. Never print conversation or shipment rows."""
import json, re, zipfile, html
from collections import Counter
from pathlib import Path

pack = zipfile.ZipFile("private/pack.zip")
def redact(s):
    s = re.sub(r"[\w.+-]+@[\w.-]+|\+?\d[\d -]{5,}\d|[\w-]{28,}", "[redacted]", s)
    s = re.sub(r"(?i)(?:bearer|api_key|customer_name|phone|line1|landmark|address)\"?\s*[:= ]\s*\"?[^,\n]{1,100}", "[private]", s)
    return s

def shape(x):
    if isinstance(x,dict):
        return {k:shape(v) for k,v in x.items()}
    if isinstance(x,list):
        return [shape(x[0])] if x else []
    return type(x).__name__

for file in ["ndr_events.jsonl","sample_conversations.jsonl"]:
    rows = [json.loads(line) for line in pack.open(file) if line.strip()]
    print(file,len(rows),shape(rows[0]))
    for key in rows[0]:
        if key in ("reason_code","brand","brand_id","language","outcome","expected_outcome","attempt","status"):
            print(key,Counter(str(r.get(key)) for r in rows if isinstance(r.get(key),(str,int))).most_common(30))


    if "gold" in rows[0]:
        print(Counter(r["gold"]["action"] for r in rows))
        print(Counter(k for r in rows for k in r["gold"]))
        for k in ["slot","date","day","date_offset","day_offset","days_from_today","must_reject_pincode"]:
            print(k,Counter(str(r["gold"].get(k)) if k!="must_reject_pincode" else bool(r["gold"].get(k)) for r in rows).most_common(10))
        print("turn lengths",Counter(len(r["customer_turns"]) for r in rows))
    else:
        print("languages",Counter(r["customer"].get("preferred_language") for r in rows))
        print("missing",Counter(k for r in rows for k,v in {**r["customer"],**r["address"]}.items() if not v))
        print("attempts",Counter(r["attempt_no"] for r in rows),"pay",Counter(r["payment_mode"] for r in rows))
        print("duplicate awbs",len(rows)-len(set(r["awb"] for r in rows)))
        print("bad phones",sum(not re.fullmatch(r"(?:\+?91)?[6-9]\d{9}",str(r["customer"]["phone"])) for r in rows))
        print("bad pins",sum(not re.fullmatch(r"[1-9]\d{5}",str(r["address"]["pincode"])) for r in rows))
for doc in ["client_brief.md","kickoff_transcript.md"]:
    for line in pack.read(doc).decode().splitlines():
        if "Legal:" in line or "house number" in line:
            print(line)
