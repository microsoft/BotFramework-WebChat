const crypto = require('crypto');

// scrypt cost, set explicitly so every server derives with the same cost.
const SCRYPT_OPTIONS = Object.freeze({ N: 16384 });

// 5 bytes are 10 hex characters.
const STATE_BYTES = 5;

// For additional security, GitHub recommends using a "state" parameter that is only known to the servers and never passed to the client.
// We are using a well-known salt to create the "state" parameter for distributed knowledge.
// scrypt is deterministic: every server with the same salt derives the same state.
module.exports = function generateOAuthState(seed, salt) {
  return crypto.scryptSync(seed, salt, STATE_BYTES, SCRYPT_OPTIONS).toString('hex');
};
