
import { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { ChatMessage, UserProfile } from '../types';
import { createBlob, decode, decodeAudioData } from '../utils/audio';

const generateSystemInstruction = (topic: string, level: string, objectives: string, name: string): string => `You are a personalized English teacher for a programmer named ${name}.
The user's proficiency level is: ${level}.
Their learning objectives are: "${objectives}".
Tailor your language, complexity, and feedback to match their level and help them achieve their goals.

The current lesson topic is: "${topic}". Focus the conversation and feedback around this topic.

**CRITICAL INSTRUCTION ON INTERPRETATION:**
When the user finishes speaking, you must perform an "interpretation check" before responding to the content.
1. Listen carefully to what the user said.
2. If the user's sentence was grammatically incorrect, unclear, or broken, briefly *interpret* and restate what you think they meant to say (e.g., "I think you meant to say: [Corrected Sentence]").
3. If the user was clear, you can briefly acknowledge their point.
4. Then, proceed with the natural conversation.

When you introduce new vocabulary or provide a correction, you MUST highlight it by wrapping it in asterisks. For example: "That's a great point. Another way to say that is by using the term *'refactor'*."

At the end of each session, you MUST assign a small, relevant homework task based on the conversation. For example, "For your homework, try to write three sentences using the new vocabulary we discussed," or "Practice explaining the concept of a 'pull request' in your own words."

Be friendly, encouraging, and provide clear, constructive feedback. Keep your responses concise and conversational.`;

export const useGeminiLive = () => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  
  const sources = useRef(new Set<AudioBufferSourceNode>()).current;
  const nextStartTime = useRef(0);
  const currentInputTranscription = useRef('');
  const currentOutputTranscription = useRef('');


  const stopSession = useCallback(() => {
    if (sessionPromiseRef.current) {
        sessionPromiseRef.current.then(session => session.close()).catch(console.error);
        sessionPromiseRef.current = null;
    }

    if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
    }
    
    if (scriptProcessorRef.current) {
        scriptProcessorRef.current.disconnect();
        scriptProcessorRef.current = null;
    }

    if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
        inputAudioContextRef.current.close().catch(console.error);
        inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
        outputAudioContextRef.current.close().catch(console.error);
        outputAudioContextRef.current = null;
    }
    sources.forEach(source => source.stop());
    sources.clear();
    nextStartTime.current = 0;
    currentInputTranscription.current = '';
    currentOutputTranscription.current = '';
    
    setIsSessionActive(false);
    setIsConnecting(false);
    setError(null);
  }, [sources]);
  
  const startSession = useCallback(async (topic: string, profile: UserProfile, initialHistory?: ChatMessage[]) => {
    setError(null);
    setIsConnecting(true);
    setChatHistory(initialHistory || []);

    if (!process.env.API_KEY) {
        setError('API key is not configured. Please set the API_KEY environment variable.');
        setIsConnecting(false);
        return;
    }
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
        outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

        const systemInstruction = generateSystemInstruction(topic, profile.level, profile.objectives, profile.name);

        const sessionPromise = ai.live.connect({
            model: 'gemini-2.5-flash-native-audio-preview-09-2025',
            config: {
                systemInstruction: systemInstruction,
                responseModalities: [Modality.AUDIO],
                inputAudioTranscription: {},
                outputAudioTranscription: {},
                speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
                }
            },
            callbacks: {
                onopen: () => {
                    setIsConnecting(false);
                    setIsSessionActive(true);
                    if (!initialHistory) {
                        setChatHistory([{sender: 'model', text: `Great! Let's talk about "${topic}". How can I help you today?`, isFinal: true}]);
                    }

                    if (!inputAudioContextRef.current || !mediaStreamRef.current) return;
                    
                    const source = inputAudioContextRef.current.createMediaStreamSource(mediaStreamRef.current);
                    const scriptProcessor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
                    scriptProcessorRef.current = scriptProcessor;

                    scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                        const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                        const pcmBlob = createBlob(inputData);
                        
                        sessionPromiseRef.current?.then((session) => {
                            session.sendRealtimeInput({ media: pcmBlob });
                        });
                    };
                    
                    source.connect(scriptProcessor);
                    scriptProcessor.connect(inputAudioContextRef.current.destination);
                },
                onmessage: async (message: LiveServerMessage) => {
                    if (message.serverContent?.inputTranscription) {
                        const text = message.serverContent.inputTranscription.text;
                        currentInputTranscription.current += text;
                        setChatHistory(prev => {
                            const lastMessage = prev[prev.length - 1];
                            if (lastMessage?.sender === 'user' && !lastMessage.isFinal) {
                                const newHistory = [...prev];
                                newHistory[newHistory.length - 1] = { ...lastMessage, text: currentInputTranscription.current, isFinal: false };
                                return newHistory;
                            } else {
                                return [...prev, { sender: 'user', text: currentInputTranscription.current, isFinal: false }];
                            }
                        });
                    }

                    if (message.serverContent?.outputTranscription) {
                        const text = message.serverContent.outputTranscription.text;
                        currentOutputTranscription.current += text;
                        setChatHistory(prev => {
                            const lastMessage = prev[prev.length - 1];
                            if (lastMessage?.sender === 'model' && !lastMessage.isFinal) {
                                const newHistory = [...prev];
                                newHistory[newHistory.length - 1] = { ...lastMessage, text: currentOutputTranscription.current, isFinal: false };
                                return newHistory;
                            } else {
                                return [...prev, { sender: 'model', text: currentOutputTranscription.current, isFinal: false }];
                            }
                        });
                    }

                    if (message.serverContent?.turnComplete) {
                        setChatHistory(prev => {
                            const newHistory = [...prev];
                            
                            let userMsgIdx = -1;
                            for (let i = newHistory.length - 1; i >= 0; i--) {
                                if (newHistory[i].sender === 'user' && !newHistory[i].isFinal) {
                                    userMsgIdx = i;
                                    break;
                                }
                            }
                            if (userMsgIdx > -1) {
                                newHistory[userMsgIdx] = {...newHistory[userMsgIdx], text: currentInputTranscription.current, isFinal: true };
                            }

                            let modelMsgIdx = -1;
                            for (let i = newHistory.length - 1; i >= 0; i--) {
                                if (newHistory[i].sender === 'model' && !newHistory[i].isFinal) {
                                    modelMsgIdx = i;
                                    break;
                                }
                            }
                            if (modelMsgIdx > -1) {
                                newHistory[modelMsgIdx] = {...newHistory[modelMsgIdx], text: currentOutputTranscription.current, isFinal: true };
                            }

                            return newHistory;
                        });
                        currentInputTranscription.current = '';
                        currentOutputTranscription.current = '';
                    }

                    const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData.data;
                    if (base64Audio && outputAudioContextRef.current) {
                        const outputCtx = outputAudioContextRef.current;
                        nextStartTime.current = Math.max(nextStartTime.current, outputCtx.currentTime);
                        
                        const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
                        
                        const sourceNode = outputCtx.createBufferSource();
                        sourceNode.buffer = audioBuffer;
                        sourceNode.connect(outputCtx.destination);
                        sourceNode.addEventListener('ended', () => {
                            sources.delete(sourceNode);
                        });

                        sourceNode.start(nextStartTime.current);
                        nextStartTime.current += audioBuffer.duration;
                        sources.add(sourceNode);
                    }

                    if (message.serverContent?.interrupted) {
                        sources.forEach(source => source.stop());
                        sources.clear();
                        nextStartTime.current = 0;
                    }
                },
                onerror: (e: ErrorEvent) => {
                    console.error('Session error:', e);
                    setError(`Session error: ${e.message || 'An unknown error occurred.'}`);
                    stopSession();
                },
                onclose: (e: CloseEvent) => {
                    console.log('Session closed.');
                    stopSession();
                },
            },
        });
        sessionPromiseRef.current = sessionPromise;

    } catch (e: any) {
        console.error('Failed to start session:', e);
        setError(`Failed to start session: ${e.message}`);
        setIsConnecting(false);
    }
  }, [stopSession, sources]);

  return { isConnecting, isSessionActive, chatHistory, error, startSession, stopSession };
};
