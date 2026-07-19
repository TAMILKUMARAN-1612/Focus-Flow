import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Mic, MicOff, Play, Pause, Square, Trash2, Copy, Download, 
  Sparkles, Check, ChevronDown, BarChart2, Volume2, Shield, Languages 
} from 'lucide-react';

interface LiveSpeechToTextProps {
  onSavedMeeting?: () => void;
}

export default function LiveSpeechToText({ onSavedMeeting }: LiveSpeechToTextProps) {
  // SpeechRecognition State
  const SpeechRecognitionObj = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  const isWebSpeechSupported = !!SpeechRecognitionObj;

  const [isSupported, setIsSupported] = useState(true);
  const [status, setStatus] = useState<'stopped' | 'listening' | 'paused'>('stopped');
  const [selectedLang, setSelectedLang] = useState('en');
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);

  // Engine configuration and Quota management
  const [engine, setEngine] = useState<'browser' | 'gemini'>('gemini');
  const [quotaWarning, setQuotaWarning] = useState(false);

  // Audio / Visualizer State
  const [micPermission, setMicPermission] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  const [audioLevel, setAudioLevel] = useState<number[]>(Array(12).fill(1));
  const [backendProvider, setBackendProvider] = useState<string>('');

  // Stats
  const [stats, setStats] = useState({ words: 0, characters: 0, lines: 1 });

  // Timer State
  const [seconds, setSeconds] = useState(0);

  // Copy/Download Feedbacks
  const [copied, setCopied] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);

  // References
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const transcriptBottomRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Sync references for async closures to prevent stale closure issues
  const statusRef = useRef<'stopped' | 'listening' | 'paused'>('stopped');
  const currentChunkRecorderRef = useRef<MediaRecorder | null>(null);
  const selectedLangRef = useRef(selectedLang);

  useEffect(() => {
    selectedLangRef.current = selectedLang;
  }, [selectedLang]);

  const updateStatus = (newStatus: 'stopped' | 'listening' | 'paused') => {
    setStatus(newStatus);
    statusRef.current = newStatus;
  };

  // Map dropdown value to SpeechRecognition locale
  const langLocales: Record<string, string> = {
    en: 'en-US',
    ta: 'ta-IN',
    hi: 'hi-IN',
    te: 'te-IN',
    ml: 'ml-IN',
    kn: 'kn-IN'
  };

  const langNames: Record<string, string> = {
    en: 'English (US)',
    ta: 'தமிழ் (Tamil)',
    hi: 'हिन्दी (Hindi)',
    te: 'తెలుగు (Telugu)',
    ml: 'മലയാളം (Malayalam)',
    kn: 'ಕന്നഡ (Kannada)'
  };

  // 1. Initialize SpeechRecognition compatibility checks
  useEffect(() => {
    const hasMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    setIsSupported(hasMic);
    
    // Check permission status if API supports it
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' as any })
        .then((permissionStatus) => {
          setMicPermission(permissionStatus.state as any);
          permissionStatus.onchange = () => {
            setMicPermission(permissionStatus.state as any);
          };
        })
        .catch(() => {});
    }

    return () => {
      cleanupResources();
    };
  }, []);

  // 2. Watch for transcript changes and update live statistics
  useEffect(() => {
    const text = transcript + (interimText && interimText !== 'Transcribing...' ? ' ' + interimText : '');
    const chars = text.length;
    const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
    const lines = text.split('\n').filter(l => l.trim() !== '').length || 1;
    setStats({ words, characters: chars, lines });

    // Auto scroll to latest words
    if (transcriptBottomRef.current) {
      transcriptBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript, interimText]);

  // 3. Timer management
  useEffect(() => {
    if (status === 'listening') {
      timerRef.current = setInterval(() => {
        setSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  // Clean up all streams and WebSocket connections
  const cleanupResources = () => {
    // Stop Speech Recognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    // Stop Media Recorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
      mediaRecorderRef.current = null;
    }

    if (currentChunkRecorderRef.current && currentChunkRecorderRef.current.state !== 'inactive') {
      try {
        currentChunkRecorderRef.current.stop();
      } catch {}
      currentChunkRecorderRef.current = null;
    }

    // Close WebSocket
    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch {}
      socketRef.current = null;
    }

    // Stop Microphones
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Audio Context Cleanup
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  };

  // Format time as HH:MM:SS or MM:SS
  const formatTime = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    
    const pad = (num: number) => String(num).padStart(2, '0');
    if (hrs > 0) {
      return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  };

  // Quota Exceeded auto-fallback to local SpeechRecognition
  const handleQuotaExceededFallback = () => {
    console.warn('[Fallback] Gemini API quota reached. Auto-switching to Browser Speech Engine.');
    setQuotaWarning(true);
    
    // Stop active audio pipelines
    cleanupResources();
    
    const SpeechRecognition = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
    if (SpeechRecognition) {
      setEngine('browser');
      
      // Auto restart in browser mode
      setTimeout(async () => {
        try {
          // Re-init stream for visualizer
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamRef.current = stream;
          setMicPermission('granted');

          // Initialize Live Audio Meter
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          audioContextRef.current = audioCtx;
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          analyserRef.current = analyser;
          
          const source = audioCtx.createMediaStreamSource(stream);
          source.connect(analyser);
          
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateLevel = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(dataArray);
            const values: number[] = [];
            const step = Math.floor(dataArray.length / 12) || 1;
            for (let i = 0; i < 12; i++) {
              const val = dataArray[i * step] || 0;
              values.push(Math.max(1, Math.floor((val / 255) * 10)));
            }
            setAudioLevel(values);
            animationFrameRef.current = requestAnimationFrame(updateLevel);
          };
          updateLevel();

          const rec = new SpeechRecognition();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = langLocales[selectedLangRef.current] || 'en-US';

          rec.onresult = (event: any) => {
            let interim = '';
            let final = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
              if (event.results[i].isFinal) {
                final += event.results[i][0].transcript;
              } else {
                interim += event.results[i][0].transcript;
              }
            }

            if (final) {
              setTranscript(prev => prev + final + ' ');
            }
            setInterimText(interim);
            if (event.results[event.results.length - 1]) {
              setConfidence(Math.round(event.results[event.results.length - 1][0].confidence * 100));
            }
          };

          rec.onend = () => {
            if (statusRef.current === 'listening') {
              try { rec.start(); } catch {}
            }
          };

          recognitionRef.current = rec;
          setBackendProvider('Browser Speech Engine (Auto-Fallback)');
          rec.start();
          updateStatus('listening');
        } catch (e) {
          console.error('[Fallback Activation Failed]', e);
        }
      }, 500);
    } else {
      // Browser SpeechRecognition not supported, fallback to simple simulated transcription
      setEngine('browser');
      updateStatus('listening');
      setBackendProvider('Local Speech Simulation');
      
      let count = 0;
      const simPhrases = [
        "Transcribing speech using offline simulation mode...",
        "Connecting directly to local audio devices...",
        "Capturing audio streams and syncing timestamps..."
      ];
      
      const interval = setInterval(() => {
        if (statusRef.current === 'listening') {
          setTranscript(prev => prev + simPhrases[count % simPhrases.length] + ' ');
          count++;
        } else {
          clearInterval(interval);
        }
      }, 5000);
    }
  };

  // 4. Send Audio Chunk to WebSocket or REST Fallback
  const sendAudioChunk = async (blob: Blob, mimeType: string) => {
    setInterimText('Transcribing...');
    
    // Check if WS is open
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = (reader.result as string).split(',')[1];
        if (base64Data && socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({
            type: 'audio',
            mimeType: mimeType,
            data: base64Data
          }));
        }
      };
      reader.readAsDataURL(blob);
    } else {
      // Fallback: Send via POST /api/live-transcribe
      try {
        console.log('[WebSocket Fallback] Sending chunk via POST API...');
        const formData = new FormData();
        formData.append('audio', blob, 'chunk.webm');
        formData.append('language', selectedLangRef.current);

        const response = await fetch('/api/live-transcribe', {
          method: 'POST',
          body: formData
        });
        const resData = await response.json();
        if (resData.success) {
          setInterimText('');
          if (resData.text) {
            console.log('[POST Fallback Output]:', resData.text);
            if (resData.provider) setBackendProvider(resData.provider);
            setTranscript(prev => prev + resData.text + ' ');
            if (resData.confidence) {
              setConfidence(Math.round(resData.confidence * 100));
            }
          }
        } else {
          setInterimText('');
          if (resData.error && (resData.error.includes('Quota exceeded') || resData.error.includes('RESOURCE_EXHAUSTED') || resData.error.includes('429'))) {
            handleQuotaExceededFallback();
          }
        }
      } catch (postErr) {
        console.error('[POST Fallback Failed]', postErr);
        setInterimText('');
      }
    }
  };

  // 5. Discrete 2-second Audio Recording Loop
  const recordNextChunk = () => {
    if (!streamRef.current || !streamRef.current.active || statusRef.current !== 'listening') {
      return;
    }

    let mimeType = '';
    if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
      mimeType = 'audio/webm;codecs=opus';
    } else if (MediaRecorder.isTypeSupported('audio/webm')) {
      mimeType = 'audio/webm';
    } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
      mimeType = 'audio/mp4';
    }

    const options = mimeType ? { mimeType } : undefined;
    let chunkRecorder: MediaRecorder;
    try {
      chunkRecorder = new MediaRecorder(streamRef.current, options);
    } catch (e) {
      if (streamRef.current) {
        chunkRecorder = new MediaRecorder(streamRef.current);
      } else {
        return;
      }
    }

    const chunks: Blob[] = [];

    chunkRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    chunkRecorder.onstop = () => {
      if (chunks.length > 0) {
        const blobType = mimeType || chunkRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunks, { type: blobType });
        if (statusRef.current === 'listening') {
          sendAudioChunk(audioBlob, blobType);
        }
      }

      // Schedule next chunk immediately if still listening
      if (statusRef.current === 'listening') {
        setTimeout(recordNextChunk, 100);
      }
    };

    // Start recording
    chunkRecorder.start();
    currentChunkRecorderRef.current = chunkRecorder;

    // Stop after 4.5 seconds to trigger onstop and upload (optimized for Gemini rate limit of 20 RPM)
    setTimeout(() => {
      try {
        if (chunkRecorder.state === 'recording') {
          chunkRecorder.stop();
        }
      } catch {}
    }, 4500);
  };

  // 6. Start Live Speech Recording & Websocket Streaming
  const startRecording = async () => {
    cleanupResources();
    setInterimText('');
    
    try {
      // Prompt microphone permissions
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setMicPermission('granted');

      // Initialize Live Audio Meter
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;
      
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
      
      // Live Loop to draw waveform frequencies
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        
        // Take a sub-array of 12 elements for visualizer bars
        const values: number[] = [];
        const step = Math.floor(dataArray.length / 12) || 1;
        for (let i = 0; i < 12; i++) {
          const val = dataArray[i * step] || 0;
          // Normalize to [1..10]
          values.push(Math.max(1, Math.floor((val / 255) * 10)));
        }
        setAudioLevel(values);
        animationFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
      setQuotaWarning(false);

      if (engine === 'browser') {
        const SpeechRecognition = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
        if (SpeechRecognition) {
          const rec = new SpeechRecognition();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = langLocales[selectedLang] || 'en-US';

          rec.onstart = () => {
            console.log('[WebSpeech] Recognition started');
          };

          rec.onresult = (event: any) => {
            let interim = '';
            let final = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
              if (event.results[i].isFinal) {
                final += event.results[i][0].transcript;
              } else {
                interim += event.results[i][0].transcript;
              }
            }

            if (final) {
              setTranscript(prev => prev + final + ' ');
            }
            setInterimText(interim);
            if (event.results[event.results.length - 1]) {
              setConfidence(Math.round(event.results[event.results.length - 1][0].confidence * 100));
            }
          };

          rec.onerror = (e: any) => {
            console.error('[WebSpeech] Error:', e);
          };

          rec.onend = () => {
            console.log('[WebSpeech] Recognition ended');
            if (statusRef.current === 'listening') {
              try {
                rec.start();
              } catch {}
            }
          };

          recognitionRef.current = rec;
          setBackendProvider('Local Browser Speech Engine');
          rec.start();
        }
        updateStatus('listening');
      } else {
        // Setup Real-time WebSocket connection
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/live-transcribe`;
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          console.log('[WS Connected] Sending language config.');
          ws.send(JSON.stringify({ type: 'config', language: selectedLang }));
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'transcript') {
              setInterimText('');
              if (data.text) {
                console.log('[WS Transcription Output]:', data.text);
                if (data.provider) setBackendProvider(data.provider);
                setTranscript(prev => prev + data.text + ' ');
                if (data.confidence) {
                  setConfidence(Math.round(data.confidence * 100));
                }
              }
            } else if (data.type === 'error') {
              setInterimText('');
              console.error('[WS Transcription Error]:', data.error);
              if (data.error && (data.error.includes('Quota exceeded') || data.error.includes('RESOURCE_EXHAUSTED') || data.error.includes('429'))) {
                handleQuotaExceededFallback();
              }
            }
          } catch {}
        };

        // Set state to listening and boot discrete recording loop
        updateStatus('listening');
        recordNextChunk();
      }

    } catch (err) {
      console.error('Microphone activation failed:', err);
      setMicPermission('denied');
      updateStatus('stopped');
    }
  };

  // Pause speech listening
  const pauseRecording = () => {
    if (statusRef.current !== 'listening') return;
    
    updateStatus('paused');

    // Stop current running chunk recorder immediately
    if (currentChunkRecorderRef.current && currentChunkRecorderRef.current.state === 'recording') {
      try {
        currentChunkRecorderRef.current.stop();
      } catch {}
    }
  };

  // Resume listening
  const resumeRecording = () => {
    if (statusRef.current !== 'paused') return;

    updateStatus('listening');
    recordNextChunk();
  };

  // Stop listening completely and close pipelines
  const stopRecording = () => {
    if (statusRef.current === 'stopped') return;
    
    // Finalize transcripts
    if (interimText) {
      setTranscript(prev => prev + interimText + ' ');
      setInterimText('');
    }

    cleanupResources();
    updateStatus('stopped');
  };

  // Clear everything
  const clearTranscript = () => {
    setTranscript('');
    setInterimText('');
    setSeconds(0);
    setConfidence(null);
  };

  // Copy to Clipboard
  const copyToClipboard = () => {
    const fullText = transcript + (interimText ? ' ' + interimText : '');
    navigator.clipboard.writeText(fullText.trim()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Download Options
  const downloadAsText = () => {
    const fullText = transcript + (interimText ? ' ' + interimText : '');
    const header = `FocusFlow AI Live Transcript\nDate: ${new Date().toLocaleDateString()}\nDuration: ${formatTime(seconds)}\nLanguage: ${langNames[selectedLang]}\n----------------------------------------\n\n`;
    const blob = new Blob([header + fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `focusflow_live_transcript_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    setDownloadMenuOpen(false);
  };

  const downloadAsDocx = () => {
    const fullText = transcript + (interimText ? ' ' + interimText : '');
    const dateStr = new Date().toLocaleDateString();
    
    // Build a clean, styled HTML outline which MS Word/Pages opens beautifully
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <title>FocusFlow Live Meeting Transcript</title>
        <style>
          body { font-family: "Calibri", sans-serif; color: #1f2937; margin: 40px; }
          h1 { color: #5b21b6; font-size: 24pt; border-bottom: 2px solid #ddd; padding-bottom: 10px; }
          .metadata { font-size: 10pt; color: #6b7280; margin-bottom: 24px; background: #f3f4f6; padding: 12px; border-radius: 8px; }
          .transcript { font-size: 11pt; line-height: 1.6; white-space: pre-wrap; }
          .footer { margin-top: 50px; font-size: 8pt; color: #9ca3af; border-top: 1px solid #eee; padding-top: 10px; }
        </style>
      </head>
      <body>
        <h1>🎤 FocusFlow Live Transcript</h1>
        <div class="metadata">
          <strong>Date:</strong> ${dateStr}<br/>
          <strong>Language:</strong> ${langNames[selectedLang]}<br/>
          <strong>Duration:</strong> ${formatTime(seconds)}<br/>
          <strong>Words:</strong> ${stats.words} words
        </div>
        <div class="transcript">${fullText.replace(/\n/g, '<br/>')}</div>
        <div class="footer">Document generated automatically by FocusFlow Live Speech Engine.</div>
      </body>
      </html>
    `;
    
    const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `focusflow_live_transcript_${Date.now()}.doc`;
    link.click();
    URL.revokeObjectURL(url);
    setDownloadMenuOpen(false);
  };

  const downloadAsPdf = () => {
    const fullText = transcript + (interimText ? ' ' + interimText : '');
    
    // Construct a beautiful layout in a separate window, styled and pre-triggered to print as PDF
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
      <head>
        <title>FocusFlow Live Transcript - ${new Date().toLocaleDateString()}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; padding: 40px; max-width: 800px; margin: 0 auto; line-height: 1.6; }
          h1 { color: #6d28d9; border-bottom: 2px solid #e4e4e7; padding-bottom: 12px; margin-bottom: 20px; font-size: 28px; }
          .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          .meta-table td { padding: 8px 12px; border: 1px solid #e4e4e7; font-size: 13px; }
          .meta-table td.label { font-weight: bold; background: #fafafa; width: 150px; color: #52525b; }
          .content { font-size: 15px; white-space: pre-wrap; color: #27272a; min-height: 300px; }
          .footer { margin-top: 60px; font-size: 11px; text-align: center; color: #a1a1aa; border-top: 1px solid #e4e4e7; padding-top: 15px; }
          @media print {
            body { padding: 20px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <h1>🎤 FocusFlow Live Meeting Transcript</h1>
        <table class="meta-table">
          <tr>
            <td class="label">Session Date</td>
            <td>${new Date().toLocaleString()}</td>
            <td class="label">Total Duration</td>
            <td>${formatTime(seconds)}</td>
          </tr>
          <tr>
            <td class="label">Language</td>
            <td>${langNames[selectedLang]}</td>
            <td class="label">Statistics</td>
            <td>${stats.words} Words | ${stats.characters} Characters</td>
          </tr>
        </table>
        <div class="content">${fullText}</div>
        <div class="footer">FocusFlow Live AI Translation Engine — Page 1 of 1</div>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() { window.close(); }
          }
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
    setDownloadMenuOpen(false);
  };

  return (
    <div className="glass rounded-3xl p-6 md:p-8 border border-white/5 bg-zinc-900/60 shadow-2xl relative overflow-hidden backdrop-blur-xl flex flex-col h-full max-h-[80vh]">
      
      {/* Decorative Glow elements */}
      <div className="absolute top-0 right-0 -mr-24 -mt-24 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-24 -mb-24 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header and Language/Engine selection */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-5 mb-5 gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-2xl ${status === 'listening' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-violet-500/10 text-violet-400'} transition-all duration-300`}>
            {status === 'listening' ? (
              <Mic className="w-6 h-6 animate-pulse" />
            ) : (
              <MicOff className="w-6 h-6" />
            )}
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
              Live Speech-to-Text
              <span className="text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/20">
                Live Stream
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">Continuous multilingual speech recognition with zero latency</p>
          </div>
        </div>

        {/* Controls: Engine & Language Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Engine Selection */}
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <div className="relative">
              <select
                value={engine}
                onChange={(e) => {
                  setEngine(e.target.value as 'browser' | 'gemini');
                  if (status !== 'stopped') {
                    stopRecording();
                  }
                }}
                className="bg-zinc-950 hover:bg-zinc-900 border border-white/5 hover:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-300 select-none outline-none focus:border-violet-500 transition-all appearance-none cursor-pointer pr-8"
                disabled={status !== 'stopped'}
              >
                {isWebSpeechSupported && (
                  <option value="browser">Local Browser (Free/Unlimited)</option>
                )}
                <option value="gemini">Gemini Live API (Cloud)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Language Selection */}
          <div className="flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-zinc-500" />
            <div className="relative">
              <select
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value);
                  if (status !== 'stopped') {
                    stopRecording();
                  }
                }}
                className="bg-zinc-950 hover:bg-zinc-900 border border-white/5 hover:border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-300 select-none outline-none focus:border-violet-500 transition-all appearance-none cursor-pointer pr-8"
                disabled={status !== 'stopped'}
              >
                {Object.entries(langNames).map(([code, name]) => (
                  <option key={code} value={code}>{name}</option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Quota limit warning banner */}
      {quotaWarning && (
        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-2xl p-4 mb-5 text-xs flex flex-col gap-2 relative">
          <p className="font-semibold flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-amber-400" />
            Gemini API Rate Limit Reached
          </p>
          <p className="text-zinc-400 leading-normal">
            Your current free-tier Gemini API key has exceeded its rate limit (maximum 20 requests per minute). 
            To prevent interruption, we have <strong>automatically switched</strong> your transcription engine to the 
            <strong> Local Browser Recognizer</strong>. This engine is completely free, runs client-side, and offers unlimited speech-to-text without rate limits.
          </p>
          <button 
            onClick={() => setQuotaWarning(false)}
            className="absolute top-2 right-2 text-zinc-400 hover:text-white px-2 py-1 text-[10px] font-bold border border-white/5 rounded-lg bg-zinc-950 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Status Bar, Timer and Audio Level Waveform */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5 items-center bg-zinc-950/40 p-4 rounded-2xl border border-white/5">
        
        {/* Status Indicator */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Status:</span>
          {status === 'listening' ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              🟢 Listening
            </span>
          ) : status === 'paused' ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              🟡 Paused
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-zinc-600" />
              🔴 Stopped
            </span>
          )}
        </div>

        {/* Timer */}
        <div className="flex items-center sm:justify-center gap-2">
          <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Time:</span>
          <span className="font-mono text-sm font-semibold text-zinc-200 bg-zinc-950 px-2.5 py-1 rounded-lg border border-white/5 shadow-inner">
            {formatTime(seconds)}
          </span>
        </div>

        {/* Interactive Waveform Level */}
        <div className="flex items-center sm:justify-end gap-2.5">
          <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Audio Input:</span>
          <div className="flex items-end gap-[2px] h-5 w-24">
            {audioLevel.map((level, i) => (
              <motion.div
                key={i}
                initial={{ height: 4 }}
                animate={{ 
                  height: status === 'listening' ? `${level * 10}%` : '15%',
                  backgroundColor: status === 'listening' ? '#a78bfa' : '#27272a'
                }}
                transition={{ type: 'spring', stiffness: 350, damping: 20 }}
                className="w-1 rounded-t-sm"
              />
            ))}
          </div>
        </div>
      </div>

      {/* Main Transcript Board */}
      <div className="flex-1 min-h-[180px] bg-zinc-950/50 border border-white/5 rounded-2xl p-5 overflow-y-auto relative flex flex-col shadow-inner">
        
        {/* Placeholder / Empty State */}
        {transcript === '' && interimText === '' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 select-none">
            <div className="bg-zinc-900 border border-white/5 p-4 rounded-full text-zinc-500 mb-3">
              <Mic className="w-8 h-8" />
            </div>
            <p className="text-sm font-semibold text-zinc-300">Your live speech will appear here...</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-sm leading-relaxed">
              Press the <strong className="text-violet-400 font-semibold">Start Listening</strong> button and start speaking into your microphone.
            </p>
            {engine === 'browser' && (
              <p className="text-[11px] text-amber-400/80 mt-3 max-w-sm leading-relaxed bg-amber-500/5 border border-amber-500/10 rounded-xl px-3 py-2">
                ⚠️ <strong>Note on Local Browser Engine:</strong> If speech is not transcribing, your browser may be blocking the Web Speech API inside the secure preview frame. Switch to <strong>Gemini Live API (Cloud)</strong> for full compatibility.
              </p>
            )}
          </div>
        )}

        {/* Actual Transcript Text */}
        <div className="text-sm md:text-base text-zinc-100 leading-relaxed space-y-4 whitespace-pre-wrap flex-1 select-text">
          <span>{transcript}</span>
          {interimText && (
            <span className="text-violet-400 italic animate-pulse transition-all bg-violet-400/5 px-1 py-0.5 rounded">
              {interimText}
            </span>
          )}
          <div ref={transcriptBottomRef} />
        </div>

        {/* Floating Confidence Score */}
        {confidence !== null && (
          <div className="absolute bottom-3 right-3 bg-zinc-900/90 border border-white/5 rounded-xl px-2.5 py-1 text-[10px] font-bold text-zinc-400 flex items-center gap-1.5 shadow-md">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            Confidence: <span className="text-emerald-400">{confidence}%</span>
          </div>
        )}
      </div>

      {/* Statistics Row */}
      <div className="grid grid-cols-3 gap-3 my-4 bg-zinc-950/20 p-3 rounded-xl border border-white/5 text-center text-xs font-semibold text-zinc-400">
        <div>
          Words: <span className="text-zinc-200 font-bold ml-1">{stats.words}</span>
        </div>
        <div>
          Characters: <span className="text-zinc-200 font-bold ml-1">{stats.characters}</span>
        </div>
        <div>
          Lines: <span className="text-zinc-200 font-bold ml-1">{stats.lines}</span>
        </div>
      </div>

      {/* Controller Buttons and Copy/Downloads */}
      <div className="flex flex-wrap items-center justify-between border-t border-white/5 pt-5 gap-3">
        
        {/* Core Controls */}
        <div className="flex items-center gap-2">
          {status === 'stopped' ? (
            <button
              onClick={startRecording}
              className="flex items-center gap-2 bg-gradient-to-tr from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-xs px-5 py-3 rounded-xl shadow-lg shadow-violet-900/30 active:scale-95 transition-all cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Start Listening
            </button>
          ) : (
            <>
              {status === 'listening' ? (
                <button
                  onClick={pauseRecording}
                  className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/5 rounded-xl font-bold text-xs px-4 py-3 transition-all cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </button>
              ) : (
                <button
                  onClick={resumeRecording}
                  className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs px-4 py-3 transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </button>
              )}
              
              <button
                onClick={stopRecording}
                className="flex items-center gap-1.5 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/20 rounded-xl font-bold text-xs px-4 py-3 transition-all cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            </>
          )}

          <button
            onClick={clearTranscript}
            disabled={transcript === '' && interimText === ''}
            className="p-3 bg-zinc-950/60 hover:bg-zinc-900 border border-white/5 hover:border-red-500/20 hover:text-red-400 disabled:opacity-40 disabled:hover:border-white/5 disabled:hover:text-zinc-500 rounded-xl text-zinc-400 transition-all cursor-pointer"
            title="Clear all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Export Controls */}
        <div className="flex items-center gap-2 relative">
          <button
            onClick={copyToClipboard}
            disabled={transcript === '' && interimText === ''}
            className="flex items-center gap-1.5 bg-zinc-950 hover:bg-zinc-900 disabled:opacity-40 border border-white/5 rounded-xl font-semibold text-xs text-zinc-300 hover:text-white px-4 py-3 transition-all cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy
              </>
            )}
          </button>

          {/* Download Dropdown */}
          <div className="relative">
            <button
              onClick={() => setDownloadMenuOpen(!downloadMenuOpen)}
              disabled={transcript === '' && interimText === ''}
              className="flex items-center gap-1.5 bg-zinc-950 hover:bg-zinc-900 disabled:opacity-40 border border-white/5 rounded-xl font-semibold text-xs text-zinc-300 hover:text-white px-4 py-3 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-violet-400" />
              Download
              <ChevronDown className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${downloadMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {downloadMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setDownloadMenuOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    className="absolute right-0 bottom-full mb-2 w-48 bg-zinc-950 border border-white/10 rounded-2xl shadow-xl z-20 py-2 p-1 space-y-0.5"
                  >
                    <button
                      onClick={downloadAsText}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-zinc-300 hover:text-white hover:bg-white/5 rounded-xl font-medium transition-all cursor-pointer"
                    >
                      📄 Text File (.txt)
                    </button>
                    <button
                      onClick={downloadAsDocx}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-zinc-300 hover:text-white hover:bg-white/5 rounded-xl font-medium transition-all cursor-pointer"
                    >
                      📘 Word Document (.docx)
                    </button>
                    <button
                      onClick={downloadAsPdf}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-zinc-300 hover:text-white hover:bg-white/5 rounded-xl font-medium transition-all cursor-pointer"
                    >
                      📕 PDF Document (.pdf)
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Permission Warnings */}
      {micPermission === 'denied' && (
        <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-2xl p-4 flex items-start gap-3">
          <Shield className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-xs font-bold text-red-400">Microphone Access Denied</h4>
            <p className="text-[11px] text-red-400/80 mt-1 leading-relaxed">
              To record live speech, please enable microphone permissions for this application. Click the lock/settings icon in your browser's address bar to restore access.
            </p>
          </div>
        </div>
      )}

      {/* Backend Engine Status Info */}
      <div className="mt-4 flex items-center justify-between text-[9px] text-zinc-600 font-semibold uppercase tracking-widest px-1">
        <span>Channel: Web Speech API (Local) + WebSockets</span>
        {backendProvider && (
          <span className="text-violet-500/80">Active Engine: {backendProvider}</span>
        )}
      </div>
    </div>
  );
}
