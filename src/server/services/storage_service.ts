import fs from 'fs';
import path from 'path';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const TRANSCRIPTS_DIR = path.join(process.cwd(), 'transcripts');

export class StorageService {
  constructor() {
    this.ensureDirectoriesExist();
  }

  ensureDirectoriesExist() {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    if (!fs.existsSync(TRANSCRIPTS_DIR)) {
      fs.mkdirSync(TRANSCRIPTS_DIR, { recursive: true });
    }
  }

  /**
   * Sanitizes a filename to prevent path traversal attacks.
   */
  sanitizeFilename(filename: string): string {
    const parsed = path.parse(filename);
    const cleanName = parsed.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanExt = parsed.ext.replace(/[^a-zA-Z0-9.]/g, '');
    return `${cleanName}${cleanExt}`;
  }

  getUploadPath(filename: string): string {
    const clean = this.sanitizeFilename(filename);
    return path.join(UPLOADS_DIR, clean);
  }

  getTranscriptPath(meetingId: number, format: 'txt' | 'json' = 'txt'): string {
    return path.join(TRANSCRIPTS_DIR, `meeting_${meetingId}.${format}`);
  }

  saveTranscript(meetingId: number, text: string, segments: any[]) {
    this.ensureDirectoriesExist();
    
    // Save plain text transcript
    const txtPath = this.getTranscriptPath(meetingId, 'txt');
    fs.writeFileSync(txtPath, text, 'utf8');
    
    // Save structured JSON transcript
    const jsonPath = this.getTranscriptPath(meetingId, 'json');
    fs.writeFileSync(jsonPath, JSON.stringify(segments, null, 2), 'utf8');
  }

  getTranscriptContent(meetingId: number, format: 'txt' | 'json' = 'txt'): string | null {
    const filePath = this.getTranscriptPath(meetingId, format);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf8');
    }
    return null;
  }

  deleteUploadedFile(filename: string) {
    const filePath = this.getUploadPath(filename);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
        console.log(`Deleted temporary upload: ${filename}`);
      } catch (err) {
        console.error(`Failed to delete temporary file ${filename}:`, err);
      }
    }
  }

  deleteMeetingFiles(meetingId: number, filename?: string) {
    if (filename) {
      this.deleteUploadedFile(filename);
    }
    
    const txtPath = this.getTranscriptPath(meetingId, 'txt');
    if (fs.existsSync(txtPath)) {
      try { fs.unlinkSync(txtPath); } catch {}
    }
    
    const jsonPath = this.getTranscriptPath(meetingId, 'json');
    if (fs.existsSync(jsonPath)) {
      try { fs.unlinkSync(jsonPath); } catch {}
    }
  }
}

export const storageService = new StorageService();
