"""Fetch the public Gemini rate card for human verification before costing a replay."""
import re, html
from urllib.request import urlopen
page = urlopen('https://ai.google.dev/gemini-api/docs/pricing',timeout=20).read().decode()
text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', page)))
for match in list(re.finditer('gemini-3.1-flash-lite', text, re.I))[:3]:
    print(text[match.start():match.start()+600])
