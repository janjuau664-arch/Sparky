import { AlphabetLevel, ColoringOutline } from './types';

export const ALPHABET_LEVELS: AlphabetLevel[] = [
  { id: 'level-1', name: 'A - D', letters: ['A', 'B', 'C', 'D'], icon: '🍎', color: 'bg-orange-400' },
  { id: 'level-2', name: 'E - H', letters: ['E', 'F', 'G', 'H'], icon: '🐘', color: 'bg-blue-400' },
  { id: 'level-3', name: 'I - L', letters: ['I', 'J', 'K', 'L'], icon: '🍦', color: 'bg-green-400' },
  { id: 'level-4', name: 'M - P', letters: ['M', 'N', 'O', 'P'], icon: '🐒', color: 'bg-purple-400' },
  { id: 'level-5', name: 'Q - T', letters: ['Q', 'R', 'S', 'T'], icon: '🌈', color: 'bg-pink-400' },
  { id: 'level-6', name: 'U - Z', letters: ['U', 'V', 'W', 'X', 'Y', 'Z'], icon: '🦓', color: 'bg-red-400' },
];

export const ENGLISH_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

// Updated to explicitly list 1 to 20 as requested
export const NUMBERS = Array.from({ length: 20 }, (_, i) => (i + 1).toString());

export const URDU_ALPHABET = ["ا", "ب", "پ", "ت", "ٹ", "ث", "ج", "چ", "ح", "خ", "د", "ڈ", "ذ", "ر", "ڑ", "ز", "ژ", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ک", "گ", "ل", "م", "ن", "و", "ہ", "ھ", "ء", "ی", "ے"];

export const COLOR_PALETTE = [
  { name: 'Red', value: '#ef4444' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Yellow', value: '#eab308' },
  { name: 'Green', value: '#22c55e' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Pink', value: '#ec4899' },
  { name: 'Brown', value: '#78350f' },
  { name: 'Black', value: '#000000' },
  { name: 'White', value: '#ffffff' },
];

export const COLORING_OUTLINES: ColoringOutline[] = [
  {
    id: 'elephant',
    name: 'Elephant',
    paths: [
      { id: 'body', d: 'M100,150 Q150,100 250,120 Q350,140 380,250 L350,400 L300,400 L320,300 L250,300 L270,400 L220,400 L200,250 Q100,250 100,150 Z', label: 'Body' },
      { id: 'ear', d: 'M120,130 Q60,100 80,200 Q100,280 150,220 Z', label: 'Ear' },
      { id: 'trunk', d: 'M380,250 Q450,270 430,350 Q410,400 380,380', label: 'Trunk' }
    ]
  },
  {
    id: 'tree',
    name: 'Tree',
    paths: [
      { id: 'trunk', d: 'M230,450 L270,450 L260,300 L240,300 Z', label: 'Trunk' },
      { id: 'leaves', d: 'M150,300 Q150,150 250,150 Q350,150 350,300 Q250,350 150,300 Z', label: 'Leaves' }
    ]
  },
  {
    id: 'house',
    name: 'House',
    paths: [
      { id: 'walls', d: 'M150,450 L350,450 L350,250 L150,250 Z', label: 'Walls' },
      { id: 'roof', d: 'M130,250 L250,150 L370,250 Z', label: 'Roof' },
      { id: 'door', d: 'M230,450 L270,450 L270,370 L230,370 Z', label: 'Door' }
    ]
  }
];

export const SUCCESS_MESSAGES = [
  "Good job!",
  "Well done!",
  "Great job!",
  "Superstar!",
  "You got it!"
];

export const RETRY_MESSAGES = [
  "Try again!",
  "Oops! Try again.",
  "Not quite! Try again.",
  "Give it another go!"
];