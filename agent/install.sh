#!/usr/bin/env bash
set -euo pipefail

# Installation rapide de TonssProtect Agent sur Ubuntu (VPS Coolify)
AGENT_DIR="/opt/tonssprotect-agent"

echo "[1/4] Préparation des répertoires dans ${AGENT_DIR}..."
sudo mkdir -p "${AGENT_DIR}/quarantine" "${AGENT_DIR}/fail2ban/data" "${AGENT_DIR}/fail2ban/jail.d"

# Copie des fichiers si exécuté depuis le dépôt
cp -f docker-compose.yml Dockerfile requirements.txt agent.py .env.example "${AGENT_DIR}/"
cp -f fail2ban/jail.d/tonssprotect.local "${AGENT_DIR}/fail2ban/jail.d/"

cd "${AGENT_DIR}"

if [ ! -f .env ]; then
  cp .env.example .env
  GENERATED_KEY=$(openssl rand -hex 32)
  sed -i "s/remplacer_par_cle_api_secrete_64_hex/${GENERATED_KEY}/" .env
  echo "[2/4] Fichier .env créé. Clé API générée : ${GENERATED_KEY}"
  echo "      -> Pensez à enregistrer son hash SHA-256 dans TonssBase (server_agents.api_key_hash)."
else
  echo "[2/4] Fichier .env existant conservé."
fi

echo "[3/4] Construction et démarrage des conteneurs (ClamAV, Fail2Ban, Agent)..."
sudo docker compose up -d --build

echo "[4/4] Vérification du statut :"
sudo docker compose ps
