#!/usr/bin/env python3
"""Local test of the actual FIFO allocation CTE, using SQLite dialect adapters.
Not a substitute for the PostgreSQL live preflight. No external DB or printer.
"""
from pathlib import Path
import re, sqlite3, json, random
src=(Path(__file__).resolve().parents[1]/'api/routes/aif.js').read_text()
start=src.index('         wanted AS MATERIALIZED (',src.index('AIF_LABEL_COMPANY_FIFO_V2_20261204'))
end=src.index('         SELECT\n           ctx.variant_id AS',start)
cte=src[start:end].strip()
# PostgreSQL UUID/text/numeric casts are not needed in SQLite test fixtures.
cte=re.sub(r'::(?:numeric|text|uuid)\b','',cte)
assert cte.endswith(')')
db=sqlite3.connect(':memory:')
db.create_function('GREATEST',-1,max);db.create_function('LEAST',-1,min)
db.executescript('''
CREATE TABLE ctx(variant_uuid TEXT,reception_id TEXT);
CREATE TABLE aif_stock(variant_id TEXT,qty INTEGER);
CREATE TABLE aif_import_batches(id TEXT PRIMARY KEY,reception_id TEXT);
CREATE TABLE aif_stock_movements(id INTEGER PRIMARY KEY,variant_id TEXT,created_at TEXT,qty_delta INTEGER,source_type TEXT,raw TEXT,source_id TEXT);
''')
query='WITH '+cte+' SELECT variant_id,reception_id,movement_qty,remaining_qty FROM receipt_lots ORDER BY variant_id,reception_id'
count=0
R1='r1';R2='r2';R3='r3'
# Events: (variant, date order, quantity, type, raw, batch)
excluded={'stock_transfer','stock_table_audit','shopify_inventory_webhook','shopify_incident_correction','shopify_incident_restore'}
transfer={'stock_transfer','internal_transfer','shopify_transfer'}
def incoming(e):
    v,t,q,source,raw,b=e
    return q>0 and source not in excluded and not source.startswith('shopify_transfer') and raw.get('reason') not in transfer and raw.get('documentType') not in {'internal_transfer','shopify_transfer'}
def expected(events, stocks, batches, wanted):
    # Independent newest-first allocator, no window SQL and no raw outbound subtraction.
    result={}
    for variant in set(wanted):
        left=max(0,stocks.get(variant,0))
        selected=[(i,e) for i,e in enumerate(events,1) if e[0]==variant and incoming(e)]
        for i,e in sorted(selected,key=lambda p:(p[1][1],p[0]),reverse=True):
            v,t,q,source,raw,b=e
            assigned=min(left,q);left-=assigned
            r=batches.get(raw.get('importBatchId') or raw.get('import_batch_id') or b) if source=='import_batch' or raw.get('reason')=='import_batch_commit' else None
            if r:
                hist,remaining=result.get((v,r),(0,0));result[v,r]=(hist+q,remaining+assigned)
    return sorted((v,r,q,left) for (v,r),(q,left) in result.items())
def run(events,stocks,batches,wanted,explicit=None):
    global count
    for t in ['ctx','aif_stock','aif_import_batches','aif_stock_movements']:db.execute('DELETE FROM '+t)
    db.executemany('INSERT INTO ctx VALUES(?,?)',[(v,'r1') for v in wanted])
    db.executemany('INSERT INTO aif_stock VALUES(?,?)',stocks.items())
    db.executemany('INSERT INTO aif_import_batches VALUES(?,?)',batches.items())
    db.executemany('INSERT INTO aif_stock_movements VALUES(?,?,?,?,?,?,?)',[(i,v,f'{t:08d}',q,source,json.dumps(raw),b) for i,(v,t,q,source,raw,b) in enumerate(events,1)])
    actual=db.execute(query).fetchall(); ref=expected(events,stocks,batches,wanted)
    assert actual==ref,(actual,ref)
    if explicit is not None:assert actual==explicit,(actual,explicit)
    for v in set(wanted):assert sum(row[3] for row in actual if row[0]==v)<=max(0,stocks.get(v,0))
    for v,r,q,left in actual:assert 0<=left<=q
    count+=1
    return actual
batches={'b1':R1,'b2':R2,'b3':R3}
base=[('amber',1,2,'import_batch',{},'b1'),('amber',2,1,'import_batch',{},'b2')]
# Actual audit case: 2+1 received, one transferred, company stock remains 3.
transfer_events=[('amber',3,-1,'stock_transfer',{'reason':'internal_transfer'},None),('amber',3,1,'stock_transfer',{'reason':'internal_transfer'},None)]
run(base+transfer_events,{'amber':3},batches,['amber'],[('amber',R1,2,2),('amber',R2,1,1)])
# A sale at either store: one total deduction from oldest allocation.
run(base+transfer_events+[('amber',4,-1,'shop_sale',{},None)],{'amber':2},batches,['amber'],[('amber',R1,2,1),('amber',R2,1,1)])
run(base+transfer_events,{'amber':1},batches,['amber'],[('amber',R1,2,0),('amber',R2,1,1)])
run(base,{'amber':0},batches,['amber'],[('amber',R1,2,0),('amber',R2,1,0)])
# Fallback transfer logger, technical corrections and Shopify mirror do not create new lots.
for typ,raw in [('manual_stock_edit',{'reason':'internal_transfer'}),('manual_stock_edit',{'documentType':'internal_transfer'}),('stock_table_audit',{}),('shopify_inventory_webhook',{}),('shopify_incident_restore',{}),('shopify_transfer_in',{})]:
    run(base+[('amber',3,1,typ,raw,None)],{'amber':3},batches,['amber'],[('amber',R1,2,2),('amber',R2,1,1)])
# New receipts have priority over older stock; no double deduction or duplicate assignment.
run(base+[('amber',4,4,'import_batch',{},'b3')],{'amber':5},batches,['amber'],[('amber',R1,2,0),('amber',R2,1,1),('amber',R3,4,4)])
# More than one committed movement from the same receipt, including fallback raw batch identity.
run(base+[('amber',3,2,'manual_stock_edit',{'reason':'import_batch_commit','importBatchId':'b1'},'fallback')],{'amber':3},batches,['amber'],[('amber',R1,4,2),('amber',R2,1,1)])
# New unrelated intake is allocated separately; old receipt cannot claim it.
run(base+[('amber',4,4,'manual_stock_edit',{},None)],{'amber':4},batches,['amber'],[('amber',R1,2,0),('amber',R2,1,0)])
# Duplicate requested variant cannot multiply incoming rows; outside variant never enters.
run(base+[('sock',1,4,'manual_stock_edit',{},None)],{'amber':3,'sock':4},batches,['amber','amber'],[('amber',R1,2,2),('amber',R2,1,1)])
# Randomized mixed incoming, transfers, sales, corrections, identical timestamps.
rng=random.Random(20261204)
for test in range(250):
    events=[]
    for i in range(rng.randint(1,70)):
        v=rng.choice(['s','m','sock']);t=rng.randint(1,12);qty=rng.randint(-3,5);typ=rng.choice(['import_batch','manual_stock_edit','stock_transfer','shop_sale','stock_table_audit','shopify_transfer_in']);raw={};batch=rng.choice(list(batches)) if typ=='import_batch' else None
        if typ=='manual_stock_edit' and rng.random()<.25:raw={'reason':'internal_transfer'}
        events.append((v,t,qty,typ,raw,batch))
    run(events,{v:rng.randint(0,30) for v in ['s','m','sock']},batches,['s','m'])
print(f'FIFO CORE SQL (SQLite dialect adapter): {count} scenario checks passed; no PostgreSQL or printing.')
