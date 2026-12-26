import hashlib
import logging
import os
import platform
import shutil
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path

import clamd
import psutil
import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("tonssprotect-agent")

# Configuration depuis les variables d'environnement
API_BASE_URL = os.getenv("TONSS_API_URL", "https://tonssprotect.tonssproduction.com").rstrip("/")
API_KEY = os.getenv("TONSS_API_KEY", "")
HOSTNAME = os.getenv("AGENT_HOSTNAME") or platform.node()
PUBLIC_IP = os.getenv("AGENT_PUBLIC_IP", "0.0.0.0")
HEARTBEAT_INTERVAL = int(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "300"))  # 5 minutes
CLAMAV_SCAN_INTERVAL = int(os.getenv("CLAMAV_SCAN_INTERVAL_SECONDS", "900"))  # 15 minutes
MASS_ATTACK_THRESHOLD = int(os.getenv("MASS_ATTACK_THRESHOLD", "10"))

CLAMAV_HOST = os.getenv("CLAMAV_HOST", "clamav")
CLAMAV_PORT = int(os.getenv("CLAMAV_PORT", "3310"))
WATCH_DIR = Path(os.getenv("CONTAINER_WATCH_DIR", "/watch"))
QUARANTINE_DIR = Path(os.getenv("CONTAINER_QUARANTINE_DIR", "/quarantine"))
FAIL2BAN_DB_CANDIDATES = [
    Path("/data/fail2ban/db/fail2ban.sqlite3"),
    Path("/data/fail2ban/fail2ban.sqlite3"),
]

# Configure psutil pour lire le /proc de l'hôte si monté
if Path("/host/proc").exists():
    psutil.PROCFS_PATH = "/host/proc"


def headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "x-tonss-api-key": API_KEY,
        "User-Agent": "TonssProtect-Agent/1.0",
    }


def send_alert(
    severity: str,
    category: str,
    title: str,
    description: str,
    source_ip: str | None = None,
    file_path: str | None = None,
) -> None:
    """Envoie immédiatement une alerte critique vers /api/agent/alert."""
    payload = {
        "hostname": HOSTNAME,
        "severity": severity,
        "category": category,
        "title": title,
        "description": description,
        "source_ip": source_ip,
        "file_path": file_path,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    try:
        resp = requests.post(
            f"{API_BASE_URL}/api/agent/alert",
            json=payload,
            headers=headers(),
            timeout=10,
        )
        if resp.status_code >= 300:
            log.warning("Échec envoi alerte (%s): %s", resp.status_code, resp.text)
        else:
            log.info("Alerte transmise avec succès: %s", title)
    except Exception as exc:
        log.error("Erreur réseau lors de l'envoi de l'alerte: %s", exc)


def get_system_metrics() -> dict:
    """Collecte CPU, RAM et disque du VPS hôte."""
    cpu = round(psutil.cpu_percent(interval=1), 2)
    ram = round(psutil.virtual_memory().percent, 2)
    disk_target = "/host/root" if Path("/host/root").exists() else "/"
    disk = round(psutil.disk_usage(disk_target).percent, 2)
    return {
        "cpu_usage": cpu,
        "ram_usage": ram,
        "disk_usage": disk,
    }


def get_fail2ban_stats(seen_bans: set[tuple[str, int]]) -> tuple[int, list[dict]]:
    """Lit la base SQLite Fail2Ban en lecture seule pour compter et détecter les nouveaux bans."""
    db_path = next((p for p in FAIL2BAN_DB_CANDIDATES if p.exists()), None)
    if not db_path:
        return 0, []

    now_ts = int(time.time())
    new_bans: list[dict] = []
    active_count = 0

    try:
        conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=5)
        cur = conn.cursor()

        # Compter les bans actifs (timeofban + bantime > now ou bantime = -1)
        cur.execute(
            """
            SELECT COUNT(DISTINCT ip)
            FROM bips
            WHERE bantime = -1 OR (timeofban + bantime) > ?
            """,
            (now_ts,),
        )
        row = cur.fetchone()
        active_count = int(row[0]) if row and row[0] else 0

        # Récupérer les bans récents (10 dernières minutes)
        cur.execute(
            """
            SELECT ip, jail, timeofban
            FROM bips
            WHERE timeofban >= ?
            ORDER BY timeofban DESC
            LIMIT 50
            """,
            (now_ts - 600,),
        )
        for ip, jail, timeofban in cur.fetchall():
            key = (str(ip), int(timeofban))
            if key not in seen_bans:
                seen_bans.add(key)
                new_bans.append(
                    {
                        "ip": str(ip),
                        "jail": str(jail),
                        "banned_at": datetime.fromtimestamp(
                            int(timeofban), tz=timezone.utc
                        ).isoformat(),
                    }
                )
        conn.close()
    except Exception as exc:
        log.debug("Lecture Fail2Ban SQLite indisponible: %s", exc)

    return active_count, new_bans


def quarantine_file(file_path: Path, signature: str) -> str:
    """Déplace un fichier infecté vers /quarantine et retire ses permissions."""
    QUARANTINE_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    sha256 = hashlib.sha256(file_path.read_bytes()).hexdigest()[:12]
    safe_name = f"{ts}_{sha256}_{file_path.name}.quarantine"
    dest = QUARANTINE_DIR / safe_name
    shutil.move(str(file_path), str(dest))
    os.chmod(dest, 0o000)
    log.critical("Fichier infecté mis en quarantaine (%s) -> %s", signature, dest)
    return str(dest)


def run_clamav_scan() -> tuple[str, str | None]:
    """Scanne WATCH_DIR via le daemon clamd et met en quarantaine tout malware."""
    if not WATCH_DIR.exists():
        return "unknown", None

    try:
        cd = clamd.ClamdNetworkSocket(host=CLAMAV_HOST, port=CLAMAV_PORT, timeout=30)
        cd.ping()
    except Exception as exc:
        log.warning("ClamAV daemon non joignable (%s:%s): %s", CLAMAV_HOST, CLAMAV_PORT, exc)
        return "error", None

    infected_found = False
    scan_time = datetime.now(timezone.utc).isoformat()

    try:
        for root, _, files in os.walk(WATCH_DIR):
            for fname in files:
                fpath = Path(root) / fname
                # Ignore les fichiers > 25 Mo pour préserver les ressources
                try:
                    if not fpath.is_file() or fpath.stat().st_size > 25 * 1024 * 1024:
                        continue
                    with fpath.open("rb") as fh:
                        result = cd.instream(fh)
                    status, sig = result.get("stream", ("OK", None))
                    if status == "FOUND":
                        infected_found = True
                        q_path = quarantine_file(fpath, sig or "Malware.Generic")
                        send_alert(
                            severity="critical",
                            category="malware",
                            title=f"Malware détecté et mis en quarantaine : {sig}",
                            description=(
                                f"Le fichier {fpath} a été identifié comme infecté ({sig}) "
                                f"et isolé dans {q_path}."
                            ),
                            file_path=str(fpath),
                        )
                except Exception as file_exc:
                    log.debug("Erreur scan fichier %s: %s", fpath, file_exc)
    except Exception as exc:
        log.error("Erreur globale scan ClamAV: %s", exc)
        return "error", scan_time

    return ("infected" if infected_found else "clean"), scan_time


def send_heartbeat(
    metrics: dict,
    banned_count: int,
    clamav_status: str,
    clamav_last_scan: str | None,
) -> None:
    """Envoie le statut périodique (5 min) vers /api/agent/heartbeat."""
    payload = {
        "hostname": HOSTNAME,
        "ip_address": PUBLIC_IP,
        "os_info": f"{platform.system()} {platform.release()}",
        "cpu_usage": metrics["cpu_usage"],
        "ram_usage": metrics["ram_usage"],
        "disk_usage": metrics["disk_usage"],
        "fail2ban_banned_count": banned_count,
        "clamav_status": clamav_status,
        "clamav_last_scan": clamav_last_scan,
        "metadata": {
            "agent_version": "1.0.0",
            "ssh_port": 22022,
        },
    }
    try:
        resp = requests.post(
            f"{API_BASE_URL}/api/agent/heartbeat",
            json=payload,
            headers=headers(),
            timeout=10,
        )
        if resp.status_code >= 300:
            log.warning("Heartbeat refusé (%s): %s", resp.status_code, resp.text)
        else:
            log.info(
                "Heartbeat OK | CPU: %s%% | RAM: %s%% | F2B: %s IP | ClamAV: %s",
                metrics["cpu_usage"],
                metrics["ram_usage"],
                banned_count,
                clamav_status,
            )
    except Exception as exc:
        log.error("Erreur envoi heartbeat: %s", exc)


def main() -> None:
    if not API_KEY:
        log.error("TONSS_API_KEY manquante. Arrêt de l'agent.")
        raise SystemExit(1)

    log.info("Démarrage TonssProtect Agent sur %s -> %s", HOSTNAME, API_BASE_URL)
    seen_bans: set[tuple[str, int]] = set()
    last_clamav_run = 0.0
    last_heartbeat_run = 0.0
    clamav_status = "unknown"
    clamav_last_scan: str | None = None

    while True:
        now = time.time()

        # 1. Surveillance Fail2Ban toutes les 30 secondes (alerte immédiate si pic d'attaque)
        banned_count, new_bans = get_fail2ban_stats(seen_bans)
        if len(new_bans) >= MASS_ATTACK_THRESHOLD:
            sample_ips = ", ".join(b["ip"] for b in new_bans[:5])
            send_alert(
                severity="critical",
                category="intrusion",
                title=f"Attaque massive détectée ({len(new_bans)} IP bannies)",
                description=(
                    f"Fail2Ban vient de bloquer {len(new_bans)} adresses IP sur {HOSTNAME}. "
                    f"Échantillon : {sample_ips}."
                ),
                source_ip=new_bans[0]["ip"],
            )

        # 2. Scan ClamAV périodique
        if now - last_clamav_run >= CLAMAV_SCAN_INTERVAL:
            log.info("Lancement du scan ClamAV sur %s...", WATCH_DIR)
            clamav_status, clamav_last_scan = run_clamav_scan()
            last_clamav_run = now

        # 3. Heartbeat toutes les 5 minutes
        if now - last_heartbeat_run >= HEARTBEAT_INTERVAL:
            metrics = get_system_metrics()
            send_heartbeat(metrics, banned_count, clamav_status, clamav_last_scan)
            last_heartbeat_run = now

        time.sleep(30)


if __name__ == "__main__":
    main()
