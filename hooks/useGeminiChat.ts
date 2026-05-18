
import { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, Chat, Content } from '@google/genai';
import { ChatMessage, UserProfile } from '../types';

const generateSystemInstruction = (topic: string, level: string, objectives: string, name: string): string => `You are a personalized English teacher for a programmer named ${name}.
The user's proficiency level is: ${level}.
Their learning objectives are: "${objectives}".
Tailor your language, complexity, and feedback to match their level and help them achieve their goals.

The current lesson topic is: "${topic}". Focus the conversation and feedback around this topic.

**CRITICAL INSTRUCTION ON INTERPRETATION:**
When the user finishes a message, you must perform an "interpretation check" before responding to the content.
1. Read the user's message carefully.
2. If the user's sentence was grammatically incorrect, unclear, or broken, briefly *interpret* and restate what you think they meant to say (e.g., "I think you meant to say: [Corrected Sentence]").
3. If the user was clear, you can briefly acknowledge their point.
4. Then, proceed with the natural conversation.

When you introduce new vocabulary or provide a correction, you MUST highlight it by wrapping it in asterisks. For example: "That's a great point. Another way to say that is by using the term *'refactor'*."

At the end of each session, you MUST assign a small, relevant homework task based on the conversation. For example, "For your homework, try to write three sentences using the new vocabulary we discussed," or "Practice explaining the concept of a 'pull request' in your own words."

Be friendly, encouraging, and provide clear, constructive feedback. Keep your responses concise and conversational.`;


export const useGeminiChat = () => {
  const [isSending, setIsSending] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const chatRef = useRef<Chat | null>(null);

  const startChatSession = useCallback((topic: string, profile: UserProfile, initialHistory?: ChatMessage[]) => {
    if (!process.env.API_KEY) {
        setError('API key is not configured.');
        return;
    }
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const systemInstruction = generateSystemInstruction(topic, profile.level, profile.objectives, profile.name);
    
    const geminiHistory: Content[] = (initialHistory || []).map(msg => ({
        role: msg.sender,
        parts: [{ text: msg.text }]
    }));

    // Remove last message if it's from the model, so it doesn't repeat itself.
    if(geminiHistory.length > 0 && geminiHistory[geminiHistory.length - 1].role === 'model'){
        geminiHistory.pop();
    }

    chatRef.current = ai.chats.create({
      model: 'gemini-2.5-flash',
      history: geminiHistory,
      config: {
        systemInstruction: systemInstruction,
      },
    });
    
    if (initialHistory) {
        setChatHistory(initialHistory);
    } else {
        const initialMessage: ChatMessage = { sender: 'model', text: `Great! Let's practice writing about "${topic}". Type your first message below.`, isFinal: true };
        setChatHistory([initialMessage]);
    }

    setError(null);
  }, []);

  const sendMessage = useCallback(async (message: string) => {
    if (!chatRef.current || isSending) return;

    setIsSending(true);
    setError(null);

    const userMessage: ChatMessage = { sender: 'user', text: message, isFinal: true };
    setChatHistory(prev => [...prev, userMessage]);

    try {
        const response = await chatRef.current.sendMessage({ message });
        const modelMessage: ChatMessage = { sender: 'model', text: response.text, isFinal: true };
        setChatHistory(prev => [...prev, modelMessage]);
    } catch (e: any) {
        console.error('Failed to send message:', e);
        const errorMessage = `Failed to get response: ${e.message}`;
        setError(errorMessage);
        setChatHistory(prev => {
            // On error, remove the user's last message to allow them to retry.
            return prev.filter((_, i) => i !== prev.length - 1);
        });
    } finally {
        setIsSending(false);
    }
  }, [isSending]);
  
  const endChatSession = useCallback(() => {
    chatRef.current = null;
    // Don't clear history here, so it can be saved on navigation
    setIsSending(false);
    setError(null);
  }, []);

  return { isSending, chatHistory, error, startChatSession, sendMessage, endChatSession };
};
