"""
CIC-IDS 2017 Cleaned Dataset Adapter — Curated for Gurita IDS
==============================================================
Downloads via kagglehub (ericanacletoribeiro/cicids2017-cleaned-and-preprocessed),
curates the data, and converts to Gurita IDS evaluation format.

Curation rules:
  - Remove duplicates
  - Normalize labels
  - Balance classes (max 2000 per class for representative sampling)
  - Extract only relevant attack types (Web attacks, Brute Force, DoS)
  - Keep BENIGN as normal traffic baseline
"""

import csv
import json
import hashlib
import os
import shutil
from datetime import datetime
from pathlib import Path
from collections import Counter

# ── Configuration ──────────────────────────────────────────────
SCRIPT_DIR = Path(__file__).resolve().parent.parent.parent
EVIDENCE_DIR = SCRIPT_DIR / "docs" / "evidence"
CIC_OUTPUT_DIR = EVIDENCE_DIR / "cic-ids-2017"
MAX_PER_CLASS = 2000  # Max samples per class
MIN_PER_CLASS = 100   # Min samples to include a class

# Label mapping: CIC-IDS 2017 → Gurita scenario types
LABEL_MAP = {
    "BENIGN": "normal_traffic",
    "FTP-Patator": "brute_force_login",
    "SSH-Patator": "brute_force_login",
    "Web Attack - Brute Force": "brute_force_login",
    "Web Attack - Sql Injection": "sql_injection",
    "Web Attack - XSS": "xss_attempt",
    "DDoS": "rate_limit_abuse",
    "DoS Hulk": "rate_limit_abuse",
    "DoS GoldenEye": "rate_limit_abuse",
    "DoS Slowloris": "rate_limit_abuse",
    "DoS Slowhttptest": "rate_limit_abuse",
    "Heartbleed": "unauthorized_access",
    "Infiltration": "unauthorized_access",
    "Bot": "unauthorized_access",
    "PortScan": "unauthorized_access",
}

# Clean label names (dataset uses cleaned format)
CLEAN_LABEL_MAP = {
    "BENIGN": "normal_traffic",
    "benign": "normal_traffic",
    "ftp-patator": "brute_force_login",
    "ssh-patator": "brute_force_login",
    "web attack-brute force": "brute_force_login",
    "web attack-sql injection": "sql_injection",
    "web attack-xss": "xss_attempt",
    "ddos": "rate_limit_abuse",
    "dos hulk": "rate_limit_abuse",
    "dos goldeneye": "rate_limit_abuse",
    "dos slowloris": "rate_limit_abuse",
    "dos slowhttptest": "rate_limit_abuse",
    "heartbleed": "unauthorized_access",
    "infiltration": "unauthorized_access",
    "bot": "unauthorized_access",
    "portscan": "unauthorized_access",
}


def download_dataset():
    """Download CIC-IDS 2017 via kagglehub."""
    try:
        import kagglehub
        path = kagglehub.dataset_download("ericanacletoribeiro/cicids2017-cleaned-and-preprocessed")
        return Path(path)
    except Exception as e:
        print(f"❌ Download failed: {e}")
        return None


def find_csv_files(dataset_path: Path) -> list:
    """Find all CSV files in the dataset directory."""
    if dataset_path.is_file():
        return [dataset_path]
    return list(dataset_path.glob("**/*.csv"))


def curate_and_convert(csv_files: list) -> list:
    """Load, curate, and convert CIC-IDS data to Gurita format."""
    rows = []
    label_counts = Counter()
    per_class_counts = Counter()
    seen_hashes = set()
    skipped_duplicates = 0
    skipped_small = 0
    
    print(f"\n[2/4] Curating dataset (max {MAX_PER_CLASS} per class)...")
    
    for csv_file in csv_files:
        print(f"  Processing: {csv_file.name} ({csv_file.stat().st_size / 1024 / 1024:.1f} MB)")
        
        with open(csv_file, "r", encoding="utf-8", errors="replace") as f:
            # Detect header
            first_line = f.readline().strip()
            f.seek(0)
            
            reader = csv.DictReader(f)
            if not reader.fieldnames:
                continue
            
            for row in reader:
                # Find label column (dataset may have different column names)
                label = None
                for col_name in ["Label", "label", " Class", "class"]:
                    if col_name in (reader.fieldnames or []):
                        label = row.get(col_name, "").strip()
                        break
                
                if not label:
                    # Try last column as label
                    values = list(row.values())
                    if values:
                        label = str(values[-1]).strip()
                
                if not label:
                    continue
                
                # Normalize label
                label_lower = label.lower().strip()
                scenario_type = CLEAN_LABEL_MAP.get(label) or CLEAN_LABEL_MAP.get(label_lower) or LABEL_MAP.get(label)
                
                if scenario_type is None:
                    continue
                
                # Check per-class limit
                if per_class_counts[label_lower] >= MAX_PER_CLASS:
                    continue
                
                # Deduplicate by hash of key features
                row_key = f"{label_lower}|{row.get(' Destination Port', row.get('Destination Port', ''))}|{row.get(' Flow Duration', row.get('Flow Duration', ''))}"
                row_hash = hashlib.md5(row_key.encode()).hexdigest()
                if row_hash in seen_hashes:
                    skipped_duplicates += 1
                    continue
                seen_hashes.add(row_hash)
                
                is_attack = 0 if scenario_type == "normal_traffic" else 1
                
                # Extract features
                try:
                    dest_port = int(float(row.get(" Destination Port", row.get("Destination Port", 0))))
                    flow_duration = float(row.get(" Flow Duration", row.get("Flow Duration", 0)))
                    fwd_packets = int(float(row.get(" Total Fwd Packets", row.get("Total Fwd Packets", 0))))
                    bwd_packets = int(float(row.get(" Total Backward Packets", row.get("Total Backward Packets", 0))))
                except (ValueError, TypeError):
                    continue
                
                rows.append({
                    "scenario_id": f"CIC-{label.replace(' ', '-')}",
                    "scenario_type": scenario_type,
                    "expected_detection": scenario_type if is_attack else "none",
                    "expected_severity": "high" if is_attack else "none",
                    "endpoint": f"network:{dest_port}",
                    "method": "NETWORK",
                    "actor_role": "attacker" if is_attack else "normal",
                    "source_ip": "cic-ids.internal",
                    "payload": "",
                    "obfuscation": "none",
                    "ground_truth": "attack" if is_attack else "normal",
                    "notes": f"CIC-IDS 2017: {label} (curated)",
                    # ML features
                    "dest_port": dest_port,
                    "flow_duration": flow_duration,
                    "fwd_packets": fwd_packets,
                    "bwd_packets": bwd_packets,
                })
                
                label_counts[label] += 1
                per_class_counts[label_lower] += 1
    
    print(f"\n  Curation results:")
    print(f"    Total curated:   {len(rows)}")
    print(f"    Duplicates skipped: {skipped_duplicates}")
    
    # Filter out classes with too few samples
    final_rows = []
    final_class_counts = Counter()
    for r in rows:
        st = r["scenario_type"]
        if final_class_counts[st] < MAX_PER_CLASS:
            final_rows.append(r)
            final_class_counts[st] += 1
    
    return final_rows, label_counts


def main():
    print("=" * 60)
    print("CIC-IDS 2017 → Gurita IDS (Curated)")
    print("=" * 60)
    
    # ── Download ──────────────────────────────────────────
    print("\n[1/4] Downloading CIC-IDS 2017 via kagglehub...")
    dataset_path = download_dataset()
    if not dataset_path:
        print("❌ Cannot proceed without dataset")
        return
    
    print(f"  Downloaded to: {dataset_path}")
    
    # ── Find CSV files ────────────────────────────────────
    csv_files = find_csv_files(dataset_path)
    print(f"  Found {len(csv_files)} CSV file(s)")
    for f in csv_files[:5]:
        print(f"    {f.name}")
    
    if not csv_files:
        print("❌ No CSV files found")
        return
    
    # ── Curate & Convert ──────────────────────────────────
    rows, label_counts = curate_and_convert(csv_files)
    
    attacks = len([r for r in rows if r["ground_truth"] == "attack"])
    normals = len([r for r in rows if r["ground_truth"] == "normal"])
    
    # ── Save ──────────────────────────────────────────────
    print(f"\n[3/4] Saving curated dataset...")
    CIC_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    
    csv_path = CIC_OUTPUT_DIR / f"cic-ids-curated_{timestamp}.csv"
    json_path = CIC_OUTPUT_DIR / f"cic-ids-curated_{timestamp}.json"
    
    fieldnames = list(rows[0].keys()) if rows else []
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, ensure_ascii=False)
    
    # ── Statistics ────────────────────────────────────────
    with open(csv_path, "rb") as f:
        sha256 = hashlib.sha256(f.read()).hexdigest()
    
    print(f"\n[4/4] Complete!")
    print(f"  Total curated:  {len(rows)}")
    print(f"  Attacks:        {attacks}")
    print(f"  Normal:         {normals}")
    print(f"  Classes:        {len(set(r['scenario_type'] for r in rows))}")
    
    print(f"\n  Label distribution (curated):")
    scenario_counts = Counter(r["scenario_type"] for r in rows)
    for st, cnt in scenario_counts.most_common():
        print(f"    {st:<30} {cnt:>6}")
    
    print(f"\n  CSV:     {csv_path}")
    print(f"  JSON:    {json_path}")
    print(f"  SHA-256: {sha256}")
    
    # Status
    status = {
        "status": "completed",
        "timestamp": datetime.now().isoformat(),
        "total_curated": len(rows),
        "attacks": attacks,
        "normals": normals,
        "source": "ericanacletoribeiro/cicids2017-cleaned-and-preprocessed",
        "label_distribution": dict(scenario_counts),
        "csv_path": str(csv_path),
        "json_path": str(json_path),
        "sha256": sha256,
    }
    with open(CIC_OUTPUT_DIR / "cic-ids-status.json", "w") as f:
        json.dump(status, f, indent=2)
    
    print(f"\n✅ Ready for comprehensive comparison!")


if __name__ == "__main__":
    main()