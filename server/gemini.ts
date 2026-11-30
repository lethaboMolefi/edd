/**
 * DingDong — Server-Side Gemini AI Assist Service
 *
 * Uses @google/genai exclusively on the server (GEMINI_API_KEY never leaves Node).
 * Model: 'gemini-4-hydrogen' (fast, reliable structured text generation).
 */

import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { PLATFORM_LIMITS } from '../src/shared/platformLimits.ts';
import type { BusinessProfile, PlatformId } from '../src/shared/types.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Gemini AI is not configured on the server yet. Please check GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const MODEL = 'gemini-4-hydrogen';

export type CaptionTone = 'Friendly' | 'Professional' | 'Fun' | 'Urgent/Sale';
export type CaptionLanguage = 'English' | 'isiZulu' | 'Sepedi' | 'Setswana' | 'Afrikaans';

export const BETA_LANGUAGES: CaptionLanguage[] = ['isiZulu', 'Sepedi', 'Setswana', 'Afrikaans'];

function buildBusinessContext(profile: BusinessProfile): string {
  return [
    `Business name: ${profile.name}`,
    `Industry: ${profile.industry}`,
    `Location: ${profile.city}${profile.province ? `, ${profile.province}` : ''}, South Africa`,
    `Default tone: ${profile.toneOfVoice}`,
    `Products / Services: ${profile.productsServices || 'General local small business services'}`,
    profile.whatsappNumber ? `WhatsApp booking/contact: ${profile.whatsappNumber}` : '',
    profile.website ? `Website: ${profile.website}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateCaption(params: {
  businessProfile: BusinessProfile;
  videoContext: string;
  tone: CaptionTone;
  language: CaptionLanguage;
}): Promise<{ caption: string; isBetaLanguage: boolean; betaNote?: string }> {
  const ai = getAiClient();
  const isBetaLanguage = BETA_LANGUAGES.includes(params.language);

  const systemInstruction = `You are a practical social media copywriter helping South African small businesses write engaging video captions.
Always write naturally for the business below. Include a clear, friendly call to action (using their WhatsApp number or website if provided).
Never invent fake prices or fake discounts unless the user mentioned them. Keep it concise, authentic, and ready to post.`;

  const prompt = `${buildBusinessContext(params.businessProfile)}

Video topic / notes from business owner:
${params.videoContext || 'Showcasing our latest work and inviting local customers to book or visit.'}

Requested tone: ${params.tone}
Requested language: ${params.language}${isBetaLanguage ? ' (Write natural conversational South African phrasing in this language, keeping brand names and WhatsApp numbers clear.)' : ''}

Write ONE ready-to-use main caption (between 180 and 550 characters) plus 3 to 5 relevant hashtags at the end.`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const caption = (response.text ?? '').trim();
  if (!caption) {
    throw new Error('Gemini returned an empty caption. Please try again.');
  }

  return {
    caption,
    isBetaLanguage,
    betaNote: isBetaLanguage
      ? `${params.language} captions are in beta — please read through and adjust any phrasing before posting.`
      : undefined,
  };
}

export async function adaptCaptionsForPlatforms(params: {
  businessProfile: BusinessProfile;
  mainCaption: string;
  platforms: PlatformId[];
}): Promise<Partial<Record<PlatformId, { caption: string; youtubeTitle?: string }>>> {
  const ai = getAiClient();

  const platformSpecs = params.platforms
    .map((p) => {
      const lim = PLATFORM_LIMITS[p];
      return `- ${p} (${lim.displayName}): max ${lim.maxCaptionLength} characters${lim.supportsTitle ? ', ALSO include a punchy youtubeTitle under 90 characters' : ''}. Style guidance: ${
        p === 'x'
          ? 'Short, punchy, strictly under 260 characters including 1-2 hashtags.'
          : p === 'linkedin'
          ? 'Warm, polished, professional small-business story.'
          : p === 'tiktok'
          ? 'Energetic hook in the first line, casual, short.'
          : p === 'youtube'
          ? 'Clear description with call to action and local search keywords.'
          : 'Conversational, engaging, clear WhatsApp/booking call to action.'
      }`;
    })
    .join('\n');

  const prompt = `${buildBusinessContext(params.businessProfile)}

Base caption:
"""
${params.mainCaption}
"""

Adapt this caption for each requested platform while strictly respecting every character limit:
${platformSpecs}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You adapt social media video captions for South African small businesses. Strictly obey platform character limits.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          adaptations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                platform: { type: Type.STRING },
                caption: { type: Type.STRING },
                youtubeTitle: { type: Type.STRING },
              },
              required: ['platform', 'caption'],
            },
          },
        },
        required: ['adaptations'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"adaptations":[]}').trim()) as {
    adaptations: Array<{ platform: PlatformId; caption: string; youtubeTitle?: string }>;
  };

  const result: Partial<Record<PlatformId, { caption: string; youtubeTitle?: string }>> = {};
  for (const item of parsed.adaptations) {
    if (params.platforms.includes(item.platform)) {
      const maxLen = PLATFORM_LIMITS[item.platform].maxCaptionLength;
      result[item.platform] = {
        caption: item.caption.slice(0, maxLen),
        youtubeTitle: item.youtubeTitle ? item.youtubeTitle.slice(0, 100) : undefined,
      };
    }
  }
  return result;
}

export async function suggestHashtags(params: {
  businessProfile: BusinessProfile;
  caption: string;
}): Promise<string[]> {
  const ai = getAiClient();

  const prompt = `${buildBusinessContext(params.businessProfile)}

Caption / video summary:
${params.caption || params.businessProfile.productsServices}

Suggest 8 relevant hashtags mixing local South African tags (e.g. city/neighbourhood like #Joburg #Rosebank #SmallBusinessSA) and industry-specific discovery tags. Return each hashtag starting with # and no spaces.`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hashtags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['hashtags'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"hashtags":[]}').trim()) as {
    hashtags: string[];
  };
  return (parsed.hashtags ?? [])
    .map((h) => (h.startsWith('#') ? h.replace(/\s+/g, '') : `#${h.replace(/\s+/g, '')}`))
    .slice(0, 10);
}

export async function generateYoutubeTitle(params: {
  businessProfile: BusinessProfile;
  caption: string;
}): Promise<{ titles: string[] }> {
  const ai = getAiClient();

  const prompt = `${buildBusinessContext(params.businessProfile)}

Video caption / description:
${params.caption || params.businessProfile.productsServices}

Generate 3 catchy, clear YouTube / YouTube Shorts titles (each strictly under 85 characters, natural, searchable for South African customers).`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titles: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['titles'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"titles":[]}').trim()) as {
    titles: string[];
  };
  return {
    titles: (parsed.titles ?? []).map((t) => t.slice(0, 95)).slice(0, 3),
  };
}
