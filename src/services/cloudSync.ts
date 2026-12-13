import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { VirtualNode, WorkspacePreferences } from '../types/ide';
import { makeSafeDocId } from '../utils/vfs';

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Email/Password under Authentication → Sign-in method, or sign in with Google / GitHub.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid Gmail address or password.';
    case 'auth/email-already-in-use':
      return 'This email is already registered. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid Gmail or email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed.';
  }
}

export async function signInWithEmailCloud(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmailCloud(email: string, password: string): Promise<void> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (cred.user && !cred.user.emailVerified) {
    await sendEmailVerification(cred.user).catch(() => {});
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No signed-in user found.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUser(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await reload(auth.currentUser);
  const verified = Boolean(auth.currentUser.emailVerified);
  if (verified) {
    await auth.currentUser.getIdToken(true);
  }
  return verified;
}

export async function signInWithGoogleCloud(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export async function ensureCloudWorkspace(
  uid: string,
  prefs: WorkspacePreferences,
  initialFiles: VirtualNode[],
): Promise<boolean> {
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let createdNew = false;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        themeMode: prefs.themeMode,
        fontSize: prefs.fontSize,
        aiAutoCompleteEnabled: prefs.aiAutoCompleteEnabled,
        activeFileId: prefs.activeFileId.replace(/[^a-zA-Z0-9_-]/g, '_'),
        toolbarShortcuts: prefs.toolbarShortcuts.slice(0, 40),
        languageThemes: prefs.languageThemes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdNew = true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  if (createdNew && initialFiles.length > 0) {
    const filesPath = `users/${uid}/files`;
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'users', uid, 'files'), where('ownerId', '==', uid), limit(1)),
      );
      if (existingSnap.empty) {
        const batch = writeBatch(db);
        for (const node of initialFiles.slice(0, 20)) {
          const safeId = /^[a-zA-Z0-9_-]+$/.test(node.id)
            ? node.id
            : makeSafeDocId(node.type === 'folder' ? 'dir' : 'file', node.path);
          const fileRef = doc(db, 'users', uid, 'files', safeId);
          batch.set(fileRef, {
            ownerId: uid,
            path: node.path.slice(0, 240),
            name: node.name.slice(0, 80),
            parentPath: node.parentPath.slice(0, 240),
            type: node.type,
            language: node.language,
            content: node.content.slice(0, 65536),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, filesPath);
    }
  }

  return createdNew;
}

export function subscribeToCloudWorkspace(
  uid: string,
  onPrefs: (prefs: Partial<WorkspacePreferences>) => void,
  onFiles: (files: VirtualNode[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const userDocPath = `users/${uid}`;
  const filesPath = `users/${uid}/files`;

  const unsubPrefs = onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      onPrefs({
        themeMode: data.themeMode === 'light' ? 'light' : 'dark',
        fontSize: typeof data.fontSize === 'number' ? data.fontSize : 14,
        aiAutoCompleteEnabled: Boolean(data.aiAutoCompleteEnabled),
        activeFileId: typeof data.activeFileId === 'string' ? data.activeFileId : '',
        toolbarShortcuts: Array.isArray(data.toolbarShortcuts) ? data.toolbarShortcuts : undefined,
        languageThemes:
          data.languageThemes && typeof data.languageThemes === 'object'
            ? data.languageThemes
            : undefined,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userDocPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const filesQuery = query(
    collection(db, 'users', uid, 'files'),
    where('ownerId', '==', uid),
    limit(100),
  );

  const unsubFiles = onSnapshot(
    filesQuery,
    (snapshot) => {
      const nextFiles: VirtualNode[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          path: String(d.path ?? ''),
          name: String(d.name ?? ''),
          parentPath: String(d.parentPath ?? ''),
          type: d.type === 'folder' ? 'folder' : 'file',
          language: d.language ?? 'plaintext',
          content: String(d.content ?? ''),
          updatedAtMs:
            typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : Date.now(),
        };
      });
      onFiles(nextFiles);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, filesPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  return () => {
    unsubPrefs();
    unsubFiles();
  };
}

export async function saveCloudPreferences(
  uid: string,
  prefs: WorkspacePreferences,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      themeMode: prefs.themeMode,
      fontSize: Math.min(22, Math.max(11, Math.round(prefs.fontSize))),
      aiAutoCompleteEnabled: prefs.aiAutoCompleteEnabled,
      activeFileId: prefs.activeFileId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
      toolbarShortcuts: prefs.toolbarShortcuts.slice(0, 40),
      languageThemes: prefs.languageThemes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertCloudFile(uid: string, node: VirtualNode): Promise<void> {
  const safeId = /^[a-zA-Z0-9_-]+$/.test(node.id)
    ? node.id
    : makeSafeDocId(node.type === 'folder' ? 'dir' : 'file', node.path);
  const path = `users/${uid}/files/${safeId}`;
  const ref = doc(db, 'users', uid, 'files', safeId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        path: node.path.slice(0, 240),
        name: node.name.slice(0, 80),
        parentPath: node.parentPath.slice(0, 240),
        type: node.type,
        language: node.language,
        content: node.content.slice(0, 65536),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        path: node.path.slice(0, 240),
        name: node.name.slice(0, 80),
        parentPath: node.parentPath.slice(0, 240),
        type: node.type,
        language: node.language,
        content: node.content.slice(0, 65536),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudFile(uid: string, fileId: string): Promise<void> {
  const safeId = fileId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/files/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'files', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
