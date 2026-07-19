import React, { useState } from 'react';
import { Search, Plus, GraduationCap, Clock, Globe, Trash2, Library, GraduationCap as CapIcon } from 'lucide-react';
import { Meeting } from '../types';

interface SidebarProps {
  meetings: Meeting[];
  activeMeetingId: number | null;
  onSelectMeeting: (id: number) => void;
  onNewMeetingClick: () => void;
  onDeleteMeeting: (id: number) => void;
}

export default function Sidebar({
  meetings,
  activeMeetingId,
  onSelectMeeting,
  onNewMeetingClick,
  onDeleteMeeting
}: SidebarProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredMeetings = meetings.filter(m => {
    const term = searchTerm.toLowerCase();
    const titleMatch = m.title.toLowerCase().includes(term);
    const kwMatch = m.keywords?.some(kw => kw.toLowerCase().includes(term)) || false;
    const langMatch = m.language.toLowerCase().includes(term);
    return titleMatch || kwMatch || langMatch;
  });

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    if (mins === 0) return `${remainder}s`;
    return `${mins}m ${remainder}s`;
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="w-full md:w-80 shrink-0 border-r border-white/5 bg-[#09090b] flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between bg-[#09090b]">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-tr from-violet-600 to-indigo-600 p-2 rounded-xl text-white shadow-md shadow-violet-900/30">
            <GraduationCap className="w-4 h-4 text-white fill-violet-200" />
          </div>
          <span className="font-bold text-zinc-100 text-[15px] tracking-tight">Webinar Intelligence</span>
        </div>
        <button
          onClick={onNewMeetingClick}
          className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-violet-400 px-3 py-1.5 rounded-lg text-xs font-semibold border border-white/10 transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Upload
         </button>
      </div>

      {/* Search */}
      <div className="p-3 border-b border-white/5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search webinars or topics..."
            className="w-full bg-zinc-900/80 border border-white/5 text-zinc-200 placeholder-zinc-500 pl-9 pr-4 py-2 rounded-xl text-xs focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 focus:outline-none transition-all"
          />
        </div>
      </div>

      {/* Webinar list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 scrollbar-hide">
        <div className="text-[10px] font-bold text-zinc-500 tracking-wider uppercase px-2 mb-2 flex items-center justify-between">
          <span>Webinar Library ({filteredMeetings.length})</span>
          {searchTerm && <span className="text-[9px] lowercase font-normal bg-violet-950/40 text-violet-300 px-1.5 py-0.5 rounded-full border border-violet-900/40">filtered</span>}
        </div>

        {filteredMeetings.length === 0 ? (
          <div className="text-center py-12 px-4">
            <Library className="w-8 h-8 text-zinc-700 mx-auto mb-2" />
            <p className="text-xs text-zinc-400 font-medium">No webinars found</p>
            <p className="text-[10px] text-zinc-500 mt-1">Try another search or upload a webinar recording.</p>
          </div>
        ) : (
          filteredMeetings.map(m => {
            const isActive = m.id === activeMeetingId;
            return (
              <div
                key={m.id}
                onClick={() => onSelectMeeting(m.id)}
                className={`group relative p-3.5 rounded-xl cursor-pointer transition-all border text-left ${
                  isActive
                    ? 'bg-white/5 border-white/10 shadow-sm'
                    : 'bg-transparent border-transparent hover:border-white/5 hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className={`text-xs font-semibold leading-tight truncate max-w-[180px] ${isActive ? 'text-zinc-100' : 'text-zinc-300 group-hover:text-violet-400'}`}>
                    {m.title}
                  </h4>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Are you sure you want to delete webinar "${m.title}"? This will erase all AI notes, quiz questions, flashcards, resources, and transcripts.`)) {
                        onDeleteMeeting(m.id);
                      }
                    }}
                    className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-rose-400 p-1 rounded-lg hover:bg-rose-950/40 transition-all absolute right-2 top-2.5 border border-transparent hover:border-rose-900/40"
                    title="Delete webinar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5 mt-2 text-[10px] text-zinc-500 font-medium">
                  <span className="flex items-center gap-1">
                    <CapIcon className="w-3 h-3 text-zinc-600" />
                    {formatDate(m.created_at)}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <Clock className="w-3 h-3" />
                    {formatDuration(m.duration)}
                  </span>
                  {m.language && (
                    <span className="flex items-center gap-0.5 uppercase bg-violet-950/40 text-violet-300 font-bold px-1 py-0.2 rounded text-[8px] border border-violet-900/30">
                      <Globe className="w-2.5 h-2.5" />
                      {m.language}
                    </span>
                  )}
                </div>

                {/* Keywords/tags preview */}
                {m.keywords && m.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {m.keywords.slice(0, 3).map((kw, idx) => (
                      <span
                        key={idx}
                        className={`text-[9px] font-medium px-1.5 py-0.5 rounded-md ${
                          isActive
                            ? 'bg-violet-950/50 text-violet-300 border border-violet-800/40'
                            : 'bg-zinc-900 text-zinc-400 border border-white/5'
                        }`}
                      >
                        #{kw}
                      </span>
                    ))}
                    {m.keywords.length > 3 && (
                      <span className="text-[8px] text-zinc-500 font-medium py-0.5">+{m.keywords.length - 3}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-white/5 bg-[#09090b] space-y-3">
        <div className="flex items-center justify-between text-[10px] text-zinc-500 font-medium">
          <span>Engine: Faster-Whisper base</span>
          <span className="flex items-center gap-1 text-emerald-500">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
            Active
          </span>
        </div>
      </div>
    </div>
  );
}
