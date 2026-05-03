/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Mic, MicOff, RefreshCcw, Wind, Send, X, MessageSquareQuote } from 'lucide-react';
import { collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, limit } from 'firebase/firestore';
import { db } from './lib/firebase';

// Types
interface Wish {
  id: string;
  text: string;
  author: string;
  createdAt: any;
  colorIndex: number;
  rotation: number;
}

// Hand-drawn sketchy paths for the cake
const SKETCHY_CAKE_PATHS = {
  bottom: "M 50,150 Q 55,145 100,148 T 250,152 Q 295,155 350,150 L 345,210 Q 340,215 300,212 T 150,218 Q 110,215 50,210 Z",
  middle: "M 80,110 Q 85,105 120,108 T 220,112 Q 260,115 320,110 L 315,150 Q 310,155 270,152 T 150,158 Q 110,155 80,150 Z",
  top: "M 120,80 Q 125,75 150,78 T 220,82 Q 250,85 280,80 L 275,110 Q 270,115 230,112 T 150,118 Q 110,115 120,110 Z",
  candle: "M 195,50 L 195,80 M 205,50 L 205,80 M 195,50 Q 200,48 205,50",
  flame: "M 200,45 Q 190,40 200,25 Q 210,40 200,45",
  base: "M 20,220 Q 200,230 380,220"
};

export default function App() {
  const [isBlown, setIsBlown] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [volume, setVolume] = useState(0);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [showWishForm, setShowWishForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newWish, setNewWish] = useState({ text: '', author: '' });
  const [showWishWall, setShowWishWall] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Load wishes
  useEffect(() => {
    const q = query(collection(db, 'wishes'), orderBy('createdAt', 'desc'), limit(12));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedWishes = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        // Add random rotation on client side if not present or just for display
        rotation: (Math.random() * 10 - 5)
      })) as Wish[];
      setWishes(loadedWishes);
    });
    return () => unsubscribe();
  }, []);

  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      
      analyser.fftSize = 256;
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      setMicActive(true);
      
      const checkVolume = () => {
        if (!analyserRef.current) return;
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setVolume(average);
        
        if (average > 60 && !isBlown) {
          handleBlow();
        }
        
        animationFrameRef.current = requestAnimationFrame(checkVolume);
      };
      
      checkVolume();
    } catch (err) {
      console.error("Microphone access denied:", err);
      setMicActive(false);
    }
  };

  const stopMic = useCallback(() => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current) audioContextRef.current.close();
    setMicActive(false);
    setVolume(0);
  }, []);

  const handleBlow = () => {
    if (isBlown) return;
    setIsBlown(true);
    triggerConfetti();
    stopMic();
    setTimeout(() => setShowWishForm(true), 2000);
  };

  const triggerConfetti = () => {
    const duration = 3 * 1000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0, colors: ['#000000', '#ffffff', '#888888'] };

    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

    const interval: any = setInterval(function() {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) return clearInterval(interval);

      const particleCount = 50 * (timeLeft / duration);
      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
    }, 250);
  };

  const submitWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWish.text || !newWish.author || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'wishes'), {
        text: newWish.text,
        author: newWish.author,
        createdAt: serverTimestamp(),
        colorIndex: Math.floor(Math.random() * 3)
      });
      setShowWishForm(false);
      setNewWish({ text: '', author: '' });
      setShowWishWall(true);
    } catch (err) {
      console.error("Error submitting wish:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setIsBlown(false);
    setVolume(0);
    setShowWishForm(false);
    setShowWishWall(false);
  };

  useEffect(() => {
    return () => stopMic();
  }, [stopMic]);

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col items-center p-4 font-sans select-none overflow-x-hidden pb-24">
      {/* Background patterns */}
      <div className="fixed inset-0 pointer-events-none opacity-5">
        <svg width="100%" height="100%">
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="black" strokeWidth="0.5" />
          </pattern>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mt-12 mb-8 z-10"
      >
        <h1 className="text-4xl md:text-5xl font-light tracking-tighter text-stone-800 mb-2">
          AEM
        </h1>
        <p className="text-stone-500 uppercase tracking-widest text-xs">
          Happy 1st Birthday
        </p>
      </motion.div>

      {/* Main Cake Area */}
      <div className="relative w-full max-w-md aspect-square flex items-center justify-center shrink-0">
        <svg viewBox="0 0 400 300" className="w-full h-full drop-shadow-sm">
          <motion.path d={SKETCHY_CAKE_PATHS.base} stroke="black" strokeWidth="2" fill="none" strokeLinecap="round" />
          <g transform="translate(0, 30)">
            <motion.path d={SKETCHY_CAKE_PATHS.bottom} stroke="black" strokeWidth="2.5" fill="white" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: "easeInOut" }} />
            <motion.path d={SKETCHY_CAKE_PATHS.middle} stroke="black" strokeWidth="2.5" fill="white" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay: 0.3, ease: "easeInOut" }} />
            <motion.path d={SKETCHY_CAKE_PATHS.top} stroke="black" strokeWidth="2.5" fill="white" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay: 0.6, ease: "easeInOut" }} />
          </g>
          <g transform="translate(0, 30)">
            <motion.path d={SKETCHY_CAKE_PATHS.candle} stroke="black" strokeWidth="2" fill="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} />
            <AnimatePresence>
              {!isBlown && (
                <motion.path
                  key="flame" d={SKETCHY_CAKE_PATHS.flame} stroke="black" strokeWidth="2" fill="white"
                  initial={{ opacity: 0, scale: 0 }}
                  animate={{ opacity: 1, scale: [1, 1.1, 1], x: [0, 1, -1, 0], y: [0, -1, 1, 0] }}
                  exit={{ opacity: 0, scale: 0, y: -20, transition: { duration: 0.3 } }}
                  transition={{ initial: { duration: 0.5, delay: 2 }, animate: { scale: { repeat: Infinity, duration: 0.2 }, x: { repeat: Infinity, duration: 0.1 }, y: { repeat: Infinity, duration: 0.15 } } }}
                  className="origin-bottom cursor-pointer" onClick={handleBlow} onTouchStart={handleBlow}
                />
              )}
            </AnimatePresence>
          </g>
        </svg>

        {/* Interaction Prompts */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {!isBlown && !micActive && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="mt-64 bg-white/80 backdrop-blur-sm px-4 py-2 rounded-full border border-stone-200 text-stone-500 text-sm font-medium shadow-sm flex items-center gap-2 pointer-events-auto cursor-pointer hover:bg-white transition-colors"
              onClick={startMic}
            >
              <Mic size={16} /> Use Mic to Blow
            </motion.div>
          )}
        </div>
      </div>

      {/* Wish Form Modal */}
      <AnimatePresence>
        {showWishForm && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-stone-100/40 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }}
              className="bg-white p-8 w-full max-w-sm border-2 border-black rotate-[-1deg] shadow-[8px_8px_0_0_rgba(0,0,0,1)] relative"
            >
              <button 
                onClick={() => setShowWishForm(false)}
                className="absolute top-4 right-4 text-stone-400 hover:text-black transition-colors"
              >
                <X size={20} />
              </button>
              <h3 className="text-2xl font-light mb-6 tracking-tight">留下你的愿望...</h3>
              <form onSubmit={submitWish} className="space-y-4">
                <div>
                  <label className="text-[10px] uppercase tracking-widest text-stone-400 mb-1 block">我的愿望</label>
                  <textarea 
                    autoFocus
                    required
                    value={newWish.text}
                    onChange={e => setNewWish({...newWish, text: e.target.value})}
                    className="w-full border-b border-stone-300 focus:border-black outline-none py-2 resize-none h-24 font-light text-stone-800 transition-colors"
                    placeholder="在这里输入..."
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-widest text-stone-400 mb-1 block">许愿人</label>
                  <input 
                    required
                    value={newWish.author}
                    onChange={e => setNewWish({...newWish, author: e.target.value})}
                    className="w-full border-b border-stone-300 focus:border-black outline-none py-1 font-light text-stone-800 transition-colors"
                    placeholder="你的名字"
                  />
                </div>
                <button 
                  disabled={isSubmitting}
                  className="w-full mt-4 flex items-center justify-center gap-2 py-3 bg-black text-white hover:bg-stone-800 transition-colors disabled:opacity-50"
                >
                  <Send size={16} /> {isSubmitting ? '发送中...' : '发送愿望'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Wish Wall Title */}
      <motion.div 
         initial={{ opacity: 0 }}
         animate={{ opacity: 1 }}
         className="w-full max-w-3xl border-t border-black/10 pt-12 mt-8 mb-6 flex items-center justify-between px-4"
      >
        <span className="text-[10px] uppercase tracking-[0.3em] text-stone-400 font-bold">愿望清单</span>
        {isBlown && (
           <button onClick={reset} className="text-stone-400 hover:text-black flex items-center gap-2 text-xs uppercase tracking-widest transition-colors">
              <RefreshCcw size={12} /> 重新吹蜡烛
           </button>
        )}
      </motion.div>

      {/* Wish Wall Grid */}
      <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 px-4">
        <AnimatePresence mode="popLayout">
          {wishes.map((wish, index) => (
            <motion.div
              layout
              key={wish.id}
              initial={{ opacity: 0, scale: 0.8, rotate: wish.rotation }}
              animate={{ opacity: 1, scale: 1, rotate: wish.rotation }}
              whileHover={{ scale: 1.05, rotate: 0, zIndex: 10 }}
              className={`p-6 border-2 border-black bg-white shadow-[4px_4px_0_0_rgba(0,0,0,1)] relative flex flex-col justify-between min-h-[160px]`}
              style={{ rotate: `${wish.rotation}deg` }}
            >
              <div className="absolute top-0 right-4 w-4 h-8 bg-stone-100 border-x border-b border-black -translate-y-2 opacity-50" />
              <p className="text-stone-800 font-light leading-relaxed whitespace-pre-wrap italic">
                "{wish.text}"
              </p>
              <div className="mt-4 pt-4 border-t border-dotted border-stone-200">
                <p className="text-right text-xs tracking-widest text-stone-400 uppercase">
                  —— {wish.author}
                </p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {wishes.length === 0 && (
          <div className="col-span-full py-12 flex flex-col items-center gap-4 opacity-20">
             <MessageSquareQuote size={48} />
             <p className="font-light tracking-widest">还没有愿望...</p>
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="fixed bottom-8 flex gap-4 z-10">
        {!isBlown && (
           <button 
             onClick={handleBlow}
             className="p-4 bg-white/80 backdrop-blur-sm border border-stone-200 hover:border-black rounded-full transition-all text-stone-800 shadow-sm"
             title="Blow Button"
           >
             <Wind size={20} />
           </button>
        )}
      </div>

      {/* Aesthetic Grain Overlay */}
      <div className="fixed inset-0 pointer-events-none z-[100] opacity-[0.03] mix-blend-multiply bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />
    </div>
  );
}
