import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Play, Menu, X, HelpCircle, FileAudio, FolderOpen, Loader2, Mic } from 'lucide-react';
import { Meeting, TranscriptSegment } from './types';
import Sidebar from './components/Sidebar';
import AudioUpload from './components/AudioUpload';
import MeetingDetails from './components/MeetingDetails';
import LiveSpeechToText from './components/LiveSpeechToText';

export default function App() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [activeMeetingId, setActiveMeetingId] = useState<number | null>(null);
  const [activeMeetingDetails, setActiveMeetingDetails] = useState<{
    meeting: Meeting;
    segments: TranscriptSegment[];
  } | null>(null);
  const [viewMode, setViewMode] = useState<'upload' | 'details'>('upload');
  const [uploadTab, setUploadTab] = useState<'upload' | 'live'>('upload');
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Load meetings history on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const webinarIdParam = params.get('webinarId');
    
    if (webinarIdParam) {
      const parsedId = parseInt(webinarIdParam, 10);
      if (!isNaN(parsedId)) {
        setActiveMeetingId(parsedId);
        setViewMode('details');
      }
    }
    loadMeetings();
  }, []);

  // Sync details when active meeting changes
  useEffect(() => {
    if (activeMeetingId !== null) {
      loadMeetingDetails(activeMeetingId);
    } else {
      setActiveMeetingDetails(null);
      setViewMode('upload');
    }
  }, [activeMeetingId]);

  const loadMeetings = async () => {
    setIsLoadingList(true);
    try {
      const response = await fetch('/api/meetings');
      if (response.ok) {
        const data = await response.json();
        setMeetings(data.meetings || []);
        
        // Select first meeting automatically if list isn't empty and nothing is selected
        if (data.meetings && data.meetings.length > 0 && activeMeetingId === null) {
          setActiveMeetingId(data.meetings[0].id);
          setViewMode('details');
        }
      }
    } catch (err) {
      console.error('Failed to load meetings history:', err);
    } finally {
      setIsLoadingList(false);
    }
  };

  const loadMeetingDetails = async (id: number) => {
    setIsLoadingDetails(true);
    try {
      const response = await fetch(`/api/meeting/${id}`);
      if (response.ok) {
        const data = await response.json();
        setActiveMeetingDetails({
          meeting: data.meeting,
          segments: data.segments
        });
        setViewMode('details');
      }
    } catch (err) {
      console.error('Failed to load meeting details:', err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleUploadSuccess = async (meetingId: number) => {
    // Reload full list, select new meeting, trigger details panel view
    setIsLoadingList(true);
    try {
      const response = await fetch('/api/meetings');
      if (response.ok) {
        const data = await response.json();
        setMeetings(data.meetings || []);
        setActiveMeetingId(meetingId);
        setViewMode('details');
      }
    } catch (err) {
      console.error('Failed to refresh list after upload:', err);
    } finally {
      setIsLoadingList(false);
    }
  };

  const handleDeleteMeeting = async (id: number) => {
    try {
      const response = await fetch(`/api/meeting/${id}`, { method: 'DELETE' });
      if (response.ok) {
        // Remove from list and trigger reload
        const updatedList = meetings.filter(m => m.id !== id);
        setMeetings(updatedList);
        
        if (activeMeetingId === id) {
          if (updatedList.length > 0) {
            setActiveMeetingId(updatedList[0].id);
          } else {
            setActiveMeetingId(null);
            setActiveMeetingDetails(null);
            setViewMode('upload');
          }
        }
      }
    } catch (err) {
      console.error('Failed to delete meeting:', err);
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#09090b] font-sans text-zinc-300 antialiased">
      
      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-14 bg-zinc-950/95 backdrop-blur-md border-b border-white/5 z-30 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-tr from-violet-600 to-indigo-600 p-1.5 rounded-lg text-white">
            <Sparkles className="w-4 h-4 fill-violet-200" />
          </div>
          <span className="font-bold text-zinc-100 text-sm tracking-tight">FocusFlow Webinar Intelligence</span>
        </div>
        <button
          onClick={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          className="text-zinc-400 hover:text-zinc-200 p-1 bg-zinc-900/80 rounded-lg border border-white/5"
        >
          {isMobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar - Desktop Layout */}
      <div className="hidden md:flex h-full">
        <Sidebar
          meetings={meetings}
          activeMeetingId={activeMeetingId}
          onSelectMeeting={(id) => {
            setActiveMeetingId(id);
            setViewMode('details');
          }}
          onNewMeetingClick={() => {
            setViewMode('upload');
            setActiveMeetingId(null);
          }}
          onDeleteMeeting={handleDeleteMeeting}
        />
      </div>

      {/* Sidebar - Mobile Layout Slide-In Drawer */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileSidebarOpen(false)}
              className="md:hidden fixed inset-0 bg-black/80 z-40"
            />
            
            {/* Drawer */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="md:hidden fixed top-0 left-0 bottom-0 w-80 bg-[#09090b] z-50 shadow-2xl pt-14 flex flex-col border-r border-white/5"
            >
              <Sidebar
                meetings={meetings}
                activeMeetingId={activeMeetingId}
                onSelectMeeting={(id) => {
                  setActiveMeetingId(id);
                  setViewMode('details');
                  setIsMobileSidebarOpen(false);
                }}
                onNewMeetingClick={() => {
                  setViewMode('upload');
                  setActiveMeetingId(null);
                  setIsMobileSidebarOpen(false);
                }}
                onDeleteMeeting={(id) => {
                  handleDeleteMeeting(id);
                  setIsMobileSidebarOpen(false);
                }}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col h-full pt-14 md:pt-0 overflow-hidden relative">
        <AnimatePresence mode="wait">
          {viewMode === 'upload' ? (
            <motion.div
              key="upload-view"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex-1 flex flex-col justify-center items-center overflow-y-auto p-4 md:p-8 bg-[#09090b]"
            >
              <div className="w-full transition-all duration-300 max-w-2xl">
                <div className="text-center mb-6">
                  <div className="bg-gradient-to-tr from-violet-600 to-indigo-600 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-violet-900/30">
                    <Sparkles className="w-8 h-8 text-white fill-violet-200" />
                  </div>
                  <h1 className="text-2xl font-extrabold text-zinc-100 tracking-tight sm:text-3xl">
                    FocusFlow Webinar Intelligence Platform
                  </h1>
                  <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
                    Transform lecture and webinar recordings into structured chapter-wise study guides, interactive revision flashcards, graded practice quizzes, and an AI-powered learning companion.
                  </p>
                </div>

                {/* Navigation Tabs */}
                <div className="flex items-center justify-center gap-2 mb-6 bg-zinc-950 p-1 rounded-2xl border border-white/5 max-w-md mx-auto">
                  <button
                    onClick={() => setUploadTab('upload')}
                    className={`flex items-center justify-center gap-2 flex-1 py-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      uploadTab === 'upload'
                        ? 'bg-zinc-900 text-white border border-white/5 shadow-md'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <FileAudio className="w-4 h-4 text-violet-400" />
                    Upload Audio
                  </button>
                  <button
                    onClick={() => setUploadTab('live')}
                    className={`flex items-center justify-center gap-2 flex-1 py-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      uploadTab === 'live'
                        ? 'bg-zinc-900 text-white border border-white/5 shadow-md'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <div className="relative">
                      <Mic className="w-4 h-4 text-emerald-400" />
                      <span className="absolute -top-1.5 -right-1.5 w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                    </div>
                    Live Mic
                  </button>
                </div>

                <AnimatePresence mode="wait">
                  {uploadTab === 'upload' ? (
                    <motion.div
                      key="upload-tab-view"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                    >
                      <AudioUpload onUploadSuccess={handleUploadSuccess} />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="live-tab-view"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                    >
                      <LiveSpeechToText onSavedMeeting={loadMeetings} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {meetings.length > 0 && (
                  <button
                    onClick={() => {
                      if (meetings[0]) {
                        setActiveMeetingId(meetings[0].id);
                        setViewMode('details');
                      }
                    }}
                    className="mt-6 flex items-center gap-1.5 text-xs font-semibold text-violet-400 hover:text-violet-300 mx-auto bg-zinc-900/80 hover:bg-zinc-800/80 px-4 py-2 rounded-xl border border-white/5 shadow-sm transition-all"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Open Recent Webinar Study Notes
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="details-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col h-full overflow-hidden bg-[#09090b]"
            >
              {isLoadingDetails ? (
                <div className="flex-1 flex flex-col items-center justify-center bg-[#09090b]">
                  <Loader2 className="w-10 h-10 text-violet-500 animate-spin mb-3" />
                  <p className="text-sm font-semibold text-zinc-200">Synthesizing Webinar Intelligence...</p>
                  <p className="text-xs text-zinc-500 mt-1">Generating chapters, terminology glossaries, interactive quizzes, flashcards, and conceptual maps</p>
                </div>
              ) : activeMeetingDetails ? (
                <MeetingDetails
                  meeting={activeMeetingDetails.meeting}
                  segments={activeMeetingDetails.segments}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#09090b]">
                  <FileAudio className="w-12 h-12 text-zinc-700 mb-3 animate-pulse" />
                  <p className="font-semibold text-sm text-zinc-400">Select or upload a webinar recording to begin studying</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}
