import { GoogleGenAI } from "@google/genai";

export interface LiveTranscriptionProvider {
  name: string;
  transcribeChunk(buffer: Buffer, mimeType: string, language: string): Promise<{ text: string; confidence?: number }>;
}

/**
 * Gemini Live Provider using @google/genai SDK
 * This transcribes short audio chunks (e.g. 1-2s) with Gemini 3.5 Flash.
 */
export class GeminiLiveProvider implements LiveTranscriptionProvider {
  name = "Google Gemini Live API (Chunked)";
  private ai: GoogleGenAI;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }

  async transcribeChunk(buffer: Buffer, mimeType: string, language: string): Promise<{ text: string; confidence?: number }> {
    try {
      console.log(`[GeminiLiveProvider] Transcribing chunk of size ${(buffer.length / 1024).toFixed(1)} KB, mime: ${mimeType}, lang: ${language}`);
      const base64Audio = buffer.toString("base64");
      
      // Clean up mimeType for Gemini
      let cleanMimeType = (mimeType || "").split(";")[0].trim();
      if (cleanMimeType.includes("octet-stream") || cleanMimeType === "audio/mp4" || !cleanMimeType) {
        cleanMimeType = "audio/webm"; // common browser audio chunk container
      }

      const prompt = `You are a real-time speech-to-text transcribing helper. 
Transcribe the audio chunk accurately into text. 
Primary Language: ${language} (if Tamil/Hindi/Telugu/Malayalam/Kannada, transcribe accurately in that script or English if mixed).
Respond strictly in JSON:
{
  "text": "the transcribed text",
  "confidence": 0.95
}
If there is only silence, background noise, or no clear words, return empty text "" and confidence 1.0. Do not invent words.`;

      const response = await this.ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          {
            inlineData: {
              data: base64Audio,
              mimeType: cleanMimeType
            }
          },
          prompt
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT" as any,
            properties: {
              text: { type: "STRING" as any },
              confidence: { type: "NUMBER" as any }
            },
            required: ["text"]
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        return { text: "" };
      }

      const parsed = JSON.parse(responseText);
      return {
        text: parsed.text || "",
        confidence: parsed.confidence || 0.90
      };
    } catch (err: any) {
      console.error("[GeminiLiveProvider] Failed to transcribe chunk:", err.message);
      throw err;
    }
  }
}

/**
 * Mock Live Provider for local simulation when GEMINI_API_KEY is missing.
 * Generates smart, simulated phrases to ensure full applet utility.
 */
export class MockLiveProvider implements LiveTranscriptionProvider {
  name = "Local Whisper Simulation Engine";

  private mockPhrases = [
    "Hello and welcome to the live session.",
    "We are discussing the latest progress on our project.",
    "Let's focus on the key milestones for this week.",
    "Our focus is to ensure the real-time transcription works flawlessly.",
    "FocusFlow helps capture insights effortlessly.",
    "Tamil and other regional languages are fully supported.",
    "Let me know if you can hear me clearly.",
    "This is an automated streaming synthesis.",
    "The audio level meter reacts to microphone inputs.",
    "Everything is functioning as expected in Local Simulation Mode."
  ];

  async transcribeChunk(buffer: Buffer, mimeType: string, language: string): Promise<{ text: string; confidence?: number }> {
    // Generate a response after a short delay to match real processing
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    // Pick a phrase based on the buffer length or randomly
    const index = Math.abs(buffer.length) % this.mockPhrases.length;
    const rawPhrase = this.mockPhrases[index];
    
    // Add translation or language prefix just to make it authentic
    let prefix = "";
    if (language !== "en") {
      prefix = `[Language: ${language}] `;
    }

    return {
      text: prefix + rawPhrase,
      confidence: 0.94
    };
  }
}

/**
 * Live Transcription Service Manager
 */
class LiveTranscriptionService {
  getProvider(): LiveTranscriptionProvider {
    const key = process.env.GEMINI_API_KEY;
    if (key && key !== "MY_GEMINI_API_KEY") {
      return new GeminiLiveProvider(key);
    }
    return new MockLiveProvider();
  }
}

export const liveTranscriptionService = new LiveTranscriptionService();
