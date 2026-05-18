
import { useState, useCallback } from 'react';
import { GoogleGenAI } from '@google/genai';
import { UserProfile } from '../types';

export const usePromptGenerator = () => {
    const [prompt, setPrompt] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const generatePrompt = useCallback(async (topic: string, profile: UserProfile) => {
        if (!process.env.API_KEY) return;
        setIsLoading(true);
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: `Generate a single, short, engaging conversation starter question or roleplay scenario for an English learner (Level: ${profile.level}) about the topic: "${topic}".
                The learner's objective is: "${profile.objectives}".
                Keep it concise (under 40 words).
                Do not include "Scenario:" or "Question:" prefixes, just the text.`,
            });
            setPrompt(response.text?.trim() || "Could not generate prompt.");
        } catch (error) {
            console.error("Failed to generate prompt", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    return { prompt, isLoading, generatePrompt };
};
