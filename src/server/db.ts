import fs from 'fs';
import path from 'path';
import { Meeting, TranscriptSegment } from '../types.ts';


interface DBStructure {
  meetings: Meeting[];
  segments: TranscriptSegment[];
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');

// Ensure DB directory and file exist
function initDB(): DBStructure {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  
  if (!fs.existsSync(DB_FILE)) {
    const initialData: DBStructure = { meetings: [], segments: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    return initialData;
  }
  
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Failed to parse database file, resetting:', err);
    const initialData: DBStructure = { meetings: [], segments: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    return initialData;
  }
}

export const db = {
  getData(): DBStructure {
    return initDB();
  },
  
  saveData(data: DBStructure) {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  },
  
  getMeetings(): Meeting[] {
    return this.getData().meetings;
  },
  
  getMeeting(id: number): Meeting | undefined {
    return this.getData().meetings.find(m => m.id === id);
  },
  
  getSegments(meetingId: number): TranscriptSegment[] {
    return this.getData().segments.filter(s => s.meeting_id === meetingId);
  },
  
  createMeeting(meeting: Omit<Meeting, 'id' | 'created_at'>): Meeting {
    const data = this.getData();
    const nextId = data.meetings.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const newMeeting: Meeting = {
      ...meeting,
      id: nextId,
      created_at: new Date().toISOString()
    };
    data.meetings.push(newMeeting);
    this.saveData(data);
    return newMeeting;
  },
  
  updateMeeting(id: number, updates: Partial<Omit<Meeting, 'id' | 'created_at'>>): Meeting | undefined {
    const data = this.getData();
    const index = data.meetings.findIndex(m => m.id === id);
    if (index === -1) return undefined;
    
    data.meetings[index] = {
      ...data.meetings[index],
      ...updates
    };
    this.saveData(data);
    return data.meetings[index];
  },
  
  createSegments(segments: Omit<TranscriptSegment, 'id'>[]): TranscriptSegment[] {
    const data = this.getData();
    let nextId = data.segments.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    
    const newSegments: TranscriptSegment[] = segments.map(seg => ({
      ...seg,
      id: nextId++
    }));
    
    data.segments.push(...newSegments);
    this.saveData(data);
    return newSegments;
  },
  
  deleteMeeting(id: number): boolean {
    const data = this.getData();
    const meetingExists = data.meetings.some(m => m.id === id);
    if (!meetingExists) return false;
    
    data.meetings = data.meetings.filter(m => m.id !== id);
    data.segments = data.segments.filter(s => s.meeting_id !== id);
    this.saveData(data);
    return true;
  }
};
