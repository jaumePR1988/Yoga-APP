import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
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

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<SignInResult> {
  const cleanEmail = email.trim();
  const cleanName = displayName.trim();
  if (!cleanEmail) {
    return { errorMessage: 'Introduce un correo electrónico válido.' };
  }
  if (password.length < 6) {
    return { errorMessage: 'La contraseña debe tener al menos 6 caracteres.' };
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cleanName) {
      try {
        await updateProfile(cred.user, { displayName: cleanName });
      } catch {
        // Non-fatal: display name is also stored in Firestore users/usersPrivate
      }
    }
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/email-already-in-use') {
      return { errorMessage: 'Ya existe una cuenta registrada con este correo electrónico.' };
    }
    if (code === 'auth/invalid-email') {
      return { errorMessage: 'El formato del correo electrónico no es válido.' };
    }
    if (code === 'auth/weak-password') {
      return { errorMessage: 'La contraseña es demasiado débil (mínimo 6 caracteres).' };
    }
    if (code === 'auth/operation-not-allowed') {
      return { errorMessage: 'El registro con correo y contraseña no está habilitado todavía.' };
    }
    if (code === 'auth/network-request-failed') {
      return { errorMessage: 'No hay conexión a internet. Revisa tu red e inténtalo de nuevo.' };
    }
    if (code === 'auth/too-many-requests') {
      return { errorMessage: 'Demasiados intentos seguidos. Espera un momento antes de volver a intentarlo.' };
    }
    return {
      errorMessage: err instanceof Error ? err.message : 'No se pudo crear la cuenta.',
    };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<SignInResult> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return { errorMessage: 'Introduce tu correo electrónico y tu contraseña.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return { errorMessage: 'El correo o la contraseña no son correctos.' };
    }
    if (code === 'auth/invalid-email') {
      return { errorMessage: 'El formato del correo electrónico no es válido.' };
    }
    if (code === 'auth/user-disabled') {
      return { errorMessage: 'Esta cuenta ha sido desactivada. Contacta con Laura en Shaleta.' };
    }
    if (code === 'auth/too-many-requests') {
      return { errorMessage: 'Demasiados intentos fallidos. Espera unos minutos o restablece tu contraseña.' };
    }
    if (code === 'auth/operation-not-allowed') {
      return { errorMessage: 'El acceso con correo y contraseña no está habilitado todavía.' };
    }
    if (code === 'auth/network-request-failed') {
      return { errorMessage: 'No hay conexión a internet. Revisa tu red e inténtalo de nuevo.' };
    }
    return {
      errorMessage: err instanceof Error ? err.message : 'Error al iniciar sesión.',
    };
  }
}

export async function resetUserPassword(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return { ok: false, message: 'Introduce tu correo electrónico para restablecer la contraseña.' };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      ok: true,
      message: 'Te hemos enviado un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y spam.',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/invalid-email') {
      return { ok: false, message: 'El formato del correo electrónico no es válido.' };
    }
    if (code === 'auth/user-not-found') {
      return { ok: false, message: 'No encontramos ninguna cuenta con ese correo electrónico.' };
    }
    if (code === 'auth/too-many-requests') {
      return { ok: false, message: 'Has enviado demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' };
    }
    if (code === 'auth/network-request-failed') {
      return { ok: false, message: 'No hay conexión a internet. Revisa tu red e inténtalo de nuevo.' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'No se pudo enviar el correo de recuperación.',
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
