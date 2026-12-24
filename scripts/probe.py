"""Disposable tenant smoke test. Show response structures, never identifiers or credentials."""
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from datetime import datetime, timedelta, timezone
import time, json

key=None
def shape(o):
    if isinstance(o,list): return [shape(v) for v in o[:3]]
    if isinstance(o,dict): return {k:v if k in ['status','action','event','type','event_type','serviceable','code','reason_code','language','next_page','payment_mode','opted_out'] else shape(v) for k,v in o.items()}
    return type(o).__name__
def call(path,data=None,idem=None):
    for i in range(4):
        headers={"Content-Type":"application/json"}
        if key: headers["Authorization"]="Bearer "+key
        if idem: headers["Idempotency-Key"]=idem
        req=Request("https://d2fx6o52qv8n2b.cloudfront.net/v1/"+path,None if data is None else json.dumps(data).encode(),headers)
        try: res=urlopen(req,timeout=15)
        except HTTPError as e: res=e
        if res.status==429 or res.status>=500:
            time.sleep(float(res.headers.get("Retry-After",2**i)))
            continue
        obj=json.loads(res.read())
        print(path.split('/')[0].split('?')[0],res.status,shape(obj))
        return obj
    raise RuntimeError("transient failure")
tenant=call("sandbox/tenants",{})
key=tenant.get("api_key") or tenant.get("key")
if key:
    call("pincodes/110001")
    call("pincodes/000000")
    call("shipments/invalid")
    event=call("sandbox/ndr",dict(reason_code="CUSTOMER_NOT_REACHABLE",language="hi",customer_name="Test"))
    awb=event.get("awb") or event.get("ndr",{}).get("awb")
    if awb:
        call("ndr?awb="+awb)
        base="shipments/"+awb
        call(base)
        today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
        dt=today+timedelta(days=2 if today.weekday()==5 else 1)
        body=dict(date=dt.isoformat(),slot="morning",note="test")
        call(base+"/reattempt",{**body,"date":"2020-01-01"},"invalid")
        for i in range(2): call(base+"/reattempt",body,"duplicate-probe")
        call(base)
        call("ndr?awb="+awb)

    import zipfile
    rows=zipfile.ZipFile("private/pack.zip").open("sample_conversations.jsonl")
    pin=next(r["gold"]["pincode"] for r in map(json.loads,rows) if r["gold"]["action"]=="address_update")
    call("pincodes/"+pin)
    for action,body in [("address",dict(line1="1 Test",landmark="Park",city="Test",pincode=pin)),("payment-mode",{"mode":"prepaid"}),("rto",{"reason":"customer refused"}),("opt-out",{})]:
        e=call("sandbox/ndr",dict(reason_code="ADDRESS_ISSUE",language="hinglish",customer_name="Test"))
        if "awb" not in e: break
        base="shipments/"+e["awb"]
        call(base+"/"+action,body,"probe-"+action)
        call(base)
