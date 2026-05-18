
import { useState, useCallback } from 'react';
import { GoogleGenAI } from '@google/genai';

const generateGraderSystemInstruction = (task: string, submission: string): string => `You are an expert English teacher providing feedback on a homework assignment.

The original assignment was:
---
${task}
---

The student's submission is:
---
${submission}
---

Your task is to:
1.  Provide clear, constructive feedback on the student's submission.
2.  Correct any grammatical errors, awkward phrasing, or vocabulary mistakes.
3.  Explain *why* the corrections are needed.
4.  Maintain an encouraging and supportive tone.
5.  Keep the feedback concise and easy to understand.
6.  You MUST use markdown for formatting (e.g., bold for emphasis, bullet points for lists).
7.  You MUST highlight key corrections or vocabulary suggestions by wrapping them in asterisks (*like this*).`;

export const useHomeworkGrader = () => {
  const [isGrading, setIsGrading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const gradeHomework = useCallback(async (task: string, submission: string) => {
    if (!process.env.API_KEY) {
        setError('API key is not configured.');
        return;
    }
    
    setIsGrading(true);
    setError(null);
    setFeedback(null);

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const systemInstruction = generateGraderSystemInstruction(task, submission);
        
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: 'Please provide feedback on my submission.',
            config: {
                systemInstruction: systemInstruction,
            },
        });
        
        setFeedback(response.text);

    } catch (e: any) {
        console.error('Failed to get feedback:', e);
        setError(`Failed to get feedback: ${e.message}`);
    } finally {
        setIsGrading(false);
    }
  }, []);

  return { isGrading, feedback, error, gradeHomework };
};
