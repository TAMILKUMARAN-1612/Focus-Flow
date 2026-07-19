import express from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

// Load environment variables
dotenv.config();

// Initialize services and database
import { db } from './src/server/db.ts';
import { whisperService } from './src/server/services/whisper_service.ts';
import { llmService } from './src/server/services/llm_service.ts';
import { storageService } from './src/server/services/storage_service.ts';
import { liveTranscriptionService } from './src/server/services/live_transcription_service.ts';

const app = express();
const PORT = 3000;

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Configure Multer for secure file uploads
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(process.cwd(), 'uploads');
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const cleanName = storageService.sanitizeFilename(file.originalname);
      cb(null, `${Date.now()}_${cleanName}`);
    }
  }),
  limits: {
    fileSize: 200 * 1024 * 1024 // 200 MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedExtensions = ['.mp3', '.wav', '.aac', '.m4a', '.mp4', '.webm', '.ogg'];
    const allowedMimeTypes = [
      'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 
      'audio/aac', 'audio/x-aac', 'audio/m4a', 'audio/x-m4a',
      'audio/mp4', 'video/mp4', 'application/octet-stream',
      'audio/webm', 'audio/ogg', 'video/webm'
    ];
    
    const ext = path.extname(file.originalname).toLowerCase();
    const isAllowedExt = allowedExtensions.includes(ext);
    const isAllowedMime = allowedMimeTypes.includes(file.mimetype) || file.mimetype.startsWith('audio/');
    
    if (isAllowedExt || isAllowedMime) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file format. Supported: ${allowedExtensions.join(', ')}`));
    }
  }
});

// Create uploads/ and transcripts/ directories on boot
storageService.ensureDirectoriesExist();

// ==========================================
// API ROUTES
// ==========================================

/**
 * GET /api/health
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

/**
 * GET /api/meetings
 * Lists all processed meeting sessions.
 */
app.get('/api/meetings', (req, res) => {
  try {
    const meetings = db.getMeetings();
    res.json({ success: true, meetings });
  } catch (err: any) {
    console.error('Error listing meetings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/meeting/:id
 * Retrieves full details for a single meeting session.
 */
app.get('/api/meeting/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid meeting ID.' });
    }
    
    const meeting = db.getMeeting(id);
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting session not found.' });
    }
    
    const segments = db.getSegments(id);
    res.json({ success: true, meeting, segments });
  } catch (err: any) {
    console.error('Error fetching meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/meeting/:id
 * Removes a meeting session metadata and associated media & transcript files.
 */
app.delete('/api/meeting/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid meeting ID.' });
    }
    
    const meeting = db.getMeeting(id);
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting not found.' });
    }
    
    // Delete local physical audio file and transcript files
    storageService.deleteMeetingFiles(id, meeting.filename);
    
    // Delete database records
    const deleted = db.deleteMeeting(id);
    
    res.json({ success: deleted });
  } catch (err: any) {
    console.error('Error deleting meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/download-archive
 * Serves the full downloadable backup archive (focusflow_project.tar.gz) of the project.
 */
app.get('/api/download-archive', (req, res) => {
  res.status(410).json({ success: false, error: 'Project archive download feature has been removed.' });
});

/**
 * POST /api/transcribe
 * Uploads an audio file, transcribes it via Faster-Whisper pipeline, 
 * synthesizes intelligence, and stores results in DB.
 */
app.post('/api/transcribe', (req, res) => {
  upload.single('audio')(req, res, async (err) => {
    // Handle upload size/type errors from Multer
    if (err) {
      console.error('[Upload Error]', err.message);
      return res.status(400).json({ success: false, error: err.message });
    }
    
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No audio file uploaded.' });
    }
    
    const uploadedFile = req.file;
    console.log(`[Upload Completed] Filename: ${uploadedFile.filename}, Size: ${(uploadedFile.size / 1024 / 1024).toFixed(2)} MB`);
    
    try {
      // 1. Run Audio Transcription (Whisper Pipeline)
      console.log('[Transcription Started] Calling WhisperService...');
      const transcriptData = await whisperService.transcribe(uploadedFile.path, uploadedFile.mimetype);
      
      // 2. Synthesize Intelligence (Summary, Action Items, Decisions, Sentiment, Keywords)
      console.log('[AI Analysis Started] Calling LLMService...');
      const analysisData = await llmService.analyzeTranscript(transcriptData.transcript);
      
      // 3. Store Meeting Metadata and Create DB record
      const cleanTitle = path.parse(uploadedFile.originalname).name
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase());
        
      const newMeeting = db.createMeeting({
        title: cleanTitle,
        filename: uploadedFile.filename,
        duration: Math.round(transcriptData.duration),
        language: transcriptData.language,
        summary: analysisData.summary,
        action_items: analysisData.action_items,
        decisions: analysisData.decisions,
        sentiment: analysisData.sentiment,
        keywords: analysisData.keywords,
        is_simulated: !!transcriptData.is_simulated
      });
      
      // 4. Save segments and link to meeting ID
      const segmentsToCreate = transcriptData.segments.map(seg => ({
        meeting_id: newMeeting.id,
        timestamp_start: seg.start,
        timestamp_end: seg.end,
        text: seg.text,
        speaker: seg.speaker || "Speaker 1"
      }));
      const createdSegments = db.createSegments(segmentsToCreate);
      
      // 5. Store physical file backups inside transcripts folder
      storageService.saveTranscript(newMeeting.id, transcriptData.transcript, createdSegments);
      
      // 6. Return response to UI (deleting raw audio in cloud/prod if needed, 
      // but keeping it local for playback support in dev)
      res.json({
        success: true,
        meeting_id: newMeeting.id,
        language: newMeeting.language,
        duration: newMeeting.duration,
        transcript: transcriptData.transcript,
        segments: createdSegments,
        is_simulated: newMeeting.is_simulated,
        analysis: {
          summary: newMeeting.summary,
          action_items: newMeeting.action_items,
          decisions: newMeeting.decisions,
          sentiment: newMeeting.sentiment,
          keywords: newMeeting.keywords
        }
      });
      
    } catch (processError: any) {
      console.error('[Transcription/Processing Failed]', processError);
      
      // Try to clean up uploaded file if processing crashed entirely
      try {
        fs.unlinkSync(uploadedFile.path);
      } catch {}
      
      res.status(500).json({ success: false, error: processError.message || 'Failed to process meeting audio.' });
    }
  });
});

/**
 * GET /api/extension/download
 * Generates and downloads a complete Manifest V3 Chrome Extension package.
 */
app.get('/api/extension/download', async (req, res) => {
  res.status(410).json({ success: false, error: 'Chrome extension feature has been removed.' });
  return;
  try {
    const zip: any = {};

    // Resolve current server origin
    const protocol = req.headers['x-forwarded-proto'] === 'https' || req.secure ? 'https' : 'http';
    const hostHeader = req.get('host') || 'localhost:3000';
    const defaultHost = `${protocol}://${hostHeader}`;

    // 1. manifest.json
    zip.file('manifest.json', JSON.stringify({
      manifest_version: 3,
      name: "FocusFlow Webinar Companion",
      version: "1.1.0",
      description: "Directly capture live webinar browser audio and bookmarks, then instantly compile study notes, quizzes, and flashcards.",
      permissions: [
        "tabCapture",
        "activeTab",
        "storage",
        "notifications",
        "sidePanel",
        "offscreen"
      ],
      host_permissions: [
        "<all_urls>"
      ],
      action: {
        "default_title": "FocusFlow Companion"
      },
      side_panel: {
        "default_path": "sidepanel.html"
      },
      background: {
        "service_worker": "background.js"
      }
    }, null, 2));

    // 2. background.js
    zip.file('background.js', `// background.js - Orchestrate offscreen document tab capture and state forwarding
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

let pendingCapture = null;

// Listener for messages from Side Panel or Offscreen Document
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "START_RECORDING") {
    startRecordingFlow(message.streamId, message.host, message.title);
    sendResponse({ success: true });
  } else if (message.action === "STOP_RECORDING") {
    stopRecordingFlow();
    sendResponse({ success: true });
  } else if (message.action === "OFFSCREEN_READY") {
    if (pendingCapture) {
      sendResponse({
        startCapture: true,
        streamId: pendingCapture.streamId,
        host: pendingCapture.host,
        title: pendingCapture.title
      });
      pendingCapture = null;
    } else {
      sendResponse({ startCapture: false });
    }
  } else if (message.action === "RECORDING_STARTED") {
    chrome.storage.local.set({ isRecording: true, recordingStartTime: Date.now() });
    chrome.runtime.sendMessage({ action: "RECORDING_STARTED" });
    sendResponse({ success: true });
  } else if (message.action === "RECORDING_ERROR") {
    chrome.storage.local.set({ isRecording: false });
    chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: message.error });
    sendResponse({ success: true });
  } else if (message.action === "RECORDING_UPLOADING") {
    chrome.runtime.sendMessage({ action: "RECORDING_UPLOADING" });
    sendResponse({ success: true });
  } else if (message.action === "RECORDING_COMPLETE") {
    chrome.storage.local.set({ isRecording: false, activeBookmarks: [] });
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icon.png",
      title: "Synthesis Completed!",
      message: "FocusFlow has compiled your study notes, quizzes, and cards.",
      priority: 2
    });
    chrome.runtime.sendMessage({
      action: "RECORDING_COMPLETE",
      meetingId: message.meetingId,
      host: message.host
    });
    sendResponse({ success: true });
  }
  return true;
});

async function startRecordingFlow(streamId, host, title) {
  try {
    console.log("Stream ID received:", streamId);
    pendingCapture = { streamId, host, title };

    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT']
    });

    if (existingContexts.length === 0) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['USER_MEDIA'],
        justification: 'Capture tab audio stream for real-time transcription and recording.'
      });
    } else {
      chrome.runtime.sendMessage({
        action: "START_OFFSCREEN_CAPTURE",
        streamId: streamId,
        host: host,
        title: title
      });
      pendingCapture = null;
    }
  } catch (err) {
    console.error("Recording Error:", err);
    chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: err.message });
  }
}

async function stopRecordingFlow() {
  try {
    chrome.runtime.sendMessage({ action: "STOP_OFFSCREEN_CAPTURE" });
    
    // Close the offscreen document after a brief pause to let it finish uploading
    setTimeout(async () => {
      const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT']
      });
      if (existingContexts.length > 0) {
        await chrome.offscreen.closeDocument();
      }
    }, 2000);
  } catch (err) {
    console.error("Failed to stop offscreen capture gracefully:", err);
  }
}`);

    // 3. popup.html
    zip.file('popup.html', `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      width: 280px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 16px;
      background: #09090b;
      color: #f4f4f5;
      margin: 0;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .logo {
      width: 24px;
      height: 24px;
      background: linear-gradient(135deg, #8b5cf6, #6366f1);
      border-radius: 6px;
    }
    h3 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.025em;
    }
    p {
      font-size: 12px;
      color: #a1a1aa;
      line-height: 1.5;
      margin: 0 0 16px 0;
    }
    .btn {
      width: 100%;
      background: #7c3aed;
      color: white;
      border: none;
      padding: 10px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
      transition: background 0.2s;
    }
    .btn:hover {
      background: #6d28d9;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo"></div>
    <h3>FocusFlow Companion</h3>
  </div>
  <p>To record and transcribe a webinar with smart note-taking, open the FocusFlow Side Panel.</p>
  <button class="btn" id="openPanelBtn">Open Side Panel</button>
  <script>
    document.getElementById('openPanelBtn').addEventListener('click', async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (tab) {
        await chrome.sidePanel.open({ tabId: tab.id });
        window.close();
      }
    });
  </script>
</body>
</html>`);

    // 4. sidepanel.html
    zip.file('sidepanel.html', `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 16px;
      background: #09090b;
      color: #f4f4f5;
      margin: 0;
      display: flex;
      flex-direction: column;
      height: 100vh;
      box-sizing: border-box;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 10px;
      border-bottom: 1px solid #1f1f23;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .logo {
      width: 28px;
      height: 28px;
      background: linear-gradient(135deg, #8b5cf6, #6366f1);
      border-radius: 8px;
    }
    h2 {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.025em;
    }
    .domain-pill {
      font-size: 11px;
      color: #a1a1aa;
      background: #18181b;
      padding: 4px 10px;
      border-radius: 20px;
      border: 1px solid #27272a;
      display: inline-block;
      margin-bottom: 16px;
      font-family: monospace;
    }
    .control-box {
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 16px;
      text-align: center;
    }
    .timer {
      font-size: 32px;
      font-weight: 700;
      font-family: monospace;
      color: #f4f4f5;
      margin-bottom: 12px;
    }
    .status-msg {
      font-size: 11px;
      color: #71717a;
      margin-bottom: 14px;
    }
    .btn {
      width: 100%;
      background: #7c3aed;
      color: white;
      border: none;
      padding: 10px 14px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: background 0.2s;
    }
    .btn:hover {
      background: #6d28d9;
    }
    .btn-stop {
      background: #ef4444;
    }
    .btn-stop:hover {
      background: #dc2626;
    }
    .btn-secondary {
      background: transparent;
      border: 1px solid #27272a;
      color: #d4d4d8;
    }
    .btn-secondary:hover {
      background: #18181b;
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #71717a;
      margin-bottom: 8px;
    }
    .bookmarks-container {
      flex: 1;
      overflow-y: auto;
      margin-bottom: 16px;
      border: 1px solid #27272a;
      background: #09090b;
      border-radius: 8px;
      padding: 8px;
    }
    .bookmark-item {
      font-size: 11px;
      padding: 6px 8px;
      border-bottom: 1px solid #1f1f23;
      display: flex;
      justify-content: space-between;
      color: #d4d4d8;
    }
    .bookmark-time {
      font-weight: bold;
      color: #fbbf24;
      font-family: monospace;
    }
    .config-box {
      margin-top: auto;
      background: #18181b;
      border-radius: 12px;
      padding: 12px;
      border: 1px solid #27272a;
    }
    .config-label {
      font-size: 10px;
      color: #71717a;
      display: block;
      margin-bottom: 4px;
    }
    .config-input {
      width: 100%;
      background: #09090b;
      border: 1px solid #27272a;
      color: #f4f4f5;
      padding: 6px 8px;
      border-radius: 6px;
      font-size: 11px;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo"></div>
    <div>
      <h2>Webinar Study Companion</h2>
    </div>
  </div>

  <div id="domainContainer" class="domain-pill">detecting webinar page...</div>

  <div class="control-box">
    <div class="timer" id="timerDisplay">00:00</div>
    <div class="status-msg" id="statusMessage">Ready to record live audio stream.</div>
    <button class="btn" id="recordBtn">Start Recording</button>
  </div>

  <div class="section-title">⭐ Smart Bookmarks</div>
  <div style="display: flex; gap: 6px; margin-bottom: 8px;">
    <input type="text" class="config-input" id="bookmarkInput" placeholder="Add study note at current second...">
    <button class="btn btn-secondary" id="addBookmarkBtn" style="width: auto; padding: 6px 12px; font-size: 11px;">Add</button>
  </div>
  <div class="bookmarks-container" id="bookmarksList">
    <div style="text-align: center; color: #52525b; font-size: 11px; padding: 12px;">No bookmarks added yet.</div>
  </div>

  <div class="config-box">
    <label class="config-label">FocusFlow Host Address</label>
    <input type="text" class="config-input" id="hostInput" value="${defaultHost}">
  </div>

  <script src="sidepanel.js"></script>
</body>
</html>`);

    // 5. sidepanel.js
    zip.file('sidepanel.js', `let recordingStartTime = 0;
let timerInterval = null;
let activeBookmarks = [];
let isRecording = false;

// DOM Elements
const timerDisplay = document.getElementById('timerDisplay');
const statusMessage = document.getElementById('statusMessage');
const recordBtn = document.getElementById('recordBtn');
const domainContainer = document.getElementById('domainContainer');
const bookmarkInput = document.getElementById('bookmarkInput');
const addBookmarkBtn = document.getElementById('addBookmarkBtn');
const bookmarksList = document.getElementById('bookmarksList');
const hostInput = document.getElementById('hostInput');

// Initialize configuration and restore state
chrome.storage.local.get(['focusFlowHost', 'isRecording', 'recordingStartTime', 'activeBookmarks'], (result) => {
  if (result.focusFlowHost) {
    hostInput.value = result.focusFlowHost;
  } else {
    hostInput.value = '${defaultHost}';
    // Attempt to set current window origin if it's running FocusFlow
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (tab && tab.url && (tab.url.includes('localhost') || tab.url.includes('run.app'))) {
        try {
          const origin = new URL(tab.url).origin;
          hostInput.value = origin;
          chrome.storage.local.set({ focusFlowHost: origin });
        } catch {}
      }
    });
  }

  if (result.activeBookmarks) {
    activeBookmarks = result.activeBookmarks;
    renderBookmarks();
  }

  if (result.isRecording) {
    isRecording = true;
    recordingStartTime = result.recordingStartTime || Date.now();
    startTimer();
    recordBtn.textContent = "Stop Recording";
    recordBtn.classList.add('btn-stop');
    statusMessage.textContent = "🔴 Recording live tab audio and speakers...";
  }
});

// Update host address on change
hostInput.addEventListener('input', () => {
  chrome.storage.local.set({ focusFlowHost: hostInput.value.trim() });
});

// Automatically detect host page domain
async function detectDomain() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url) {
    try {
      const urlObj = new URL(tab.url);
      domainContainer.textContent = \`Target: \${urlObj.hostname}\`;
    } catch {
      domainContainer.textContent = "Webpage detected";
    }
  } else {
    domainContainer.textContent = "Standby - Open web page";
  }
}
detectDomain();

// Update display timers
function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    const elapsedMs = Date.now() - recordingStartTime;
    const totalSecs = Math.floor(elapsedMs / 1000);
    const mins = Math.floor(totalSecs / 60).toString().padStart(2, '0');
    const secs = (totalSecs % 60).toString().padStart(2, '0');
    timerDisplay.textContent = \`\${mins}:\${secs}\`;
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerDisplay.textContent = "00:00";
}

// Toggle recording state
recordBtn.addEventListener('click', async () => {
  if (isRecording) {
    recordBtn.disabled = true;
    try {
      statusMessage.textContent = "Requesting capture engine shutdown...";
      chrome.runtime.sendMessage({ action: "STOP_RECORDING" });
    } finally {
      recordBtn.disabled = false;
    }
  } else {
    recordBtn.disabled = true;
    try {
      statusMessage.textContent = "Requesting tab capture permission...";
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        statusMessage.textContent = "Error: No active tab found. Open a web page first.";
        recordBtn.disabled = false;
        return;
      }

      if (tab.url && (
        tab.url.startsWith("chrome://") || 
        tab.url.startsWith("chrome-extension://") || 
        tab.url.startsWith("about:") ||
        tab.url.startsWith("edge://") ||
        tab.url.startsWith("view-source:")
      )) {
        statusMessage.textContent = "⚠️ Error: Chrome security restricts recording chrome:// or system pages. Navigate to a real website first!";
        recordBtn.disabled = false;
        return;
      }

      chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (streamId) => {
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError.message);
          const errorMsg = chrome.runtime.lastError.message || "";
          if (errorMsg.includes("activeTab") || errorMsg.includes("invoked") || errorMsg.includes("captured") || errorMsg.includes("restricted")) {
            statusMessage.innerHTML = '<div style="text-align: left; background: #1c1917; padding: 12px; border-radius: 8px; border: 1px solid rgba(239, 68, 68, 0.4); margin-top: 8px; font-size: 11px; color: #e4e4e7; line-height: 1.4;"><strong style="color: #f87171; display: block; margin-bottom: 6px;">⚠️ Tab Capture Blocked</strong>To capture webinar audio, please follow these steps:<ol style="margin: 6px 0 0 0; padding-left: 14px;"><li style="margin-bottom: 4px;">Navigate to a real web page (like YouTube or Zoom) first. You cannot record chrome:// pages or blank tabs.</li><li style="margin-bottom: 4px;">Click the <b>FocusFlow Companion Icon</b> in your Chrome toolbar to grant audio capture permission to this tab.</li><li><b>Alternative:</b> Go to <span style="color: #a78bfa; font-family: monospace;">chrome://extensions</span>, click <b>Details</b> on FocusFlow Companion, and set <b>Site access</b> to <b>"On all sites"</b>.</li></ol></div>';
          } else {
            statusMessage.textContent = "Error: " + errorMsg;
          }
          recordBtn.disabled = false;
          return;
        }
        if (!streamId) {
          statusMessage.textContent = "Error: Tab audio capture failed. Ensure permissions are set.";
          recordBtn.disabled = false;
          return;
        }

        statusMessage.textContent = "Booting Offscreen capture engine...";
        chrome.runtime.sendMessage({ 
          action: "START_RECORDING", 
          streamId: streamId, 
          host: hostInput.value.trim(),
          title: tab.title || "Webinar Recording"
        });
      });
    } catch (err) {
      console.error(err);
      recordBtn.disabled = false;
    }
  }
});

// Listener for capture updates from offscreen document/background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "RECORDING_STARTED") {
    isRecording = true;
    recordingStartTime = Date.now();
    startTimer();
    recordBtn.textContent = "Stop Recording";
    recordBtn.classList.add('btn-stop');
    recordBtn.disabled = false;
    statusMessage.textContent = "🔴 Recording live tab audio and speakers...";
  } else if (message.action === "RECORDING_ERROR") {
    isRecording = false;
    stopTimer();
    recordBtn.textContent = "Start Recording";
    recordBtn.classList.remove('btn-stop');
    recordBtn.disabled = false;
    statusMessage.textContent = \`⚠️ Error: \${message.error}\`;
  } else if (message.action === "RECORDING_UPLOADING") {
    statusMessage.textContent = "Saving and packaging webinar audio...";
  } else if (message.action === "RECORDING_COMPLETE") {
    isRecording = false;
    stopTimer();
    recordBtn.textContent = "Start Recording";
    recordBtn.classList.remove('btn-stop');
    recordBtn.disabled = false;
    statusMessage.textContent = "✅ Synthesis complete! Opening study guide...";
    
    activeBookmarks = [];
    chrome.storage.local.set({ activeBookmarks: [] });
    renderBookmarks();

    const workspaceUrl = \`\${message.host}/?webinarId=\${message.meetingId}\`;
    chrome.tabs.create({ url: workspaceUrl });
  }
});

// Bookmark handling
addBookmarkBtn.addEventListener('click', () => {
  const note = bookmarkInput.value.trim();
  if (!note) return;
  
  const elapsedMs = isRecording ? Date.now() - recordingStartTime : 0;
  const totalSecs = Math.floor(elapsedMs / 1000);
  const mins = Math.floor(totalSecs / 60).toString().padStart(2, '0');
  const secs = (totalSecs % 60).toString().padStart(2, '0');
  const timestamp = \`\${mins}:\${secs}\`;

  activeBookmarks.push({ timestamp, note });
  bookmarkInput.value = '';
  chrome.storage.local.set({ activeBookmarks });
  renderBookmarks();
});

function renderBookmarks() {
  if (activeBookmarks.length === 0) {
    bookmarksList.innerHTML = \`<div style="text-align: center; color: #52525b; font-size: 11px; padding: 12px;">No bookmarks added yet.</div>\`;
    return;
  }
  
  bookmarksList.innerHTML = activeBookmarks.map(b => \`
    <div class="bookmark-item">
      <span class="bookmark-time">\${b.timestamp}</span>
      <span>\${b.note}</span>
    </div>
  \`).join('');
}
`);

    // 6. offscreen.html
    zip.file('offscreen.html', `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>FocusFlow Audio Capture</title>
  <script src="offscreen.js"></script>
</head>
<body>
  <h3>Webinar audio capture container is live.</h3>
</body>
</html>`);

    // 7. offscreen.js
    zip.file('offscreen.js', `let mediaRecorder = null;
let audioChunks = [];
let audioContext = null;
let streamSource = null;
let localStream = null;

// Register listeners first
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "START_OFFSCREEN_CAPTURE") {
    startOffscreenRecording(message.streamId, message.host, message.title);
    sendResponse({ success: true });
  } else if (message.action === "STOP_OFFSCREEN_CAPTURE") {
    stopOffscreenRecording();
    sendResponse({ success: true });
  }
  return true;
});

// Then broadcast availability and handle direct launch response
chrome.runtime.sendMessage({ action: "OFFSCREEN_READY" }, (response) => {
  if (response && response.startCapture) {
    startOffscreenRecording(response.streamId, response.host, response.title);
  }
});

async function startOffscreenRecording(streamId, host, title) {
  try {
    console.log("Starting offscreen capture:", streamId);
    audioChunks = [];
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId
        }
      },
      video: false
    });

    try {
      audioContext = new AudioContext();
      streamSource = audioContext.createMediaStreamSource(localStream);
      streamSource.connect(audioContext.destination);
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
    } catch (err) {
      console.error("Local audio loopback error:", err);
    }

    mediaRecorder = new MediaRecorder(localStream);
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      await uploadAudio(audioBlob, host, title);
    };

    mediaRecorder.start();
    chrome.runtime.sendMessage({ action: "RECORDING_STARTED" });
  } catch (err) {
    console.error("Recording Error:", err);
    chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: "Media Access Failed: " + err.message });
  }
}

function stopOffscreenRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
  }
  if (audioContext) {
    audioContext.close();
  }
}

async function uploadAudio(audioBlob, host, title) {
  chrome.runtime.sendMessage({ action: "RECORDING_UPLOADING" });

  const cleanTitle = title ? title.replace(/[^a-zA-Z0-9 ]/g, "") : "Recorded Webinar";
  const formData = new FormData();
  formData.append("audio", audioBlob, \`\${cleanTitle}.webm\`);

  const url = \`\${host}/api/transcribe\`;

  try {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30000);

    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      signal: controller.signal
    });

    if (response.ok) {
      const data = await response.json();
      if (data.success && data.meeting_id) {
        chrome.runtime.sendMessage({ action: "RECORDING_COMPLETE", meetingId: data.meeting_id, title: cleanTitle, host: host });
      } else {
        chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: data.error || "Server processing failed" });
      }
    } else {
      chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: \`Upload status error: \${response.status}\` });
    }
  } catch (err) {
    console.error("Recording Error:", err);
    chrome.runtime.sendMessage({ action: "RECORDING_ERROR", error: "Failed to connect to FocusFlow backend: " + err.message });
  }
}`);

    // Create a simple base64 PNG icon inside JSZip (standard solid color blocks)
    const iconBase64 = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAMUlEQVQ4T2NkYGA4wEABYGJgYPhPof8YGBgYGJHFRg0YNGDQgEEDBg0YNGDQgEEDBi0AAMreEAPU90G4AAAAAElFTkSuQmCC";
    zip.file('icon.png', iconBase64, { base64: true });

    const content = await zip.generateAsync({ type: 'nodebuffer' });
    
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename=focusflow_webinar_companion.zip');
    res.send(content);

  } catch (err: any) {
    console.error('Failed to bundle extension zip:', err);
    res.status(500).send(`Failed to generate extension bundle: ${err.message}`);
  }
});

/**
 * POST /api/extension/upload
 * Creates a brand-new webinar study guide from the Chrome Extension simulation or uploads.
 */
app.post('/api/extension/upload', async (req, res) => {
  res.status(410).json({ success: false, error: 'Chrome extension feature has been removed.' });
  return;
  try {
    const { title, transcript, segments, bookmarks, slides } = req.body;
    
    if (!transcript) {
      return res.status(400).json({ success: false, error: 'Transcript content is required.' });
    }
    
    // 1. Analyze the transcript using Gemini / LLMService
    console.log('[Extension Upload] Analyzing transcript with LLMService...');
    const analysisData = await llmService.analyzeTranscript(transcript);
    
    // 2. If bookmarks are provided, let's merge or append them to the timeline / highlights
    if (bookmarks && bookmarks.length > 0) {
      // Add custom timeline bookmarks
      const customTimeline = bookmarks.map((b: any) => ({
        timestamp: b.timestamp,
        label: `⭐ Bookmark: ${b.note}`
      }));
      analysisData.timeline = [...customTimeline, ...(analysisData.timeline || [])];
      
      // Also add custom highlights
      const customHighlights = bookmarks.map((b: any) => ({
        title: `Bookmark at ${b.timestamp}`,
        content: b.note,
        type: 'idea' as const
      }));
      analysisData.learning_highlights = [...customHighlights, ...(analysisData.learning_highlights || [])];
    }
    
    // 3. Create a brand new meeting/webinar session
    const newMeeting = db.createMeeting({
      title: title || 'Recorded Webinar Session',
      filename: 'extension_recording.mp3', // dummy name
      duration: Math.round(segments && segments.length > 0 ? (segments[segments.length - 1].timestamp_end || 60) : 60),
      language: 'en',
      summary: analysisData.summary,
      action_items: analysisData.action_items,
      decisions: analysisData.decisions,
      sentiment: analysisData.sentiment,
      keywords: analysisData.keywords,
      is_simulated: true,
      
      // Webinar specific properties
      overview: analysisData.overview,
      chapters: analysisData.chapters,
      key_concepts: analysisData.key_concepts,
      technical_terms: analysisData.technical_terms,
      timeline: analysisData.timeline,
      important_quotes: analysisData.important_quotes,
      important_numbers: analysisData.important_numbers,
      learning_highlights: analysisData.learning_highlights,
      speaker_insights: analysisData.speaker_insights,
      questions_asked: analysisData.questions_asked,
      faqs: analysisData.faqs,
      quiz: analysisData.quiz,
      flashcards: analysisData.flashcards,
      resources_mentioned: analysisData.resources_mentioned,
      topic_detection: analysisData.topic_detection,
      sentiment_analysis: analysisData.sentiment_analysis
    });
    
    // 4. Save segments and link to meeting ID
    const segmentsToCreate = (segments || []).map((seg: any) => ({
      meeting_id: newMeeting.id,
      timestamp_start: seg.timestamp_start,
      timestamp_end: seg.timestamp_end,
      text: seg.text,
      speaker: seg.speaker || 'Speaker 1'
    }));
    const createdSegments = db.createSegments(segmentsToCreate);
    
    // Save transcript locally
    storageService.saveTranscript(newMeeting.id, transcript, createdSegments);
    
    res.json({
      success: true,
      meeting_id: newMeeting.id
    });
  } catch (err: any) {
    console.error('Error handling extension upload:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/meeting/:id/chat
 * Meeting-specific Chat bot (RAG)
 */
app.post('/api/meeting/:id/chat', async (req, res) => {
  try {
    const meetingId = parseInt(req.params.id, 10);
    if (isNaN(meetingId)) {
      return res.status(400).json({ success: false, error: 'Invalid meeting ID.' });
    }
    
    const { message, history } = req.body;
    if (!message) {
      return res.status(400).json({ success: false, error: 'Message content is required.' });
    }
    
    const meeting = db.getMeeting(meetingId);
    if (!meeting) {
      return res.status(404).json({ success: false, error: 'Meeting not found.' });
    }
    
    const segments = db.getSegments(meetingId);
    const fullTranscript = segments.map(s => `[${s.speaker || 'Speaker'} ${s.timestamp_start}s-${s.timestamp_end}s]: ${s.text}`).join('\n');
    
    const chatHistory = history || [];
    const response = await llmService.chatWithMeeting(fullTranscript, chatHistory, message);
    
    res.json({ success: true, response });
  } catch (err: any) {
    console.error('Error in meeting chat:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/audio/:filename
 * Serves uploaded audio files for playback in the media player.
 */
app.get('/api/audio/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = storageService.getUploadPath(filename);
  
  if (fs.existsSync(filePath)) {
    // Correctly set content-type header
    const ext = path.extname(filename).toLowerCase();
    let mime = 'audio/mpeg';
    if (ext === '.wav') mime = 'audio/wav';
    else if (ext === '.aac') mime = 'audio/aac';
    else if (ext === '.m4a') mime = 'audio/x-m4a';
    else if (ext === '.mp4') mime = 'video/mp4';
    
    res.setHeader('Content-Type', mime);
    res.sendFile(filePath);
  } else {
    res.status(404).send('Audio file not found.');
  }
});

// ==========================================
// LIVE TRANSCRIPTION ENDPOINT
// ==========================================

/**
 * POST /api/live-transcribe
 * HTTP fallback for streaming audio chunks
 */
app.post('/api/live-transcribe', upload.single('audio'), async (req, res) => {
  try {
    const file = req.file;
    const language = req.body.language || 'en';
    
    if (!file) {
      return res.status(400).json({ success: false, error: 'No audio chunk uploaded.' });
    }
    
    const provider = liveTranscriptionService.getProvider();
    const buffer = fs.readFileSync(file.path);
    
    // Clean up temporary chunk file
    try {
      fs.unlinkSync(file.path);
    } catch {}
    
    const result = await provider.transcribeChunk(buffer, file.mimetype, language);
    
    res.json({
      success: true,
      text: result.text,
      confidence: result.confidence,
      provider: provider.name
    });
  } catch (err: any) {
    console.error('[LiveTranscribe] Chunk transcription failed:', err);
    res.status(500).json({ success: false, error: err.message || 'Error transcribing live chunk.' });
  }
});

// ==========================================
// VITE DEV SERVER / PRODUCTION SERVING
// ==========================================

import { createServer as createHttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';

async function start() {
  const server = createHttpServer(app);

  // Setup WebSocket Server for Live Real-Time Transcription
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;
    if (pathname === '/ws/live-transcribe') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    console.log('[WebSocket] Client connected for live real-time speech-to-text.');
    let selectedLanguage = 'en';

    ws.on('message', async (message, isBinary) => {
      try {
        const provider = liveTranscriptionService.getProvider();

        if (!isBinary) {
          // It's a text message (JSON config or base64 audio payload)
          const dataStr = message.toString();
          if (dataStr.trim().startsWith('{')) {
            const parsed = JSON.parse(dataStr);
            
            if (parsed.type === 'config') {
              selectedLanguage = parsed.language || 'en';
              console.log(`[WebSocket] Configured language to: ${selectedLanguage}`);
              ws.send(JSON.stringify({ type: 'status', message: `Language updated to ${selectedLanguage}` }));
              return;
            }
            
            if (parsed.type === 'audio' && parsed.data) {
              const audioBuffer = Buffer.from(parsed.data, 'base64');
              const mimeType = parsed.mimeType || 'audio/webm';
              const result = await provider.transcribeChunk(audioBuffer, mimeType, selectedLanguage);
              ws.send(JSON.stringify({
                type: 'transcript',
                text: result.text,
                confidence: result.confidence || 0.95,
                provider: provider.name
              }));
              return;
            }
          }
        } else {
          // Binary audio chunk (default: webm)
          const audioBuffer = message as Buffer;
          const result = await provider.transcribeChunk(audioBuffer, 'audio/webm', selectedLanguage);
          ws.send(JSON.stringify({
            type: 'transcript',
            text: result.text,
            confidence: result.confidence || 0.95,
            provider: provider.name
          }));
        }
      } catch (wsErr: any) {
        console.error('[WebSocket] Error processing message:', wsErr);
        ws.send(JSON.stringify({ type: 'error', error: wsErr.message || 'Internal transcription error.' }));
      }
    });

    ws.on('close', () => {
      console.log('[WebSocket] Client disconnected from live speech-to-text.');
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[FocusFlow] Full-Stack Server with WebSockets running on port ${PORT}`);
    console.log(`[FocusFlow] Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

start().catch((err) => {
  console.error('[FocusFlow] Failed to start custom server:', err);
});
