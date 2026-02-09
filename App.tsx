
import React, { useState, useEffect, useRef } from 'react';
import { GameState, QuizItem, UserStats, AlphabetLevel, QuizMode, AppLanguage, LearningCategory, ListeningStats, ColoringOutline, PuzzlePiece } from './types';
import { ALPHABET_LEVELS, SUCCESS_MESSAGES, RETRY_MESSAGES, ENGLISH_ALPHABET, NUMBERS, URDU_ALPHABET, COLOR_PALETTE, COLORING_OUTLINES } from './constants';
import { generateAlphabetQuiz, generateGeneralQuiz, speakText, stopAllAudio, prefetchAudio, warmupAudio, getAudioContext } from './services/geminiService';
import Button from './components/Button';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.HOME);
  const [quizMode, setQuizMode] = useState<QuizMode>(QuizMode.ALPHABET);
  const [language, setLanguage] = useState<AppLanguage>('English');
  const [learningCategory, setLearningCategory] = useState<LearningCategory | null>(null);
  const [activeItemIndex, setActiveItemIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [isAudioContextSuspended, setIsAudioContextSuspended] = useState(true);
  const playbackTimeoutRef = useRef<number | null>(null);

  // Puzzle State
  const [puzzleImage, setPuzzleImage] = useState<string | null>(null);
  const [puzzleWord, setPuzzleWord] = useState<string>("");
  const [puzzlePieces, setPuzzlePieces] = useState<PuzzlePiece[]>([]);
  const [placedPieces, setPlacedPieces] = useState<(PuzzlePiece | null)[]>([null, null, null, null]);
  const [trayPieces, setTrayPieces] = useState<PuzzlePiece[]>([]);
  
  // Custom Drag/Select State
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [selectedPieceId, setSelectedPieceId] = useState<number | null>(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const boardRef = useRef<HTMLDivElement>(null);

  // Coloring State
  const [currentColor, setCurrentColor] = useState(COLOR_PALETTE[0].value);
  const [selectedOutline, setSelectedOutline] = useState<ColoringOutline>(COLORING_OUTLINES[0]);
  const [filledColors, setFilledColors] = useState<Record<string, string>>({});
  const [undoStack, setUndoStack] = useState<Record<string, string>[]>([]);

  const [userStats, setUserStats] = useState<UserStats>(() => {
    const saved = localStorage.getItem('sparky_stats');
    if (saved) return JSON.parse(saved);
    return {
      stars: 0,
      completedQuizzes: 0,
      streak: 0,
      learnedWords: [],
      avatar: '🐶',
      listeningStats: { english: 0, numbers: 0, urdu: 0 },
      coloringStats: { completed: 0 }
    };
  });

  const [currentQuiz, setCurrentQuiz] = useState<QuizItem | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<AlphabetLevel | null>(null);
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; message: string; selectedWord: string | null } | null>(null);
  const [loadingStep, setLoadingStep] = useState<string>("Getting ready...");

  useEffect(() => {
    localStorage.setItem('sparky_stats', JSON.stringify(userStats));
  }, [userStats]);

  useEffect(() => {
    const checkCtx = setInterval(() => {
      const ctx = getAudioContext();
      setIsAudioContextSuspended(ctx.state === 'suspended');
    }, 500);
    return () => clearInterval(checkCtx);
  }, []);

  useEffect(() => {
    if (gameState !== GameState.LEARNING_PLAYER) {
      stopPlayback();
      stopAllAudio();
    }
  }, [gameState]);

  // Keyboard support for Learning Player
  useEffect(() => {
    if (gameState === GameState.LEARNING_PLAYER && learningCategory) {
      const handleKeyDown = (e: KeyboardEvent) => {
        warmupAudio();
        const key = e.key.toUpperCase();
        const list = learningCategory === LearningCategory.ENGLISH ? ENGLISH_ALPHABET :
                     learningCategory === LearningCategory.NUMBERS ? NUMBERS : URDU_ALPHABET;
        
        const index = list.findIndex(item => item.toUpperCase() === key);
        if (index !== -1) {
          handleManualClick(index);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [gameState, learningCategory, activeItemIndex]);

  const stopPlayback = () => {
    if (playbackTimeoutRef.current) {
      window.clearTimeout(playbackTimeoutRef.current);
      playbackTimeoutRef.current = null;
    }
    setIsPlaying(false);
  };

  // --- Global Audio Handler ---
  const handleInteraction = async () => {
    await warmupAudio();
    setIsAudioContextSuspended(false);
  };

  // --- Puzzle Logic ---
  const startPuzzle = async () => {
    await handleInteraction();
    setGameState(GameState.LOADING);
    setLoadingStep("Making a fun picture puzzle...");
    setPlacedPieces([null, null, null, null]);
    setSelectedPieceId(null);
    setDraggingId(null);

    try {
      const response = await generateGeneralQuiz('English');
      setPuzzleImage(response.imageUrl || null);
      setPuzzleWord(response.word);

      const pieces: PuzzlePiece[] = Array.from({ length: 4 }, (_, i) => ({
        id: i,
        correctIndex: i,
        isPlaced: false,
        x: i % 2,
        y: Math.floor(i / 2)
      }));

      const shuffled = [...pieces].sort(() => Math.random() - 0.5);
      setTrayPieces(shuffled);
      setPuzzlePieces(pieces);
      setGameState(GameState.PUZZLE);
      speakText("Let's finish this puzzle! Tap a piece.");
    } catch (error) {
      setGameState(GameState.HOME);
    }
  };

  const onPieceDown = (e: React.PointerEvent, id: number) => {
    handleInteraction();
    setDraggingId(id);
    setSelectedPieceId(id); 
    setDragPos({ x: e.clientX, y: e.clientY });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPieceMove = (e: React.PointerEvent) => {
    if (draggingId === null) return;
    setDragPos({ x: e.clientX, y: e.clientY });
  };

  const onPieceUp = (e: React.PointerEvent) => {
    if (draggingId === null) return;
    const board = boardRef.current;
    if (board) {
      const zones = board.querySelectorAll('.puzzle-zone');
      let droppedIndex = -1;
      zones.forEach((zone, index) => {
        const rect = zone.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          droppedIndex = index;
        }
      });
      if (droppedIndex !== -1) attemptConnect(draggingId, droppedIndex);
    }
    setDraggingId(null);
  };

  const attemptConnect = (pieceId: number, slotIndex: number) => {
    const piece = puzzlePieces.find(p => p.id === pieceId);
    if (!piece) return;

    if (piece.correctIndex === slotIndex) {
      const newPlaced = [...placedPieces];
      newPlaced[slotIndex] = { ...piece, isPlaced: true };
      setPlacedPieces(newPlaced);
      setTrayPieces(prev => prev.filter(p => p.id !== pieceId));
      setSelectedPieceId(null); 
      speakText("Great! It fits!");
      
      if (newPlaced.every(p => p !== null)) {
        setTimeout(() => {
          speakText(`Amazing! You made the ${puzzleWord}!`);
          updateStats(true);
          setGameState(GameState.REWARD);
        }, 600);
      }
    } else {
      speakText("Not quite there! Try another spot.");
    }
  };

  const handleTrayPieceClick = (id: number) => {
    if (draggingId !== null) return;
    setSelectedPieceId(selectedPieceId === id ? null : id);
  };

  const handleSlotClick = (index: number) => {
    if (selectedPieceId !== null) {
      attemptConnect(selectedPieceId, index);
    }
  };

  // --- Learning Logic ---
  const startLearningCategory = async (category: LearningCategory, resumeIndex: number = 0) => {
    await handleInteraction();
    setLearningCategory(category);
    setGameState(GameState.LEARNING_PLAYER);
    setIsPlaying(true);
    setActiveItemIndex(resumeIndex);
    
    if (resumeIndex === 0) {
      setUserStats(prev => ({
        ...prev,
        listeningStats: {
          ...prev.listeningStats,
          [category.toLowerCase()]: (prev.listeningStats[category.toLowerCase() as keyof ListeningStats] || 0) + 1
        }
      }));
    }

    const list = category === LearningCategory.ENGLISH ? ENGLISH_ALPHABET :
                 category === LearningCategory.NUMBERS ? NUMBERS : URDU_ALPHABET;
    const context = category === LearningCategory.ENGLISH ? 'alphabet' : category === LearningCategory.NUMBERS ? 'number' : 'urdu';
    
    // Prefetch all to avoid delay on interaction
    list.forEach(item => prefetchAudio(item, context));
    playNextItem(category, resumeIndex);
  };

  const playNextItem = async (category: LearningCategory, index: number) => {
    if (!isPlaying && index > 0) return;
    const list = category === LearningCategory.ENGLISH ? ENGLISH_ALPHABET :
                 category === LearningCategory.NUMBERS ? NUMBERS : URDU_ALPHABET;
    if (index >= list.length) {
      stopPlayback();
      setActiveItemIndex(-1);
      speakText("Wow! We learned them all! Good job!");
      return;
    }
    setActiveItemIndex(index);
    const item = list[index];
    const context = category === LearningCategory.ENGLISH ? 'alphabet' : category === LearningCategory.NUMBERS ? 'number' : 'urdu';

    setIsAudioLoading(true);
    await speakText(item, context);
    setIsAudioLoading(false);

    playbackTimeoutRef.current = window.setTimeout(() => {
      if (isPlaying) playNextItem(category, index + 1);
    }, 1500);
  };

  const handleManualClick = async (index: number) => {
    if (!learningCategory) return;
    handleInteraction();
    stopPlayback(); 
    setActiveItemIndex(index);
    const list = learningCategory === LearningCategory.ENGLISH ? ENGLISH_ALPHABET :
                 learningCategory === LearningCategory.NUMBERS ? NUMBERS : URDU_ALPHABET;
    const item = list[index];
    const context = learningCategory === LearningCategory.ENGLISH ? 'alphabet' : learningCategory === LearningCategory.NUMBERS ? 'number' : 'urdu';
    setIsAudioLoading(true);
    await speakText(item, context);
    setIsAudioLoading(false);
  };

  const togglePlayback = () => {
    handleInteraction();
    if (isPlaying) stopPlayback();
    else if (learningCategory) startLearningCategory(learningCategory, activeItemIndex === -1 ? 0 : activeItemIndex);
  };

  const updateStats = (isCorrect: boolean, word?: string) => {
    setUserStats(prev => {
      const today = new Date().toDateString();
      let newStreak = prev.streak;
      if (isCorrect && prev.lastDate !== today) {
        newStreak = (prev.lastDate === new Date(Date.now() - 86400000).toDateString()) ? prev.streak + 1 : 1;
      }
      const learned = (isCorrect && word && !prev.learnedWords.includes(word)) ? [...prev.learnedWords, word] : prev.learnedWords;
      return { ...prev, stars: isCorrect ? prev.stars + 5 : prev.stars, completedQuizzes: isCorrect ? prev.completedQuizzes + 1 : prev.completedQuizzes, streak: newStreak, lastDate: today, learnedWords: learned };
    });
  };

  const startQuiz = async (mode: QuizMode, level?: AlphabetLevel) => {
    await handleInteraction();
    setQuizMode(mode);
    setSelectedLevel(level || null);
    setGameState(GameState.LOADING);
    setLoadingStep(mode === QuizMode.ALPHABET ? `Finding fun words...` : "Looking for a cute picture...");
    setFeedback(null);
    try {
      const quiz = mode === QuizMode.ALPHABET ? await generateAlphabetQuiz(level!, language) : await generateGeneralQuiz(language);
      setCurrentQuiz(quiz);
      setGameState(GameState.QUIZ);
      speakText("Can you find the right one?");
    } catch (error) { setGameState(GameState.HOME); }
  };

  const startColoring = async () => {
    await handleInteraction();
    setGameState(GameState.COLORING);
    setFilledColors({});
    setUndoStack([]);
    speakText("Pick a color and let's paint!");
  };

  const handlePathClick = (pathId: string) => {
    handleInteraction();
    setUndoStack(prev => [...prev, filledColors]);
    setFilledColors(prev => ({ ...prev, [pathId]: currentColor }));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setFilledColors(last);
    setUndoStack(prev => prev.slice(0, -1));
  };

  const handleAnswerSelection = (opt: { label: string; word: string; translatedWord?: string }) => {
    if (!currentQuiz || (feedback && feedback.isCorrect)) return;
    handleInteraction();
    const isCorrect = opt.word === currentQuiz.word;
    const message = isCorrect ? SUCCESS_MESSAGES[0] : RETRY_MESSAGES[0];
    setFeedback({ isCorrect, message, selectedWord: opt.word });
    if (isCorrect) {
      speakText(`${message}! This is a ${opt.word}.`);
      updateStats(true, opt.word);
      setTimeout(() => setGameState(GameState.REWARD), 1500);
    } else {
      speakText("Not that one! Try again!");
      setTimeout(() => setFeedback(null), 1500);
    }
  };

  const resetToHome = () => { 
    setGameState(GameState.HOME); 
    setFeedback(null); 
    stopPlayback(); 
    stopAllAudio(); 
  };

  const LearningPlayerView = () => {
    const list = learningCategory === LearningCategory.ENGLISH ? ENGLISH_ALPHABET : learningCategory === LearningCategory.NUMBERS ? NUMBERS : URDU_ALPHABET;
    const categoryTitle = learningCategory === LearningCategory.ENGLISH ? "English Alphabet" : learningCategory === LearningCategory.NUMBERS ? "Fun Numbers 1 - 20" : "Urdu Alphabet (ا ب پ)";
    return (
      <div className="w-full max-w-4xl px-4 flex flex-col items-center animate-in fade-in zoom-in-95 duration-500">
        <div className="w-full flex justify-between items-center mb-10">
          <button onClick={resetToHome} className="bg-white/90 p-4 rounded-full shadow-lg text-3xl hover:bg-white active:scale-90 transition-all">🏠</button>
          <h2 className="text-3xl font-black text-purple-600 uppercase tracking-tighter">{categoryTitle}</h2>
          <div className="w-12"></div>
        </div>
        <div className="bg-white w-full p-10 rounded-[60px] shadow-2xl border-b-[20px] border-purple-100 mb-10 flex flex-col items-center relative overflow-hidden">
          {isAudioLoading && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-purple-600 text-white px-8 py-3 rounded-full text-lg font-black animate-bounce border-4 border-white shadow-2xl z-10 flex items-center gap-3">
              <span className="animate-pulse">🔊</span> Sparky is Talking!
            </div>
          )}
          <div className={`text-[12rem] md:text-[16rem] font-black text-purple-600 mb-10 h-64 flex items-center justify-center transition-all transform ${activeItemIndex >= 0 ? 'scale-100 animate-bounce' : 'scale-75'}`}>{activeItemIndex >= 0 ? list[activeItemIndex] : "---"}</div>
          <div className="flex gap-6">
            <button onPointerDown={togglePlayback} className={`${isPlaying ? 'bg-red-500 border-red-700' : 'bg-green-500 border-green-700'} text-white w-24 h-24 rounded-full text-4xl shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all border-b-8`}>{isPlaying ? '⏸' : '▶'}</button>
            <button onPointerDown={() => startLearningCategory(learningCategory!, 0)} className="bg-blue-500 border-blue-700 text-white w-24 h-24 rounded-full text-4xl shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all border-b-8">🔄</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4 bg-white/40 p-8 rounded-[40px] backdrop-blur-sm border-2 border-white/50 w-full">
          {list.map((item, i) => (
            <button 
              key={i} 
              onPointerDown={() => handleManualClick(i)} 
              className={`aspect-square flex items-center justify-center rounded-2xl font-black text-3xl transition-all shadow-xl cursor-pointer border-b-4 
                ${i === activeItemIndex ? 'bg-purple-600 text-white scale-110 shadow-purple-300 ring-4 ring-white z-10 border-purple-800' : 'bg-white text-purple-500 hover:bg-purple-50 border-gray-200'}`}
            >
              {item}
            </button>
          ))}
        </div>
        <p className="mt-8 text-purple-400 font-bold text-lg animate-pulse">Tip: Tap a letter to hear Sparky!</p>
      </div>
    );
  };

  const QuizView = () => (
    <div className="w-full max-w-2xl px-4 animate-in fade-in zoom-in-95 duration-500">
      <div className="flex justify-between items-center mb-8">
        <button onClick={resetToHome} className="bg-white/90 p-3 rounded-full shadow-md text-2xl hover:bg-white">🏠</button>
        <div className="flex gap-4">
          <div className="bg-yellow-400 text-white px-6 py-2 rounded-full font-black shadow-lg">⭐ {userStats.stars}</div>
          <div className="bg-orange-500 text-white px-6 py-2 rounded-full font-black shadow-lg">🔥 {userStats.streak}</div>
        </div>
      </div>
      <div className="text-center mb-8">
        <h2 className="text-4xl font-black text-purple-600 uppercase mb-2">Find the right one!</h2>
        <div className="w-20 h-2 bg-purple-200 rounded-full mx-auto"></div>
      </div>
      <div className="bg-white p-6 rounded-[60px] shadow-2xl border-8 border-white relative mb-12 aspect-square max-w-sm md:max-w-md mx-auto group">
        {currentQuiz?.imageUrl && <img src={currentQuiz.imageUrl} className={`w-full h-full object-contain transition-transform duration-700 ${feedback?.isCorrect ? 'scale-110 rotate-6' : 'group-hover:scale-105'}`} alt="Quiz item" />}
        {feedback && (
          <div className={`absolute inset-0 flex items-center justify-center bg-white/40 backdrop-blur-[2px] rounded-[52px] z-20 ${feedback.isCorrect ? 'animate-bounce' : 'animate-shake'}`}>
            <div className={`${feedback.isCorrect ? 'bg-green-500' : 'bg-red-500'} px-10 py-5 rounded-[30px] shadow-2xl transform rotate-2`}><h3 className="text-3xl font-black text-white uppercase">{feedback.isCorrect ? '🌟 Correct!' : '❌ Oops!'}</h3></div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {currentQuiz?.options.map((opt, i) => {
          const isSelected = feedback?.selectedWord === opt.word;
          const isCorrect = opt.word === currentQuiz.word;
          const variant = feedback ? (isCorrect ? 'success' : isSelected ? 'danger' : 'secondary') : 'primary';
          return (
            <Button key={i} variant={variant} onClick={() => handleAnswerSelection(opt)} disabled={!!feedback && feedback.isCorrect} className={`h-24 md:h-28 text-3xl shadow-xl flex items-center gap-6 px-8 relative overflow-hidden`}>
              <div className="bg-white/40 w-14 h-14 rounded-full flex items-center justify-center font-black">{opt.label}</div>
              <span className="capitalize truncate">{opt.word}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col items-center bg-[#fdfaf2] pb-20 overflow-x-hidden">
      {isAudioContextSuspended && gameState !== GameState.HOME && (
        <div className="fixed inset-0 z-[100] bg-purple-600/90 backdrop-blur-md flex flex-col items-center justify-center p-10 text-center text-white">
           <div className="text-9xl animate-bounce mb-8">🔊</div>
           <h2 className="text-5xl font-black mb-4">Tap to Turn on Sound!</h2>
           <p className="text-2xl opacity-90 mb-10">Sparky wants to talk to you!</p>
           <button onClick={handleInteraction} className="bg-white text-purple-600 px-12 py-6 rounded-full text-3xl font-black shadow-2xl hover:scale-110 transition-transform">Start Sound</button>
        </div>
      )}

      <div className="w-full bg-blue-600 py-6 mb-10 shadow-[0_10px_0_0_#1d4ed8] z-50">
        <h1 className="text-4xl md:text-6xl text-center text-white font-black title-font cursor-pointer" onClick={resetToHome}>SparkyLearn</h1>
      </div>

      {gameState === GameState.HOME && (
        <div className="w-full max-w-4xl px-4 animate-in fade-in slide-in-from-bottom-8 duration-700">
          <div className="flex flex-wrap justify-between items-center mb-10 bg-white/50 p-6 rounded-[40px] border-4 border-white shadow-xl backdrop-blur-sm">
            <div className="flex items-center gap-4">
              <button className="text-5xl hover:scale-110 transition-transform cursor-pointer">🐶</button>
              <div>
                <h2 className="text-2xl font-black text-purple-600">Adventure Zone</h2>
                <div className="flex gap-2">
                  <span className="bg-yellow-400 text-yellow-900 px-3 py-1 rounded-full text-xs font-black shadow-sm">⭐ {userStats.stars}</span>
                  <span className="bg-orange-500 text-white px-3 py-1 rounded-full text-xs font-black shadow-sm">🔥 {userStats.streak} Day Streak</span>
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-4 md:mt-0">
               <div className="bg-green-100 text-green-700 px-4 py-2 rounded-full font-black text-sm">Speaker Active! 🔊</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            <button onClick={() => startQuiz(QuizMode.PICTURE_QUIZ)} className="bg-gradient-to-br from-teal-400 to-emerald-500 p-8 rounded-[40px] shadow-2xl border-b-[12px] border-emerald-700 transform hover:scale-[1.02] active:scale-95 transition-all flex flex-col items-center group">
              <span className="text-6xl mb-4 group-hover:rotate-12 transition-transform">📸</span>
              <span className="text-2xl font-black text-white uppercase tracking-tighter drop-shadow-md">Picture Quiz</span>
            </button>

            <button onClick={startColoring} className="bg-gradient-to-br from-pink-400 to-rose-500 p-8 rounded-[40px] shadow-2xl border-b-[12px] border-rose-700 transform hover:scale-[1.02] active:scale-95 transition-all flex flex-col items-center group">
              <span className="text-6xl mb-4 group-hover:scale-110 transition-transform">🎨</span>
              <span className="text-2xl font-black text-white uppercase tracking-tighter drop-shadow-md">Coloring</span>
            </button>

            <button onClick={startPuzzle} className="bg-gradient-to-br from-indigo-400 to-violet-500 p-8 rounded-[40px] shadow-2xl border-b-[12px] border-violet-700 transform hover:scale-[1.02] active:scale-95 transition-all flex flex-col items-center group">
              <span className="text-6xl mb-4 group-hover:scale-110 transition-transform">🧩</span>
              <span className="text-2xl font-black text-white uppercase tracking-tighter drop-shadow-md">Puzzle Fun</span>
            </button>
          </div>

          <div className="bg-white/60 backdrop-blur-md p-10 rounded-[60px] border-4 border-white shadow-2xl mb-12 flex flex-col items-center">
            <h3 className="text-3xl font-black text-purple-600 mb-4 uppercase tracking-widest text-center">AI Learning Player</h3>
            <p className="text-purple-400 font-bold mb-6">Learn ABC, 123, and Urdu!</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
              <button onClick={() => startLearningCategory(LearningCategory.ENGLISH)} className="bg-orange-400 hover:bg-orange-300 p-8 rounded-[40px] shadow-xl border-b-8 border-orange-600 flex flex-col items-center transition-all active:scale-95 group">
                <span className="text-6xl mb-4 group-hover:scale-110">🔤</span>
                <span className="text-white font-black text-2xl uppercase tracking-tighter">ABC</span>
              </button>
              <button onClick={() => startLearningCategory(LearningCategory.NUMBERS)} className="bg-blue-400 hover:bg-blue-300 p-8 rounded-[40px] shadow-xl border-b-8 border-blue-600 flex flex-col items-center transition-all active:scale-95 group">
                <span className="text-6xl mb-4 group-hover:scale-110">🔢</span>
                <span className="text-white font-black text-2xl uppercase tracking-tighter">1 - 20</span>
              </button>
              <button onClick={() => startLearningCategory(LearningCategory.URDU)} className="bg-green-400 hover:bg-green-300 p-8 rounded-[40px] shadow-xl border-b-8 border-green-600 flex flex-col items-center transition-all active:scale-95 group">
                <span className="text-6xl mb-4 group-hover:scale-110">🕌</span>
                <span className="text-white font-black text-2xl uppercase tracking-tighter">Urdu</span>
              </button>
            </div>
          </div>

          <div className="flex justify-center mb-10">
            <div className="relative group cursor-pointer flex flex-col items-center" onPointerDown={() => { handleInteraction(); speakText("I'm Sparky! Let's play!"); }}>
              <div className="text-8xl md:text-9xl animate-bounce group-hover:scale-110 transition-transform">🐶</div>
              <div className="mt-4 bg-white px-6 py-2 rounded-full shadow-lg border-2 border-purple-200">
                <p className="text-purple-600 font-black text-lg">Sparky the Pup</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {gameState === GameState.LOADING && (
        <div className="flex flex-col items-center justify-center p-20 animate-in fade-in duration-300">
          <div className="w-24 h-24 border-8 border-purple-100 border-t-purple-600 rounded-full animate-spin mb-8"></div>
          <h2 className="text-2xl font-black text-purple-600 animate-pulse uppercase">{loadingStep}</h2>
        </div>
      )}

      {gameState === GameState.QUIZ && <QuizView />}
      
      {gameState === GameState.REWARD && (
        <div className="bg-white p-12 rounded-[70px] shadow-2xl border-b-[20px] border-green-100 max-w-lg w-full text-center animate-in zoom-in-50 duration-500">
          <div className="text-9xl mb-8 drop-shadow-2xl">🏆</div>
          <h2 className="text-6xl text-purple-600 mb-2 title-font">AWESOME!</h2>
          <p className="text-2xl text-gray-500 font-bold mb-8">You found the {currentQuiz?.word || puzzleWord}!</p>
          <Button onClick={resetToHome} variant="success" className="text-4xl py-8 animate-bounce">PLAY AGAIN! 🚀</Button>
        </div>
      )}

      {gameState === GameState.LEARNING_PLAYER && <LearningPlayerView />}
      
      {gameState === GameState.COLORING && (
        <AppColoringView 
          currentColor={currentColor} 
          setCurrentColor={setCurrentColor} 
          selectedOutline={selectedOutline} 
          setSelectedOutline={setSelectedOutline} 
          filledColors={filledColors} 
          handlePathClick={handlePathClick} 
          handleUndo={handleUndo} 
          resetToHome={resetToHome} 
          setGameState={setGameState}
          updateStats={updateStats}
          setFilledColors={setFilledColors}
        />
      )}

      {gameState === GameState.PUZZLE && (
        <PuzzleView 
          puzzleImage={puzzleImage}
          puzzleWord={puzzleWord}
          placedPieces={placedPieces}
          trayPieces={trayPieces}
          selectedPieceId={selectedPieceId}
          boardRef={boardRef}
          onPieceDown={onPieceDown}
          onPieceMove={onPieceMove}
          onPieceUp={onPieceUp}
          handleTrayPieceClick={handleTrayPieceClick}
          handleSlotClick={handleSlotClick}
          resetToHome={resetToHome}
        />
      )}
    </div>
  );
};

// ... Helper Components ...
const PuzzleView = ({ puzzleImage, puzzleWord, placedPieces, trayPieces, selectedPieceId, boardRef, onPieceDown, onPieceMove, onPieceUp, handleTrayPieceClick, handleSlotClick, resetToHome }: any) => (
  <div className="w-full max-w-4xl px-4 flex flex-col items-center animate-in fade-in zoom-in-95 duration-500">
    <div className="w-full flex justify-between items-center mb-8">
      <button onClick={resetToHome} className="bg-white/90 p-4 rounded-full shadow-lg text-2xl hover:bg-white active:scale-90 transition-all">🏠</button>
      <h2 className="text-3xl font-black text-purple-600 uppercase tracking-tighter">Puzzle Fun!</h2>
      <div className="w-12"></div>
    </div>
    <div className="flex flex-col lg:flex-row gap-12 items-center justify-center w-full">
      <div ref={boardRef} className="relative grid grid-cols-2 grid-rows-2 gap-2 bg-gray-200 p-2 rounded-3xl shadow-inner w-[320px] h-[320px] md:w-[400px] md:h-[400px]">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} onClick={() => handleSlotClick(index)} className="puzzle-zone bg-white/50 rounded-xl border-2 border-dashed border-gray-400 flex items-center justify-center overflow-hidden relative cursor-pointer">
            {placedPieces[index] ? (
              <div className="w-full h-full bg-no-repeat" style={{ backgroundImage: `url(${puzzleImage})`, backgroundSize: '200% 200%', backgroundPosition: `${(index % 2) * 100}% ${Math.floor(index / 2) * 100}%` }} />
            ) : <span className="text-4xl opacity-20">?</span>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 justify-center bg-white/40 p-8 rounded-[40px] backdrop-blur-sm border-2 border-white/50 min-w-[200px]">
        {trayPieces.map((piece: any) => (
          <div key={piece.id} onPointerDown={(e) => onPieceDown(e, piece.id)} onClick={() => handleTrayPieceClick(piece.id)} className={`w-24 h-24 md:w-32 md:h-32 rounded-2xl shadow-xl cursor-grab active:cursor-grabbing border-4 overflow-hidden transition-all ${selectedPieceId === piece.id ? 'border-yellow-400 scale-110' : 'border-white'}`} style={{ backgroundImage: `url(${puzzleImage})`, backgroundSize: '200% 200%', backgroundPosition: `${(piece.correctIndex % 2) * 100}% ${Math.floor(piece.correctIndex / 2) * 100}%`, touchAction: 'none' }} />
        ))}
      </div>
    </div>
    <p className="mt-8 text-purple-600 font-black uppercase text-xl animate-bounce">Move pieces to match!</p>
  </div>
);

const AppColoringView = ({ currentColor, setCurrentColor, selectedOutline, setSelectedOutline, filledColors, handlePathClick, handleUndo, resetToHome, setGameState, updateStats, setFilledColors }: any) => (
  <div className="w-full max-w-5xl px-4 animate-in fade-in zoom-in-95 duration-500 flex flex-col md:flex-row gap-8 h-full items-center md:items-start">
    <div className="w-full md:w-48 bg-white p-6 rounded-[50px] shadow-2xl border-b-[12px] border-purple-100 flex flex-wrap md:flex-col items-center gap-4">
      {COLOR_PALETTE.map((c) => (
        <button key={c.value} onPointerDown={() => setCurrentColor(c.value)} style={{ backgroundColor: c.value }} className={`w-12 h-12 rounded-full border-4 transition-all ${currentColor === c.value ? 'border-purple-400 scale-125' : 'border-gray-100'}`} />
      ))}
    </div>
    <div className="flex-1 flex flex-col items-center gap-8 w-full">
      <div className="w-full flex justify-between items-center">
        <button onClick={resetToHome} className="bg-white/90 p-4 rounded-full shadow-lg text-2xl hover:bg-white active:scale-90 transition-all">🏠</button>
        <div className="flex gap-4">
          {COLORING_OUTLINES.map(o => (
            <button key={o.id} onClick={() => { setSelectedOutline(o); setFilledColors({}); }} className={`px-6 py-2 rounded-full font-black text-sm uppercase ${selectedOutline.id === o.id ? 'bg-purple-600 text-white' : 'bg-white text-purple-400 border border-purple-100'}`}>{o.name}</button>
          ))}
        </div>
      </div>
      <div className="bg-white w-full max-w-md aspect-square rounded-[60px] shadow-2xl border-[16px] border-white relative p-8">
        <svg viewBox="0 0 500 500" className="w-full h-full">
          {selectedOutline.paths.map((p: any) => (
            <path key={p.id} d={p.d} fill={filledColors[p.id] || '#ffffff'} stroke="#333" strokeWidth="4" onPointerDown={() => handlePathClick(p.id)} className="cursor-pointer transition-colors hover:opacity-80" />
          ))}
        </svg>
        <div className="absolute top-6 right-6 flex flex-col gap-4">
           <button onClick={handleUndo} className="bg-white/90 p-4 rounded-full shadow-xl text-2xl">↩️</button>
           <button onClick={() => { warmupAudio(); speakText("Beautiful painting!"); updateStats(true); setGameState(GameState.REWARD); }} className="bg-green-500 text-white p-4 rounded-full shadow-xl text-2xl">✅</button>
        </div>
      </div>
    </div>
  </div>
);

export default App;
