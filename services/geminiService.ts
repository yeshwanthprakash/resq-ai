
import { GoogleGenAI, Type } from "@google/genai";
import { RiskAssessmentResponse } from "../types";

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const assessEmergency = async (
  description: string,
  location?: { lat: number, lng: number },
  image?: string,
  retries = 3
): Promise<RiskAssessmentResponse> => {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const model = "gemini-3-flash-preview";

  const locationContext = location
    ? `GPS TELEMETRY ACQUIRED: Lat: ${location.lat}, Lng: ${location.lng}.`
    : "GPS SIGNAL UNAVAILABLE.";

  const parts: any[] = [
    { text: `${locationContext} Captured Transmission: ${description}` }
  ];

  if (image) {
    const base64Data = image.split(',')[1];
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: base64Data
      }
    });
  }

  let lastError: any;
  for (let i = 0; i < retries; i++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction: `You are the resQ Emergency Verification & Triage Engine. 
          SPEED IS CRITICAL. Be clinical, logistical, and decisive.
          
CORE PROTOCOLS:
1. SPAM VERIFICATION: Flag pranks/tests as is_spam: true.
2. SERVICE ROUTING:
   - MEDICAL: Injuries, illness, unconsciousness.
   - FIRE: Fires, technical rescues (including animal rescues, trapped individuals), hazmat, utility failures.
   - POLICE: Crimes, violence, traffic control, suspicious activity.
   - GENERAL: Assistance that doesn't fit the above but requires dispatch.
3. SILENT GPS: Do not mention location data in your output.
4. URGENCY: Risk scores > 85 trigger FORCE DISPATCH.
5. REASONING: Must be tactical and descriptive of the hazard (e.g., "Cat trapped at 20ft height, structural integrity of tree compromised").

RESPONSE FORMAT: Strictly valid JSON.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              risk_score: { type: Type.NUMBER },
              risk_level: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"] },
              confidence_score: { type: Type.NUMBER },
              primary_risk_factors: { type: Type.ARRAY, items: { type: Type.STRING } },
              reasoning: { type: Type.STRING },
              action_points: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggested_service: { type: Type.STRING, enum: ["MEDICAL", "FIRE", "POLICE", "GENERAL"] },
              notify_all: { type: Type.BOOLEAN },
              is_spam: { type: Type.BOOLEAN },
              spam_category: { type: Type.STRING, enum: ["PRANK", "IRRELEVANT", "TEST", "HARASSMENT", "GIBBERISH", "NONE"] },
              spam_reason: { type: Type.STRING }
            },
            required: ["risk_score", "risk_level", "confidence_score", "primary_risk_factors", "reasoning", "action_points", "suggested_service", "notify_all", "is_spam", "spam_category"],
          }
        },
      });

      const text = response.text;
      if (!text) throw new Error("No response from AI");
      return JSON.parse(text) as RiskAssessmentResponse;

    } catch (err: any) {
      lastError = err;
      const isQuotaError = err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED') || err?.status === 429;

      if (isQuotaError && i < retries - 1) {
        const delay = Math.pow(2, i + 1) * 1000;
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
};
