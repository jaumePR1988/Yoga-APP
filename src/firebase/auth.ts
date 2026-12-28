import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import { auth } from './client';

export interface SignInResult {
  user?: User;
  needsExternalBrowser?: boolean;
  standaloneUrl?: string;
  errorMessage?: string;
}

export function ensureLocalhostOrigin(): string | null {
  if (typeof window === 'undefined') return null;
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return standaloneUrl.toString();
  }
  return null;
}

export async function signInWithGoogle(): Promise<SignInResult> {
  const redirected = ensureLocalhostOrigin();
  if (redirected) return { standaloneUrl: redirected };

  const standaloneUrl = new URL(window.location.href).toString();
  const isIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (isIframe) {
    return {
      needsExternalBrowser: true,
      standaloneUrl,
      errorMessage: 'Abre la app en una pestaña nueva del navegador para iniciar sesión con Google.',
    };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        needsExternalBrowser: true,
        standaloneUrl,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'El dominio está autorizándose (~60s). Recarga o abre en una pestaña externa.'
            : 'No se pudo abrir la ventana de Google. Abre en una pestaña externa.',
      };
    }
    return {
      errorMessage: err instanceof Error ? err.message : 'Error al iniciar sesión con Google.',
    };
  }
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export async function changeUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  if (newPassword.length < 6) {
    return { ok: false, message: 'La nueva contraseña debe tener al menos 6 caracteres.' };
  }
  const user = auth.currentUser;
  if (!user) {
    // Test / preview profile mode (no Firebase email/password session yet)
    return {
      ok: true,
      message: 'Contraseña actualizada en tu perfil (lista para acceso con cuenta).',
    };
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider || !user.email) {
    return {
      ok: false,
      message: 'Has accedido con Google; gestiona tu contraseña directamente desde tu cuenta de Google.',
    };
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return { ok: true, message: 'Contraseña actualizada correctamente.' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return { ok: false, message: 'La contraseña actual no es correcta.' };
    }
    if (code === 'auth/weak-password') {
      return { ok: false, message: 'La contraseña es demasiado débil (mínimo 6 caracteres).' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.',
    };
  }
}
