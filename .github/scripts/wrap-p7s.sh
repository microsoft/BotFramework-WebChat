#!/bin/sh
# Usage: ./wrap-p7s.sh <file.p7s>...
# Wraps a bare CMS SignedData in a ContentInfo, which OpenSSL and other standard tools require.
# Each file is rewritten in place. Files already wrapped are left untouched.
# The non-wrapped P7S is probably because it was signed on Windows machine with CMSG_BARE_CONTENT_FLAG.

set -eu

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 <file.p7s>..." >&2
  exit 2
fi

# Print a DER length in short or long form.
der_len() {
  if [ "$1" -lt 128 ]; then
    printf "\\$(printf '%03o' "$1")"
  elif [ "$1" -lt 256 ]; then
    printf "\\201\\$(printf '%03o' "$1")"
  elif [ "$1" -lt 65536 ]; then
    printf "\\202\\$(printf '%03o' $(($1 >> 8)))\\$(printf '%03o' $(($1 & 255)))"
  else
    printf "\\203\\$(printf '%03o' $(($1 >> 16)))\\$(printf '%03o' $((($1 >> 8) & 255)))\\$(printf '%03o' $(($1 & 255)))"
  fi
}

# Number of bytes der_len prints.
der_len_size() {
  if [ "$1" -lt 128 ]; then echo 1
  elif [ "$1" -lt 256 ]; then echo 2
  elif [ "$1" -lt 65536 ]; then echo 3
  else echo 4
  fi
}

# Print, as hex, the first bytes after the outer SEQUENCE header.
# Wrapped (ContentInfo) starts with the pkcs7-signedData OID: 06 09 2a864886f70d010702.
# Bare (SignedData) starts with the version INTEGER: 02.
inner_hex() {
  hex=$(od -An -v -tx1 -N17 "$1" | tr -d ' \n')
  case "$hex" in
    30[0-7]?*) echo "${hex#????}" ;;
    3081*) echo "${hex#??????}" ;;
    3082*) echo "${hex#????????}" ;;
    3083*) echo "${hex#??????????}" ;;
  esac
}

# Wrap as: SEQUENCE { OID pkcs7-signedData, [0] EXPLICIT SignedData }.
wrap() {
  sig_len=$(wc -c < "$1")
  explicit_len=$((1 + $(der_len_size "$sig_len") + sig_len))
  printf '\060'; der_len $((11 + explicit_len))
  printf '\006\011\052\206\110\206\367\015\001\007\002'
  printf '\240'; der_len "$sig_len"
  cat "$1"
}

TEMP=$(mktemp)
trap 'rm -f "$TEMP"' EXIT
FAILED=0

for P7S in "$@"; do
  if [ ! -f "$P7S" ]; then
    echo "$P7S: file not found" >&2
    FAILED=1
    continue
  fi

  case "$(inner_hex "$P7S")" in
    06092a864886f70d010702*)
      echo "$P7S: already wrapped"
      ;;
    02*)
      wrap "$P7S" > "$TEMP"

      if ! openssl cms -cmsout -inform DER -in "$TEMP" -noout 2> /dev/null; then
        echo "$P7S: wrapped signature cannot be read by OpenSSL, file not changed" >&2
        FAILED=1
        continue
      fi

      # Overwrite in place to keep the file permissions.
      cat "$TEMP" > "$P7S"
      echo "$P7S: wrapped"
      ;;
    *)
      echo "$P7S: not a CMS SignedData, file not changed" >&2
      FAILED=1
      ;;
  esac
done

exit "$FAILED"
