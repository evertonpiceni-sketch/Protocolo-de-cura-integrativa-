import React, { useEffect, useRef, useState } from 'react';
import ReintegrationPresenceVisual from './ReintegrationPresenceVisual';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { motion } from 'motion/react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Headphones, Pause, Play, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { REINTEGRATION_DAYS, getReintegrationAcceptance } from '../data/reintegrationJourneyPublic';
import { APPROVED_LOGO_DATA_URI } from './ApprovedBrand';
import { audioEngine } from '../lib/audio';
import { currentReintegrationCue, isReintegrationAbsorption } from '../lib/reintegrationTiming';
import { PausaConscienteLight } from './PausaConscienteLight';
import { AindaHaAlgoEmMimLight } from './AindaHaAlgoEmMimLight';

type Props = { onClose: () => void; initialCompletedDays?: number[]; onCompletedDaysChange?: (days: number[]) => void };
const STORAGE_KEY = 'transformacao_jornada_pessoal_21_dias_v1';
const REINTEGRATION_MUSIC_URL = 'https://7bhxppl2irhgbptb.public.blob.vercel-storage.com/REINTEGRA%C3%87%C3%83O%20%C3%80%20VIDA.mp3';
export default function PersonalJourney21({ onClose, initialCompletedDays, onCompletedDaysChange }: Props) {
  const [day, setDay] = useState(1);
  const [accepted, setAccepted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [showPausaConsciente, setShowPausaConsciente] = useState(false);
  const [showReflexao, setShowReflexao] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  const voiceUrlRef = useRef<string | null>(null);
  const cueRequestRef = useRef<AbortController | null>(null);
  const lastCueRef = useRef(-1);
  const cuePendingRef = useRef(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [activeCueIndex, setActiveCueIndex] = useState(-1);
  const [showScript, setShowScript] = useState(false);
  const pauseRef = useRef<HTMLElement | null>(null);
  const reflectionRef = useRef<HTMLElement | null>(null);
  useDialogFocus(showPausaConsciente, pauseRef, () => setShowPausaConsciente(false));
  useDialogFocus(showReflexao, reflectionRef, () => setShowReflexao(false));
  const scriptRef = useRef<HTMLElement | null>(null);
  useDialogFocus(showScript, scriptRef, () => setShowScript(false));
  const wakeLockRef = useRef<any>(null);
  const playingRef = useRef(false);
  const endedRef = useRef(false);
  const [completed, setCompleted] = useState<number[]>(() => {
    if (Array.isArray(initialCompletedDays)) {
      return [...new Set(initialCompletedDays)].filter(day => day >= 1 && day <= 21).sort((a,b) => a-b);
    }
    try {
      const localDays: number[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return [...new Set(localDays)].filter(day => day >= 1 && day <= 21).sort((a,b) => a-b);
    } catch {
      return [];
    }
  });
  const item = REINTEGRATION_DAYS[day - 1];
  // Asset names are zero-padded (dia-01.png … dia-21.png) in public/brand/days.
  const dayArtworkUrl = `/brand/days/dia-${String(day).padStart(2, '0')}.png`;
  const isMisticoModerno = typeof document !== 'undefined' && document.documentElement.dataset.layout === 'mistico-moderno';
  const isEleganciaProfunda = typeof document !== 'undefined' && document.documentElement.dataset.layout === 'elegancia-profunda';
  const elapsedSeconds = musicRef.current?.currentTime || 0;
  const totalSeconds = musicRef.current?.duration || 1797;
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
  const reflectionText = elapsedSeconds < 240
    ? 'O que o seu corpo precisa para se sentir seguro neste momento?'
    : elapsedSeconds < 360 ? item.intention
    : elapsedSeconds < 660 ? item.reflectionPrompts[0]
    : elapsedSeconds < 900 ? item.reflectionPrompts[1]
    : elapsedSeconds < 1260 ? 'Onde você percebe essas energias e sensações atuando no seu corpo agora?'
    : elapsedSeconds < 1620 ? 'Respire naturalmente. Não procure respostas. Apenas permita a integração.'
    : 'Que pequeno movimento desta prática você deseja levar para o seu dia?';

  const clearVoice = () => {
    cueRequestRef.current?.abort(); cueRequestRef.current = null;
    if (voiceRef.current) { voiceRef.current.onended = null; voiceRef.current.onerror = null; voiceRef.current.pause(); voiceRef.current.src = ''; voiceRef.current = null; }
    if (voiceUrlRef.current) { URL.revokeObjectURL(voiceUrlRef.current); voiceUrlRef.current = null; }
    cuePendingRef.current = false;
  };

  const sessionActiveRef = useRef(false);
  const releaseWakeLock = () => {
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    if (!lock?.release) return;
    try { void Promise.resolve(lock.release()).catch(() => undefined); }
    catch { /* the browser may already have released this lock */ }
  };
  const stopSession = () => {
    sessionActiveRef.current = false;
    endedRef.current = false;
    playingRef.current = false; clearVoice(); musicRef.current?.pause();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    releaseWakeLock(); setPlaying(false);
  };

  const requestWakeLock = async () => {
    try {
      if (!('wakeLock' in navigator) || wakeLockRef.current || !playingRef.current) return;
      const lock = await (navigator as any).wakeLock.request('screen');
      if (!playingRef.current) {
        await lock?.release?.();
        return;
      }
      wakeLockRef.current = lock;
      lock?.addEventListener?.('release', () => {
        if (wakeLockRef.current === lock) wakeLockRef.current = null;
      }, { once: true });
    } catch { /* music remains the authoritative clock */ }
  };

  const musicPlaybackFailed = () => {
    clearVoice();
    playingRef.current = false; setPlaying(false); setVoiceLoading(false);
    setPlaybackError('Não foi possível reproduzir a música. Verifique sua conexão e toque em Continuar para tentar novamente.');
    releaseWakeLock();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  };

  const pauseForVoiceError = (message: string) => {
    playingRef.current = false;
    musicRef.current?.pause();
    setPlaying(false);
    setVoiceLoading(false);
    setPlaybackError(message);
    releaseWakeLock();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  };

  const playCueForTime = async (currentTime: number) => {
    if (playingRef.current && isReintegrationAbsorption(currentTime)) {
      if (cuePendingRef.current || voiceRef.current) clearVoice();
      return;
    }
    if (!playingRef.current || cuePendingRef.current || (voiceRef.current && !voiceRef.current.paused)) return;
    const dueCue = currentReintegrationCue(item.audioCues, currentTime, lastCueRef.current);
    if (dueCue < 0 || dueCue <= lastCueRef.current) return;
    const cue = item.audioCues[dueCue];

    cuePendingRef.current = true;
    setVoiceLoading(true);
    setActiveCueIndex(dueCue);
    const controller = new AbortController(); cueRequestRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort('timeout'), 25000);
    try {
      const response = await fetch('/api/reintegration-tts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cue.text, day }), signal: controller.signal
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('audio')) throw new Error(`voice ${response.status}`);
      const blob = await response.blob();
      if (!playingRef.current || controller.signal.aborted || currentReintegrationCue(item.audioCues, musicRef.current?.currentTime || 0, lastCueRef.current) !== dueCue) return;
      if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
      const url = URL.createObjectURL(blob); voiceUrlRef.current = url;
      const voice = new Audio(url); voice.preload = 'auto'; voice.volume = 1; voiceRef.current = voice;
      voice.setAttribute('playsinline', 'true');
      voice.onended = () => {
        if (voiceRef.current === voice) voiceRef.current = null;
        if (voiceUrlRef.current === url) { URL.revokeObjectURL(url); voiceUrlRef.current = null; }
        cuePendingRef.current = false; void playCueForTime(musicRef.current?.currentTime || 0);
      };
      voice.onerror = () => {
        if (voiceRef.current !== voice) return;
        clearVoice();
        lastCueRef.current = Math.min(lastCueRef.current, dueCue - 1);
        pauseForVoiceError('Não foi possível reproduzir a narração deste dia. Toque em Continuar para tentar novamente.');
      };
      await voice.play();
      if (controller.signal.aborted || !sessionActiveRef.current || !playingRef.current) { voice.pause(); return; }
      setPlaybackError(null);
      lastCueRef.current = dueCue;
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    } catch (error: any) {
      if (error?.name !== 'AbortError' && !controller.signal.aborted && currentReintegrationCue(item.audioCues, musicRef.current?.currentTime || 0, lastCueRef.current) === dueCue) {
        voiceRef.current?.pause();
        pauseForVoiceError('A narração deste dia não pôde ser carregada. Toque em Continuar para tentar novamente.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (cueRequestRef.current === controller) {
        if (controller.signal.reason === 'timeout') pauseForVoiceError('A narração demorou para responder. Toque em Continuar para tentar novamente.');
        setVoiceLoading(false);
        cueRequestRef.current = null;
        if (!voiceRef.current || voiceRef.current.paused) cuePendingRef.current = false;
      }
    }
  };

  useEffect(() => {
    // This journey has its own soundtrack and voice. Silence any global audio while it is open.
    audioEngine.stopSpeech();
    audioEngine.stopBG();
    return () => stopSession();
  }, []);
  useEffect(() => {
    stopSession(); setAccepted(false); setStarted(false); setAudioProgress(0); setPlaybackError(null); setVoiceLoading(false);
    lastCueRef.current = -1; cuePendingRef.current = false;
    setActiveCueIndex(-1); setShowScript(false);
    if (musicRef.current) musicRef.current.currentTime = 0;
  }, [day]);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => {
    const handleVisibility = () => {
      if (!playingRef.current) return;
      const music = musicRef.current; if (!music) return;
      if (document.visibilityState !== 'visible') {
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
        return;
      }
      void requestWakeLock();
      const now = music.currentTime || 0;
      if (Number.isFinite(music.duration) && music.duration > 0) setAudioProgress((now / music.duration) * 100);
      if (music.paused && now < (music.duration || 1797) - 1) void music.play().catch(musicPlaybackFailed);
      if (voiceRef.current?.paused && voiceRef.current.currentTime > 0) void voiceRef.current.play().catch(() => undefined);
      window.setTimeout(() => {
        if (voiceRef.current && !voiceRef.current.paused) return;
        cuePendingRef.current = false;
        void playCueForTime(music.currentTime || now);
      }, 180);
    };
    document.addEventListener('visibilitychange', handleVisibility); window.addEventListener('pageshow', handleVisibility); window.addEventListener('focus', handleVisibility);
    return () => { document.removeEventListener('visibilitychange', handleVisibility); window.removeEventListener('pageshow', handleVisibility); window.removeEventListener('focus', handleVisibility); };
  }, [day]);
  useEffect(() => {
    if (!('mediaSession' in navigator) || !started || !sessionActiveRef.current) return;
    let active = true;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Dia ${day} · ${item.title}`,
        artist: 'Everton Piceni · Reintegração da Vida',
        album: '21 Dias para Voltar para Mim'
      });
      navigator.mediaSession.playbackState = endedRef.current ? 'none' : playing ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        if (!active || !sessionActiveRef.current) return;
        endedRef.current = false;
        playingRef.current = true; setPlaying(true);
        void requestWakeLock();
        void musicRef.current?.play().catch(musicPlaybackFailed);
        if (voiceRef.current?.paused) void voiceRef.current.play().catch(() => undefined);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (!active || !sessionActiveRef.current) return;
        voiceRef.current?.pause(); musicRef.current?.pause(); playingRef.current = false; setPlaying(false); releaseWakeLock();
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        if (!active || !sessionActiveRef.current) return;
        const music = musicRef.current; if (!music) return;
        const target = Math.max(0, music.currentTime - 15); clearVoice(); music.currentTime = target;
        const currentCue = item.audioCues.reduce((last, cue, index) => cue.at <= target + .5 ? index : last, -1);
        endedRef.current = false; lastCueRef.current = currentCue - 1; void playCueForTime(target);
      });
    } catch { /* Media Session is an enhancement; playback remains functional without it. */ }
    return () => {
      active = false;
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('seekbackward', null);
      } catch { /* no-op */ }
    };
  }, [day, item.title, playing, started]);

  const startGuidedMeditation = async () => {
    if (!accepted) return;
    setPlaybackError(null);
    endedRef.current = false;
    sessionActiveRef.current = true;
    // Defensive guard against global audio being reactivated by the same click/touch gesture.
    audioEngine.stopBG();
    if (playing) {
      voiceRef.current?.pause();
      musicRef.current?.pause(); playingRef.current = false; setPlaying(false); releaseWakeLock();
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
      return;
    }
    if (started && audioProgress < 100) {
      playingRef.current = true; setPlaying(true);
      await musicRef.current?.play().catch(musicPlaybackFailed);
      if (!playingRef.current) return;
      if (voiceRef.current?.paused) await voiceRef.current.play().catch(() => undefined);
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
      await requestWakeLock(); void playCueForTime(musicRef.current?.currentTime || 0); return;
    }
    audioEngine.stopSpeech();
    setStarted(true); clearVoice(); lastCueRef.current = -1;
    playingRef.current = true; setPlaying(true);
    if (musicRef.current) { musicRef.current.volume = 0.22; musicRef.current.currentTime = 0; }
    // Request narration and unlock the soundtrack from the same Play gesture.
    void playCueForTime(0);
    await musicRef.current?.play().catch(musicPlaybackFailed);
      if (!playingRef.current) return;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    await requestWakeLock();
  };

  const rewindMeditation = () => {
    const music = musicRef.current; if (!music) return;
    const target = Math.max(0, music.currentTime - 15); clearVoice(); music.currentTime = target;
    const currentCue = item.audioCues.reduce((last, cue, index) => cue.at <= target + .5 ? index : last, -1);
    endedRef.current = false; lastCueRef.current = currentCue - 1; void playCueForTime(target);
  };

  const complete = () => {
    stopSession();
    const next = completed.includes(day) ? completed : [...completed, day].sort((a,b) => a-b);
    setCompleted(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    onCompletedDaysChange?.(next);
    if (day < 21) setDay(day + 1);
  };

  return <div data-ep-reintegration="true" data-journey-days="21" className="ep-reintegration-shell relative min-h-screen bg-[#F8F4EC] px-4 py-5 text-[#2A2420]">
    <div className="ep-reintegration-logo pointer-events-none fixed right-4 top-4 z-20 h-14 w-14 sm:right-6 sm:top-6 sm:h-16 sm:w-16"><img src={APPROVED_LOGO_DATA_URI} alt="" aria-hidden="true" className="h-full w-full object-contain opacity-30" /></div>
    <audio ref={musicRef} src={REINTEGRATION_MUSIC_URL} preload="auto" playsInline onError={() => { if (sessionActiveRef.current) musicPlaybackFailed(); }}
      onTimeUpdate={event => { const audio=event.currentTarget; if(Number.isFinite(audio.duration)&&audio.duration>0)setAudioProgress((audio.currentTime/audio.duration)*100); void playCueForTime(audio.currentTime); }}
      onEnded={() => { endedRef.current=true; clearVoice(); playingRef.current=false; setPlaying(false); setAudioProgress(100); releaseWakeLock(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState='none'; }}/>
    <main className="ep-reintegration-selection mx-auto w-full max-w-[620px]">
      <div className="ep-reintegration-top-actions mb-4 flex flex-wrap items-center justify-between gap-2">
        <button onClick={() => { stopSession(); onClose(); }} className="ep-reintegration-top-button flex items-center gap-2 rounded-full border border-[#E5DAC6] bg-white/80 px-4 py-2 text-sm font-semibold text-[#524842] shadow-[0_10px_24px_rgba(0,0,0,.06)] backdrop-blur-md"><ArrowLeft size={17}/>Voltar ao início</button>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowPausaConsciente(true)} className="ep-reintegration-top-button rounded-full border border-[#E5DAC6] bg-white/85 px-4 py-2 text-xs font-semibold text-[#5C5248]">Pausa Consciente</button>
          <button onClick={() => setShowReflexao(true)} className="ep-reintegration-top-button rounded-full border border-[#D5DDD1] bg-[#5E7153]/8 px-4 py-2 text-xs font-semibold text-[#5E7153]">Ainda Há Algo em Mim</button>
        </div>
      </div>
      <section className="ep-reintegration-panel overflow-hidden rounded-[2rem]">
        {isMisticoModerno ? (
          <div className="ep-reintegration-day-picker px-5 py-4 sm:px-6">
            <h1 className="font-display text-2xl">Reintegração da Vida</h1>
            <label htmlFor="reintegration-day" className="mt-3 block text-sm">Escolha o dia</label>
            <select id="reintegration-day" value={day} onChange={event => setDay(Number(event.target.value))} className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm">
              {REINTEGRATION_DAYS.map(entry => <option key={entry.day} value={entry.day}>Dia {entry.day} · {entry.title}{completed.includes(entry.day) ? ' (concluído)' : ''}</option>)}
            </select>
          </div>
        ) : <div className="ep-reintegration-luminous px-6 py-7 text-[#2A2420] bg-gradient-to-br from-[#FBF8F2] to-[#F3EBDD]">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#B88736]">21 Dias para Voltar para Mim</p><p className="mt-2 font-display text-xl italic">Reintegração da Vida</p><h1 className="mt-3 font-display text-3xl leading-tight">Dia {day}: {item.title}</h1><p className="mt-3 text-base leading-7 text-[#5C5248]">{item.cycle}</p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#E5DAC6]"><div className="h-full rounded-full bg-[#B88736]" style={{width:`${Math.round((completed.length/21)*100)}%`}}/></div><p className="mt-2 text-xs text-[#85786C]">{completed.length} de 21 momentos concluídos</p>
        </div>}
        <div className="space-y-5 p-5 text-[#2A2420] sm:p-6">
          {!isMisticoModerno && <>
          <div className="ep-reintegration-day-grid grid grid-cols-7 gap-2">{REINTEGRATION_DAYS.map(entry => <button key={entry.day} onClick={() => setDay(entry.day)} aria-label={`Abrir dia ${entry.day}`} aria-pressed={day===entry.day} data-completed={completed.includes(entry.day)} className={`ep-reintegration-day-button flex aspect-square items-center justify-center rounded-full border text-xs font-bold shadow-[0_8px_18px_rgba(0,0,0,.12)] ${day===entry.day?'border-[#D6A756] bg-gradient-to-br from-[#D6A756] to-[#9E6E24] text-[#2A2420]':completed.includes(entry.day)?'border-[#B88736]/55 bg-[#B88736]/14 text-[#D6A756]':'border-[#B88736]/18 bg-white/80 text-[#85786C]'}`}>{completed.includes(entry.day)?<Check size={14}/>:entry.day}</button>)}</div>
          <article className="ep-reintegration-card rounded-3xl border border-[#E5DAC6] bg-white/85 p-5 shadow-sm"><p className="text-xs uppercase tracking-[.16em] text-[#B88736]">Intenção do dia</p><p className="mt-2 text-base leading-7 text-[#5C5248]">{item.intention}</p></article>
          <section className="ep-reintegration-player-card relative overflow-hidden rounded-[2rem] border border-[#E5DAC6] bg-white/80 shadow-[0_18px_44px_rgba(90,72,52,.08)]">
            <div className="ep-reintegration-player-stage relative flex h-[500px] flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#FFFDFC] to-[#F8F2E9] px-6">
              <div className="ep-reintegration-player-glow absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(226,185,107,.18),transparent_42%)]" />
              <div className="relative z-10 flex w-full flex-col items-center">
                <div className="relative mb-8 w-full max-w-sm">
                  <ReintegrationPresenceVisual day={day} elapsedSeconds={elapsedSeconds} />
                </div>
                <div className="ep-reintegration-player-voice-card w-full max-w-sm rounded-2xl border border-[#E5DAC6] bg-white/85 p-4 text-center shadow-sm backdrop-blur-md">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#B88736]">{playing?'Meditação guiada em andamento':'Sua meditação guiada'}</p>
                  <p className="mt-2 text-sm text-[#85786C]">{playing?'Respire. Permaneça aqui. A luz acompanha o seu momento.':'Voz neural dedicada, música e uma experiência visual de presença.'}</p>
                  <div className="ep-reintegration-progress-track mt-3 h-2 overflow-hidden rounded-full bg-[#E5DAC6]"><div className="ep-reintegration-progress-fill h-full rounded-full bg-gradient-to-r from-[#D6A756] to-[#9E6E24] transition-all" style={{width:`${audioProgress}%`}}/></div>
                </div>
              </div>
            </div></section>
          </>}
          <label className="ep-reintegration-acceptance ep-reintegration-card flex cursor-pointer items-start gap-3 rounded-3xl border border-[#E5DAC6] bg-white/85 p-5 shadow-sm"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} className="mt-1 h-5 w-5 accent-[#B88736]"/><span className="text-sm leading-6 text-[#2A2420]">{getReintegrationAcceptance(day)}</span></label>
          {!started && playbackError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">{playbackError}</p>}
          {!started && voiceLoading && <p role="status" className="text-center text-sm">Preparando a narração…</p>}
          <button disabled={!accepted} onClick={startGuidedMeditation} className="ep-reintegration-cta flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#D6A756] to-[#9E6E24] px-5 py-4 font-bold text-[#1F1B18] shadow-md shadow-[#B88736]/20 disabled:opacity-40">{playing?<Pause size={20}/>:started?<Play size={20}/>:<Headphones size={20}/>} {playing?'Pausar meditação':started?'Continuar meditação':'Iniciar meditação guiada'}</button>
          <details key={day} className="ep-reintegration-details ep-reintegration-card rounded-3xl border border-[#E5DAC6] bg-white/85 p-5 shadow-sm">
            <summary className="cursor-pointer text-sm font-semibold text-[#5C5248] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B88736]">Conhecer as energias desta prática</summary>
            <p className="mt-2 text-sm leading-6 text-[#85786C]">Neste dia, as práticas energéticas foram organizadas para acompanhar a intenção “{item.title}”. A proposta é oferecer um campo de presença e integração enquanto você respira, observa o corpo e percorre a meditação. As ativações são programadas por Everton e você permanece livre para interromper a experiência a qualquer momento.</p>
            <div className="mt-4 space-y-3">{item.energyNotes.map((note,index)=><div key={note.name} className="rounded-2xl border border-[#B88736]/14 bg-white/70 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,.02)]"><strong className="block text-sm text-[#2A2420]">{note.name}</strong><span className="mt-2 block text-sm leading-6 text-[#85786C]"><b>Foco nesta prática:</b> {note.focus}</span><span className="mt-2 block text-sm leading-6 text-[#85786C]">{index===0?`Durante a condução, esta combinação é utilizada como apoio energético ao propósito de ${item.title.toLowerCase()}, acompanhando a respiração, a presença corporal e o movimento interno proposto para o Dia ${day}.`:`As frequências associadas a estes elementos acompanham as regiões e qualidades indicadas acima, funcionando dentro da proposta espiritual desta jornada como suporte à integração do trabalho do dia.`}</span></div>)}</div>
          </details>
          <p className="flex items-start gap-2 text-xs leading-5 text-[#85786C]"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#B88736]"/>Esta jornada é uma experiência espiritual e integrativa complementar. Ela não substitui atendimento médico, psicológico ou apoio humano necessário.</p>
          <div className="ep-reintegration-footer flex items-center justify-between gap-3 border-t border-[#B88736]/16 pt-5"><button disabled={day===1} onClick={()=>setDay(day-1)} className="ep-reintegration-nav-button flex items-center gap-1 rounded-full border border-[#B88736]/18 bg-white/75 px-3 py-2 text-sm font-semibold text-[#2A2420] disabled:opacity-30"><ChevronLeft size={18}/>Anterior</button><button onClick={complete} className="ep-gold-button rounded-full px-5 py-3 text-sm font-bold">{day===21?'Concluir jornada':'Concluir dia'}</button><button disabled={day===21} onClick={()=>setDay(day+1)} className="ep-reintegration-nav-button flex items-center gap-1 rounded-full border border-[#B88736]/18 bg-white/75 px-3 py-2 text-sm font-semibold text-[#2A2420] disabled:opacity-30">Próximo<ChevronRight size={18}/></button></div>
        </div>
      </section>
    </main>
    {showPausaConsciente && <section ref={pauseRef} data-ep-reintegration-modal="true" role="dialog" aria-modal="true" aria-label="Pausa Consciente" className="fixed inset-0 z-[130] overflow-y-auto bg-[#F8F4EC]">
      <button onClick={() => setShowPausaConsciente(false)} className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-[140] min-h-11 rounded-full border border-[#E5DAC6] bg-white/90 px-4 py-2 text-sm font-semibold text-[#5C5248] shadow-sm">Fechar</button>
      <PausaConscienteLight />
    </section>}
    {showReflexao && <section ref={reflectionRef} data-ep-reintegration-modal="true" role="dialog" aria-modal="true" aria-label="Ainda Há Algo em Mim" className="fixed inset-0 z-[130] overflow-y-auto bg-[#F8F4EC]">
      <button onClick={() => setShowReflexao(false)} className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-[140] min-h-11 rounded-full border border-[#E5DAC6] bg-white/90 px-4 py-2 text-sm font-semibold text-[#5C5248] shadow-sm">Fechar</button>
      <AindaHaAlgoEmMimLight onFinishReflection={() => setShowReflexao(false)} />
    </section>}
    {started && <section data-ep-reintegration-running="true" className="ep-reintegration-running fixed inset-0 z-[120] flex min-h-[100dvh] flex-col overflow-hidden bg-[#031426] text-[#F8E8C2]" aria-label="Meditação guiada em andamento">
      <div className="ep-reintegration-running-backdrop absolute inset-[-7%] scale-110 bg-cover bg-center opacity-45 blur-[12px]" style={{backgroundImage:`linear-gradient(180deg,${isEleganciaProfunda ? 'rgba(3,20,14,.38),rgba(3,20,14,.88)' : 'rgba(2,13,29,.38),rgba(2,13,29,.88)'}),url('${dayArtworkUrl}')`}}/>
      <div className="ep-reintegration-running-glow absolute inset-0" style={isEleganciaProfunda ? {background:'radial-gradient(circle at 50% 32%,rgba(212,175,55,.20),transparent 34%),linear-gradient(180deg,rgba(3,20,14,.18),rgba(3,20,14,.72) 62%,rgba(2,12,9,.97))'} : {background:'radial-gradient(circle at 50% 32%,rgba(226,185,107,.22),transparent 34%),linear-gradient(180deg,rgba(1,14,32,.18),rgba(1,14,32,.72) 62%,rgba(1,10,24,.97))'}}/>
      <button onClick={()=>{stopSession();setStarted(false);}} className="ep-reintegration-running-close absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-20 rounded-full border border-[#D9B86C]/55 bg-[#06192B]/75 p-3 text-[#F7E7C0] shadow-[0_8px_28px_rgba(0,0,0,.3)] backdrop-blur-md" aria-label="Fechar meditação"><X size={22}/></button>
      <div className="relative z-10 flex flex-1 items-center justify-center pt-4">
        <div className="ep-reintegration-running-visual relative w-[82vw] max-w-[430px] drop-shadow-[0_0_28px_rgba(215,170,78,.16)]">
          <ReintegrationPresenceVisual day={day} elapsedSeconds={elapsedSeconds} />
        </div>
      </div>
      <div className="ep-reintegration-running-footer relative z-10 space-y-4 bg-gradient-to-t from-[#02101F] via-[#031426]/96 to-transparent px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-12 text-center">
        {playbackError && <p role="alert" className="rounded-xl border border-[#D9B86C] bg-[#06192B] p-3 text-sm text-[#FFF3D8]">{playbackError}</p>}
        {voiceLoading && <p role="status" className="text-sm text-[#FFF3D8]">Preparando a narração…</p>}
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-[#D9A84E]">Dia {day} · {item.title}</p>
        <p className="font-display text-2xl text-[#FFF3D8]">{playing?(elapsedSeconds>=1260&&elapsedSeconds<1620?'Absorção e silêncio':'Permaneça neste momento'):audioProgress>=100?'Meditação concluída':'Meditação pausada'}</p>
        <p className="mx-auto max-w-md text-base leading-7 text-[#E7E0D3]">{reflectionText}</p>
        <button onClick={() => setShowScript(true)} className="ep-reintegration-running-script-button rounded-full border border-[#D9B86C]/55 bg-[#071B2E]/72 px-4 py-2 text-sm text-[#F3DFC0] shadow-[0_8px_24px_rgba(0,0,0,.18)] backdrop-blur-md">Ler roteiro deste dia</button>
        <div className="ep-reintegration-running-progress mx-auto max-w-md"><div className="ep-reintegration-running-progress-track h-2 overflow-hidden rounded-full bg-white/20"><div className="ep-reintegration-running-progress-fill h-full rounded-full bg-gradient-to-r from-[#F1C66C] to-[#A97522] transition-all duration-500 shadow-[0_0_14px_rgba(232,184,82,.35)]" style={{width:`${audioProgress}%`}}/></div><div className="mt-2 flex justify-between text-xs text-[#E2D6C1]/80"><span>{formatTime(elapsedSeconds)}</span><span>{formatTime(totalSeconds)}</span></div></div>
        <div className="ep-reintegration-running-controls flex items-center justify-center gap-3"><button onClick={rewindMeditation} className="ep-reintegration-running-control flex items-center justify-center gap-2 rounded-full border border-[#D9B86C]/55 bg-[#071B2E]/72 px-4 py-4 text-sm font-semibold text-[#F3DFC0] backdrop-blur-md" aria-label="Voltar 15 segundos"><RotateCcw size={20}/>15s</button><button onClick={startGuidedMeditation} className="ep-reintegration-running-cta flex min-w-48 items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#F0C66D] to-[#A97422] px-6 py-4 font-bold text-[#1A1712] shadow-[0_8px_30px_rgba(204,151,52,.28)]">{playing?<Pause size={21}/>:<Play size={21}/>} {playing?'Pausar':audioProgress>=100?'Ouvir novamente':'Continuar'}</button></div>
      </div>
    </section>}
    {showScript && <section ref={scriptRef} data-ep-reintegration-modal="true" role="dialog" aria-modal="true" aria-label={`Roteiro do Dia ${day}: ${item.title}`} className="ep-reintegration-script fixed inset-0 z-[150] overflow-y-auto bg-[#F8F4EC] p-6 text-[#2A2420]">
      <div className="mx-auto max-w-2xl"><button autoFocus onClick={() => setShowScript(false)} className="ep-reintegration-script-close sticky top-0 float-right rounded-full border border-[#E5DAC6] bg-white px-4 py-3">Fechar roteiro</button><h2 className="mb-6 font-display text-2xl">Dia {day}: {item.title}</h2>
        {item.audioCues.map((cue, index) => <article key={cue.at} aria-current={index === activeCueIndex ? 'step' : undefined} className={`ep-reintegration-script-card mb-4 rounded-2xl border p-5 ${index === activeCueIndex ? 'border-[#B88736] bg-white' : 'border-[#E5DAC6]'}`}><time className="text-xs text-[#85786C]">{formatTime(cue.at)}</time><p className="mt-2 leading-7">{cue.text}</p></article>)}
      </div>
    </section>}
  </div>;
}
