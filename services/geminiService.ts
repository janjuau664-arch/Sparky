
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { QuizItem, AlphabetLevel, AppLanguage } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

let sharedAudioCtx: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;

const audioCache = new Map<string, AudioBuffer>();
const fetchPromises = new Map<string, Promise<AudioBuffer | undefined>>();

/**
 * Initializes or returns the existing AudioContext.
 */
export function getAudioContext() {
  if (!sharedAudioCtx) {
    sharedAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ 
      sampleRate: 24000 
    });
  }
  return sharedAudioCtx;
}

/**
 * Manually implement base64 decoding for raw bytes.
 */
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes raw PCM 16-bit data into an AudioBuffer.
 * Carefully handles byte alignment and normalization.
 */
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  // PCM 16-bit = 2 bytes per sample.
  const numSamples = Math.floor(data.byteLength / 2);
  // Create a view. Ensure byteOffset and byteLength are valid for Int16Array (multiples of 2).
  const alignedData = data.byteOffset % 2 === 0 
    ? new Int16Array(data.buffer, data.byteOffset, numSamples)
    : new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + numSamples * 2));

  const frameCount = numSamples / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = alignedData[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export function stopAllAudio() {
  if (currentSource) {
    try {
      currentSource.stop();
    } catch (e) {}
    currentSource = null;
  }
}

/**
 * Ensures the audio context is resumed.
 */
export async function warmupAudio() {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
}

/**
 * Fetches and caches audio for a given text.
 */
export async function prefetchAudio(text: string, context?: 'number' | 'urdu' | 'alphabet'): Promise<AudioBuffer | undefined> {
  const cacheKey = `${context || 'gen'}-${text}`;
  
  if (audioCache.has(cacheKey)) return audioCache.get(cacheKey);
  if (fetchPromises.has(cacheKey)) return fetchPromises.get(cacheKey);

  const fetchPromise = (async () => {
    try {
      const audioCtx = getAudioContext();
      let prompt = `Say "${text}" clearly for a child.`;
      
      if (context === 'number') {
        prompt = `Say the number "${text}" clearly and slowly.`;
      } else if (context === 'urdu') {
        prompt = `Say the Urdu letter name for "${text}" clearly. This is for a young child.`;
      } else if (context === 'alphabet') {
        prompt = `Say the letter "${text}" clearly for the ABC song.`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: prompt }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { 
            voiceConfig: { 
              prebuiltVoiceConfig: { voiceName: 'Kore' } 
            } 
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const bytes = decode(base64Audio);
        const buffer = await decodeAudioData(bytes, audioCtx, 24000, 1);
        audioCache.set(cacheKey, buffer);
        return buffer;
      }
    } catch (error) {
      console.error("TTS generation failed:", error);
    } finally {
      fetchPromises.delete(cacheKey);
    }
    return undefined;
  })();

  fetchPromises.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Speaks text immediately.
 */
export async function speakText(text: string, context?: 'number' | 'urdu' | 'alphabet') {
  stopAllAudio();
  const audioCtx = getAudioContext();
  
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const buffer = await prefetchAudio(text, context);
  
  if (buffer) {
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioCtx.destination);
    currentSource = source;
    source.start(0);
    
    return new Promise<void>((resolve) => {
      source.onended = () => {
        if (currentSource === source) currentSource = null;
        resolve();
      };
    });
  }
}

export async function generateAlphabetQuiz(level: AlphabetLevel, language: AppLanguage): Promise<QuizItem> {
  const targetLetter = level.letters[Math.floor(Math.random() * level.letters.length)];
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Kids Alphabet Quiz. Language: ${language}. Range: ${level.letters.join(', ')}. Target Letter: ${targetLetter}. Give me the word starting with this letter.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          targetWord: { type: Type.STRING },
          translatedWord: { type: Type.STRING },
          targetLetter: { type: Type.STRING },
          explanation: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                word: { type: Type.STRING },
                translatedWord: { type: Type.STRING }
              }
            }
          }
        },
        required: ["targetWord", "targetLetter", "options", "explanation"]
      }
    }
  });

  const data = JSON.parse(response.text);
  const imageUrl = await generateImage(data.targetWord);
  return { ...data, word: data.targetWord, imageUrl };
}

export async function generateGeneralQuiz(language: AppLanguage): Promise<QuizItem> {
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Kids General Knowledge Picture Quiz. Language: ${language}. Focus on animals or common objects.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          targetWord: { type: Type.STRING },
          translatedWord: { type: Type.STRING },
          explanation: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                word: { type: Type.STRING },
                translatedWord: { type: Type.STRING }
              }
            }
          }
        },
        required: ["targetWord", "options", "explanation"]
      }
    }
  });

  const data = JSON.parse(response.text);
  const imageUrl = await generateImage(data.targetWord);
  return { ...data, word: data.targetWord, imageUrl };
}

async function generateImage(word: string): Promise<string> {
  const imageResponse = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [{ text: `A clear, high-quality, friendly 3D cartoon style illustration of a ${word} for kids, centered on white background.` }]
    },
    config: { imageConfig: { aspectRatio: "1:1" } }
  });
  const part = imageResponse.candidates?.[0]?.content?.parts.find(p => p.inlineData);
  return part ? `data:image/png;base64,${part.inlineData.data}` : "";
}
