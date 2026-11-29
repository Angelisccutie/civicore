import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signOut } from 'firebase/auth';
import { firebaseConfig } from './firebase-config';

const auth = getAuth(initializeApp(firebaseConfig));

export const signInGoogle = () => signInWithPopup(auth,new GoogleAuthProvider());
export const signOutGoogle = () => signOut(auth);

export function watchGoogleSession(update: (token: string|null) => Promise<void>, onError: (error: unknown) => void) {
  let active = true;
  let lastUpdate = Promise.resolve();
  const unsubscribe = onIdTokenChanged(auth,(user) => {
    lastUpdate = lastUpdate.then(async () => {
      if (active) await update(user ? await user.getIdToken() : null);
    }).catch(onError);
  });
  const refresh = () => { void auth.currentUser?.getIdToken().catch(onError); };
  const timer = window.setInterval(refresh,10 * 60 * 1000);
  window.addEventListener('focus',refresh);
  return () => {
    active = false;
    unsubscribe();
    window.clearInterval(timer);
    window.removeEventListener('focus',refresh);
  };
}
