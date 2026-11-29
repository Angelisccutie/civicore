import { createRemoteJWKSet, jwtVerify } from 'jose';
import { firebaseConfig } from '../src/firebase-config';

const project = firebaseConfig.projectId;
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken%40system.gserviceaccount.com'));
const sessionPrefix = '__Host-civicore-session=';

export function readGoogleSession(request: Request) {
  return request.headers.get('Cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(sessionPrefix))?.slice(sessionPrefix.length);
}

export function googleSessionCookie(token: string, seconds: number) {
  return `${sessionPrefix}${token}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export async function verifyGoogleToken(token: string) {
  if (token.length > 3800) return null;
  try {
    const { payload, protectedHeader } = await jwtVerify(token,keys,{
      algorithms:['RS256'],issuer:`https://securetoken.google.com/${project}`,audience:project,
      requiredClaims:['sub','iat','exp','auth_time'],
    });
    const now = Math.floor(Date.now() / 1000);
    const provider = payload.firebase as {sign_in_provider?:string}|undefined;
    if (!protectedHeader.kid || !payload.sub || payload.sub.length > 128 || !payload.iat || payload.iat > now || !payload.exp ||
        typeof payload.auth_time !== 'number' || payload.auth_time > now || provider?.sign_in_provider !== 'google.com' ||
        payload.email_verified !== true || typeof payload.email !== 'string' || !payload.email.includes('@')) return null;
    return {subject:payload.sub,email:payload.email,name:typeof payload.name === 'string' ? payload.name.trim().slice(0,100) : '',seconds:payload.exp - now};
  } catch {
    return null;
  }
}
