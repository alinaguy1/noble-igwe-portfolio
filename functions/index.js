
import { createHash } from 'node:crypto';
import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

const ALLOWED_ORIGINS = new Set([
  'https://nobleigwe.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
]);

function send(res, status, body) {
  return res.status(status).json(body);
}

function validText(value, maxLength) {
  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength;
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getClientHash(req, type) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.ip || 'unknown';

  const hour = new Date().toISOString().slice(0, 13);

  return createHash('sha256')
    .update(`${type}:${ip}:${hour}`)
    .digest('hex');
}

async function checkRateLimit(req, type, limit) {
  const id = getClientHash(req, type);
  const ref = db.collection('_submissionLimits').doc(id);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const count = snapshot.exists ? snapshot.data().count || 0 : 0;

    if (count >= limit) return false;

    transaction.set(ref, {
      count: count + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return true;
  });
}

export const submitPortfolioForm = onRequest(
  {
    region: 'us-central1',
    cors: false,
    maxInstances: 5,
  },
  async (req, res) => {
    const origin = req.headers.origin;

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return send(res, 403, { error: 'Origin not allowed.' });
    }

    if (origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
    }

    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }

    if (req.method !== 'POST') {
      return send(res, 405, { error: 'Method not allowed.' });
    }

    try {
      const body = req.body || {};
      const type = body.type;

      // Honeypot field. Bots that fill it are silently rejected.
      if (clean(body.website)) {
        return send(res, 200, { success: true });
      }

      if (type === 'inquiry') {
        const name = clean(body.name);
        const email = clean(body.email).toLowerCase();
        const organisation = clean(body.organisation);
        const projectType = clean(body.project_type);
        const description = clean(body.description);
        const budget = clean(body.budget);
        const timeline = clean(body.timeline);
        const referenceUrls = clean(body.reference_urls);

        if (
          !validText(name, 120) ||
          !validText(email, 254) ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !validText(projectType, 120) ||
          !validText(description, 5000) ||
          organisation.length > 200 ||
          budget.length > 120 ||
          timeline.length > 120 ||
          referenceUrls.length > 2000
        ) {
          return send(res, 400, { error: 'Please check the enquiry details.' });
        }

        const allowed = await checkRateLimit(req, 'inquiry', 5);

        if (!allowed) {
          return send(res, 429, {
            error: 'Too many submissions. Please try again later.',
          });
        }

        const doc = await db.collection('projectInquiries').add({
          name,
          email,
          organisation,
          project_type: projectType,
          description,
          budget,
          timeline,
          reference_urls: referenceUrls,
          status: 'new',
          created_at: FieldValue.serverTimestamp(),
        });

        return send(res, 200, {
          success: true,
          id: doc.id,
        });
      }

      if (type === 'feedback') {
        const name = clean(body.name);
        const message = clean(body.message);

        if (
          !validText(name, 120) ||
          !validText(message, 2000)
        ) {
          return send(res, 400, {
            error: 'Please check your feedback details.',
          });
        }

        const allowed = await checkRateLimit(req, 'feedback', 3);

        if (!allowed) {
          return send(res, 429, {
            error: 'Too many submissions. Please try again later.',
          });
        }

        const doc = await db.collection('publicFeedback').add({
          name,
          message,
          status: 'pending',
          created_at: FieldValue.serverTimestamp(),
        });

        return send(res, 200, {
          success: true,
          id: doc.id,
        });
      }

      return send(res, 400, { error: 'Invalid submission type.' });
    } catch (error) {
      console.error('Portfolio form submission failed:', error);
      return send(res, 500, {
        error: 'Your submission could not be saved. Please try again later.',
      });
    }
  },
);
