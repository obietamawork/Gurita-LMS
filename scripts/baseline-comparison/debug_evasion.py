"""Debug: Show exactly which payloads evade detection."""
import csv
from collections import Counter

f = open('docs/evidence/injection-test/full-injection-details_20260719_055105.csv', 'r', encoding='utf-8-sig')
reader = csv.DictReader(f)
rows = list(reader)
f.close()

attacks = [r for r in rows if r['ground_truth'] == 'attack']
print(f'Total attacks: {len(attacks)}')
print(f'Detected: {sum(1 for r in attacks if r["api_detected"] == "True")}')
print(f'Undetected: {sum(1 for r in attacks if r["api_detected"] != "True")}')

print('\n=== Per Scenario detail ===')
for st in sorted(set(r['scenario_type'] for r in attacks)):
    st_attacks = [r for r in attacks if r['scenario_type'] == st]
    st_detected = sum(1 for r in st_attacks if r['api_detected'] == 'True')
    pct = st_detected * 100 // max(len(st_attacks), 1)
    print(f'\n{st}: {st_detected}/{len(st_attacks)} ({pct}%)')
    st_undetected = [r for r in st_attacks if r['api_detected'] != 'True']
    if st_undetected:
        print(f'  Undetected (showing first 5):')
        for r in st_undetected[:5]:
            payload = r['payload_preview'][:100]
            status = r['api_status']
            msg = r['api_message'][:80]
            obf = r['obfuscation']
            print(f'    [{obf}] status={status} msg={msg}')
            print(f'    payload: {payload}')
            print()

print('\n=== Per Obfuscation Breakdown ===')
per_obf = {}
for r in attacks:
    obf = r['obfuscation']
    st = r['scenario_type']
    key = f"{obf}|{st}"
    per_obf.setdefault(key, {'total': 0, 'detected': 0, 'examples': []})
    per_obf[key]['total'] += 1
    if r['api_detected'] == 'True':
        per_obf[key]['detected'] += 1
    elif len(per_obf[key]['examples']) < 2:
        per_obf[key]['examples'].append(r['payload_preview'][:100])

for key in sorted(per_obf.keys()):
    d = per_obf[key]
    pct = d['detected'] * 100 // max(d['total'], 1)
    if pct < 95:
        obf, st = key.split('|', 1)
        print(f'\n  {st} [{obf}]: {d["detected"]}/{d["total"]} ({pct}%)')
        for ex in d['examples']:
            print(f'    → {ex}')

print('\n=== Normal traffic check ===')
normals = [r for r in rows if r['ground_truth'] == 'normal']
fps = [r for r in normals if r['api_detected'] == 'True']
print(f'Normal: {len(normals)} total, {len(fps)} false positives')
if fps:
    for r in fps[:3]:
        print(f'  FP: status={r["api_status"]} msg={r["api_message"][:80]}')

# Check if undetected payloads actually contain attack patterns
print('\n=== Why are they undetected? (pattern matching test) ===')
undetected = [r for r in attacks if r['api_detected'] != 'True']
by_status = Counter(str(r['api_status']) for r in undetected)
print(f'Status distribution: {dict(by_status)}')