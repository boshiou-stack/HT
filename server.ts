import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.join(__dirname, "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));

import express from "express";
import { createServer as createViteServer } from "vite";
import Stripe from "stripe";
import dotenv from "dotenv";

import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";

import admin from "firebase-admin";
import { 
  getFirestore as getAdminFirestore, 
  FieldValue, 
  Timestamp 
} from "firebase-admin/firestore";

const databaseId = firebaseConfig.firestoreDatabaseId || "(default)";

// Initialize Firebase Client SDK for client-compat auth checks if any
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

// Initialize Firebase Admin SDK
if (admin.apps.length === 0) {
  admin.initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

// Instance of Admin Firestore bypassing rules
const db = getAdminFirestore(databaseId);

// Admin-backed wrappers implementing Firebase Client SDK Web API
class AdminDocSnapshotWrapper {
  private _snap: any;
  id: string;
  ref: any;
  constructor(snap: any) {
    this._snap = snap;
    this.id = snap.id;
    this.ref = snap.ref;
  }
  exists(): boolean {
    return this._snap.exists;
  }
  data() {
    return this._snap.data();
  }
}

class AdminQuerySnapshotWrapper {
  private _snap: any;
  docs: AdminDocSnapshotWrapper[];
  empty: boolean;
  size: number;
  constructor(snap: any) {
    this._snap = snap;
    this.docs = snap.docs.map((doc: any) => new AdminDocSnapshotWrapper(doc));
    this.empty = snap.empty;
    this.size = snap.size;
  }
}

function collection(parent: any, path?: string) {
  if (typeof parent === "string") {
    return db.collection(parent);
  }
  if (path) {
    return parent.collection(path);
  }
  return parent;
}

function doc(parent: any, ...paths: string[]) {
  if (typeof parent === "string") {
    return db.doc(parent);
  }
  if (parent === db) {
    return db.doc(paths.join("/"));
  }
  if (parent && typeof parent.doc === "function") {
    if (paths.length === 0) {
      return parent.doc();
    }
    return parent.doc(paths.join("/"));
  }
  return db.doc(paths.join("/"));
}

async function getDoc(docRef: any) {
  const snap = await docRef.get();
  return new AdminDocSnapshotWrapper(snap);
}

async function getDocs(queryRef: any) {
  const snap = await queryRef.get();
  return new AdminQuerySnapshotWrapper(snap);
}

async function setDoc(docRef: any, data: any, options?: any) {
  return docRef.set(data, options || {});
}

async function updateDoc(docRef: any, data: any) {
  return docRef.update(data);
}

async function deleteDoc(docRef: any) {
  return docRef.delete();
}

function query(collectionRef: any, ...constraints: any[]) {
  let q = collectionRef;
  for (const constraint of constraints) {
    q = constraint(q);
  }
  return q;
}

function where(field: string, op: any, value: any) {
  return (q: any) => q.where(field, op, value);
}

function limit(num: number) {
  return (q: any) => q.limit(num);
}

function orderBy(field: string, direction?: "asc" | "desc") {
  return (q: any) => q.orderBy(field, direction);
}

function serverTimestamp() {
  return FieldValue.serverTimestamp();
}

function increment(n: number) {
  return FieldValue.increment(n);
}

function writeBatch(dbInstance: any) {
  const batch = db.batch();
  return {
    set: (ref: any, data: any, options?: any) => batch.set(ref, data, options || {}),
    update: (ref: any, data: any) => batch.update(ref, data),
    delete: (ref: any) => batch.delete(ref),
    commit: () => batch.commit()
  };
}

function runTransaction(dbInstance: any, callback: (tx: any) => Promise<any>) {
  return db.runTransaction(async (transaction: any) => {
    const wrappedTx = {
      get: async (ref: any) => {
        const snap = await transaction.get(ref);
        return new AdminDocSnapshotWrapper(snap);
      },
      set: (ref: any, data: any, options?: any) => {
        return transaction.set(ref, data, options || {});
      },
      update: (ref: any, data: any) => {
        return transaction.update(ref, data);
      },
      delete: (ref: any) => {
        return transaction.delete(ref);
      }
    };
    return callback(wrappedTx);
  });
}

// Authenticate the server anonymously so it can pass "isSignedIn()" rules
async function authenticateServer() {
  try {
    const cred = await signInAnonymously(auth);
    console.log(`[Firebase] Server authenticated as anonymous user: ${cred.user.uid}`);
  } catch (err: any) {
    console.error(`[Firebase] WARNING: Server authentication failed: ${err.message}`);
  }
}
authenticateServer();

// Verify database connection at startup
async function verifyBackendAccess() {
  try {
    console.log(`[Firebase] Verifying backend access to ${databaseId}...`);
    const snap = await getDocs(query(collection(db, 'diag'), limit(1)));
    console.log(`[Firebase] Backend access verified. Diag docs: ${snap.docs.length}`);
  } catch (err: any) {
    console.error(`[Firebase] WARNING: Backend access failed: ${err.message}`);
  }
}
verifyBackendAccess();

console.log(`[Firebase Setup] Web SDK Initialized on Server.
  Project: ${firebaseConfig.projectId}
  Database: ${databaseId}
`);

type OperationType = 'create' | 'update' | 'delete' | 'list' | 'get' | 'write' | 'transaction';

/**
 * Hardened Error Handler following the provided schema.
 */
function handleFirestoreError(error: any, operationType: OperationType, path: string | null, userId?: string) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: userId || auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || false,
      isAnonymous: auth.currentUser?.isAnonymous || false,
      providerInfo: auth.currentUser?.providerData?.map(p => ({ providerId: p.providerId, email: p.email })) || []
    }
  };
  
  console.error('[Firestore Error Details]:', JSON.stringify(errInfo, null, 2));
  throw new Error(JSON.stringify(errInfo));
}

// Seeding function
async function seedDefaultData() {
  try {
    console.log(`[Seeding] Checking point packages in ${databaseId}...`);
    const pkgSnap = await getDocs(query(collection(db, 'pointPackages'), limit(1)));
    
    if (pkgSnap.empty) {
      console.log("[Seeding] No point packages found. Seeding defaults...");
      const DEFAULT_PACKAGES = [
        { id: 'p500', name: '基礎方案', points: 500, price: 500, bonus: 0, active: true },
        { id: 'p1000', name: '超值方案', points: 1050, price: 1000, bonus: 5, active: true, isHot: true },
        { id: 'p2000', name: '進階方案', points: 2200, price: 2000, bonus: 10, active: true },
        { id: 'p5000', name: '白金方案', points: 5750, price: 5000, bonus: 15, active: true },
      ];
      const batch = writeBatch(db);
      DEFAULT_PACKAGES.forEach(pkg => {
        batch.set(doc(db, 'pointPackages', pkg.id), pkg);
      });
      await batch.commit();
      console.log("[Seeding] Successfully seeded default packages.");
    } else {
      console.log(`[Seeding] Found ${pkgSnap.docs.length} packages. Skipping seeding.`);
    }
  } catch (err: any) {
    console.error(`[Seeding] FAILED: ${err.message}`);
  }
}

// Initial seed attempt
seedDefaultData();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for JSON bodies
  app.use((req, res, next) => {
    if (req.originalUrl === "/api/webhook") {
      next();
    } else {
      express.json()(req, res, next);
    }
  });

  // System check route
  app.get("/api/system-check", async (req, res) => {
    try {
      const snap = await getDocs(query(collection(db, "diag"), limit(1)));
      res.json({
        success: true,
        project: firebaseConfig.projectId,
        database: databaseId,
        size: snap.docs.length,
        envProject: process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "not-set"
      });
    } catch (error: any) {
      console.error("[System Check] Failed:", error);
      res.status(500).json({
        success: false,
        error: error.message,
        code: error.code,
        project: firebaseConfig.projectId,
        database: databaseId,
        envProject: process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "not-set"
      });
    }
  });

  // Admin Debug Endpoint
  app.get("/api/admin-debug", async (req, res) => {
    try {
      // Try to read a known collection
      const snap = await getDocs(query(collection(db, 'users'), limit(1)));
      res.json({
        success: true,
        canReadUsers: true,
        project: firebaseConfig.projectId,
        database: databaseId
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message,
        code: err.code,
        details: err.details || "no-details"
      });
    }
  });

  // Seed default packages if none exist
  app.post("/api/seed-packages", async (req, res) => {
    try {
      const DEFAULT_PACKAGES = [
        { id: 'p500', name: '基礎方案', points: 500, price: 500, bonus: 0, active: true },
        { id: 'p1000', name: '超值方案', points: 1050, price: 1000, bonus: 5, active: true, isHot: true },
        { id: 'p2000', name: '進階方案', points: 2200, price: 2000, bonus: 10, active: true },
        { id: 'p5000', name: '白金方案', points: 5750, price: 5000, bonus: 15, active: true },
      ];

      const batch = writeBatch(db);
      DEFAULT_PACKAGES.forEach(pkg => {
        const ref = doc(db, 'pointPackages', pkg.id);
        batch.set(ref, pkg);
      });
      await batch.commit();
      res.json({ success: true, message: "Packages seeded successfully" });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Global Error Handler for API routes
  const apiErrorHandler = (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("[API Error]:", err);
    res.status(err.status || 500).json({
      error: err.message || "Internal Server Error",
      code: err.code || "unknown_error",
      path: req.path
    });
  };

  // Create Stripe Checkout Session for Points
  app.post("/api/create-point-checkout", async (req, res, next) => {
    try {
      const { packageId, packageName, points, amount, userId, successUrl, cancelUrl } = req.body;

      if (!process.env.STRIPE_SECRET_KEY) {
        return res.status(500).json({ error: "Stripe secret key not configured" });
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "twd",
              product_data: {
                name: `${packageName} (${points} 點數)`,
              },
              unit_amount: amount * 100,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          type: "point_purchase",
          userId: userId,
          points: points.toString(),
          packageId: packageId
        },
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Stripe session error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/demo-add-points", async (req, res, next) => {
    try {
      const { userId, points, packageId } = req.body;
      
      if (!userId) throw new Error("缺少使用者 ID");
      
      console.log(`[Demo Points] CALLED: userId=${userId}, points=${points}, packageId=${packageId}`);
      
      const userRef = doc(db, "users", userId);
      const txRef = doc(collection(db, "transactions"));

      try {
        await runTransaction(db, async (transaction) => {
          const userDoc = await transaction.get(userRef);
          
          if (!userDoc.exists()) {
            transaction.set(userRef, {
              uid: userId,
              points: points,
              createdAt: serverTimestamp(),
              status: 'active',
              role: 'client',
              name: '新使用者',
              email: ''
            });
          } else {
            const currentData = userDoc.data();
            const currentPoints = typeof currentData?.points === 'number' ? currentData.points : 0;
            transaction.update(userRef, {
              points: currentPoints + points
            });
          }

          transaction.set(txRef, {
            id: txRef.id,
            userId: userId,
            type: 'purchase',
            points: points,
            description: "(測試) 購買點數方案",
            packageId: packageId,
            referenceId: "demo_" + Date.now(),
            createdAt: serverTimestamp()
          });
        });
      } catch (txError: any) {
        handleFirestoreError(txError, 'transaction', "users+transactions", userId);
      }

      res.json({ success: true });
    } catch (error: any) {
      next(error);
    }
  });

  // Secure Point Spending & Booking
  app.post("/api/book-with-points", async (req, res, next) => {
    try {
      const { userId, teacherId, serviceId, startTime, endTime, points, serviceName } = req.body;
      
      const userRef = doc(db, "users", userId);
      const teacherRef = doc(db, "users", teacherId);
      const apptRef = doc(collection(db, "appointments"));
      const txRef = doc(collection(db, "transactions"));

      await runTransaction(db, async (transaction) => {
        let userDoc;
        let teacherDoc;
        try {
          userDoc = await transaction.get(userRef);
          teacherDoc = await transaction.get(teacherRef);
        } catch (e) {
          handleFirestoreError(e, 'get', `users/${userId}`, userId);
        }
        
        if (!userDoc || !userDoc.exists()) throw new Error("使用者不存在");
        if (!teacherDoc || !teacherDoc.exists()) throw new Error("老師不存在");

        const userData = userDoc.data();
        const teacherData = teacherDoc.data();
        const clientName = userData?.name || "未知使用者";
        const commissionRate = teacherData?.commissionRate || 10; // Default 10%
        
        const currentPoints = userData?.points || 0;
        if (currentPoints < points) throw new Error("點數不足");

        // Check for overlaps
        const start = new Date(startTime);
        const end = new Date(endTime);
        const appointmentsRef = collection(db, "appointments");
        
        let teacherAppts;
        try {
          const q = query(
            appointmentsRef,
            where("teacherId", "==", teacherId),
            where("status", "in", ["pending", "confirmed"])
          );
          teacherAppts = await getDocs(q);
        } catch (e) {
          handleFirestoreError(e, 'list', "appointments", userId);
        }
        
        const hasOverlap = teacherAppts && teacherAppts.docs.some(doc => {
          const data = doc.data();
          const apptStart = data.startTime.toDate();
          const apptEnd = data.endTime.toDate();
          return start < apptEnd && apptStart < end;
        });
        
        if (hasOverlap) {
          throw new Error("此時段已被預約，請選擇其他時間");
        }

        const platformFee = Math.floor(points * (commissionRate / 100));
        const teacherEarnings = points - platformFee;

        try {
          transaction.update(userRef, { points: increment(-points) });
          // Add earnings to teacher
          transaction.update(teacherRef, { points: increment(teacherEarnings) });
          
          // User transaction
          transaction.set(txRef, {
            id: txRef.id,
            userId: userId,
            type: "spend",
            points: -points,
            description: `預約服務: ${serviceName}`,
            referenceId: apptRef.id,
            createdAt: serverTimestamp()
          });

          // Teacher transaction
          const teacherTxRef = doc(collection(db, "transactions"));
          transaction.set(teacherTxRef, {
            id: teacherTxRef.id,
            userId: teacherId,
            type: "earnings",
            points: teacherEarnings,
            description: `課堂收益: ${serviceName}`,
            referenceId: apptRef.id,
            createdAt: serverTimestamp()
          });

          transaction.set(apptRef, {
            id: apptRef.id,
            clientId: userId,
            clientName: clientName, // Store client name
            teacherId: teacherId,
            serviceId: serviceId,
            serviceName: serviceName,
            startTime: Timestamp.fromDate(new Date(startTime)),
            endTime: Timestamp.fromDate(new Date(endTime)),
            status: "confirmed",
            amount: points,
            points: points,
            platformFee,
            teacherEarnings,
            commissionRate,
            createdAt: serverTimestamp()
          });
        } catch (e) {
          handleFirestoreError(e, 'write', "multiple_collections", userId);
        }
      }).catch(e => {
        if (e.message.startsWith('{')) throw e; // Already wrapped
        handleFirestoreError(e, 'transaction', "book-with-points", userId);
      });

      res.json({ success: true, appointmentId: apptRef.id });
    } catch (error: any) {
      next(error);
    }
  });

  // Redemption API
  app.post("/api/redeem-points", async (req, res, next) => {
    try {
      const { userId, points, bankInfo } = req.body;
      if (!userId || !points || points < 100) {
        throw new Error("無效的兌換請求 (最低 100 點)");
      }

      const userRef = doc(db, "users", userId);
      const redeemRef = doc(collection(db, "redemptions"));
      const txRef = doc(collection(db, "transactions"));

      await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists()) throw new Error("使用者不存在");
        
        const currentPoints = userDoc.data()?.points || 0;
        if (currentPoints < points) throw new Error("點數不足");

        transaction.update(userRef, { points: increment(-points) });
        
        transaction.set(redeemRef, {
          id: redeemRef.id,
          userId,
          points,
          cashAmount: points, // 1:1 for now
          bankInfo,
          status: "pending",
          createdAt: serverTimestamp()
        });

        transaction.set(txRef, {
          id: txRef.id,
          userId: userId,
          type: "redemption",
          points: -points,
          description: "申請點數兌換現金",
          referenceId: redeemRef.id,
          createdAt: serverTimestamp()
        });
      });

      res.json({ success: true });
    } catch (error: any) {
      next(error);
    }
  });

  // Cancel Appointment & Refund Points
  app.post("/api/cancel-appointment", async (req, res, next) => {
    try {
      const { appointmentId, userId, reason } = req.body;
      
      const apptRef = doc(db, "appointments", appointmentId);
      const txRef = doc(collection(db, "transactions"));

      await runTransaction(db, async (transaction) => {
        let apptDoc;
        try {
          apptDoc = await transaction.get(apptRef);
        } catch (e) {
          handleFirestoreError(e, 'get', `appointments/${appointmentId}`, userId);
        }
        
        if (!apptDoc || !apptDoc.exists()) throw new Error("預約紀錄不存在");
        
        const apptData = apptDoc.data();
        if (apptData?.status === "cancelled") return;

        const refundPoints = apptData?.points || 0;
        const teacherEarnings = apptData?.teacherEarnings || 0;
        const clientId = apptData?.clientId;
        const teacherId = apptData?.teacherId;

        try {
          if (refundPoints > 0 && clientId) {
            const userRef = doc(db, "users", clientId);
            transaction.update(userRef, { points: increment(refundPoints) });
            transaction.set(txRef, {
              id: txRef.id,
              userId: clientId,
              type: "refund",
              points: refundPoints,
              description: `取消預約退款: ${reason || '無原因'}`,
              referenceId: appointmentId,
              createdAt: serverTimestamp()
            });
          }

          if (teacherEarnings > 0 && teacherId) {
            const teacherRef = doc(db, "users", teacherId);
            transaction.update(teacherRef, { points: increment(-teacherEarnings) });
            const teacherTxRef = doc(collection(db, "transactions"));
            transaction.set(teacherTxRef, {
              id: teacherTxRef.id,
              userId: teacherId,
              type: "adjustment",
              points: -teacherEarnings,
              description: `預約取消扣除收益: ${appointmentId}`,
              referenceId: appointmentId,
              createdAt: serverTimestamp()
            });
          }

          transaction.update(apptRef, {
            status: "cancelled",
            cancelledAt: serverTimestamp(),
            cancelReason: reason || "用戶/老師取消"
          });
        } catch (e) {
          handleFirestoreError(e, 'write', "multiple_collections", userId);
        }
      }).catch(e => {
        if (e.message.startsWith('{')) throw e;
        handleFirestoreError(e, 'transaction', "cancel-appointment", userId);
      });

      res.json({ success: true });
    } catch (error: any) {
      next(error);
    }
  });

  // Mark Appointment as Teacher Completed
  app.post("/api/appointments/:id/mark-teacher-completed", async (req, res, next) => {
    try {
      const { id } = req.params;
      const { userId } = req.body;
      const apptRef = doc(db, "appointments", id);

      await runTransaction(db, async (transaction) => {
        const apptDoc = await transaction.get(apptRef);
        if (!apptDoc.exists()) throw new Error("預約不存在");
        const apptData = apptDoc.data();
        if (apptData.teacherId !== userId) throw new Error("權限不足");

        const updateData: any = { teacherMarkedCompleted: true };
        if (apptData.clientConfirmedCompleted) {
          updateData.status = "completed";
          updateData.completedAt = serverTimestamp();
        }
        transaction.update(apptRef, updateData);
      });

      res.json({ success: true });
    } catch (error: any) {
      next(error);
    }
  });

  // Confirm Appointment as Client Completed
  app.post("/api/appointments/:id/confirm-client-completed", async (req, res, next) => {
    try {
      const { id } = req.params;
      const { userId } = req.body;
      const apptRef = doc(db, "appointments", id);

      await runTransaction(db, async (transaction) => {
        const apptDoc = await transaction.get(apptRef);
        if (!apptDoc.exists()) throw new Error("預約不存在");
        const apptData = apptDoc.data();
        if (apptData.clientId !== userId) throw new Error("權限不足");

        const updateData: any = { clientConfirmedCompleted: true };
        if (apptData.teacherMarkedCompleted) {
          updateData.status = "completed";
          updateData.completedAt = serverTimestamp();
        }
        transaction.update(apptRef, updateData);
      });

      res.json({ success: true });
    } catch (error: any) {
      next(error);
    }
  });

  // Submit Review
  app.post("/api/submit-review", async (req, res, next) => {
    try {
      const { appointmentId, clientId, teacherId, serviceId, rating, comment } = req.body;
      const reviewRef = doc(collection(db, "reviews"));
      const apptRef = doc(db, "appointments", appointmentId);

      await runTransaction(db, async (transaction) => {
        const apptDoc = await transaction.get(apptRef);
        if (!apptDoc.exists()) throw new Error("預約不存在");
        if (apptDoc.data()?.status !== "completed") throw new Error("課程尚未完成，無法評價");
        if (apptDoc.data()?.hasReview) throw new Error("已經評價過了");

        transaction.set(reviewRef, {
          id: reviewRef.id,
          appointmentId,
          clientId,
          teacherId,
          serviceId,
          rating,
          comment,
          status: "visible",
          createdAt: serverTimestamp()
        });

        transaction.update(apptRef, { hasReview: true });
      });

      res.json({ success: true, reviewId: reviewRef.id });
    } catch (error: any) {
      next(error);
    }
  });

  // Stripe Webhook
  app.post("/api/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig as string,
        process.env.STRIPE_WEBHOOK_SECRET || ""
      );
    } catch (err: any) {
      console.error(`Webhook Error: ${err.message}`);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      
      if (session.metadata?.type === "point_purchase") {
        const userId = session.metadata.userId;
        const addPoints = parseInt(session.metadata.points);
        
        if (userId && addPoints) {
          try {
            const userRef = doc(db, "users", userId);
            const txRef = doc(collection(db, "transactions"));
            
            await runTransaction(db, async (transaction) => {
              transaction.update(userRef, {
                points: increment(addPoints)
              });
              
              transaction.set(txRef, {
                id: txRef.id,
                userId: userId,
                type: "purchase",
                points: addPoints,
                description: "購買點數方案",
                referenceId: session.id,
                createdAt: serverTimestamp()
              });
            });
            console.log(`User ${userId} points increased by ${addPoints}.`);
          } catch (error) {
            console.error("Error updating user points via webhook:", error);
          }
        }
      }
    }

    res.json({ received: true });
  });

  // 404 handler for unknown /api routes
  app.use("/api/*", (req, res) => {
    res.status(404).json({ error: "API route not found", path: req.originalUrl });
  });

  // Global Error Handler for API routes
  app.use("/api", apiErrorHandler);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
