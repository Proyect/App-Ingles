
import React, { useState, useRef, useEffect } from 'react';
import { useGeminiLive } from './hooks/useGeminiLive';
import { useGeminiChat } from './hooks/useGeminiChat';
import { useHomeworkGrader } from './hooks/useHomeworkGrader';
import { usePromptGenerator } from './hooks/usePromptGenerator';
import { ChatMessage, ProgressData, SavedSession, UserProfile, EnglishLevel, Homework, SubscriptionStatus } from './types';
import { MicrophoneIcon, StopIcon, UserIcon, SparkleIcon, SendIcon, WritingIcon, ChevronRightIcon, HomeIcon, ProgressIcon, HomeworkIcon, ResumeIcon, CheckCircleIcon, EditIcon, LockIcon, StarIcon, RefreshIcon, LightBulbIcon } from './components/icons';

type AppState = 'profile_setup' | 'dashboard' | 'topic_selection' | 'in_session' | 'progress_view' | 'homework_view';
type ChatMode = 'speaking' | 'writing';

const TOPICS = [
    { name: "Daily Stand-up Meeting", description: "Practice giving updates and discussing blockers.", isPro: false },
    { name: "Technical Job Interview", description: "Answer common technical and behavioral questions.", isPro: false },
    { name: "Code Review Discussion", description: "Learn to give and receive constructive feedback on code.", isPro: true },
    { name: "Project Planning", description: "Discuss project requirements, timelines, and strategies.", isPro: true },
];

const initialProgress: ProgressData = {
    speakingSessions: 0,
    writingSessions: 0,
    practicedTopics: [],
    homework: [],
};

const PROFILE_KEY = 'ai-tutor-profile';
const PROGRESS_KEY = 'ai-tutor-progress';
const SESSION_KEY = 'ai-tutor-session';

const App: React.FC = () => {
    const [appState, setAppState] = useState<AppState>('profile_setup');
    const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
        const saved = localStorage.getItem(PROFILE_KEY);
        return saved ? JSON.parse(saved) : null;
    });
    const [isEditingProfile, setIsEditingProfile] = useState(false);
    const [chatMode, setChatMode] = useState<ChatMode | null>(null);
    const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
    const [initialHistory, setInitialHistory] = useState<ChatMessage[] | undefined>(undefined);
    const [activeHomework, setActiveHomework] = useState<Homework | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [progress, setProgress] = useState<ProgressData>(() => {
        const saved = localStorage.getItem(PROGRESS_KEY);
        return saved ? JSON.parse(saved) : initialProgress;
    });

    const [savedSession, setSavedSession] = useState<SavedSession | null>(() => {
         const saved = localStorage.getItem(SESSION_KEY);
         return saved ? JSON.parse(saved) : null;
    });
    
    useEffect(() => {
        // Determine initial state based on saved data
        if (userProfile) {
            setAppState('dashboard');
        } else {
            setAppState('profile_setup');
        }
    }, [userProfile]);

    useEffect(() => {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    }, [progress]);


    const handleProfileSave = (profile: UserProfile) => {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
        setUserProfile(profile);
        setIsEditingProfile(false);
        setAppState('dashboard');
    };

    const handleUpgradeToPro = () => {
        if (userProfile) {
            const updatedProfile: UserProfile = { ...userProfile, subscriptionStatus: 'pro' };
            handleProfileSave(updatedProfile);
            setToastMessage("Welcome to Pro!");
            setTimeout(() => setToastMessage(null), 3000);
        }
    };
    
    const handleStartSession = (topic: string, mode: ChatMode) => {
        setSelectedTopic(topic);
        setChatMode(mode);
        setInitialHistory(undefined);
        localStorage.removeItem(SESSION_KEY);
        setSavedSession(null);
        setAppState('in_session');
    };

    const handleResumeSession = (session: SavedSession) => {
        setSelectedTopic(session.topic);
        setChatMode(session.mode);
        // Do not overwrite current profile with session profile.
        // setUserProfile(session.profile); 
        setInitialHistory(session.history);
        localStorage.removeItem(SESSION_KEY);
        setSavedSession(null);
        setAppState('in_session');
    }
    
    const saveProgressAndEndSession = (history: ChatMessage[], mode: ChatMode, topic: string) => {
        setProgress(prev => {
            const newProgress: ProgressData = { ...prev };
            if (mode === 'speaking') newProgress.speakingSessions++;
            else newProgress.writingSessions++;
    
            if (!newProgress.practicedTopics.includes(topic)) {
                newProgress.practicedTopics.push(topic);
            }
    
            const lastModelMessage = [...history].reverse().find(m => m.sender === 'model' && m.isFinal);
    
            if (lastModelMessage && lastModelMessage.text.toLowerCase().includes('homework')) {
                 // Improved: Extract only the core homework task.
                const homeworkRegex = /homework:?\s*(.*)/i;
                const match = lastModelMessage.text.match(homeworkRegex);
                const task = match ? match[1].trim() : lastModelMessage.text;

                newProgress.homework.unshift({ 
                    id: `hw-${Date.now()}`,
                    topic, 
                    task: task,
                    status: 'pending'
                });
            }
    
            return newProgress;
        });
        
        handleNavigateHome();
    };

    const handleNavigateHome = () => {
        if(userProfile) {
            setAppState('dashboard');
        } else {
            setAppState('profile_setup');
        }
        setChatMode(null);
        setSelectedTopic(null);
        setInitialHistory(undefined);
        setActiveHomework(null);
        setIsEditingProfile(false);
    };

    const handleSaveSessionOnNav = (session: SavedSession) => {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        setSavedSession(session);
        setToastMessage('Session Saved');
        setTimeout(() => setToastMessage(null), 3000);
    }
    
    const handleStartHomework = (homework: Homework) => {
        setActiveHomework(homework);
        setAppState('homework_view');
    }

    const handleMarkHomeworkComplete = (homeworkId: string) => {
        setProgress(prev => ({
            ...prev,
            homework: prev.homework.map(hw => hw.id === homeworkId ? {...hw, status: 'completed'} : hw)
        }));
        setAppState('dashboard');
        setActiveHomework(null);
    };


    const renderContent = () => {
        if (appState === 'profile_setup' || (isEditingProfile && userProfile)) {
            return <ProfileSetupView 
                        onProfileSave={handleProfileSave} 
                        initialProfile={isEditingProfile ? userProfile : undefined}
                        onCancel={isEditingProfile ? () => setIsEditingProfile(false) : undefined}
                    />;
        }

        if (appState === 'dashboard' && userProfile) {
            return <DashboardView 
                        profile={userProfile} 
                        progress={progress} 
                        savedSession={savedSession}
                        onStartLesson={() => setAppState('topic_selection')}
                        onViewProgress={() => setAppState('progress_view')}
                        onResumeSession={handleResumeSession}
                        onStartHomework={handleStartHomework}
                        onEditProfile={() => setIsEditingProfile(true)}
                        onUpgrade={handleUpgradeToPro}
                    />;
        }
        
        if (appState === 'topic_selection' && userProfile) {
            return <TopicSelectionView onStartSession={handleStartSession} userSubscription={userProfile.subscriptionStatus} onUpgrade={handleUpgradeToPro} />;
        }

        if (appState === 'progress_view') {
            return <ProgressView progress={progress} />;
        }

        if (appState === 'homework_view' && activeHomework) {
            return <HomeworkView homework={activeHomework} onComplete={handleMarkHomeworkComplete} />;
        }

        if (appState === 'in_session' && selectedTopic && chatMode && userProfile) {
            if (chatMode === 'speaking') {
                return <SpeakingView topic={selectedTopic} profile={userProfile} initialHistory={initialHistory} onEndSession={(h) => saveProgressAndEndSession(h, 'speaking', selectedTopic)} onSaveAndNav={(h) => handleSaveSessionOnNav({topic: selectedTopic, mode: 'speaking', profile: userProfile, history: h})} />;
            }
            if (chatMode === 'writing') {
                return <WritingView topic={selectedTopic} profile={userProfile} initialHistory={initialHistory} onEndSession={(h) => saveProgressAndEndSession(h, 'writing', selectedTopic)} onSaveAndNav={(h) => handleSaveSessionOnNav({topic: selectedTopic, mode: 'writing', profile: userProfile, history: h})} />;
            }
        }
        
        // Fallback for invalid states or missing data
        return <ProfileSetupView onProfileSave={handleProfileSave} />;
    };

    return (
        <div className="flex flex-col h-screen bg-gray-900 text-white font-sans relative">
             <header className="flex items-center justify-between p-4 border-b border-gray-700 shadow-lg bg-gray-900/80 backdrop-blur-sm sticky top-0 z-10">
                <div className="w-1/4">
                    {appState !== 'profile_setup' && appState !== 'dashboard' && (
                        <button onClick={handleNavigateHome} className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-700 transition-colors" aria-label="Go to Dashboard">
                            <HomeIcon className="w-6 h-6" />
                            <span className="hidden sm:inline">Dashboard</span>
                        </button>
                    )}
                </div>
                <div className="w-1/2 text-center">
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-100 truncate">AI English Tutor</h1>
                    {selectedTopic && appState === 'in_session' && <p className="text-sm text-gray-400 mt-1">Topic: {selectedTopic}</p>}
                </div>
                <div className="w-1/4 flex justify-end">
                    {userProfile?.subscriptionStatus === 'pro' && (
                        <div className="flex items-center gap-1 text-yellow-400 bg-yellow-900/30 px-3 py-1 rounded-full border border-yellow-500/30">
                            <StarIcon className="w-4 h-4" />
                            <span className="text-xs font-bold uppercase tracking-wider">Pro</span>
                        </div>
                    )}
                </div>
            </header>
            {renderContent()}
            {toastMessage && (
                <div className="fixed bottom-6 right-6 bg-gray-800 border border-green-500 text-green-400 px-4 py-3 rounded-lg shadow-2xl flex items-center gap-3 z-50 animate-pulse">
                     <div className="bg-green-500/20 p-1 rounded-full">
                        <CheckCircleIcon className="w-5 h-5" />
                    </div>
                    <span className="font-medium text-white">{toastMessage}</span>
                </div>
            )}
        </div>
    );
};


const ProfileSetupView: React.FC<{
    onProfileSave: (profile: UserProfile) => void;
    initialProfile?: UserProfile;
    onCancel?: () => void;
}> = ({ onProfileSave, initialProfile, onCancel }) => {
    const [name, setName] = useState(initialProfile?.name || '');
    const [level, setLevel] = useState<EnglishLevel>(initialProfile?.level || 'Intermediate');
    const [objectives, setObjectives] = useState(initialProfile?.objectives || '');

    useEffect(() => {
        if (initialProfile) {
            setName(initialProfile.name);
            setLevel(initialProfile.level);
            setObjectives(initialProfile.objectives);
        }
    }, [initialProfile]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (objectives.trim() && name.trim()) {
            onProfileSave({ 
                name, 
                level, 
                objectives, 
                subscriptionStatus: initialProfile?.subscriptionStatus || 'free' 
            });
        }
    };

    return (
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
             <div className="w-full max-w-2xl">
                 <h2 className="text-3xl font-semibold mb-2 text-gray-200">{initialProfile ? 'Edit Your Profile' : 'Welcome to Your AI Tutor'}</h2>
                <p className="text-lg text-gray-400 mb-8">{initialProfile ? 'Update your information below.' : 'Let\'s personalize your learning experience.'}</p>
                <form onSubmit={handleSubmit} className="space-y-8 text-left">
                    <div>
                         <label htmlFor="name" className="block text-lg font-medium text-gray-300 mb-3">What's your name?</label>
                         <input
                            id="name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Alex"
                            className="w-full p-3 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-lg font-medium text-gray-300 mb-3">Your English Level</label>
                        <div className="flex justify-center gap-4">
                            {(['Beginner', 'Intermediate', 'Advanced'] as EnglishLevel[]).map(l => (
                                <button
                                    type="button"
                                    key={l}
                                    onClick={() => setLevel(l)}
                                    className={`px-6 py-3 rounded-lg font-semibold transition-colors w-full ${level === l ? 'bg-blue-600 text-white ring-2 ring-blue-400' : 'bg-gray-700 hover:bg-gray-600'}`}
                                >
                                    {l}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div>
                         <label htmlFor="objectives" className="block text-lg font-medium text-gray-300 mb-3">What are your learning objectives?</label>
                         <textarea
                            id="objectives"
                            value={objectives}
                            onChange={(e) => setObjectives(e.target.value)}
                            placeholder="e.g., 'To speak more confidently in interviews' or 'To write clearer technical documentation'."
                            rows={3}
                            className="w-full p-3 bg-gray-700 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4">
                         {onCancel && (
                            <button type="button" onClick={onCancel} className="w-full px-6 py-3 rounded-lg text-lg font-semibold bg-gray-600 hover:bg-gray-700 transition-colors">
                                Cancel
                            </button>
                        )}
                        <button type="submit" disabled={!objectives.trim() || !name.trim()} className="w-full flex items-center justify-center px-6 py-3 rounded-lg text-lg font-semibold bg-green-600 hover:bg-green-700 transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed">
                            {initialProfile ? 'Save Changes' : 'Save & Continue'}
                            <ChevronRightIcon className="w-6 h-6 ml-2"/>
                        </button>
                    </div>
                </form>
            </div>
        </main>
    );
}

const DashboardView: React.FC<{ profile: UserProfile, progress: ProgressData, savedSession: SavedSession | null, onStartLesson: () => void, onViewProgress: () => void, onResumeSession: (session: SavedSession) => void, onStartHomework: (homework: Homework) => void, onEditProfile: () => void, onUpgrade: () => void }> = ({ profile, progress, savedSession, onStartLesson, onViewProgress, onResumeSession, onStartHomework, onEditProfile, onUpgrade }) => {
    const pendingHomework = progress.homework.filter(hw => hw.status === 'pending');
    return (
        <main className="flex-1 p-6 overflow-y-auto">
            <div className="max-w-4xl mx-auto">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                     <div>
                        <h2 className="text-3xl font-semibold text-gray-200 flex items-center gap-3">
                            Welcome back, {profile.name}!
                            <button onClick={onEditProfile} className="text-gray-400 hover:text-white" aria-label="Edit Profile">
                                <EditIcon className="w-5 h-5" />
                            </button>
                        </h2>
                        <p className="text-lg text-gray-400 mt-1">Ready to continue your English learning journey?</p>
                     </div>
                     {profile.subscriptionStatus === 'free' && (
                        <button onClick={onUpgrade} className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-yellow-600 to-yellow-500 hover:from-yellow-500 hover:to-yellow-400 rounded-lg text-white font-bold shadow-lg transform hover:scale-105 transition-all">
                            <StarIcon className="w-5 h-5" />
                            Upgrade to Pro
                        </button>
                     )}
                </div>

                {savedSession && (
                    <div className="w-full mb-10 p-6 bg-gray-800/50 border border-blue-500/50 rounded-lg shadow-lg">
                        <h3 className="text-2xl font-bold text-white mb-2">Pick Up Where You Left Off</h3>
                        <p className="text-gray-300 mb-4">You have an unfinished <span className="font-semibold">{savedSession.mode}</span> session on the topic: <span className="font-semibold">"{savedSession.topic}"</span>.</p>
                        <button onClick={() => onResumeSession(savedSession)} className="flex items-center justify-center mx-auto px-6 py-3 rounded-lg font-semibold bg-blue-600 hover:bg-blue-700 transition-colors duration-200">
                            <ResumeIcon className="w-5 h-5 mr-2" />
                            Resume Session
                        </button>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 flex flex-col">
                        <h3 className="text-2xl font-semibold mb-4">New Lesson</h3>
                        <p className="text-gray-400 mb-6 flex-1">Choose a new topic and practice your speaking or writing skills. <br/> <span className="text-sm text-gray-500 italic">Advanced topics available for Pro users.</span></p>
                        <button onClick={onStartLesson} className="mt-auto w-full flex items-center justify-center px-6 py-3 rounded-lg text-lg font-semibold bg-green-600 hover:bg-green-700 transition-colors">
                            Start New Lesson
                            <ChevronRightIcon className="w-6 h-6 ml-2"/>
                        </button>
                    </div>
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                        <h3 className="text-2xl font-semibold mb-4 flex items-center gap-2"><HomeworkIcon className="w-6 h-6" /> Pending Homework</h3>
                        {pendingHomework.length > 0 ? (
                            <div className="space-y-3">
                                {pendingHomework.slice(0, 2).map(hw => (
                                    <div key={hw.id} className="p-3 bg-gray-700/50 rounded-lg">
                                        <p className="font-semibold text-gray-300 truncate">{hw.topic}</p>
                                        <button onClick={() => onStartHomework(hw)} className="text-blue-400 hover:text-blue-300 font-semibold mt-1 flex items-center gap-2">
                                            <EditIcon className="w-4 h-4" /> Complete Homework
                                        </button>
                                    </div>
                                ))}
                                {pendingHomework.length > 2 && <p className="text-gray-400 text-sm">...and {pendingHomework.length - 2} more.</p>}
                            </div>
                        ) : (
                            <p className="text-gray-500 text-center py-4">You're all caught up!</p>
                        )}
                        <button onClick={onViewProgress} className="mt-6 w-full flex items-center justify-center px-6 py-3 rounded-lg font-semibold bg-gray-700 hover:bg-gray-600 transition-colors">
                            <ProgressIcon className="w-6 h-6 mr-3" />
                            View All Progress
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
};


const TopicSelectionView: React.FC<{ onStartSession: (topic: string, mode: ChatMode) => void, userSubscription: SubscriptionStatus, onUpgrade: () => void }> = ({ onStartSession, userSubscription, onUpgrade }) => {
    return (
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <h2 className="text-3xl font-semibold mb-2 text-gray-200">Choose a Topic</h2>
            <p className="text-lg text-gray-400 mb-8">Select a scenario to begin a new lesson.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
                {TOPICS.map(topic => {
                    const isLocked = topic.isPro && userSubscription !== 'pro';
                    return (
                        <div key={topic.name} className={`relative bg-gray-800 rounded-lg p-6 shadow-lg border ${isLocked ? 'border-gray-700 opacity-75' : 'border-gray-600'} flex flex-col`}>
                            {topic.isPro && (
                                <div className="absolute top-3 right-3">
                                    {isLocked ? (
                                        <LockIcon className="w-6 h-6 text-gray-500" />
                                    ) : (
                                        <StarIcon className="w-6 h-6 text-yellow-500" />
                                    )}
                                </div>
                            )}
                            <h3 className="text-xl font-bold mb-2 text-white">{topic.name}</h3>
                            <p className="text-gray-400 mb-4 flex-1">{topic.description}</p>
                            
                            {isLocked ? (
                                <button onClick={onUpgrade} className="w-full flex items-center justify-center px-5 py-3 rounded-lg font-semibold bg-gray-700 hover:bg-gray-600 text-yellow-500 border border-yellow-500/30 transition-colors duration-200">
                                    <StarIcon className="w-4 h-4 mr-2" />
                                    Upgrade to Unlock
                                </button>
                            ) : (
                                <div className="flex flex-col sm:flex-row justify-center gap-4 mt-auto">
                                    <button 
                                        onClick={() => onStartSession(topic.name, 'speaking')}
                                        className="flex items-center justify-center px-5 py-2.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-700 transition-colors duration-200"
                                    >
                                        <MicrophoneIcon className="w-5 h-5 mr-2" />
                                        Practice Speaking
                                    </button>
                                    <button 
                                        onClick={() => onStartSession(topic.name, 'writing')}
                                        className="flex items-center justify-center px-5 py-2.5 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 transition-colors duration-200"
                                    >
                                        <WritingIcon className="w-5 h-5 mr-2" />
                                        Practice Writing
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </main>
    );
};


const ProgressView: React.FC<{ progress: ProgressData }> = ({ progress }) => {
    const pendingHomework = progress.homework.filter(hw => hw.status === 'pending');
    const completedHomework = progress.homework.filter(hw => hw.status === 'completed');

    return (
        <main className="flex-1 p-6 overflow-y-auto">
            <div className="max-w-4xl mx-auto">
                <h2 className="text-3xl font-semibold mb-8 text-center text-gray-200">Your Learning Progress</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10 text-center">
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                        <h3 className="text-lg font-semibold text-gray-400">Speaking Sessions</h3>
                        <p className="text-4xl font-bold text-blue-400 mt-2">{progress.speakingSessions}</p>
                    </div>
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                        <h3 className="text-lg font-semibold text-gray-400">Writing Sessions</h3>
                        <p className="text-4xl font-bold text-indigo-400 mt-2">{progress.writingSessions}</p>
                    </div>
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                        <h3 className="text-lg font-semibold text-gray-400">Topics Practiced</h3>
                        <p className="text-4xl font-bold text-green-400 mt-2">{[...new Set(progress.practicedTopics)].length}</p>
                    </div>
                </div>

                 <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                    <h3 className="text-2xl font-semibold mb-6 flex items-center gap-3"><HomeworkIcon className="w-7 h-7" /> Homework Log</h3>
                    {progress.homework.length > 0 ? (
                         <div className="space-y-6 max-h-96 overflow-y-auto pr-4">
                            {pendingHomework.length > 0 && <h4 className="text-xl font-semibold text-yellow-400 mb-4">Pending</h4>}
                            {pendingHomework.map((hw) => (
                                <div key={hw.id} className="p-4 bg-gray-700/50 rounded-lg border-l-4 border-yellow-400">
                                    <p className="font-semibold text-gray-400 mb-2">From topic: <span className="text-gray-200">{hw.topic}</span></p>
                                    <p className="whitespace-pre-wrap text-gray-300"><HighlightedText text={hw.task} /></p>
                                </div>
                            ))}
                             {completedHomework.length > 0 && <h4 className="text-xl font-semibold text-green-400 mt-8 mb-4">Completed</h4>}
                            {completedHomework.map((hw) => (
                                <div key={hw.id} className="p-4 bg-gray-700/50 rounded-lg border-l-4 border-green-400 opacity-70">
                                    <p className="font-semibold text-gray-400 mb-2">From topic: <span className="text-gray-200">{hw.topic}</span></p>
                                    <p className="whitespace-pre-wrap text-gray-300"><HighlightedText text={hw.task} /></p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-gray-500 text-center py-8">Complete a session to see your homework assignments here.</p>
                    )}
                </div>
            </div>
        </main>
    );
};

const HomeworkView: React.FC<{ homework: Homework; onComplete: (homeworkId: string) => void; }> = ({ homework, onComplete }) => {
    const { isGrading, feedback, error, gradeHomework } = useHomeworkGrader();
    const [submission, setSubmission] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (submission.trim() && !isGrading) {
            gradeHomework(homework.task, submission.trim());
        }
    };

    return (
        <main className="flex-1 p-6 overflow-y-auto">
            <div className="max-w-4xl mx-auto">
                <h2 className="text-3xl font-semibold mb-2 text-gray-200">Complete Your Homework</h2>
                <p className="text-lg text-gray-400 mb-6">Topic: <span className="font-semibold">{homework.topic}</span></p>
                
                <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 mb-8">
                    <h3 className="text-xl font-semibold text-gray-300 mb-2">Your Task:</h3>
                    <p className="whitespace-pre-wrap text-gray-400"><HighlightedText text={homework.task} /></p>
                </div>

                {!feedback && (
                    <form onSubmit={handleSubmit}>
                        <label htmlFor="submission" className="block text-xl font-semibold text-gray-300 mb-3">Your Submission:</label>
                        <textarea
                            id="submission"
                            value={submission}
                            onChange={(e) => setSubmission(e.target.value)}
                            placeholder="Write your homework response here..."
                            rows={8}
                            className="w-full p-3 bg-gray-700 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                            disabled={isGrading}
                        />
                         {error && <p className="text-red-400 mt-2">{error}</p>}
                        <button type="submit" disabled={isGrading || !submission.trim()} className="mt-4 w-full flex items-center justify-center px-6 py-3 rounded-lg text-lg font-semibold bg-blue-600 hover:bg-blue-700 transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed">
                            {isGrading ? 'Getting Feedback...' : 'Submit for Feedback'}
                        </button>
                    </form>
                )}
                
                {feedback && (
                    <div className="bg-gray-800 p-6 rounded-lg border border-gray-700">
                        <h3 className="text-xl font-semibold text-gray-300 mb-4">Tutor's Feedback:</h3>
                         <div className="p-4 bg-gray-700/50 rounded-lg whitespace-pre-wrap text-gray-300">
                            <HighlightedText text={feedback} />
                        </div>
                        <button onClick={() => onComplete(homework.id)} className="mt-6 w-full flex items-center justify-center px-6 py-3 rounded-lg text-lg font-semibold bg-green-600 hover:bg-green-700 transition-colors">
                            <CheckCircleIcon className="w-6 h-6 mr-2" />
                            Mark as Complete
                        </button>
                    </div>
                )}
            </div>
        </main>
    );
};


interface SessionViewProps {
    topic: string;
    profile: UserProfile;
    initialHistory?: ChatMessage[];
    onEndSession: (history: ChatMessage[]) => void;
    onSaveAndNav: (history: ChatMessage[]) => void;
}

const SpeakingView: React.FC<SessionViewProps> = ({ topic, profile, initialHistory, onEndSession, onSaveAndNav }) => {
    const { isConnecting, isSessionActive, chatHistory, error, startSession, stopSession } = useGeminiLive();
    const { prompt, isLoading: isPromptLoading, generatePrompt } = usePromptGenerator();
    const sessionEndedRef = useRef(false);
    const chatHistoryRef = useRef(chatHistory);

    // Keep ref in sync with latest history for cleanup
    useEffect(() => {
        chatHistoryRef.current = chatHistory;
    }, [chatHistory]);
    
    // NEW: Handle browser close/refresh
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
             if (!sessionEndedRef.current && chatHistoryRef.current.length > 0) {
                // Invoke save callback. State updates in onSaveAndNav might be ignored during unload, but localStorage writes will work.
                onSaveAndNav(chatHistoryRef.current);
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [onSaveAndNav]);

    useEffect(() => {
        startSession(topic, profile, initialHistory);
        // Only generate prompt if starting a fresh session
        if (!initialHistory || initialHistory.length === 0) {
            generatePrompt(topic, profile);
        }

        return () => {
            if (!sessionEndedRef.current) {
                onSaveAndNav(chatHistoryRef.current);
            }
            stopSession();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [topic, profile, initialHistory]);

    const handleStop = () => {
        sessionEndedRef.current = true;
        onEndSession(chatHistory);
        // stopSession is called in the cleanup of useEffect
    };

    const buttonState = (() => {
        if (isConnecting) return { text: 'Connecting...', disabled: true, icon: <MicrophoneIcon className="w-6 h-6 animate-pulse" />, action: () => {}, color: 'bg-yellow-500' };
        if (isSessionActive) return { text: 'End Session', disabled: false, icon: <StopIcon className="w-6 h-6" />, action: handleStop, color: 'bg-red-500 hover:bg-red-600' };
        return { text: 'Session Over', disabled: true, icon: <StopIcon className="w-6 h-6" />, action: () => {}, color: 'bg-gray-500' };
    })();

    return (
        <>
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Prompt Card */}
                {prompt && (
                    <div className="bg-gray-800 p-4 border-b border-gray-700 flex justify-between items-start gap-4 animate-in slide-in-from-top duration-500">
                        <div className="flex gap-3">
                             <div className="p-2 bg-blue-500/20 rounded-full h-fit">
                                <LightBulbIcon className="w-5 h-5 text-blue-400" />
                            </div>
                            <div>
                                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Topic Prompt</h3>
                                <p className="text-base text-gray-100 italic">"{prompt}"</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => generatePrompt(topic, profile)} 
                            disabled={isPromptLoading} 
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-full transition-colors"
                            title="Get new prompt"
                        >
                            <RefreshIcon className={`w-5 h-5 ${isPromptLoading ? 'animate-spin' : ''}`} />
                        </button>
                    </div>
                )}
                <ChatWindow chatHistory={chatHistory} />
            </div>
            <footer className="p-4 border-t border-gray-700 bg-gray-900">
                {error && <div className="text-red-400 text-center mb-2 p-2 bg-red-900/50 rounded-md">{error}</div>}
                <div className="flex justify-center items-center">
                    <div className="relative">
                         {isSessionActive && (
                            <span className="absolute -left-1 -top-1 -right-1 -bottom-1 h-full w-full rounded-full bg-red-500 opacity-75 animate-ping"></span>
                        )}
                        <button
                            onClick={buttonState.action}
                            disabled={buttonState.disabled}
                            className={`relative flex items-center justify-center px-6 py-3 rounded-full text-lg font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-white disabled:opacity-50 disabled:cursor-not-allowed ${buttonState.color}`}
                            aria-label={buttonState.text}
                        >
                            {buttonState.icon}
                            <span className="ml-2">{buttonState.text}</span>
                        </button>
                    </div>
                </div>
            </footer>
        </>
    );
};

const WritingView: React.FC<SessionViewProps> = ({ topic, profile, initialHistory, onEndSession, onSaveAndNav }) => {
    const { isSending, chatHistory, error, startChatSession, sendMessage, endChatSession } = useGeminiChat();
    const [input, setInput] = useState('');
    const [isListening, setIsListening] = useState(false);
    const sessionEndedRef = useRef(false);
    const chatHistoryRef = useRef(chatHistory);
    const recognitionRef = useRef<any>(null);

    // Keep ref in sync with latest history for cleanup
    useEffect(() => {
        chatHistoryRef.current = chatHistory;
    }, [chatHistory]);

    // NEW: Handle browser close/refresh
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
             if (!sessionEndedRef.current && chatHistoryRef.current.length > 0) {
                // Invoke save callback. State updates in onSaveAndNav might be ignored during unload, but localStorage writes will work.
                onSaveAndNav(chatHistoryRef.current);
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [onSaveAndNav]);

    useEffect(() => {
        startChatSession(topic, profile, initialHistory);

        // Initialize Speech Recognition if available
        if (typeof window !== 'undefined') {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            if (SpeechRecognition) {
                const recognition = new SpeechRecognition();
                recognition.continuous = false;
                recognition.interimResults = false;
                recognition.lang = 'en-US';

                recognition.onstart = () => setIsListening(true);
                
                recognition.onresult = (event: any) => {
                    const transcript = event.results[0][0].transcript;
                    setInput(prev => {
                         const trimmed = prev.trim();
                         return trimmed ? `${trimmed} ${transcript}` : transcript;
                    });
                };

                recognition.onerror = (event: any) => {
                    console.error('Voice input error:', event.error);
                    setIsListening(false);
                };

                recognition.onend = () => {
                    setIsListening(false);
                };

                recognitionRef.current = recognition;
            }
        }

        return () => {
             if (!sessionEndedRef.current) {
                onSaveAndNav(chatHistoryRef.current);
            }
            if (recognitionRef.current) {
                recognitionRef.current.abort();
            }
            endChatSession();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [topic, profile, initialHistory]);
    
    const handleSend = (e: React.FormEvent) => {
        e.preventDefault();
        if (input.trim() && !isSending) {
            sendMessage(input.trim());
            setInput('');
        }
    };
    
    const handleEnd = () => {
        sessionEndedRef.current = true;
        onEndSession(chatHistory);
    }

    const toggleListening = () => {
        if (!recognitionRef.current) {
            alert("Voice input is not supported in this browser. Please use Chrome, Edge, or Safari.");
            return;
        }
        if (isListening) {
            recognitionRef.current.stop();
        } else {
            recognitionRef.current.start();
        }
    };

    return (
        <>
            <ChatWindow chatHistory={chatHistory} isTyping={isSending} />
             <footer className="p-4 border-t border-gray-700 bg-gray-900">
                {error && <div className="text-red-400 text-center mb-2 p-2 bg-red-900/50 rounded-md">{error}</div>}
                <form onSubmit={handleSend} className="flex items-end gap-2 max-w-4xl mx-auto">
                    <button
                        type="button"
                        onClick={toggleListening}
                        className={`p-3 rounded-full transition-all flex-shrink-0 ${isListening ? 'bg-red-600 animate-pulse text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        title="Toggle Voice Input"
                        disabled={isSending}
                    >
                        <MicrophoneIcon className="w-6 h-6" />
                    </button>
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend(e);
                            }
                        }}
                        placeholder="Type or speak your message..."
                        rows={1}
                        className="flex-1 p-3 bg-gray-700 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[48px] max-h-[120px]"
                        disabled={isSending}
                    />
                    <button type="submit" disabled={isSending || !input.trim()} className="p-3 bg-blue-600 rounded-full hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors flex-shrink-0">
                        <SendIcon className="w-6 h-6"/>
                    </button>
                    <button type="button" onClick={handleEnd} className="px-4 py-3 bg-gray-600 rounded-lg hover:bg-gray-700 transition-colors flex-shrink-0">
                        End
                    </button>
                </form>
            </footer>
        </>
    );
};


const ChatWindow: React.FC<{ chatHistory: ChatMessage[], isTyping?: boolean }> = ({ chatHistory, isTyping = false }) => {
    const chatContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [chatHistory, isTyping]);

    return (
        <main ref={chatContainerRef} className="flex-1 p-6 overflow-y-auto space-y-6">
            {chatHistory.map((msg, index) => (
                <ChatMessageItem key={index} message={msg} />
            ))}
            {isTyping && <TypingIndicator />}
             {chatHistory.length === 0 && (
                 <div className="flex flex-col items-center justify-center h-full text-gray-500">
                    <p className="text-lg">Starting session...</p>
                </div>
            )}
        </main>
    );
};

const HighlightedText: React.FC<{ text: string }> = ({ text }) => {
    const parts = text.split(/(\*.*?\*)/g);
    return (
        <>
            {parts.map((part, i) =>
                part.startsWith('*') && part.endsWith('*') ? (
                    <strong key={i} className="font-bold text-blue-300">
                        {part.slice(1, -1)}
                    </strong>
                ) : (
                    part
                )
            )}
        </>
    );
};

const ChatMessageItem: React.FC<{ message: ChatMessage }> = ({ message }) => {
    const isUser = message.sender === 'user';
    
    return (
        <div className={`flex items-start gap-4 ${isUser ? 'justify-end' : ''}`}>
             {!isUser && (
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center">
                    <SparkleIcon className="w-6 h-6 text-white" />
                </div>
            )}
            <div className={`max-w-2xl p-4 rounded-xl shadow-md ${isUser ? 'bg-gray-700' : 'bg-gray-800'}`}>
                <p className={`text-base whitespace-pre-wrap ${!message.isFinal ? 'opacity-70' : ''}`}>
                    <HighlightedText text={message.text} />
                </p>
            </div>
             {isUser && (
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center">
                    <UserIcon className="w-6 h-6 text-white" />
                </div>
            )}
        </div>
    )
};

const TypingIndicator = () => (
    <div className="flex items-start gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center">
            <SparkleIcon className="w-6 h-6 text-white" />
        </div>
        <div className="max-w-2xl p-4 rounded-xl shadow-md bg-gray-800 flex items-center space-x-1">
            <div className="w-2.5 h-2.5 bg-gray-400 rounded-full animate-pulse [animation-delay:-0.3s]"></div>
            <div className="w-2.5 h-2.5 bg-gray-400 rounded-full animate-pulse [animation-delay:-0.15s]"></div>
            <div className="w-2.5 h-2.5 bg-gray-400 rounded-full animate-pulse"></div>
        </div>
    </div>
);


export default App;
