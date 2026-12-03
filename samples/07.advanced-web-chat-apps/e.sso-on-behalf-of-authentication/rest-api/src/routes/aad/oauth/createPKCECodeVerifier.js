const { scryptSync } = require('crypto');

const { AAD_OAUTH_PKCE_SALT } = process.env;

// scrypt cost, set explicitly so every server derives with the same cost.
const SCRYPT_OPTIONS = Object.freeze({ N: 16384 });

// 64 bytes are 86 base64url characters, within the 43–128 characters required by RFC 7636.
const VERIFIER_BYTES = 64;

// Creating a PKCE code verifier based on salt and seed.
// We are using seed and salt to simplify the creation of PKCE code in a distributed manner.
// scrypt is deterministic: every server with the same salt derives the same verifier.
module.exports = seed => scryptSync(seed, AAD_OAUTH_PKCE_SALT, VERIFIER_BYTES, SCRYPT_OPTIONS).toString('base64url');
