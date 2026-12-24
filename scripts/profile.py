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

# Discovery only. Filter examples with customer details from public specifications.
for doc in ["README.md","client_brief.md","kickoff_transcript.md"]:
    print(doc)
    print(redact(pack.read(doc).decode()))
source = Path("private/tms.html").read_text()
source = re.sub(r"(?is)<(style|script).*?</\1>", "", source)
print(redact(html.unescape(re.sub(r"<[^>]+>","",source))).strip())
