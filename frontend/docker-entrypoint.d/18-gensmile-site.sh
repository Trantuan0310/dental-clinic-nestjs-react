#!/bin/sh
# Picks the nginx site before the image's 20-envsubst-on-templates.sh renders it:
#   ADMIN_DOMAIN unset or equal to DOMAIN -> one host for everything (single)
#   ADMIN_DOMAIN set                       -> public site + management app (split)
# The management host uses /etc/nginx/certs/admin/{fullchain,privkey}.pem when
# that folder exists (its own certificate), otherwise the shared certificate,
# which must then list both names.
set -eu
mkdir -p /etc/nginx/templates
if [ -n "${ADMIN_DOMAIN:-}" ] && [ "${ADMIN_DOMAIN}" != "${DOMAIN:-}" ]; then
  cert_dir=/etc/nginx/certs
  [ -f /etc/nginx/certs/admin/fullchain.pem ] && cert_dir=/etc/nginx/certs/admin
  sed "s#__ADMIN_CERT_DIR__#${cert_dir}#g" /etc/nginx/gensmile/split.conf.template \
    > /etc/nginx/templates/default.conf.template
  echo "gensmile: public site ${DOMAIN}, management app ${ADMIN_DOMAIN} (certificate ${cert_dir})"
else
  cp /etc/nginx/gensmile/single.conf.template /etc/nginx/templates/default.conf.template
  echo "gensmile: one host ${DOMAIN:-?}"
fi
