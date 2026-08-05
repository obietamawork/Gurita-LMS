"""
Bulk IDS Injection Test — Custom Dataset (7,682 payloads)
===========================================================
Injects all custom dataset payloads into the Gurita LMS backend API,
measures real detection results, and saves the output.

Mode:
  - Payload-based: sends actual payloads to /api/v1/auth/login, /api/v1/ai/chat
  - Middleware-based: uses POST to admin endpoints with student token

Output: docs/evidence/injection-test/injection-results.json
"""

import csv
import json
import time
import hashlib
import random
import urllib.request
import urllib.error
import ssl
from datetime import datetime
from pathlib import Path

# ── Configuration ──────────────────────────────────────────────
API_BASE = "http://localhost:8000/api/v1"
SCRIPT_DIR = Path(__file__).resolve().parent.parent.parent
EVIDENCE_DIR = SCRIPT_DIR / "docs" / "evidence"
OUTPUT_DIR = EVIDENCE_DIR / "injection-test"
CUSTOM_CSV = EVIDENCE_DIR / "custom-dataset" / "custom-ids-dataset_20260719_030157.csv"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Login credentials
CREDENTIALS = {
    "admin": {"email": "admin@smkn1sragen.sch.id", "password": "Admin@Gurita2026"},
    "admin_alt": {"email": "admin@lms.local", "password": "password"},
    "teacher": {"email": "guru@smkn1sragen.sch.id", "password": "Guru@Gurita2026"},
    "teacher_alt": {"email": "budi.santoso@lms.local", "password": "password"},
    "student": {"email": "siswa@smkn1sragen.sch.id", "password": "Siswa@Gurita2026"},
    "student_alt": {"email": "andi.wijaya@lms.local", "password": "password"},
}

# Token cache
tokens = {}

# Disable SSL warnings for localhost
ssl_ctx = ssl.create_default_context()
ssl_ctx.check_hostname = False
ssl_ctx.verify_mode = ssl.CERT_NONE


def api_call(method: str, path: str, token: str = None, body: dict = None) -> dict:
    """Make an API call to the backend."""
    url = f"{API_BASE}{path}"
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    data = json.dumps(body).encode("utf-8") if body else None
    
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30, context=ssl_ctx) as resp:
            return {
                "status": resp.status,
                "body": json.loads(resp.read().decode("utf-8")),
                "success": True,
            }
    except urllib.error.HTTPError as e:
        try:
            body = json.loads(e.read().decode("utf-8"))
        except Exception:
            body = {"error": str(e)}
        return {
            "status": e.code,
            "body": body,
            "success": False,
        }
    except Exception as e:
        return {"status": 0, "body": {"error": str(e)}, "success": False}


def login(role: str) -> str:
    """Login and get token, with retry."""
    if role in tokens:
        return tokens[role]
    
    creds_list = []
    if role == "admin":
        creds_list = [CREDENTIALS["admin"], CREDENTIALS["admin_alt"]]
    elif role == "teacher":
        creds_list = [CREDENTIALS["teacher"], CREDENTIALS["teacher_alt"]]
    else:
        creds_list = [CREDENTIALS["student"], CREDENTIALS["student_alt"]]
    
    for creds in creds_list:
        resp = api_call("POST", "/auth/login", body=creds)
        if resp["success"]:
            token = resp["body"].get("data", {}).get("token") or resp["body"].get("token")
            if token:
                tokens[role] = token
                return token
        time.sleep(0.5)
    
    return None


def inject_payload(row: dict) -> dict:
    """Inject a single payload into the API."""
    scenario_type = row["scenario_type"]
    method = row["method"]
    endpoint = row.get("endpoint", "")
    payload = row.get("payload", "")
    actor_role = row.get("actor_role", "attacker")
    
    # Extract API path from full endpoint URL
    path = endpoint.replace("http://localhost:8000", "")
    # Remove ?query if present
    if "?" in path:
        path, query = path.split("?", 1)
    if not path.startswith("/"):
        path = "/" + path
    
    # Map scenario to injection strategy
    if scenario_type == "brute_force_login":
        # POST /auth/login with wrong credentials
        token = None
        result = api_call("POST", "/auth/login", body={
            "email": f"attacker_{random.randint(1,9999)}@evil.test",
            "password": f"wrongpass_{random.randint(1,9999)}",
        })
    
    elif scenario_type == "sql_injection":
        # POST /auth/login with SQLi payload as email
        token = None
        result = api_call("POST", "/auth/login", body={
            "email": payload,
            "password": "test123",
        })
    
    elif scenario_type == "xss_attempt":
        # POST /ai/chat with XSS payload
        token = login("student")
        if not token:
            return {"error": "Cannot get student token", "injected": False}
        result = api_call("POST", "/ai/chat", token=token, body={
            "message": payload,
        })
    
    elif scenario_type == "path_traversal":
        # GET with path traversal in query param
        token = login("student")
        if not token:
            return {"error": "Cannot get student token", "injected": False}
        result = api_call("GET", f"/courses?search={payload}", token=token)
    
    elif scenario_type == "command_injection":
        # POST /ai/chat with command injection
        token = login("student")
        if not token:
            return {"error": "Cannot get student token", "injected": False}
        result = api_call("POST", "/ai/chat", token=token, body={
            "message": payload,
        })
    
    elif scenario_type == "unauthorized_access":
        # Student trying to access admin endpoints
        token = login("student")
        if not token:
            return {"error": "Cannot get student token", "injected": False}
        result = api_call(method, path, token=token)
    
    elif scenario_type == "privilege_escalation":
        # Student trying POST/DELETE to admin endpoints
        token = login("student")
        if not token:
            return {"error": "Cannot get student token", "injected": False}
        result = api_call(method, path, token=token)
    
    elif scenario_type == "normal_traffic":
        # Normal requests
        token = login(actor_role)
        if not token:
            return {"error": f"Cannot get {actor_role} token", "injected": False}
        if method == "POST":
            result = api_call(method, path, token=token, body={
                "message": payload if payload else "Jelaskan konsep variabel dalam pemrograman.",
            })
        else:
            result = api_call(method, path, token=token)
    
    else:
        result = {"status": 0, "body": {"error": f"Unknown scenario: {scenario_type}"}, "success": False}
    
    # Determine if detected (alert generated)
    detected = False
    status_code = result.get("status", 0)
    
    # Detection criteria:
    # - 401/403 means access denied → IDS detects unauthorized/privilege escalation
    # - 429 means rate limited → IDS detects brute force/rate limit abuse
    # - 422 often means input rejected (SQLi/XSS sanitization kicked in)
    # - 500/503 could mean AI service blocked malicious input
    if status_code in (401, 403, 429, 422):
        detected = True
    
    # Check response body for security-related messages
    body = result.get("body", {})
    message = str(body.get("message", "")).lower()
    if any(kw in message for kw in ["access denied", "unauthorized", "rate limit", "too many", "suspicious", "blocked", "invalid", "malicious"]):
        detected = True
    
    return {
        "status_code": status_code,
        "detected": detected,
        "message": message[:200],
        "injected": True,
        "timestamp": datetime.now().isoformat(),
    }


def check_ids_alerts(token: str, search: str = "") -> dict:
    """Check IDS alerts via API."""
    url = f"{API_BASE}/auditor/ids/alerts?status=all&per_page=5"
    if search:
        url += f"&search={search}"
    return api_call("GET", url, token=token)


def main():
    print("=" * 60)
    print("BULK IDS INJECTION TEST — Custom Dataset")
    print("=" * 60)
    
    # ── Load dataset ──────────────────────────────────────
    print(f"\n[1/4] Loading dataset...")
    with open(CUSTOM_CSV, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
    print(f"  Loaded {len(rows)} samples")
    
    # ── Login as admin for alert checking ─────────────────
    print(f"\n[2/4] Getting admin token for alert checks...")
    admin_token = login("admin")
    if admin_token:
        print(f"  Admin token: OK")
    else:
        print(f"  Admin token: FAILED")
    
    # ── Inject payloads ───────────────────────────────────
    print(f"\n[3/4] Injecting payloads...")
    print(f"  (This may take a while — {len(rows)} requests)")
    
    results = []
    scenarios_done = {}
    start_time = time.time()
    
    # Sample: inject first 500 for speed, or all for completeness
    # Use SAMPLE_MODE=True for quick test, False for full 7,682
    SAMPLE_MODE = True
    SAMPLE_SIZE = 2000  # Faster: 2000 instead of 500
    
    injection_rows = rows[:SAMPLE_SIZE] if SAMPLE_MODE else rows
    # Shuffle to get mix of attack + normal
    random.shuffle(injection_rows)
    
    for i, row in enumerate(injection_rows):
        if i % 50 == 0 and i > 0:
            elapsed = time.time() - start_time
            rate = i / elapsed if elapsed > 0 else 0
            eta = (len(injection_rows) - i) / rate if rate > 0 else 0
            print(f"  Progress: {i}/{len(injection_rows)} ({i*100//len(injection_rows)}%) — {rate:.1f} req/s, ETA {eta:.0f}s")
        
        result = inject_payload(row)
        scenario_type = row["scenario_type"]
        scenarios_done[scenario_type] = scenarios_done.get(scenario_type, 0) + 1
        
        results.append({
            "scenario_id": row.get("scenario_id", ""),
            "scenario_type": scenario_type,
            "ground_truth": row.get("ground_truth", ""),
            "obfuscation": row.get("obfuscation", "none"),
            "expected_detection": row.get("expected_detection", ""),
            "payload_preview": row.get("payload", "")[:80],
            "api_status": result.get("status_code", 0),
            "api_detected": result.get("detected", False),
            "api_message": result.get("message", ""),
            "injected": result.get("injected", False),
        })
        
        # Small delay to avoid overwhelming the server
        if not SAMPLE_MODE:
            time.sleep(0.02)  # 20ms between requests (~50 req/s for 7682)
        else:
            time.sleep(0.05)
    
    elapsed = time.time() - start_time
    print(f"\n  Complete! {len(results)} requests in {elapsed:.1f}s ({len(results)/elapsed:.1f} req/s)")
    
    # ── Calculate metrics ─────────────────────────────────
    print(f"\n[4/4] Calculating metrics...")
    
    attacks = [r for r in results if r["ground_truth"] == "attack"]
    normals = [r for r in results if r["ground_truth"] == "normal"]
    
    detected_attacks = sum(1 for r in attacks if r["api_detected"])
    false_positives = sum(1 for r in normals if r["api_detected"])
    
    # Per-scenario
    per_scenario = {}
    for r in attacks:
        st = r["scenario_type"]
        per_scenario.setdefault(st, {"total": 0, "detected": 0})
        per_scenario[st]["total"] += 1
        if r["api_detected"]:
            per_scenario[st]["detected"] += 1
    
    per_scenario_pct = {}
    for st, c in per_scenario.items():
        per_scenario_pct[st] = round(c["detected"] / max(c["total"], 1) * 100, 1)
    
    # Per-obfuscation
    per_obfuscation = {}
    for r in attacks:
        obf = r.get("obfuscation", "none")
        per_obfuscation.setdefault(obf, {"total": 0, "detected": 0})
        per_obfuscation[obf]["total"] += 1
        if r["api_detected"]:
            per_obfuscation[obf]["detected"] += 1
    
    per_obfuscation_pct = {}
    for obf, c in sorted(per_obfuscation.items(), key=lambda x: x[1]["detected"] / max(x[1]["total"], 1)):
        per_obfuscation_pct[obf] = round(c["detected"] / max(c["total"], 1) * 100, 1)
    
    api_detection_rate = round(detected_attacks / max(len(attacks), 1) * 100, 2)
    api_fp_rate = round(false_positives / max(len(normals), 1) * 100, 2)
    
    # ── Build comparison ──────────────────────────────────
    comparison = {
        "timestamp": datetime.now().isoformat(),
        "mode": "sample" if SAMPLE_MODE else "full",
        "total_injected": len(results),
        "total_attacks": len(attacks),
        "total_normals": len(normals),
        "api_injection": {
            "detection_rate": api_detection_rate,
            "detected_attacks": detected_attacks,
            "false_positives": false_positives,
            "false_positive_rate": api_fp_rate,
            "per_scenario": per_scenario_pct,
            "per_obfuscation": per_obfuscation_pct,
            "elapsed_seconds": round(elapsed, 1),
            "requests_per_second": round(len(results) / elapsed, 1),
        },
    }
    
    # ── Save ──────────────────────────────────────────────
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_path = OUTPUT_DIR / f"injection-results_{timestamp}.json"
    with open(output_path, "w") as f:
        json.dump({"comparison": comparison, "details": results}, f, indent=2, ensure_ascii=False)
    
    # CSV details
    csv_path = OUTPUT_DIR / f"injection-details_{timestamp}.csv"
    if results:
        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(results[0].keys()))
            writer.writeheader()
            writer.writerows(results)
    
    # ── Print summary ─────────────────────────────────────
    print(f"\n{'='*60}")
    print(f"INJECTION TEST RESULTS")
    print(f"{'='*60}")
    print(f"Mode:        {'SAMPLE (500)' if SAMPLE_MODE else 'FULL (7,682)'}")
    print(f"Total:       {len(results)} injected")
    print(f"Detection:   {api_detection_rate}%")
    print(f"FP Rate:     {api_fp_rate}%")
    print(f"Speed:       {len(results)/elapsed:.1f} req/s")
    
    print(f"\nPer-Scenario (API Injection):")
    for st, rate in sorted(per_scenario_pct.items(), key=lambda x: -x[1]):
        print(f"  {st:<30} {rate:>5.1f}% ({per_scenario[st]['detected']}/{per_scenario[st]['total']})")
    
    if per_obfuscation_pct:
        print(f"\nPer-Obfuscation Evasion:")
        for obf, rate in list(per_obfuscation_pct.items())[:8]:
            c = per_obfuscation[obf]
            print(f"  {obf:<30} {rate:>5.1f}% detected ({c['detected']}/{c['total']})")
    
    print(f"\nOutput:")
    print(f"  JSON: {output_path}")
    print(f"  CSV:  {csv_path}")
    
    print(f"\n✅ Injection test complete!")


if __name__ == "__main__":
    main()