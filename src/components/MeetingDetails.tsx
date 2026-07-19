import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, Pause, Volume2, VolumeX, Search, Copy, Download, 
  FileText, Sparkles, MessageSquare, ChevronDown, Check, Eye,
  GraduationCap, BookOpen, Layers, HelpCircle, Award, Link2, 
  Book, AlertCircle, ChevronRight, RefreshCw, Star, Heart, 
  Compass, Brain, Lightbulb, Users, CheckSquare, ListPlus, Flame, BookMarked,
  Globe, Key
} from 'lucide-react';
import { Meeting, TranscriptSegment, WebinarChapter, QuizQuestion, Flashcard, KeyConcept, TechnicalTerm, ResourceMentioned, WebinarFAQ, LearningHighlight } from '../types';
import ChatAssistant from './ChatAssistant';

interface MeetingDetailsProps {
  meeting: Meeting;
  segments: TranscriptSegment[];
}

export default function MeetingDetails({ meeting, segments }: MeetingDetailsProps) {
  // Tabs: overview, chapters, concepts, quiz, flashcards, transcript, notes, chat
  const [activeTab, setActiveTab] = useState<'overview' | 'chapters' | 'concepts' | 'quiz' | 'flashcards' | 'transcript' | 'notes' | 'chat'>('overview');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(meeting.duration || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [activeSegmentId, setActiveSegmentId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  
  // Interactive Mind Map state
  const [selectedMindMapNode, setSelectedMindMapNode] = useState<string | null>(null);

  // Quiz States
  const [selectedQuizAnswers, setSelectedQuizAnswers] = useState<Record<number, string>>({});
  const [isQuizSubmitted, setIsQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  // Flashcards States
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [masteredFlashcards, setMasteredFlashcards] = useState<Record<number, boolean>>({});

  const audioRef = useRef<HTMLAudioElement>(null);
  const progressRef = useRef<HTMLInputElement>(null);

  // Synchronize audio element when webinar changes
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setPlaybackRate(1);
    setSelectedQuizAnswers({});
    setIsQuizSubmitted(false);
    setQuizScore(0);
    setCurrentFlashcardIndex(0);
    setIsCardFlipped(false);
    setMasteredFlashcards({});
    setSelectedMindMapNode(null);
    if (audioRef.current) {
      audioRef.current.load();
    }
  }, [meeting.id]);

  // Track active segment highlighting
  useEffect(() => {
    const active = segments.find(
      s => currentTime >= s.timestamp_start && currentTime <= s.timestamp_end
    );
    setActiveSegmentId(active ? active.id : null);
  }, [currentTime, segments]);

  const handlePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || meeting.duration);
    }
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setIsMuted(val === 0);
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = val === 0;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    audioRef.current.muted = nextMute;
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const handleSegmentClick = (start: number) => {
    setCurrentTime(start);
    if (audioRef.current) {
      audioRef.current.currentTime = start;
      if (!isPlaying) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  };

  // Convert "MM:SS" or "HH:MM:SS" back to seconds for audio seeking
  const handleSeekToTimestamp = (timeStr: string) => {
    if (!timeStr) return;
    const parts = timeStr.split(':').map(Number);
    let seconds = 0;
    if (parts.length === 2) {
      seconds = parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    handleSegmentClick(seconds);
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Filter segments
  const filteredSegments = segments.filter(s =>
    s.text.toLowerCase().includes(transcriptSearch.toLowerCase()) ||
    (s.speaker && s.speaker.toLowerCase().includes(transcriptSearch.toLowerCase()))
  );

  // Copy plain text transcript
  const copyToClipboard = () => {
    const plainText = segments.map(s => `[${s.speaker || 'Speaker'} - ${formatTime(s.timestamp_start)}]: ${s.text}`).join('\n');
    navigator.clipboard.writeText(plainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Download Transcript or Learning Materials as file
  const downloadTranscript = (format: 'txt' | 'md' | 'json') => {
    let dataStr = '';
    let mimeType = '';
    let ext = '';

    if (format === 'txt') {
      dataStr = segments.map(s => `[${s.speaker || 'Speaker'} - ${formatTime(s.timestamp_start)}]: ${s.text}`).join('\n\n');
      mimeType = 'text/plain';
      ext = 'txt';
    } else if (format === 'md') {
      // Build comprehensive markdown
      dataStr = `# ${meeting.title}\n\n`;
      dataStr += `## Overview\n- **Main Topic**: ${meeting.overview?.main_topic || meeting.title}\n`;
      dataStr += `- **Objective**: ${meeting.overview?.learning_objective || ''}\n`;
      dataStr += `- **Takeaway**: ${meeting.overview?.overall_takeaway || ''}\n\n`;
      
      dataStr += `## Study Chapters\n`;
      meeting.chapters?.forEach(ch => {
        dataStr += `### ${ch.heading} (${ch.timestamp})\n${ch.explanation}\n`;
        ch.key_insights.forEach(ins => dataStr += `- ${ins}\n`);
        dataStr += `\n`;
      });

      dataStr += `## Key Concepts\n`;
      meeting.key_concepts?.forEach(c => {
        dataStr += `### ${c.concept}\n- **Definition**: ${c.definition}\n- **Application**: ${c.real_world_application}\n\n`;
      });

      dataStr += `## Dialogue Highlights\n`;
      segments.forEach(s => {
        dataStr += `**${s.speaker || 'Speaker'}** [${formatTime(s.timestamp_start)}]: ${s.text}\n\n`;
      });

      mimeType = 'text/markdown';
      ext = 'md';
    } else {
      dataStr = JSON.stringify({ meeting, segments }, null, 2);
      mimeType = 'application/json';
      ext = 'json';
    }

    const blob = new Blob([dataStr], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${meeting.title.replace(/\s+/g, '_')}_StudyGuide.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Quiz helper functions
  const handleQuizAnswerSelect = (qIdx: number, value: string) => {
    if (isQuizSubmitted) return;
    setSelectedQuizAnswers(prev => ({ ...prev, [qIdx]: value }));
  };

  const handleSubmitQuiz = () => {
    if (!meeting.quiz) return;
    let score = 0;
    meeting.quiz.forEach((q, idx) => {
      const isCorrect = (selectedQuizAnswers[idx] || '').trim().toLowerCase() === q.answer.trim().toLowerCase();
      if (isCorrect) score++;
    });
    setQuizScore(score);
    setIsQuizSubmitted(true);
  };

  const handleRetakeQuiz = () => {
    setSelectedQuizAnswers({});
    setIsQuizSubmitted(false);
    setQuizScore(0);
  };

  // Flashcards helpers
  const toggleFlashcardMastery = (idx: number) => {
    setMasteredFlashcards(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  // Derive robust defaults if some properties are missing
  const activeOverview = meeting.overview || {
    main_topic: meeting.title,
    learning_objective: "Synthesize webinar topics and extract key scientific, technological, or industry findings.",
    target_audience: "Students, professionals, and researchers seeking structured learning guidelines.",
    overall_takeaway: meeting.summary || "A comprehensive learning breakdown of the speaker recordings."
  };

  const activeChapters = meeting.chapters && meeting.chapters.length > 0 ? meeting.chapters : [
    {
      heading: "Webinar Overview & Context",
      timestamp: "0:00",
      explanation: "Initial introductions, speaker backgrounds, and the overarching agenda of the session.",
      key_insights: ["Introduction of core issues", "Setting up of technical challenges"]
    },
    {
      heading: "Core Concepts Demonstration",
      timestamp: formatTime(Math.min(meeting.duration * 0.25, 200)),
      explanation: "A deep dive demonstration of the primary techniques, theories, or practices discussed.",
      key_insights: ["Practical steps demonstrated", "Key framework parameters identified"]
    },
    {
      heading: "Interactive Discussion & Summary",
      timestamp: formatTime(Math.min(meeting.duration * 0.75, 600)),
      explanation: "Concluding analysis, audience responses, and future-looking steps mentioned by speakers.",
      key_insights: ["Actionable synthesis", "Expected developmental trends outlined"]
    }
  ];

  const activeConcepts = meeting.key_concepts && meeting.key_concepts.length > 0 ? meeting.key_concepts : [
    {
      concept: "Core Methodology",
      definition: "The fundamental frameworks or paradigms discussed by the lead speakers during the recording.",
      real_world_application: "Applying structured analysis models to improve domain specific tasks.",
      why_it_matters: "Enables consistent outcomes and aligns research paths."
    },
    {
      concept: "Synthesized Action Strategy",
      definition: "Practical execution methods mentioned for students, researchers, or technical practitioners.",
      real_world_application: "Structuring subsequent study patterns and learning agendas around these notes.",
      why_it_matters: "Speeds up domain mastery by avoiding unfocused learning pipelines."
    }
  ];

  const activeTerms = meeting.technical_terms && meeting.technical_terms.length > 0 ? meeting.technical_terms : [
    {
      term: "Synthesized Framework",
      definition: "A combined educational workflow designed by AI translation.",
      context: "Glossary overview",
      example_usage: "Used to index high-level audio streams into readable cards."
    }
  ];

  const activeQuiz = meeting.quiz && meeting.quiz.length > 0 ? meeting.quiz : [
    {
      question: "What is the primary topic discussed in this webinar recording?",
      type: "mcq" as const,
      options: [meeting.title, "Unrelated material", "A theoretical introduction", "General guidelines"],
      answer: meeting.title,
      explanation: "The entire lecture centers around the theme and goals of the webinar."
    },
    {
      question: "Is this webinar session fully documented with timestamped chapters and revision flashcards?",
      type: "true_false" as const,
      options: ["True", "False"],
      answer: "True",
      explanation: "Yes, FocusFlow transforms raw audio streams into chapters, key concepts, quizzes, and flippable flashcards."
    }
  ];

  const activeFlashcards = meeting.flashcards && meeting.flashcards.length > 0 ? meeting.flashcards : [
    {
      front: "What is the overall takeaway of this recording?",
      back: activeOverview.overall_takeaway
    },
    {
      front: "What are the core topic tags associated with this session?",
      back: (meeting.keywords || []).join(', ') || "Webinar study guidelines"
    }
  ];

  const activeFAQs = meeting.faqs && meeting.faqs.length > 0 ? meeting.faqs : [
    {
      question: "How can I study effectively using this platform?",
      answer: "Go through the Overview tab to understand the objectives, click timestamps in the Chapters tab to listen to complex parts, test yourself on the Quiz tab, and practice active recall using the Flashcards!"
    },
    {
      question: "Are the resources listed mentioned in the audio?",
      answer: "Yes, the AI detects domain names, GitHub repositories, and recommended books from the speaker dialogue automatically."
    }
  ];

  const activeResources = meeting.resources_mentioned && meeting.resources_mentioned.length > 0 ? meeting.resources_mentioned : [
    {
      name: "Google AI Studio",
      category: "website" as const,
      url: "https://ai.studio",
      description: "Platform for hosting advanced LLM development models."
    }
  ];

  const activeHighlights = meeting.learning_highlights && meeting.learning_highlights.length > 0 ? meeting.learning_highlights : [
    {
      title: "Active Study Practice",
      content: "Ensure you use the AI chat assistant to drill deeper into complex technical segments.",
      type: "best_practice" as const
    }
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-y-auto p-4 md:p-6 space-y-6 scrollbar-hide">
      {meeting.is_simulated && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-2xl p-4 flex items-start gap-3.5 shadow-sm">
          <div className="bg-amber-500/20 p-2 rounded-xl text-amber-400 shrink-0">
            <Flame className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-amber-300">Running in Local Simulation Mode</h4>
            <p className="text-xs text-amber-300/80 mt-1 leading-relaxed">
              To transcribe your own unique audio/video media using advanced speech AI, configure your <strong className="text-zinc-100">GEMINI_API_KEY</strong> in the <strong className="text-zinc-100">Settings &gt; Secrets</strong> panel.
            </p>
          </div>
        </div>
      )}

      {/* Audio Player and Webinar Title Header */}
      <div className="glass border border-white/5 bg-zinc-950/40 rounded-2xl p-5 shadow-sm space-y-4">
        {/* Title Block */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="bg-violet-950/40 text-violet-400 border border-violet-900/40 font-bold px-2 py-0.5 rounded-md text-[9px] uppercase tracking-wider flex items-center gap-1">
                <Globe className="w-2.5 h-2.5" />
                {meeting.language || 'en'}
              </span>
              <span className="text-xs text-zinc-500 font-medium">Processed Webinar Study Guide</span>
            </div>
            <h1 className="text-lg font-extrabold text-zinc-100 tracking-tight flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-violet-400" />
              {meeting.title}
            </h1>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-white/5 hover:border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-semibold transition-all shadow-sm cursor-pointer"
              title="Copy text summary to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Summaries'}
            </button>
            
            <div className="relative group">
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 border border-white/5 hover:border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-semibold transition-all shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-violet-400" />
                Export Notes
              </button>
              <div className="absolute right-0 mt-1.5 w-36 bg-zinc-900 border border-white/5 rounded-xl shadow-lg py-1.5 hidden group-hover:block z-20">
                <button
                  onClick={() => downloadTranscript('md')}
                  className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  Markdown (.md)
                </button>
                <button
                  onClick={() => downloadTranscript('txt')}
                  className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                  Plain Text (.txt)
                </button>
                <button
                  onClick={() => downloadTranscript('json')}
                  className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-purple-400" />
                  Raw Data (.json)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Custom Audio Player Controls */}
        <div className="bg-zinc-900/40 rounded-xl p-4 border border-white/5 flex flex-col md:flex-row items-center gap-4">
          <audio
            ref={audioRef}
            src={`/api/audio/${meeting.filename}`}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onPause={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            className="hidden"
          />

          {/* Playback Trigger */}
          <button
            onClick={handlePlayPause}
            className="flex items-center justify-center w-11 h-11 rounded-full bg-violet-600 hover:bg-violet-700 text-white shadow-md shadow-violet-950/20 transition-transform active:scale-95 shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white ml-0.5" />}
          </button>

          {/* Timeline slider */}
          <div className="flex-1 w-full flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-zinc-500 shrink-0">{formatTime(currentTime)}</span>
            <input
              ref={progressRef}
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeekChange}
              className="flex-1 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-violet-500"
            />
            <span className="text-xs font-mono font-bold text-zinc-500 shrink-0">{formatTime(duration)}</span>
          </div>

          {/* Volume control */}
          <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto justify-between md:justify-start pt-2 md:pt-0 border-t md:border-0 border-white/5">
            <div className="flex items-center gap-2">
              <button
                onClick={toggleMute}
                className="text-zinc-400 hover:text-zinc-200 p-1.5 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-violet-500"
              />
            </div>

            {/* Playback speed trigger */}
            <div className="flex items-center gap-1 border border-white/5 bg-zinc-950 rounded-lg p-0.5 shadow-sm">
              {[0.5, 1, 1.5, 2].map(speed => (
                <button
                  key={speed}
                  onClick={() => handleSpeedChange(speed)}
                  className={`px-2 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                    playbackRate === speed
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs Row */}
      <div className="border-b border-white/5 flex flex-wrap gap-1">
        {[
          { id: 'overview', label: 'Webinar Overview', icon: Compass },
          { id: 'chapters', label: 'Chapter Notes', icon: Layers },
          { id: 'concepts', label: 'Concepts Glossary', icon: Brain },
          { id: 'quiz', label: 'Interactive Quiz', icon: Award },
          { id: 'flashcards', label: 'Revision Flashcards', icon: BookOpen },
          { id: 'transcript', label: 'Dialogue Transcript', icon: FileText },
          { id: 'notes', label: 'Reference Materials', icon: Book },
          { id: 'chat', label: 'AI Study Assistant', icon: MessageSquare }
        ].map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-t border-x -mb-[1px] transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#09090b] border-white/5 text-violet-400 font-extrabold shadow-sm'
                  : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-white/5'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-violet-400' : 'text-zinc-500'}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      <div className="flex-1 glass border border-white/5 bg-zinc-950/40 rounded-2xl p-5 shadow-sm min-h-[400px]">
        <AnimatePresence mode="wait">
          
          {/* OVERVIEW PANEL */}
          {activeTab === 'overview' && (
            <motion.div
              key="overview-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Objective Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-zinc-900/60 border border-white/5 rounded-2xl p-4">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-violet-400 flex items-center gap-1 mb-2">
                    <Compass className="w-3.5 h-3.5" />
                    Webinar Topic Focus
                  </span>
                  <h3 className="text-sm font-bold text-zinc-100">{activeOverview.main_topic}</h3>
                </div>
                <div className="bg-zinc-900/60 border border-white/5 rounded-2xl p-4">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-400 flex items-center gap-1 mb-2">
                    <GraduationCap className="w-3.5 h-3.5" />
                    Learning Objective
                  </span>
                  <p className="text-xs text-zinc-300 leading-relaxed">{activeOverview.learning_objective}</p>
                </div>
                <div className="bg-zinc-900/60 border border-white/5 rounded-2xl p-4">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-pink-400 flex items-center gap-1 mb-2">
                    <Users className="w-3.5 h-3.5" />
                    Target Audience
                  </span>
                  <p className="text-xs text-zinc-300 leading-relaxed">{activeOverview.target_audience}</p>
                </div>
              </div>

              {/* Overall Takeaway */}
              <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-5 space-y-2">
                <span className="text-[10px] font-bold text-violet-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4" />
                  Key Takeaway Summary
                </span>
                <p className="text-sm text-zinc-300 leading-relaxed">{activeOverview.overall_takeaway}</p>
              </div>

              {/* Speaker Insights & Duration Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-4 h-4 text-violet-400" />
                    Speakers & Engagement Analytics
                  </h3>
                  
                  {meeting.speaker_insights ? (
                    <div className="space-y-3.5">
                      {/* Active Speakers visual duration blocks */}
                      <div>
                        <span className="text-[10px] text-zinc-500 font-bold block mb-2">SPEECH DURATION SHARE:</span>
                        <div className="space-y-2.5">
                          {Object.entries(meeting.speaker_insights.duration_breakdown || {}).map(([sp, pct]) => {
                            const numericPct = parseInt(pct) || 30;
                            return (
                              <div key={sp} className="space-y-1">
                                <div className="flex justify-between text-xs font-medium">
                                  <span className="text-zinc-300">{sp}</span>
                                  <span className="text-violet-400 font-mono">{pct}</span>
                                </div>
                                <div className="w-full bg-zinc-850 h-1.5 rounded-full overflow-hidden">
                                  <div className="bg-violet-500 h-full rounded-full" style={{ width: `${numericPct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Speaking Speed */}
                      {meeting.speaker_insights.average_speed && (
                        <div className="pt-2 border-t border-white/5 flex justify-between items-center">
                          <span className="text-[10px] text-zinc-500 font-bold">AVERAGE SPEAKING RATE:</span>
                          <span className="text-xs text-zinc-200 bg-zinc-900 px-2.5 py-0.5 rounded-md font-mono border border-white/5">
                            {meeting.speaker_insights.average_speed}
                          </span>
                        </div>
                      )}

                      {/* Frequent buzzwords */}
                      {meeting.speaker_insights.frequently_used_words && (
                        <div className="pt-2 border-t border-white/5">
                          <span className="text-[10px] text-zinc-500 font-bold block mb-2">REPEATED KEYWORDS:</span>
                          <div className="flex flex-wrap gap-1">
                            {meeting.speaker_insights.frequently_used_words.map(w => (
                              <span key={w} className="text-[10px] bg-violet-950/20 text-violet-300 border border-violet-900/30 px-2 py-0.5 rounded font-mono">
                                {w}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500 py-4">No specific speaker insights extracted.</div>
                  )}
                </div>

                {/* Important numbers */}
                <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <Star className="w-4 h-4 text-emerald-400" />
                    Key Quantifiable Metrics & Numbers
                  </h3>
                  {meeting.important_numbers && meeting.important_numbers.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3">
                      {meeting.important_numbers.map((item, idx) => (
                        <div key={idx} className="bg-zinc-950 p-3.5 border border-white/5 rounded-xl">
                          <div className="text-lg font-extrabold text-violet-400 tracking-tight font-mono">
                            {item.value}
                          </div>
                          <div className="text-[10px] text-zinc-400 mt-1 leading-snug">
                            {item.description}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500 py-4">No distinct numerical figures identified.</div>
                  )}
                </div>
              </div>

              {/* Mind Map - Interactive Visualization */}
              <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-5 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <Layers className="w-4 h-4 text-violet-400" />
                    Interactive Conceptual Mind Map
                  </h3>
                  <span className="text-[9px] text-zinc-500 font-semibold bg-zinc-900 px-2 py-0.5 rounded border border-white/5">
                    Click nodes to expand
                  </span>
                </div>

                <div className="p-6 bg-zinc-950 border border-white/5 rounded-xl flex flex-col md:flex-row items-center justify-around gap-6 relative min-h-[220px] overflow-hidden">
                  {/* Central Node */}
                  <div 
                    onClick={() => setSelectedMindMapNode('root')}
                    className={`z-10 p-4 rounded-xl cursor-pointer transition-all border text-center font-bold text-xs max-w-[180px] shadow-lg ${
                      selectedMindMapNode === 'root' || !selectedMindMapNode
                        ? 'bg-violet-600 border-violet-500 text-white scale-105 shadow-violet-900/30'
                        : 'bg-zinc-900 border-white/5 text-zinc-300'
                    }`}
                  >
                    <span className="text-[8px] uppercase tracking-widest text-violet-200 block mb-1 font-bold">Central Subject</span>
                    {activeOverview.main_topic.substring(0, 45)}...
                  </div>

                  {/* Branches */}
                  <div className="flex flex-col gap-3">
                    {activeChapters.slice(0, 3).map((ch, idx) => (
                      <div 
                        key={idx}
                        onClick={() => setSelectedMindMapNode(`ch-${idx}`)}
                        className={`z-10 p-3.5 rounded-xl cursor-pointer transition-all border text-left text-xs max-w-[200px] shadow-md ${
                          selectedMindMapNode === `ch-${idx}`
                            ? 'bg-emerald-950/40 border-emerald-500 text-emerald-200 scale-105 shadow-emerald-950/20'
                            : 'bg-zinc-900/80 border-white/5 text-zinc-300'
                        }`}
                      >
                        <span className="text-[8px] uppercase tracking-widest text-zinc-500 block mb-1 font-mono">{ch.timestamp} • Chapter {idx + 1}</span>
                        <h4 className="font-bold truncate">{ch.heading}</h4>
                        <p className="text-[10px] text-zinc-500 mt-1 line-clamp-2">{ch.explanation}</p>
                      </div>
                    ))}
                  </div>

                  {/* Node Detail Reveal Overlay */}
                  <div className="bg-zinc-900 border border-white/5 rounded-xl p-4 max-w-[240px] text-xs">
                    <h4 className="font-bold text-violet-400 mb-1.5 uppercase text-[9px] tracking-wider">Concept Explorer:</h4>
                    <p className="text-zinc-300 leading-relaxed text-[11px]">
                      {!selectedMindMapNode || selectedMindMapNode === 'root' ? (
                        <>Exploring: <strong>{activeOverview.main_topic}</strong>. Target objectives focus on target research, core theories, and development tools.</>
                      ) : (
                        <>
                          <strong>{activeChapters[parseInt(selectedMindMapNode.split('-')[1])]?.heading}</strong>: 
                          <span className="block mt-1 text-zinc-400 text-[10px]">
                            {activeChapters[parseInt(selectedMindMapNode.split('-')[1])]?.explanation}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* CHAPTERS PANEL */}
          {activeTab === 'chapters' && (
            <motion.div
              key="chapters-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              <div>
                <h3 className="text-sm font-bold text-zinc-200 mb-1">Chapterized Video/Audio Timeline</h3>
                <p className="text-xs text-zinc-500">The recording is mapped into timestamped learning segments. Click any timestamp to jump to that moment.</p>
              </div>

              <div className="space-y-3 mt-4">
                {activeChapters.map((ch, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-zinc-905 border border-white/5 hover:border-violet-500/25 rounded-2xl flex flex-col md:flex-row items-start gap-4 transition-all"
                  >
                    {/* Timestamp badge seeker */}
                    <button
                      onClick={() => handleSeekToTimestamp(ch.timestamp)}
                      className="flex items-center gap-1.5 bg-violet-950/40 hover:bg-violet-500 text-violet-400 hover:text-white border border-violet-900/40 px-3 py-1 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer shrink-0"
                      title="Seek to chapter timestamp"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      {ch.timestamp}
                    </button>

                    <div className="space-y-2 flex-1">
                      <h4 className="text-sm font-bold text-zinc-100">{ch.heading}</h4>
                      <p className="text-xs text-zinc-400 leading-relaxed">{ch.explanation}</p>
                      
                      {ch.key_insights && ch.key_insights.length > 0 && (
                        <div className="pt-2">
                          <span className="text-[9px] font-bold text-zinc-500 block uppercase mb-1">Key Takeaways & Insights:</span>
                          <ul className="space-y-1">
                            {ch.key_insights.map((insight, iIdx) => (
                              <li key={iIdx} className="text-xs text-zinc-300 flex items-start gap-2">
                                <span className="text-violet-500 font-bold mt-0.5">•</span>
                                <span>{insight}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* CONCEPTS GLOSSARY PANEL */}
          {activeTab === 'concepts' && (
            <motion.div
              key="concepts-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Key Concept Cards */}
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-200 mb-1">Core Conceptual glossary</h3>
                  <p className="text-xs text-zinc-500">Deconstructed scientific frameworks, models, and paradigms.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeConcepts.map((item, idx) => (
                    <div key={idx} className="bg-zinc-900/40 border border-white/5 rounded-2xl p-5 space-y-3">
                      <div className="flex justify-between items-start">
                        <h4 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                          <Brain className="w-4.5 h-4.5 text-violet-400" />
                          {item.concept}
                        </h4>
                        <span className="text-[8px] font-bold bg-violet-950/40 text-violet-300 border border-violet-800/40 px-2 py-0.5 rounded-md">
                          Concept #{idx + 1}
                        </span>
                      </div>
                      
                      <div className="space-y-2 text-xs leading-relaxed">
                        <p className="text-zinc-300">
                          <strong className="text-[10px] text-zinc-500 uppercase block font-mono">DEFINITION:</strong>
                          {item.definition}
                        </p>
                        <p className="text-zinc-400">
                          <strong className="text-[10px] text-zinc-500 uppercase block font-mono">REAL-WORLD APPLICATION:</strong>
                          {item.real_world_application}
                        </p>
                        <p className="text-violet-300/90 font-medium">
                          <strong className="text-[10px] text-zinc-500 uppercase block font-mono">WHY IT MATTERS:</strong>
                          {item.why_it_matters}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Technical Glossary list */}
              <div className="pt-4 border-t border-white/5 space-y-4">
                <div>
                  <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Advanced Technical Glossary Glossary</h3>
                  <p className="text-[11px] text-zinc-500">Definitions for difficult industry terms, APIs, or abbreviations mentioned.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activeTerms.map((term, idx) => (
                    <div key={idx} className="bg-zinc-950 border border-white/5 p-4 rounded-xl space-y-2">
                      <span className="text-xs font-bold text-zinc-100 font-mono block border-b border-white/5 pb-1 text-violet-300">
                        {term.term}
                      </span>
                      <p className="text-xs text-zinc-400 leading-snug">{term.definition}</p>
                      {term.example_usage && (
                        <div className="text-[10px] text-zinc-500 italic">
                          <strong>Ex:</strong> &ldquo;{term.example_usage}&rdquo;
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* INTERACTIVE QUIZ PANEL */}
          {activeTab === 'quiz' && (
            <motion.div
              key="quiz-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-sm font-bold text-zinc-200 mb-1">AI-Powered Active Recall Study Quiz</h3>
                  <p className="text-xs text-zinc-500">Verify your knowledge comprehension and earn test results automatically.</p>
                </div>
                {isQuizSubmitted && (
                  <button
                    onClick={handleRetakeQuiz}
                    className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-violet-400 px-3 py-1.5 rounded-xl text-xs font-semibold border border-white/5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reset Quiz
                  </button>
                )}
              </div>

              <div className="space-y-4 max-w-2xl">
                {activeQuiz.map((q, idx) => {
                  const selectedVal = selectedQuizAnswers[idx] || '';
                  return (
                    <div key={idx} className="bg-zinc-900/30 border border-white/5 rounded-2xl p-5 space-y-3.5">
                      <div className="flex items-start gap-2">
                        <span className="bg-zinc-900 text-zinc-500 border border-white/5 text-xs font-bold w-5 h-5 rounded-md flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <h4 className="text-sm font-semibold text-zinc-200 leading-tight">
                          {q.question}
                        </h4>
                      </div>

                      {/* Display Choices */}
                      {q.type === 'mcq' || q.type === 'true_false' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-7">
                          {(q.options || ['True', 'False']).map((opt, oIdx) => {
                            const isSelected = selectedVal.trim().toLowerCase() === opt.trim().toLowerCase();
                            const isCorrectAnswer = opt.trim().toLowerCase() === q.answer.trim().toLowerCase();
                            
                            let optionStyle = 'bg-zinc-950 hover:bg-zinc-900 border-white/5 text-zinc-400';
                            if (isSelected) {
                              optionStyle = 'bg-violet-950/40 border-violet-500 text-violet-200 ring-1 ring-violet-500/20';
                            }
                            if (isQuizSubmitted) {
                              if (isCorrectAnswer) {
                                optionStyle = 'bg-emerald-950/40 border-emerald-500 text-emerald-200';
                              } else if (isSelected) {
                                optionStyle = 'bg-rose-950/40 border-rose-500 text-rose-200';
                              } else {
                                optionStyle = 'bg-zinc-950 border-white/5 text-zinc-500 opacity-60';
                              }
                            }

                            return (
                              <button
                                key={oIdx}
                                disabled={isQuizSubmitted}
                                onClick={() => handleQuizAnswerSelect(idx, opt)}
                                className={`text-left p-3 rounded-xl border text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${optionStyle}`}
                              >
                                <span>{opt}</span>
                                {isQuizSubmitted && isCorrectAnswer && <Check className="w-4 h-4 text-emerald-500" />}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        /* Fill in the Blank inputs */
                        <div className="pl-7 space-y-2">
                          <input
                            type="text"
                            disabled={isQuizSubmitted}
                            value={selectedVal}
                            onChange={e => handleQuizAnswerSelect(idx, e.target.value)}
                            placeholder="Type your study answer..."
                            className="w-full max-w-sm bg-zinc-950 border border-white/5 focus:ring-1 focus:ring-violet-500 rounded-xl px-3.5 py-2 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none"
                          />
                          {isQuizSubmitted && (
                            <div className="text-xs pt-1">
                              <span className="text-zinc-500">Correct Answer:</span>{' '}
                              <strong className="text-emerald-400 font-mono bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-900/30">
                                {q.answer}
                              </strong>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Answer explanation reveal */}
                      {isQuizSubmitted && q.explanation && (
                        <div className="bg-zinc-950 p-3.5 border border-white/5 rounded-xl text-[11px] text-zinc-400 leading-relaxed pl-7">
                          <strong className="text-violet-400 uppercase text-[9px] tracking-wider block mb-1">Study Explanation:</strong>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Score panel / submit triggers */}
                {!isQuizSubmitted ? (
                  <button
                    onClick={handleSubmitQuiz}
                    disabled={Object.keys(selectedQuizAnswers).length < activeQuiz.length}
                    className="w-full py-3 bg-violet-600 hover:bg-violet-700 disabled:bg-zinc-900 disabled:text-zinc-500 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer uppercase tracking-wider"
                  >
                    {Object.keys(selectedQuizAnswers).length < activeQuiz.length 
                      ? `Complete all questions (${Object.keys(selectedQuizAnswers).length}/${activeQuiz.length})`
                      : "Submit Exam & Grade Answers"
                    }
                  </button>
                ) : (
                  <div className="bg-gradient-to-tr from-violet-950/20 to-indigo-950/20 border border-violet-800/30 p-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-zinc-200">Exam Results Generated</h4>
                      <p className="text-xs text-zinc-400 mt-1">You answered <strong>{quizScore}</strong> of <strong>{activeQuiz.length}</strong> questions correctly.</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="bg-zinc-900 p-3 rounded-xl border border-white/5 text-center shrink-0 min-w-[70px]">
                        <span className="text-lg font-extrabold text-violet-400 font-mono">
                          {Math.round((quizScore / activeQuiz.length) * 100)}%
                        </span>
                        <span className="text-[8px] text-zinc-500 block uppercase font-bold">score</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* FLASHCARDS PANEL */}
          {activeTab === 'flashcards' && (
            <motion.div
              key="flashcards-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              <div>
                <h3 className="text-sm font-bold text-zinc-200 mb-1">Interactive Spaced Repetition Revision Flashcards</h3>
                <p className="text-xs text-zinc-500">Master terminology, formulas, and structural takeaways through active recall card drilling.</p>
              </div>

              {activeFlashcards.length > 0 ? (
                <div className="flex flex-col items-center justify-center space-y-6 max-w-lg mx-auto py-4">
                  {/* Progress tracker */}
                  <div className="flex items-center justify-between w-full text-[10px] text-zinc-500 font-bold uppercase tracking-wider px-2">
                    <span>Card {currentFlashcardIndex + 1} of {activeFlashcards.length}</span>
                    <span>
                      Mastered: {Object.keys(masteredFlashcards).filter(k => masteredFlashcards[Number(k)]).length} / {activeFlashcards.length}
                    </span>
                  </div>

                  {/* Flippable Card body */}
                  <motion.div
                    onClick={() => setIsCardFlipped(!isCardFlipped)}
                    className="w-full h-64 bg-zinc-900 border border-white/5 hover:border-violet-500/30 rounded-3xl p-8 flex flex-col justify-between items-center text-center cursor-pointer shadow-xl relative overflow-hidden transition-all"
                    whileHover={{ scale: 1.02 }}
                  >
                    <span className="text-[8px] uppercase tracking-widest text-zinc-500 font-mono">
                      {isCardFlipped ? "Back Card: Study Explanation" : "Front Card: Question"}
                    </span>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={isCardFlipped ? 'back' : 'front'}
                        initial={{ opacity: 0, rotateY: isCardFlipped ? 90 : -90 }}
                        animate={{ opacity: 1, rotateY: 0 }}
                        exit={{ opacity: 0, rotateY: isCardFlipped ? -90 : 90 }}
                        transition={{ duration: 0.2 }}
                        className="text-zinc-200 text-sm font-semibold max-w-sm leading-relaxed"
                      >
                        {isCardFlipped ? activeFlashcards[currentFlashcardIndex].back : activeFlashcards[currentFlashcardIndex].front}
                      </motion.div>
                    </AnimatePresence>

                    <div className="text-[10px] text-violet-400 font-bold uppercase tracking-wider bg-violet-950/30 px-3 py-1 border border-violet-800/25 rounded-full">
                      Click Card to Flip
                    </div>
                  </motion.div>

                  {/* Master status and sliders */}
                  <div className="flex items-center justify-between w-full gap-4">
                    <button
                      disabled={currentFlashcardIndex === 0}
                      onClick={() => {
                        setCurrentFlashcardIndex(prev => prev - 1);
                        setIsCardFlipped(false);
                      }}
                      className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-40 text-xs font-bold rounded-xl border border-white/5 transition-all cursor-pointer"
                    >
                      Previous
                    </button>

                    <button
                      onClick={() => toggleFlashcardMastery(currentFlashcardIndex)}
                      className={`px-4 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                        masteredFlashcards[currentFlashcardIndex]
                          ? 'bg-emerald-950/40 border-emerald-500 text-emerald-300'
                          : 'bg-zinc-900 border-white/5 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {masteredFlashcards[currentFlashcardIndex] ? "Mastered!" : "Mark Mastered"}
                    </button>

                    <button
                      disabled={currentFlashcardIndex === activeFlashcards.length - 1}
                      onClick={() => {
                        setCurrentFlashcardIndex(prev => prev + 1);
                        setIsCardFlipped(false);
                      }}
                      className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-40 text-xs font-bold rounded-xl border border-white/5 transition-all cursor-pointer"
                    >
                      Next Card
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-zinc-500">No revision cards found.</div>
              )}
            </motion.div>
          )}

          {/* TRANSCRIPT PANEL */}
          {activeTab === 'transcript' && (
            <motion.div
              key="transcript-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4 h-full flex flex-col"
            >
              <div className="relative">
                <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
                <input
                  type="text"
                  value={transcriptSearch}
                  onChange={e => setTranscriptSearch(e.target.value)}
                  placeholder="Filter dialogues or search speaker quotes..."
                  className="w-full bg-zinc-900 border border-white/5 text-zinc-100 placeholder-zinc-500 pl-10 pr-4 py-2.5 rounded-xl text-xs focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 focus:outline-none transition-all"
                />
              </div>

              {/* Segments list */}
              <div className="flex-1 overflow-y-auto max-h-[500px] space-y-2.5 pr-1.5 scrollbar-thin">
                {filteredSegments.length === 0 ? (
                  <div className="text-center py-16 text-zinc-500">
                    <Search className="w-10 h-10 mx-auto mb-3 text-zinc-600" />
                    <p className="font-semibold text-sm text-zinc-400">No segment text matches</p>
                    <p className="text-xs mt-1 text-zinc-600">Try another keyword or search expression.</p>
                  </div>
                ) : (
                  filteredSegments.map(s => {
                    const isActive = s.id === activeSegmentId;
                    return (
                      <div
                        key={s.id}
                        onClick={() => handleSegmentClick(s.timestamp_start)}
                        className={`group p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-violet-950/20 border-violet-800/40 shadow-sm ring-1 ring-violet-800/30'
                            : 'bg-zinc-900/20 border-white/5 hover:border-white/10 hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-1.5">
                          <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md ${
                            isActive ? 'bg-violet-600 text-white' : 'bg-zinc-900 text-zinc-500 group-hover:bg-violet-950/40 group-hover:text-violet-400'
                          }`}>
                            {formatTime(s.timestamp_start)} - {formatTime(s.timestamp_end)}
                          </span>
                          <span className={`text-xs font-semibold ${isActive ? 'text-zinc-100' : 'text-zinc-400'}`}>
                            {s.speaker || 'Speaker'}
                          </span>
                        </div>
                        <p className={`text-xs leading-relaxed ${isActive ? 'text-zinc-100 font-semibold' : 'text-zinc-300'}`}>
                          {s.text}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}

          {/* REFERENCE MATERIALS & FAQS PANEL */}
          {activeTab === 'notes' && (
            <motion.div
              key="notes-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Highlight Cards */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                  <Star className="w-4 h-4 text-violet-400" />
                  Key Highlights, Recommendations & Warnings
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeHighlights.map((hl, idx) => {
                    let hlColor = 'bg-zinc-900 border-white/5 text-zinc-300';
                    if (hl.type === 'best_practice' || hl.type === 'idea') {
                      hlColor = 'bg-emerald-950/10 border-emerald-900/20 text-zinc-200';
                    } else if (hl.type === 'mistake') {
                      hlColor = 'bg-rose-950/10 border-rose-900/20 text-zinc-200';
                    }
                    return (
                      <div key={idx} className={`p-4 rounded-xl border ${hlColor}`}>
                        <span className="text-[8px] font-bold uppercase font-mono tracking-widest text-violet-400 block mb-1">
                          {hl.type?.replace('_', ' ') || 'Highlight'}
                        </span>
                        <h4 className="text-xs font-bold text-zinc-100 mb-1">{hl.title}</h4>
                        <p className="text-xs text-zinc-400 leading-relaxed">{hl.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Resources Mentioned */}
              <div className="space-y-3 pt-4 border-t border-white/5">
                <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-violet-400" />
                  Detected references, Links & Repositories
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeResources.map((res, idx) => (
                    <div key={idx} className="bg-zinc-900/60 border border-white/5 p-4 rounded-xl space-y-2 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start">
                          <span className="text-xs font-bold text-zinc-200 leading-tight">{res.name}</span>
                          <span className="text-[8px] font-bold uppercase bg-violet-950/40 text-violet-300 px-2 py-0.5 rounded border border-violet-900/40 font-mono">
                            {res.category}
                          </span>
                        </div>
                        {res.description && (
                          <p className="text-xs text-zinc-500 mt-1 leading-snug">{res.description}</p>
                        )}
                      </div>
                      
                      {res.url && (
                        <a
                          href={res.url}
                          target="_blank"
                          referrerPolicy="no-referrer"
                          className="text-[10px] text-violet-400 hover:underline flex items-center gap-1.5 font-semibold mt-2 cursor-pointer self-start"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Open External Link
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* FAQs Accordion */}
              <div className="space-y-3 pt-4 border-t border-white/5">
                <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-violet-400" />
                  Structured FAQ Bank
                </h3>
                <div className="space-y-2.5">
                  {activeFAQs.map((faq, idx) => (
                    <div key={idx} className="bg-zinc-950 border border-white/5 p-4 rounded-xl">
                      <h4 className="text-xs font-bold text-zinc-100 flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                        {faq.question}
                      </h4>
                      <p className="text-xs text-zinc-400 leading-relaxed pl-3.5">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* AI CHAT ASSISTANT PANEL */}
          {activeTab === 'chat' && (
            <motion.div
              key="chat-panel"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full"
            >
              <ChatAssistant meetingId={meeting.id} />
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* Keywords / Topic Cloud Footer */}
      {meeting.keywords && meeting.keywords.length > 0 && (
        <div className="glass border border-white/5 bg-zinc-950/40 rounded-2xl p-4 shadow-sm flex items-center gap-3 flex-wrap">
          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-1.5 shrink-0">
            <Key className="w-3.5 h-3.5 text-violet-400" />
            Extracted Topic Tags:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {meeting.keywords.map((kw, idx) => (
              <span
                key={idx}
                className="text-[11px] bg-zinc-900 hover:bg-violet-950/40 hover:text-violet-400 text-zinc-400 font-semibold px-2.5 py-1 rounded-lg transition-all border border-white/5 hover:border-violet-800/40"
              >
                #{kw}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
