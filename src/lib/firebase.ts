import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ExpenseRecord,
  LedgerData,
  SalaryPayment,
  SaleRecord,
  SCHEMA_LIMITS,
  WorkerRecord,
} from '../types/ledger';
import { localDateStr } from './ledgerMath';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

function clampDate(date: string): string {
  return SCHEMA_LIMITS.DATE_REGEX.test(date) ? date : localDateStr();
}

function clampCur(cur: string): string {
  const c = cur.trim().slice(0, SCHEMA_LIMITS.MAX_CURRENCY_LEN);
  return c || '₹';
}

export async function loadCloudLedger(uid: string): Promise<LedgerData | null> {
  const userPath = `users/${uid}`;
  let ledgerSnap;
  try {
    ledgerSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!ledgerSnap.exists()) {
    return null;
  }

  const meta = ledgerSnap.data();

  try {
    const [salesSnap, expensesSnap, workersSnap, paysSnap] = await Promise.all([
      getDocs(query(collection(db, `users/${uid}/sales`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/expenses`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/workers`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/pays`), where('ownerId', '==', uid), limit(500))),
    ]);

    const sales: SaleRecord[] = salesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        date: String(data.date),
        item: String(data.item),
        qty: Number(data.qty),
        price: Number(data.price),
        cost: Number(data.cost),
      };
    });

    const expenses: ExpenseRecord[] = expensesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        date: String(data.date),
        label: String(data.label),
        amount: Number(data.amount),
      };
    });

    const workers: WorkerRecord[] = workersSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name),
        role: String(data.role ?? ''),
        salary: Number(data.salary),
      };
    });

    const pays: SalaryPayment[] = paysSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        date: String(data.date),
        wid: String(data.wid),
        amount: Number(data.amount),
      };
    });

    return {
      v: 1,
      demo: Boolean(meta.demo),
      cur: clampCur(String(meta.currency ?? '₹')),
      sales,
      expenses,
      workers,
      pays,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function replaceCloudLedger(uid: string, ledger: LedgerData): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const [existingSales, existingExpenses, existingWorkers, existingPays] = await Promise.all([
      getDocs(query(collection(db, `users/${uid}/sales`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/expenses`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/workers`), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, `users/${uid}/pays`), where('ownerId', '==', uid), limit(500))),
    ]);

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    existingSales.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
    existingExpenses.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
    existingWorkers.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
    existingPays.docs.forEach((d) => ops.push((b) => b.delete(d.ref)));

    const parentSnap = await getDoc(doc(db, 'users', uid));
    ops.push((b) => {
      const ref = doc(db, 'users', uid);
      if (parentSnap.exists()) {
        b.update(ref, {
          currency: clampCur(ledger.cur),
          demo: Boolean(ledger.demo),
          updatedAt: serverTimestamp(),
        });
      } else {
        b.set(ref, {
          ownerId: uid,
          currency: clampCur(ledger.cur),
          demo: Boolean(ledger.demo),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    for (const s of ledger.sales) {
      ops.push((b) =>
        b.set(doc(db, `users/${uid}/sales`, s.id), {
          ownerId: uid,
          date: clampDate(s.date),
          item: s.item.trim().slice(0, SCHEMA_LIMITS.MAX_ITEM_LEN) || 'Item',
          qty: Math.max(0.01, s.qty),
          price: Math.max(0, s.price),
          cost: Math.max(0, s.cost),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const e of ledger.expenses) {
      ops.push((b) =>
        b.set(doc(db, `users/${uid}/expenses`, e.id), {
          ownerId: uid,
          date: clampDate(e.date),
          label: e.label.trim().slice(0, SCHEMA_LIMITS.MAX_LABEL_LEN) || 'Expense',
          amount: Math.max(0.01, e.amount),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const w of ledger.workers) {
      ops.push((b) =>
        b.set(doc(db, `users/${uid}/workers`, w.id), {
          ownerId: uid,
          name: w.name.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_NAME_LEN) || 'Worker',
          role: w.role.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN),
          salary: Math.max(0, w.salary),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const p of ledger.pays) {
      ops.push((b) =>
        b.set(doc(db, `users/${uid}/pays`, p.id), {
          ownerId: uid,
          date: clampDate(p.date),
          wid: p.wid,
          amount: Math.max(0.01, p.amount),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const fn of ops.slice(i, i + CHUNK)) {
        fn(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function ensureCloudLedgerDoc(uid: string, cur: string, demo: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        currency: clampCur(cur),
        demo,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        currency: clampCur(cur),
        demo,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCloudSale(uid: string, sale: SaleRecord, isEdit: boolean): Promise<void> {
  const path = `users/${uid}/sales/${sale.id}`;
  try {
    const ref = doc(db, `users/${uid}/sales`, sale.id);
    if (isEdit) {
      await updateDoc(ref, {
        date: clampDate(sale.date),
        item: sale.item.trim().slice(0, SCHEMA_LIMITS.MAX_ITEM_LEN) || 'Item',
        qty: Math.max(0.01, sale.qty),
        price: Math.max(0, sale.price),
        cost: Math.max(0, sale.cost),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        date: clampDate(sale.date),
        item: sale.item.trim().slice(0, SCHEMA_LIMITS.MAX_ITEM_LEN) || 'Item',
        qty: Math.max(0.01, sale.qty),
        price: Math.max(0, sale.price),
        cost: Math.max(0, sale.cost),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function upsertCloudExpense(uid: string, exp: ExpenseRecord, isEdit: boolean): Promise<void> {
  const path = `users/${uid}/expenses/${exp.id}`;
  try {
    const ref = doc(db, `users/${uid}/expenses`, exp.id);
    if (isEdit) {
      await updateDoc(ref, {
        date: clampDate(exp.date),
        label: exp.label.trim().slice(0, SCHEMA_LIMITS.MAX_LABEL_LEN) || 'Expense',
        amount: Math.max(0.01, exp.amount),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        date: clampDate(exp.date),
        label: exp.label.trim().slice(0, SCHEMA_LIMITS.MAX_LABEL_LEN) || 'Expense',
        amount: Math.max(0.01, exp.amount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function upsertCloudWorker(uid: string, worker: WorkerRecord, isEdit: boolean): Promise<void> {
  const path = `users/${uid}/workers/${worker.id}`;
  try {
    const ref = doc(db, `users/${uid}/workers`, worker.id);
    if (isEdit) {
      await updateDoc(ref, {
        name: worker.name.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_NAME_LEN) || 'Worker',
        role: worker.role.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN),
        salary: Math.max(0, worker.salary),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        name: worker.name.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_NAME_LEN) || 'Worker',
        role: worker.role.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN),
        salary: Math.max(0, worker.salary),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function createCloudPay(uid: string, pay: SalaryPayment): Promise<void> {
  const path = `users/${uid}/pays/${pay.id}`;
  try {
    await setDoc(doc(db, `users/${uid}/pays`, pay.id), {
      ownerId: uid,
      date: clampDate(pay.date),
      wid: pay.wid,
      amount: Math.max(0.01, pay.amount),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudRecord(
  uid: string,
  collectionName: 'sales' | 'expenses' | 'workers' | 'pays',
  id: string
): Promise<void> {
  const path = `users/${uid}/${collectionName}/${id}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/${collectionName}`, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
