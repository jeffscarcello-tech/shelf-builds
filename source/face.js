/* Sign in with Face ID, Touch ID, a fingerprint or Windows Hello (a passkey). The device keeps the key and does the face check. The server only gets a public key and a signed answer. No screens in here. */
const Face = (() => {
  const ua = navigator.userAgent, pad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), NAME = pad ? 'Face ID or Touch ID' : /iPhone/.test(ua) ? 'Face ID' : /Macintosh/.test(ua) ? 'Touch ID' : /Windows/.test(ua) ? 'Windows Hello' : 'your fingerprint or face';
  const b64 = b => { let s = ''; new Uint8Array(b).forEach(c => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, unb = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const o = { NAME, can: false };
  /* only where this device itself can check a face, a finger or its passcode */
  o.ready = (async () => { try { o.can = !!(window.PublicKeyCredential && navigator.credentials && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) {} return o.can; })();
  o.use = async need => { const q = await need('auth/pkstart', {}, null), c = await navigator.credentials.get({ publicKey: { challenge: unb(q.challenge), rpId: q.rpId, userVerification: 'required', timeout: 120000 } }), r = c.response; return need('auth/pkfinish', { id: b64(c.rawId), cdj: b64(r.clientDataJSON), ad: b64(r.authenticatorData), sig: b64(r.signature), uh: r.userHandle ? b64(r.userHandle) : '' }, null); };
  o.add = async need => {
    const q = await need('me/keystart', {}), c = await navigator.credentials.create({ publicKey: { challenge: unb(q.challenge), rp: { id: q.rpId, name: 'SagaPulse' }, user: { id: unb(q.uh), name: q.email, displayName: q.email }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], excludeCredentials: q.have.map(id => ({ type: 'public-key', id: unb(id) })),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 120000 } });
    return need('me/keyadd', { id: b64(c.rawId), cdj: b64(c.response.clientDataJSON), ao: b64(c.response.attestationObject) });
  };
  /* the browser's own errors in plain words. "none" is for a check that was closed, or a device with nothing to offer */
  o.words = (e, none) => (e.name === 'InvalidStateError' ? 'It is already on for this device.' : e.name === 'NotAllowedError' || e.name === 'AbortError' ? none : 'This browser could not do it. Use an emailed code.');
  return o;
})();
