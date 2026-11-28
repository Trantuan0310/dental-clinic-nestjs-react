#!/usr/bin/env bash
# Moves the management app (sign-in and staff screens) to its own subdomain,
# e.g. admin.gensmile.online, leaving the public site on DOMAIN.
#
#   cd /opt/dental-clinic/production
#   bash scripts/admin-subdomain-vps.sh admin.gensmile.online
#   bash scripts/deploy-vps.sh        # rebuild the web image with the new host
#
# Before: a DNS A record for the subdomain pointing at this server.
# It: checks that record, gets a Let's Encrypt certificate for the subdomain
# (certbot standalone; the web container is stopped for a few seconds), copies
# it to $TLS_CERT_DIR/admin/ (nginx uses it for the management host), sets up
# renewal that copies the new files and restarts the web container, and writes
# ADMIN_DOMAIN to .env.production. Set CERTBOT_EMAIL to get expiry emails.
# Details and rollback: docs/08_Deployment/SUBDOMAIN_ADMIN.md
set -euo pipefail
ADMIN="${1:-}"
[ -n "$ADMIN" ] || { echo "usage: bash scripts/admin-subdomain-vps.sh admin.your-domain"; exit 1; }
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
envval() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"'"'" ; }

[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"
DOMAIN="$(envval DOMAIN)"; TLS_DIR="$(envval TLS_CERT_DIR)"
[ -n "$DOMAIN" ] && [ -n "$TLS_DIR" ] || die "DOMAIN or TLS_CERT_DIR missing in $ENV_FILE"
[ "$ADMIN" != "$DOMAIN" ] || die "the subdomain must differ from DOMAIN ($DOMAIN)"

echo "==> DNS"
MY_IP="$(curl -4 -fsS -m 10 https://api.ipify.org || true)"
DNS_IP="$(getent ahostsv4 "$ADMIN" | awk 'NR==1{print $1}' || true)"
echo "this server: ${MY_IP:-?}   $ADMIN -> ${DNS_IP:-(no record)}"
[ -n "$DNS_IP" ] || die "no A record for $ADMIN yet (add it at your DNS provider, wait a few minutes)"
if [ -n "$MY_IP" ] && [ "$DNS_IP" != "$MY_IP" ]; then
  die "$ADMIN points to $DNS_IP, not this server ($MY_IP). With Cloudflare, set the record to 'DNS only' (grey cloud)."
fi

echo "==> Certificate"
command -v certbot >/dev/null || { apt-get update -qq && apt-get install -y -qq certbot; }
COMPOSE="docker compose --env-file $ROOT/$ENV_FILE -f $ROOT/$COMPOSE_FILE"
ACCOUNT=(--register-unsafely-without-email)
[ -n "${CERTBOT_EMAIL:-}" ] && ACCOUNT=(-m "$CERTBOT_EMAIL")
COPY="mkdir -p $TLS_DIR/admin && cp -L /etc/letsencrypt/live/$ADMIN/fullchain.pem /etc/letsencrypt/live/$ADMIN/privkey.pem $TLS_DIR/admin/ && chmod 600 $TLS_DIR/admin/privkey.pem"
certbot certonly --standalone --non-interactive --agree-tos "${ACCOUNT[@]}" \
  --keep-until-expiring -d "$ADMIN" \
  --pre-hook "$COMPOSE stop web" \
  --post-hook "$COMPOSE start web" \
  --deploy-hook "$COPY"
# The deploy hook only runs when a new certificate is issued: copy now too.
sh -c "$COPY"
ls -l "$TLS_DIR/admin"

echo "==> $ENV_FILE"
if grep -qE '^ADMIN_DOMAIN=' "$ENV_FILE"; then
  sed -i "s#^ADMIN_DOMAIN=.*#ADMIN_DOMAIN=$ADMIN#" "$ENV_FILE"
else
  printf '\n# Management app on its own subdomain (scripts/admin-subdomain-vps.sh)\nADMIN_DOMAIN=%s\n' "$ADMIN" >> "$ENV_FILE"
fi
grep -E '^(DOMAIN|ADMIN_DOMAIN)=' "$ENV_FILE"

cat <<MSG

Done. Now rebuild and restart:  bash scripts/deploy-vps.sh
Then: https://$DOMAIN = public site, https://$ADMIN = sign-in and staff screens.
Staff must sign in again once, on https://$ADMIN.
MSG
