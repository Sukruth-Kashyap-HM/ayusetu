import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth'
import { env, isFirebaseConfigured } from '@/lib/env'
import { ServiceNotConfiguredError, setTokenProvider } from '@/services/api/client'

let app: FirebaseApp | null = null
let auth: Auth | null = null

export function getFirebaseAuth(): Auth {
  if (!isFirebaseConfigured) {
    throw new ServiceNotConfiguredError('Firebase Authentication')
  }
  if (!app) {
    app = getApps()[0] ?? initializeApp(env.firebase)
  }
  if (!auth) {
    auth = getAuth(app)
    setTokenProvider(async () => {
      const current = auth?.currentUser
      return current ? current.getIdToken() : null
    })
  }
  return auth
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const a = getFirebaseAuth()
  const cred = await signInWithEmailAndPassword(a, email, password)
  return cred.user
}

export async function signUpWithEmail(opts: { email: string; password: string; displayName: string }): Promise<User> {
  const a = getFirebaseAuth()
  const cred = await createUserWithEmailAndPassword(a, opts.email, opts.password)
  await updateProfile(cred.user, { displayName: opts.displayName })
  await sendEmailVerification(cred.user)
  return cred.user
}

export async function signInWithGoogle(): Promise<User> {
  const a = getFirebaseAuth()
  const provider = new GoogleAuthProvider()
  const cred = await signInWithPopup(a, provider)
  return cred.user
}

export async function sendPasswordReset(email: string): Promise<void> {
  const a = getFirebaseAuth()
  await sendPasswordResetEmail(a, email)
}

export async function signOutFirebase(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return
  await signOut(auth)
}
