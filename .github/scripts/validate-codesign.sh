#!/bin/sh
# Usage: ./validate-codesign.sh [--verbose] <file>
# Validates <file> against its <file>.p7s signature,
# trusting Microsoft Root Certificate Authority 2011 as the root CA.
# The .p7s must be a standard CMS ContentInfo. Run wrap-p7s.sh first on bare SignedData signatures.
# Set CA_FILE to use a root CA certificate (PEM or DER) at another path.
# Without the root CA, the signature is still checked but the script exits 1.

set -eu

CA_URL=https://www.microsoft.com/pki/certs/MicRooCerAut2011_2011_03_22.crt
CA_FILE=${CA_FILE:-${CA_URL##*/}}
FILE=
VERBOSE=

usage() {
  echo "Usage: $0 [--verbose] <file>" >&2
  exit 2
}

for arg in "$@"; do
  case "$arg" in
    --verbose) VERBOSE=1 ;;
    -*) usage ;;
    *)
      [ -z "$FILE" ] || usage
      FILE=$arg
      ;;
  esac
done

[ -n "$FILE" ] || usage

SIG=$FILE.p7s

if [ ! -f "$FILE" ]; then
  echo "$FILE: file not found" >&2
  exit 1
fi

if [ ! -f "$SIG" ]; then
  echo "$FILE: signature $SIG not found" >&2
  exit 1
fi

if [ ! -f "$CA_FILE" ]; then
  echo "WARNING: Root CA certificate $CA_FILE not found, certificate chain will NOT be verified." >&2
  echo "To verify the certificate chain, download it first:" >&2
  echo >&2
  echo "  curl -LO $CA_URL" >&2
  echo >&2
  CA_FILE=
  set -- -noverify
else
  # -CAfile only reads PEM. Certificates downloaded from Microsoft PKI (*.crt) are DER, convert them.
  if ! grep -q -- '-----BEGIN CERTIFICATE-----' "$CA_FILE"; then
    CA_PEM=$(mktemp)
    trap 'rm -f "$CA_PEM"' EXIT
    openssl x509 -inform DER -in "$CA_FILE" -out "$CA_PEM"
    CA_FILE=$CA_PEM
  fi

  set -- -CAfile "$CA_FILE" -no-CApath -no-CAstore
fi

# Dump embedded certificates (signer + intermediates). The root CA is not embedded,
# but the last certificate's issuer, Authority Key Identifier and CA Issuers URL identify it.
dump_certs() {
  echo "Embedded certificates:"
  pem=
  last_issuer=
  openssl pkcs7 -inform DER -in "$1" -print_certs | {
    while IFS= read -r line; do
      pem="$pem$line
"
      case "$line" in
        "-----END CERTIFICATE-----")
          echo
          printf '%s' "$pem" | openssl x509 -noout -subject -issuer -serial -dates -fingerprint -sha256 \
            -ext subjectKeyIdentifier,authorityKeyIdentifier,authorityInfoAccess 2>/dev/null | sed 's/^/  /'
          last_issuer=$(printf '%s' "$pem" | openssl x509 -noout -issuer)
          pem=
          ;;
      esac
    done
    echo
    echo "Root CA (not embedded): ${last_issuer#issuer=}"
    echo
  }
}

if [ -n "$VERBOSE" ] && [ -n "$CA_FILE" ]; then
  echo "Trusted root CA:"
  openssl x509 -in "$CA_FILE" -noout -subject -ext subjectKeyIdentifier | sed 's/^/  /'
  echo
fi

if [ -n "$VERBOSE" ]; then
  echo "=== $FILE"
  echo
  dump_certs "$SIG"
fi

if OUTPUT=$(openssl cms -verify \
  -binary \
  -inform DER \
  -in "$SIG" \
  -content "$FILE" \
  -purpose any \
  "$@" \
  -out /dev/null 2>&1); then
  echo "$FILE: $OUTPUT"
else
  echo "$FILE: verification FAILED"
  echo "$OUTPUT" | sed 's/^/  /'
  exit 1
fi

if [ -z "$CA_FILE" ]; then
  echo "Signature is valid, but certificate chain was NOT verified because the root CA certificate is missing." >&2
  exit 1
fi
