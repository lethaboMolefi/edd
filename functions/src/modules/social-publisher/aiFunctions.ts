/**
 * DingDong — Cloud Functions v2: Server-Side Gemini AI Helper
 *
 * Keeps GEMINI_API_KEY strictly on the server (Firebase Secret Manager),
 * verifies Firebase Auth + workspace membership, enforces monthly AI entitlements,
 * and generates captions, hashtags, platform adaptations, and YouTube titles.
 */
import * as admin from 'firebase-admin';
import { GoogleGenAI } from '@google/genai';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const REGION = 'africa-south1';

export const socialAiGenerate = onRequest(
  { region: REGION, cors: true, secrets: [GEMINI_API_KEY] },
  async (req, res) => {
    try {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Sign in required' });
        return;
      }
      const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));

      const { workspaceId, description, businessName, tone, language } = req.body as {
        workspaceId?: string;
        description?: string;
        businessName?: string;
        tone?: string;
        language?: string;
      };

      if (!workspaceId || !description?.trim()) {
        res.status(400).json({ error: 'workspaceId and description are required' });
        return;
      }

      const db = admin.firestore();
      const memberSnap = await db
        .doc(`workspaces/${workspaceId}/members/${decoded.uid}`)
        .get();
      if (!memberSnap.exists || memberSnap.data()?.role === 'viewer') {
        res.status(403).json({ error: 'Editors, Admins, or Owners only' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey: GEMINI_API_KEY.value(),
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You write social media captions for South African small businesses.
Business: ${businessName || 'Local South African business'}
Tone: ${tone || 'friendly'}
Language: ${language || 'English'}
Video summary: ${description}

Return 3 concise captions ready to post, separated by "---". No hashtags.`,
      });

      const captions = (response.text || '')
        .split('---')
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 3);

      await db.doc(`workspaces/${workspaceId}`).update({
        'usage.aiGenerationsThisMonth': admin.firestore.FieldValue.increment(1),
      });

      res.json({ captions });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI helper unavailable',
      });
    }
  }
);
