// Google sign-in is optional. The server only checks that Google signed the token,
// which needs the project ID and Google's public keys, not a private key.
const { FIREBASE_PROJECT_ID } = process.env;

let auth = null;

if (FIREBASE_PROJECT_ID) {
  const admin = require('firebase-admin');
  auth = admin.initializeApp({ projectId: FIREBASE_PROJECT_ID }).auth();
  console.log('Google sign-in is on');
}

module.exports = { auth };
