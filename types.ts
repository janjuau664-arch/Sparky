export enum GameState {
  HOME = 'HOME',
  LOADING = 'LOADING',
  QUIZ = 'QUIZ',
  REWARD = 'REWARD',
  STATS = 'STATS',
  SETTINGS = 'SETTINGS',
  LEARNING_PLAYER = 'LEARNING_PLAYER',
  COLORING = 'COLORING',
  PUZZLE = 'PUZZLE'
}

export enum QuizMode {
  ALPHABET = 'ALPHABET',
  PICTURE_QUIZ = 'PICTURE_QUIZ'
}

export enum LearningCategory {
  ENGLISH = 'ENGLISH',
  NUMBERS = 'NUMBERS',
  URDU = 'URDU'
}

export type AppLanguage = 'English' | 'Spanish' | 'French';

export interface PuzzlePiece {
  id: number;
  correctIndex: number;
  isPlaced: boolean;
  x: number; // For tray positioning or just tracking
  y: number;
}

export interface QuizItem {
  word: string;
  translatedWord?: string;
  letter?: string;
  explanation?: string; // AI feedback on why it's the correct choice
  options: {
    label: string;
    word: string;
    translatedWord?: string;
  }[];
  imageUrl?: string;
}

export interface ListeningStats {
  english: number;
  numbers: number;
  urdu: number;
}

export interface UserStats {
  stars: number;
  completedQuizzes: number;
  streak: number;
  lastDate?: string;
  learnedWords: string[];
  avatar: string;
  listeningStats: ListeningStats;
  coloringStats: {
    completed: number;
  };
}

export interface AlphabetLevel {
  id: string;
  name: string;
  letters: string[];
  icon: string;
  color: string;
}

export interface ColoringOutline {
  id: string;
  name: string;
  paths: { id: string; d: string; label: string }[];
}