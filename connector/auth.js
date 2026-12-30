'use strict';

const { createHash, randomUUID } = require('node:crypto');

const permissions = {
  inbox: 'Mail.ReadBasic', calendar: 'Calendars.ReadBasic', teams: 'Chat.Read', drive: 'Files.ReadWrite.AppFolder'
};
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fingerprint = (...fields) => createHash('sha256').update(JSON.stringify(fields)).digest('hex');
class ConnectorError extends Error {}

function microsoft(config) {
  const { PublicClientApplication, CryptoProvider } = require('@azure/msal-node');
  return { client: new PublicClientApplication({ auth: config }), crypto: new CryptoProvider() };
}

async function begin(input, origin, defaults, create = microsoft) {
  const clientId = defaults.clientId || input.clientId;
  const tenant = defaults.tenant || input.tenant || 'organizations';
  if (!guid.test(clientId) || !(tenant === 'organizations' || guid.test(tenant))) {
    throw new ConnectorError('Use the application ID and optional directory ID from your approved public client registration.');
  }
  const features = Object.keys(permissions).filter(key => input.features?.[key] === true);
  if (!features.length) throw new ConnectorError('Choose at least one Microsoft 365 feature.');
  const { client, crypto } = create({ clientId, authority: 'https://login.microsoftonline.com/' + tenant });
  const { verifier, challenge } = await crypto.generatePkceCodes();
  const request = {
    redirectUri: origin + '/m365/callback', scopes: features.map(key => permissions[key]),
    state: randomUUID(), nonce: randomUUID()
  };
  const url = await client.getAuthCodeUrl({ ...request, codeChallenge: challenge,
    codeChallengeMethod: 'S256', prompt: 'select_account' });
  if (new URL(url).origin !== 'https://login.microsoftonline.com') throw new ConnectorError('Unexpected sign-in authority.');
  return { url, pending: { features, clientId, client, request, verifier, expires: Date.now() + 600_000 } };
}

async function complete(pending, params) {
  const state = params.get('state'), code = params.get('code');
  if (!pending || Date.now() >= pending.expires || !code || params.has('error') || pending.request.state !== state) {
    throw new ConnectorError('Sign-in cancelled or expired.');
  }
  const { client, clientId, request, features, verifier } = pending;
  const { account } = await client.acquireTokenByCode({ ...request, code, codeVerifier: verifier }, { state, code });
  if (!account?.homeAccountId || !account.tenantId) throw new ConnectorError('Choose a work or school account.');
  const identity = fingerprint(account.homeAccountId, account.tenantId);
  const info = { connection: randomUUID(), label: account.username || account.name || 'Microsoft account',
    driveKey: fingerprint(identity, clientId), features };
  async function access(feature) {
    if (!features.includes(feature)) throw new ConnectorError('Disconnect and select this feature at sign-in.');
    try {
      const result = await client.acquireTokenSilent({ account, scopes: [permissions[feature]] });
      if (result.account?.homeAccountId === account.homeAccountId && result.account.tenantId === account.tenantId &&
          result.accessToken) return result.accessToken;
    } catch { /* Never return MSAL diagnostics or credentials to the page. */ }
    throw new ConnectorError('Microsoft needs you to sign in again. Disconnect and reconnect.');
  }
  return { info, identity, access };
}

module.exports = { begin, complete, fingerprint, ConnectorError };
