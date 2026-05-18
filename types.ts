
export interface ChatMessage {
  sender: 'user' | 'model';
  text: string;
  isFinal: boolean;
}

export interface Homework {
  id: string;
  topic: string;
  task: string;
  status: 'pending' | 'completed';
}

export interface ProgressData {
  speakingSessions: number;
  writingSessions: number;
  practicedTopics: string[];
  homework: Homework[];
}

export type EnglishLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type SubscriptionStatus = 'free' | 'pro';

export interface UserProfile {
    name: string;
    level: EnglishLevel;
    objectives: string;
    subscriptionStatus: SubscriptionStatus;
}

export interface SavedSession {
    topic: string;
    mode: 'speaking' | 'writing';
    profile: UserProfile;
    history: ChatMessage[];
}
