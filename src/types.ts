export interface WebinarOverview {
  main_topic: string;
  learning_objective: string;
  target_audience: string;
  overall_takeaway: string;
}

export interface WebinarChapter {
  heading: string;
  timestamp: string;
  explanation: string;
  key_insights: string[];
}

export interface KeyConcept {
  concept: string;
  definition: string;
  real_world_application: string;
  why_it_matters: string;
}

export interface TechnicalTerm {
  term: string;
  definition: string;
  context: string;
  example_usage: string;
}

export interface WebinarTimelineItem {
  timestamp: string;
  label: string;
}

export interface ImportantQuote {
  quote: string;
  speaker: string;
  timestamp: string;
}

export interface ImportantNumber {
  value: string;
  description: string;
}

export interface LearningHighlight {
  title: string;
  content: string;
  type: 'idea' | 'best_practice' | 'mistake' | 'recommendation';
}

export interface SpeakerInsights {
  main_topics: string[];
  duration_breakdown: Record<string, string>;
  frequently_used_words: string[];
  average_speed?: string;
}

export interface QuestionAsked {
  question: string;
  answer: string;
}

export interface WebinarFAQ {
  question: string;
  answer: string;
}

export interface QuizQuestion {
  question: string;
  type: 'mcq' | 'true_false' | 'fill_in_blank';
  options?: string[];
  answer: string;
  explanation: string;
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface ResourceMentioned {
  name: string;
  category: 'website' | 'book' | 'paper' | 'github' | 'tool' | 'course';
  url?: string;
  description?: string;
}

export interface SentimentAnalysis {
  tone: string;
  score: string;
  breakdown: string;
}

export interface Meeting {
  id: number;
  title: string;
  filename: string;
  duration: number;
  language: string;
  created_at: string;
  summary?: string;
  action_items?: string[];
  decisions?: string[];
  sentiment?: string;
  keywords?: string[];
  is_simulated?: boolean;
  
  // New Webinar Fields
  overview?: WebinarOverview;
  chapters?: WebinarChapter[];
  key_concepts?: KeyConcept[];
  technical_terms?: TechnicalTerm[];
  timeline?: WebinarTimelineItem[];
  important_quotes?: ImportantQuote[];
  important_numbers?: ImportantNumber[];
  learning_highlights?: LearningHighlight[];
  speaker_insights?: SpeakerInsights;
  questions_asked?: QuestionAsked[];
  faqs?: WebinarFAQ[];
  quiz?: QuizQuestion[];
  flashcards?: Flashcard[];
  resources_mentioned?: ResourceMentioned[];
  topic_detection?: string[];
  sentiment_analysis?: SentimentAnalysis;
}

export type Webinar = Meeting;

export interface TranscriptSegment {
  id: number;
  meeting_id: number;
  timestamp_start: number;
  timestamp_end: number;
  text: string;
  speaker?: string;
}

export interface MeetingDetailsResponse {
  success: boolean;
  meeting: Meeting;
  segments: TranscriptSegment[];
}

export interface MeetingsListResponse {
  success: boolean;
  meetings: Meeting[];
}

export interface UploadProgress {
  step: 'idle' | 'uploading' | 'processing' | 'whisper' | 'analyzing' | 'saving' | 'completed' | 'error';
  percentage: number;
  message: string;
}

