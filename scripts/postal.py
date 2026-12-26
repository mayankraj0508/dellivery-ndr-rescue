"""Build a conservative postal city suggestion index from two independent public datasets.
Run python3 scripts/postal.py > src/postal.json from the repository root.
"""
import collections, gzip, io, json, re, tarfile, urllib.request, zipfile

def download(url):
    return io.BytesIO(urllib.request.urlopen(url,timeout=60).read())

# GeoNames cities15000 (CC BY 4.0), Indian populated places over 100k.
cities=zipfile.ZipFile(download('https://download.geonames.org/export/dump/cities15000.zip'))
names={}
for line in cities.open('cities15000.txt'):
    fields=line.decode().split('\t')
    if fields[8]=='IN' and int(fields[14])>=100000:
        names[fields[2].lower()]=fields[2]

# india-pincode 2.5.9 (MIT), the raw post office table only.
archive=tarfile.open(fileobj=download('https://registry.npmjs.org/india-pincode/-/india-pincode-2.5.9.tgz'))
rows=json.loads(gzip.decompress(archive.extractfile('package/data/pincodes.json.gz').read()))
by_pin=collections.defaultdict(set)
for row in rows:
    # Require the named city in the postal division and supporting region,
    # state or district. Discard ambiguous or missing matches across offices.
    words=row['v'].lower().split()
    options={' '.join(words[i:j]) for i in range(len(words)) for j in range(i+1,len(words)+1)}
    support=' '.join(row[k] for k in ['i','s','r']).lower()
    matches=[names[n] for n in options if n in names and re.search(r'\b'+re.escape(n)+r'\b',support)]
    by_pin[row['p']].add(matches[0] if len(matches)==1 else None)
print(json.dumps({pin:next(iter(group)) for pin,group in by_pin.items() if len(group)==1 and None not in group},indent=1,sort_keys=True))
