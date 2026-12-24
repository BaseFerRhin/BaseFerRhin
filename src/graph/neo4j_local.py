"""Instance Neo4j dédiée à BaseFerRhin (data/neo4j) : configuration, démarrage, requêtes HTTP.

Inspirée du gestionnaire de UniversalCdisc, adaptée : ports 7476/7689 (jamais l'instance
Homebrew 7474/7687 ni celle de UniversalCdisc 7475/7688), instance sous data/neo4j,
chargement par MERGE via l'API HTTP transactionnelle (pas d'import en masse).

Garde-fous :
- NEO4J_CONF pointe toujours vers data/neo4j/conf ;
- l'écoute est limitée à 127.0.0.1 ;
- les ports doivent être libres ou tenus par cette instance.
"""
from __future__ import annotations

import base64
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
NEO = PROJECT_ROOT / "data" / "neo4j"
CONF_DIR = NEO / "conf"
DATA_DIR = NEO / "data"
LOGS_DIR = NEO / "logs"
RUN_DIR = NEO / "run"
PASSWORD_FILE = NEO / "password.txt"
BOLT_PORT, HTTP_PORT = 7689, 7476
HOST = "127.0.0.1"
DB = "neo4j"
BREW_CONF = Path("/opt/homebrew/Cellar/neo4j/2025.10.1/libexec/conf")
SCHEMA_FILE = Path(__file__).resolve().parent / "schema.cypher"


def _env() -> dict:
    env = dict(os.environ)
    env["NEO4J_CONF"] = str(CONF_DIR)
    return env


def write_conf() -> None:
    """Génère data/neo4j/conf/neo4j.conf (répertoires et ports dédiés)."""
    CONF_DIR.mkdir(parents=True, exist_ok=True)
    for d in (DATA_DIR, LOGS_DIR, RUN_DIR):
        d.mkdir(parents=True, exist_ok=True)
    base = BREW_CONF
    if not (base / "neo4j.conf").exists():
        raise SystemExit("neo4j introuvable (brew install neo4j)")
    jvm = [
        line
        for line in (base / "neo4j.conf").read_text(encoding="utf-8").splitlines()
        if line.startswith("server.jvm.additional=")
    ]
    for name in ("server-logs.xml", "user-logs.xml"):
        if (base / name).exists():
            shutil.copyfile(base / name, CONF_DIR / name)
    lines = [
        "# Instance Neo4j de BaseFerRhin (générée par src/graph) — ne pas pointer ailleurs.",
        f"server.directories.data={DATA_DIR}",
        f"server.directories.logs={LOGS_DIR}",
        f"server.directories.run={RUN_DIR}",
        f"server.logs.config={CONF_DIR / 'server-logs.xml'}",
        f"server.logs.user.config={CONF_DIR / 'user-logs.xml'}",
        f"server.default_listen_address={HOST}",
        "server.bolt.enabled=true",
        f"server.bolt.listen_address={HOST}:{BOLT_PORT}",
        f"server.bolt.advertised_address={HOST}:{BOLT_PORT}",
        "server.http.enabled=true",
        f"server.http.listen_address={HOST}:{HTTP_PORT}",
        f"server.http.advertised_address={HOST}:{HTTP_PORT}",
        "server.https.enabled=false",
        "server.memory.heap.initial_size=512m",
        "server.memory.heap.max_size=1g",
        "server.memory.pagecache.size=512m",
        "dbms.security.auth_enabled=true",
        "dbms.usage_report.enabled=false",
        # Borne le Cypher libre de l'assistant.
        "db.transaction.timeout=60s",
        *jvm,
    ]
    (CONF_DIR / "neo4j.conf").write_text("\n".join(lines) + "\n", encoding="utf-8")


def password() -> str:
    if not PASSWORD_FILE.exists():
        PASSWORD_FILE.parent.mkdir(parents=True, exist_ok=True)
        PASSWORD_FILE.write_text(secrets.token_urlsafe(18) + "\n", encoding="utf-8")
        os.chmod(PASSWORD_FILE, 0o600)
    return PASSWORD_FILE.read_text(encoding="utf-8").strip()


def _port_open(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex((HOST, port)) == 0


def running() -> bool:
    """L'instance du projet écoute-t-elle sur son port HTTP dédié ? Signal définitif.

    On ne se fie pas à ``neo4j status`` seul : sans conf valide il retombe sur l'instance
    Homebrew (7474/7687) et la signalerait « running » à notre place.
    """
    return _port_open(HTTP_PORT)


def status() -> str:
    # S'assurer que la conf existe avant tout appel neo4j, sinon l'outil retombe sur
    # l'instance Homebrew et peut la lire (voire l'arrêter).
    if not (CONF_DIR / "neo4j.conf").exists():
        write_conf()
    out = subprocess.run(["neo4j", "status"], env=_env(), capture_output=True, text=True)
    return (out.stdout + out.stderr).strip()


def stop() -> None:
    if not (CONF_DIR / "neo4j.conf").exists():
        write_conf()
    if running():
        subprocess.run(["neo4j", "stop"], env=_env(), check=True, capture_output=True, text=True)


def start(timeout: int = 120) -> None:
    write_conf()  # toujours écrire la conf d'abord (ports et répertoires dédiés)
    if running():
        return
    for port in (BOLT_PORT, HTTP_PORT):
        if _port_open(port):
            raise SystemExit(
                f"Port {port} déjà utilisé par un autre processus : arrêt."
            )
    # Mot de passe initial : à définir tant que le schéma d'auth n'est pas initialisé
    # (instance arrêtée). Neo4j ne le prend en compte que AVANT le premier démarrage,
    # d'où le garde sur auth.ini.
    if not (DATA_DIR / "dbms" / "auth.ini").exists():
        r = subprocess.run(
            ["neo4j-admin", "dbms", "set-initial-password", password()],
            env=_env(),
            capture_output=True,
            text=True,
        )
        if r.returncode != 0:
            raise SystemExit(
                "Mot de passe initial impossible : " + r.stdout + r.stderr
            )
    out = subprocess.run(["neo4j", "start"], env=_env(), capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit("Démarrage impossible :\n" + out.stdout + out.stderr)
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            query("RETURN 1 AS ok")
            return
        except Exception:
            time.sleep(2)
    raise SystemExit(
        f"Neo4j ne répond pas sur {HOST}:{HTTP_PORT} après {timeout} s (voir {LOGS_DIR}/neo4j.log)"
    )


def query(statement: str, parameters: dict = None, timeout: int = 120) -> dict:
    """API HTTP transactionnelle (une requête, une transaction). Renvoie {'columns': [...], 'rows': [...]}."""
    body = json.dumps(
        {"statements": [{"statement": statement, "parameters": parameters or {}}]}
    ).encode("utf-8")
    req = urllib.request.Request(
        f"http://{HOST}:{HTTP_PORT}/db/{DB}/tx/commit",
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": "Basic "
            + base64.b64encode(f"neo4j:{password()}".encode()).decode(),
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    if res.get("errors"):
        raise RuntimeError(
            "; ".join(f"{e.get('code')}: {e.get('message')}" for e in res["errors"])
        )
    r = res["results"][0]
    return {"columns": r["columns"], "rows": [d["row"] for d in r["data"]]}


def apply_schema(path: Path = SCHEMA_FILE) -> list:
    """Applique un fichier .cypher (contraintes et index), puis attend les index."""
    done = []
    statements = [
        s.strip()
        for s in re.split(r";\s*\n", path.read_text(encoding="utf-8"))
        if s.strip() and not s.strip().startswith("//")
    ]
    for st in statements:
        st = "\n".join(
            line for line in st.splitlines() if not line.strip().startswith("//")
        ).strip()
        if st:
            query(st)
            done.append(st.split("\n")[0][:90])
    query("CALL db.awaitIndexes(600)")
    return done
