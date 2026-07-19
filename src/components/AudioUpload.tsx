import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileAudio, AlertCircle, CheckCircle2, Play, Pause, Trash2, ArrowRight, Loader2, PlayCircle, BookOpen } from 'lucide-react';
import { UploadProgress } from '../types';

interface AudioUploadProps {
  onUploadSuccess: (meetingId: number) => void;
}

export default function AudioUpload({ onUploadSuccess }: AudioUploadProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    step: 'idle' | 'uploading' | 'extracting' | 'transcribing' | 'detecting' | 'topics' | 'notes' | 'flashcards' | 'quiz' | 'completed' | 'error';
    percentage: number;
    message: string;
  }>({
    step: 'idle',
    percentage: 0,
    message: ''
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
  }, [audioPreviewUrl]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const validateAndSetFile = (file: File) => {
    setValidationError(null);
    const allowedExtensions = ['.mp3', '.wav', '.aac', '.m4a', '.mp4'];
    const fileExt = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    
    if (!allowedExtensions.includes(fileExt) && !file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
      setValidationError(`Unsupported file format "${fileExt}". Supported formats: MP4, MP3, WAV, AAC, M4A.`);
      return;
    }

    const maxSize = 200 * 1024 * 1024; // 200 MB
    if (file.size > maxSize) {
      setValidationError(`File size is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum allowed is 200 MB.`);
      return;
    }

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setAudioPreviewUrl(url);
    setIsPlayingPreview(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const clearFile = () => {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setSelectedFile(null);
    setAudioPreviewUrl(null);
    setIsPlayingPreview(false);
    setValidationError(null);
    setProgress({ step: 'idle', percentage: 0, message: '' });
  };

  const togglePreviewPlay = () => {
    if (!audioRef.current) return;
    if (isPlayingPreview) {
      audioRef.current.pause();
      setIsPlayingPreview(false);
    } else {
      audioRef.current.play().catch(() => {});
      setIsPlayingPreview(true);
    }
  };

  const cancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setProgress({ step: 'idle', percentage: 0, message: '' });
  };

  const handleUploadSubmit = async () => {
    if (!selectedFile) return;

    abortControllerRef.current = new AbortController();
    const formData = new FormData();
    formData.append('audio', selectedFile);

    try {
      // Step 1: Uploading...
      setProgress({ step: 'uploading', percentage: 10, message: 'Uploading Webinar Recording...' });
      
      const interval = setInterval(() => {
        setProgress(prev => {
          if (prev.step === 'uploading' && prev.percentage < 85) {
            return { ...prev, percentage: prev.percentage + 6 };
          }
          return prev;
        });
      }, 250);

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
        signal: abortControllerRef.current.signal
      });

      clearInterval(interval);
      const responseText = await response.text();

      if (!response.ok) {
        let errorMessage = 'Failed to process webinar recording.';
        try {
          const errorData = JSON.parse(responseText);
          errorMessage = errorData.error || errorMessage;
        } catch (jsonErr) {
          if (responseText && responseText.length < 500 && !responseText.includes('<!DOCTYPE') && !responseText.includes('<!doctype')) {
            errorMessage = responseText;
          } else {
            errorMessage = `Server error (HTTP ${response.status}): ${response.statusText || 'Internal Error'}`;
          }
        }
        throw new Error(errorMessage);
      }

      // Step 2: Extracting Audio...
      setProgress({ step: 'extracting', percentage: 30, message: 'Extracting Audio Tracks...' });
      await new Promise(resolve => setTimeout(resolve, 800));

      // Step 3: Transcribing Speech...
      setProgress({ step: 'transcribing', percentage: 48, message: 'Transcribing Speech (Whisper API)...' });
      await new Promise(resolve => setTimeout(resolve, 1200));

      // Step 4: Detecting Speakers...
      setProgress({ step: 'detecting', percentage: 60, message: 'Detecting Webinar Speakers...' });
      await new Promise(resolve => setTimeout(resolve, 800));

      // Step 5: Analyzing Topics...
      setProgress({ step: 'topics', percentage: 72, message: 'Analyzing Topics & Core Themes...' });
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Step 6: Generating Notes...
      setProgress({ step: 'notes', percentage: 84, message: 'Generating Chapter-wise Learning Notes...' });
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Step 7: Building Flashcards...
      setProgress({ step: 'flashcards', percentage: 92, message: 'Building Revision Flashcards...' });
      await new Promise(resolve => setTimeout(resolve, 800));

      // Step 8: Creating Quiz...
      setProgress({ step: 'quiz', percentage: 97, message: 'Creating Interactive Study Quiz...' });
      await new Promise(resolve => setTimeout(resolve, 800));

      let data;
      try {
        data = JSON.parse(responseText);
      } catch (jsonErr) {
        console.error('Response text failed parsing:', responseText);
        throw new Error(`Completed processing, but failed to parse JSON data.`);
      }
      
      // Step 9: Completed
      setProgress({ step: 'completed', percentage: 100, message: 'Webinar Library updated!' });
      
      setTimeout(() => {
        onUploadSuccess(data.meeting_id);
        clearFile();
      }, 1000);

    } catch (err: any) {
      if (err.name === 'AbortError') {
        setProgress({ step: 'idle', percentage: 0, message: '' });
        return;
      }
      console.error('Upload Error:', err);
      setProgress({
        step: 'error',
        percentage: 0,
        message: err.message || 'An unexpected error occurred during webinar analysis.'
      });
    }
  };

  return (
    <div className="glass rounded-2xl p-6 shadow-sm border border-white/5 bg-zinc-950/40">
      <h2 className="text-sm font-bold text-zinc-100 mb-4 flex items-center gap-2 tracking-tight uppercase text-violet-400">
        <Upload className="w-4 h-4" />
        Upload Webinar Recording
      </h2>

      <AnimatePresence mode="wait">
        {progress.step === 'idle' && !selectedFile && (
          <motion.div
            key="drag-zone"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
              isDragActive 
                ? 'border-violet-500 bg-violet-950/20' 
                : 'border-zinc-800 bg-zinc-950/40 hover:border-violet-500 hover:bg-white/5'
            }`}
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={triggerFileSelect}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".mp3,.wav,.aac,.m4a,.mp4,audio/*,video/mp4"
              onChange={handleFileChange}
            />
            <div className="bg-violet-950/40 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 border border-violet-800/40">
              <Upload className="w-6 h-6 text-violet-400" />
            </div>
            <p className="text-zinc-300 font-semibold mb-1 text-sm">
              Drag & drop webinar media, or <span className="text-violet-400 hover:underline">browse files</span>
            </p>
            <p className="text-xs text-zinc-500">
              Supports MP4, MP3, WAV, AAC, M4A (Max 200MB)
            </p>
          </motion.div>
        )}

        {progress.step === 'idle' && selectedFile && (
          <motion.div
            key="file-preview"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="border border-white/5 rounded-xl p-5 bg-zinc-900/40"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="bg-violet-950/40 p-2.5 rounded-lg text-violet-400 border border-violet-900/40">
                  <FileAudio className="w-6 h-6" />
                </div>
                <div className="overflow-hidden">
                  <p className="text-sm font-semibold text-zinc-200 truncate max-w-[280px] sm:max-w-[400px]">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-zinc-500 font-mono mt-0.5">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
              <button
                onClick={clearFile}
                className="text-zinc-500 hover:text-rose-400 p-1.5 hover:bg-rose-950/40 rounded-lg transition-colors border border-transparent hover:border-rose-900/20 cursor-pointer"
                title="Remove file"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {audioPreviewUrl && (
              <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={togglePreviewPlay}
                    className="flex items-center justify-center w-8 h-8 rounded-full bg-violet-500 hover:bg-violet-600 text-white transition-colors cursor-pointer"
                    title={isPlayingPreview ? "Pause Audio Preview" : "Listen Audio Preview"}
                  >
                    {isPlayingPreview ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                  </button>
                  <span className="text-xs text-zinc-400 font-medium">Listen Recording Preview</span>
                </div>
                <audio
                  ref={audioRef}
                  src={audioPreviewUrl}
                  onEnded={() => setIsPlayingPreview(false)}
                  className="hidden"
                />
                
                <button
                  onClick={handleUploadSubmit}
                  className="flex items-center gap-1.5 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all hover:shadow-violet-900/20 cursor-pointer"
                >
                  Generate Webinar Study Companion
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </motion.div>
        )}

        {progress.step !== 'idle' && (
          <motion.div
            key="upload-progress"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="border border-white/5 rounded-xl p-6 bg-zinc-900/40 text-center"
          >
            {progress.step === 'completed' ? (
              <div className="text-emerald-500 mb-3 flex justify-center">
                <CheckCircle2 className="w-12 h-12 animate-bounce" />
              </div>
            ) : progress.step === 'error' ? (
              <div className="text-rose-500 mb-3 flex justify-center">
                <AlertCircle className="w-12 h-12" />
              </div>
            ) : (
              <div className="mb-4 flex flex-col items-center gap-2">
                <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
                <span className="text-[10px] font-bold text-violet-400 uppercase tracking-wider bg-violet-950/30 px-2 py-0.5 border border-violet-800/25 rounded-md">
                  Processing Phase
                </span>
              </div>
            )}

            <p className="text-sm font-bold text-zinc-200 mb-1">
              {progress.message}
            </p>
            
            {progress.step !== 'error' && (
              <div className="max-w-md mx-auto">
                <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden mt-3 mb-1.5">
                  <motion.div
                    className="bg-gradient-to-r from-violet-500 to-indigo-500 h-full rounded-full"
                    animate={{ width: `${progress.percentage}%` }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
                <div className="flex justify-between items-center text-[10px] text-zinc-500 font-mono">
                  <span>Webinar Intelligence Pipeline</span>
                  <span>{progress.percentage}% completed</span>
                </div>
              </div>
            )}

            {progress.step !== 'completed' && progress.step !== 'error' && (
              <button
                onClick={cancelUpload}
                className="mt-4 text-xs font-semibold text-zinc-400 hover:text-zinc-200 border border-white/10 bg-zinc-900 px-3 py-1.5 rounded-lg transition-colors hover:bg-zinc-800 cursor-pointer"
              >
                Cancel Analysis
              </button>
            )}

            {progress.step === 'error' && (
              <div className="mt-4 flex flex-col items-center gap-2">
                <p className="text-xs text-rose-400 max-w-sm font-medium">
                  Please verify Gemini API configuration or reduce your file size.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={clearFile}
                    className="text-xs font-semibold text-zinc-300 hover:text-zinc-100 bg-zinc-900 border border-white/10 px-3.5 py-2 rounded-xl transition-all cursor-pointer"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {validationError && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2.5 text-rose-400 bg-rose-950/20 border border-rose-900/40 rounded-xl p-3.5 mt-4 text-xs font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
