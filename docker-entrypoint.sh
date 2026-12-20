#!/bin/sh
# Runs before the Next.js server. When ghgate is configured, fetch its public CA
# bundle and build HTTPS_PROXY from GHGATE_URL + GHGATE_TOKEN, so the container
# needs only the client token as a secret and picks up a rebuilt ghgate CA on
# every restart.
set -eu

if [ -n "${GHGATE_CA_URL:-}" ]; then
  tmp="$(mktemp)"
  node -e '
    const fs = require("node:fs");
    fetch(process.argv[1])
      .then(async (r) => {
        if (!r.ok) process.exit(1);
        const pem = await r.text();
        if (!pem.includes("BEGIN CERTIFICATE")) process.exit(1);
        fs.writeFileSync(process.argv[2], pem);
      })
      .catch(() => process.exit(1));
  ' "$GHGATE_CA_URL" "$tmp"
  cat /etc/ssl/certs/ca-certificates.crt "$tmp" > /tmp/waymark-ca-bundle.pem
  rm -f "$tmp"
  export NODE_EXTRA_CA_CERTS=/tmp/waymark-ca-bundle.pem
fi

if [ -n "${GHGATE_TOKEN:-}" ] && [ -z "${HTTPS_PROXY:-}${https_proxy:-}" ] && [ -n "${GHGATE_URL:-}" ]; then
  hostport="${GHGATE_URL#http://}"
  hostport="${hostport#https://}"
  hostport="${hostport%%/*}"
  export HTTPS_PROXY="http://x:${GHGATE_TOKEN}@${hostport}"
fi

exec node server.js
