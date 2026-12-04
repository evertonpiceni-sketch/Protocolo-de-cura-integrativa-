import { INTEGRATED_REIKI_DAYS, INTEGRATED_REIKI_ART, integratedReikiProgress } from '../data/integratedReikiJourney';
import React, { useEffect, useRef, useState } from 'react';
import { X, Play, Pause, RotateCcw, RotateCw, Volume2, BookOpen, ChevronLeft, Leaf, ShieldCheck, Heart, Loader2, LogOut } from 'lucide-react';
import { UserProfile } from '../types';
import { audioEngine, OFFICIAL_PROTOCOL_VOICE_ID } from '../lib/audio';
import { isElevenLabsVoiceId } from '../lib/voiceSelection';
import { isSolfeggioFrequency } from '../lib/protocolSessionAudioPolicy';
import { DISTANCE_TREATMENT_SCRIPT } from '../data/protocol_scripts';

interface ArcanjoProtocolViewProps {
  userProfile: UserProfile;
  onLogout: () => void;
  onClose?: () => void;
  initialCompletedDays?: number[];
  initialDay?: number;
  onCompletedDaysChange?: (days: number[]) => void;
}

type ProtocolConfig = typeof INTEGRATED_REIKI_DAYS[number];

type ApprovedSection = {
  key: 'INTRO' | 'MIGUEL' | 'VIOLETA' | 'RAFAEL' | 'ANCORAMENTO';
  title: string;
  fullText: string;
  ttsScript: string;
};

const DADOS_PROTOCOLO = Object.fromEntries(INTEGRATED_REIKI_DAYS.map(day=>[day.dia,day]));

const APPROVED_SECTIONS: ApprovedSection[] = [
  { key: 'INTRO', ...DISTANCE_TREATMENT_SCRIPT.INTRO },
  { key: 'MIGUEL', ...DISTANCE_TREATMENT_SCRIPT.MIGUEL },
  { key: 'VIOLETA', ...DISTANCE_TREATMENT_SCRIPT.VIOLETA },
  { key: 'RAFAEL', ...DISTANCE_TREATMENT_SCRIPT.RAFAEL },
  { key: 'ANCORAMENTO', ...DISTANCE_TREATMENT_SCRIPT.ANCORAMENTO },
];

function dayIntroduction(config: ProtocolConfig) {
  return `Dia ${config.dia}. ${config.nome}. ${config.subtitulo}. A frequência sonora escolhida para este dia é ${config.freq} hertz. Leve sua atenção para ${config.local}. A intenção de hoje é ${config.intencao}.`;
}

function approvedDisplayScript(config: ProtocolConfig) {
  const sections = APPROVED_SECTIONS.map(section => `${section.title.toUpperCase()}\n\n${section.fullText}`).join('\n\n');
  return `INTENÇÃO DO DIA\n\n${dayIntroduction(config)}\n\n${sections}`;
}

function IntegratedDayArtwork({ config }: { config: ProtocolConfig }) {
 const {x,y,width,height}=config.artwork;
 return <figure className="mx-auto max-w-[230px] space-y-3" data-reiki-art-day={config.dia}>
  <div role="img" aria-label={`Dia ${config.dia}: ${config.nome}. ${config.intencao}`} className="rounded-2xl border border-[#B88736]/30" style={{aspectRatio:`${width}/${height}`,backgroundImage:`url('${INTEGRATED_REIKI_ART}')`,backgroundSize:`${906/width*100}% ${1280/height*100}%`,backgroundPosition:`${x/(906-width)*100}% ${y/(1280-height)*100}%`,backgroundRepeat:'no-repeat'}} />
  <figcaption className="text-center"><h2 className="font-display text-2xl">{config.nome}</h2><p className="mt-2 text-sm leading-relaxed">{config.intencao}</p></figcaption>
 </figure>;
}

export default function ArcanjoProtocolView({ userProfile, onClose, onLogout, initialCompletedDays, initialDay, onCompletedDaysChange }: ArcanjoProtocolViewProps) {
  const [diaAtual, setDiaAtual] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const [isProtocolFrequencyActive, setIsProtocolFrequencyActive] = useState(false);
  const isEleganciaProfunda = typeof document !== 'undefined' && document.documentElement.dataset.layout === 'elegancia-profunda';
  const isEssenciaLuminosa = typeof document !== 'undefined' && document.documentElement.dataset.layout === 'essencia-luminosa';
  const isMisticoModerno = typeof document !== 'undefined' && document.documentElement.dataset.layout === 'mistico-moderno';
  const [hasStarted, setHasStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [showRoteiro, setShowRoteiro] = useState(false);
  const [completedDays, setCompletedDays] = useState<number[]>([]);
  const fallbackTimerRef = useRef<number | null>(null);
  const narrationRunRef = useRef(0);
  const config = DADOS_PROTOCOLO[diaAtual];
  const requiresNeuralVoice = isEleganciaProfunda || isEssenciaLuminosa;
  const stopProtocolFrequency = () => {
    if (isSolfeggioFrequency(audioEngine.getCurrentSynthType())) {
      audioEngine.stopBG();
    }
    setIsProtocolFrequencyActive(false);
  };
  const playProtocolFrequency = () => {
    if (userProfile.audioEnabled === false) {
      stopProtocolFrequency();
      return;
    }
    audioEngine.startBG(`${config.freq}hz`, 'arcanjo');
    setIsProtocolFrequencyActive(true);
  };
  const prepareFrequencyForNarration = () => {
    if (requiresNeuralVoice) stopProtocolFrequency();
    else if (!isMisticoModerno) playProtocolFrequency();
  };
  const hasKnownDuration = Number.isFinite(duration) && duration > 0;
  const progressPercent = hasKnownDuration ? Math.min(100, Math.max(0, elapsed / duration * 100)) : null;
  const activeSection = APPROVED_SECTIONS[Math.min(activeSectionIndex, APPROVED_SECTIONS.length - 1)];

  useEffect(() => {
    let done: number[] = [];
    if (Array.isArray(initialCompletedDays)) {
      done = integratedReikiProgress(initialCompletedDays);
    } else {
      for (let i = 1; i <= 21; i++) if (localStorage.getItem(`reiki_integrada_21_dia_${i}`) === 'true') done.push(i);
    }
    setCompletedDays(done);
    setDiaAtual(initialDay && DADOS_PROTOCOLO[initialDay] ? initialDay : INTEGRATED_REIKI_DAYS.map(day=>day.dia).find(d => !done.includes(d)) || 1);
    return () => {
      narrationRunRef.current += 1;
      if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
      audioEngine.stopSpeech();
      audioEngine.stopSynth();
    };
  }, [initialCompletedDays]);

  useEffect(() => {
    if (!isPlaying || hasKnownDuration || !hasStarted) {
      if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
      return;
    }
    fallbackTimerRef.current = window.setInterval(() => setElapsed(previous => previous + 1), 1000);
    return () => {
      if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    };
  }, [isPlaying, hasKnownDuration, hasStarted]);

  const practiceMusic = userProfile.bgMusicType;
  useEffect(() => {
    if (!isMisticoModerno || !isPlaying || userProfile.audioEnabled === false || practiceMusic === 'none') return;
    // The existing ambient presets contain quiet music. Replace a tonal
    // Solfeggio selection with that music only for this narrated practice.
    audioEngine.startBG(isSolfeggioFrequency(practiceMusic) ? 'waves' : practiceMusic, 'arcanjo');
    return () => audioEngine.stopBG();
  }, [isMisticoModerno, isPlaying, userProfile.audioEnabled, practiceMusic]);

  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2,'0')}:${Math.floor(seconds % 60).toString().padStart(2,'0')}`;

  const resetPlayback = (restoreFrequency = false) => {
    narrationRunRef.current += 1;
    if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
    fallbackTimerRef.current = null;
    audioEngine.stopSpeech();
    if (requiresNeuralVoice) {
      if (restoreFrequency) playProtocolFrequency();
      else stopProtocolFrequency();
    } else {
      audioEngine.stopSynth();
      setIsProtocolFrequencyActive(false);
    }
    setIsPlaying(false);
    setIsPreparingAudio(false);
    setHasStarted(false);
    setElapsed(0);
    setDuration(0);
    setActiveSectionIndex(0);
    setVoiceError(false);
  };

  const complete = () => {
    localStorage.setItem(`reiki_integrada_21_dia_${diaAtual}`, 'true');
    const next = [...new Set([...completedDays, diaAtual])].sort((a,b) => a-b);
    setCompletedDays(next);
    onCompletedDaysChange?.(next);
    resetPlayback(requiresNeuralVoice);
  };

  const startNativeFallback = (runId: number) => {
    if (isEleganciaProfunda || isEssenciaLuminosa) {
      playProtocolFrequency();
      setIsPreparingAudio(false);
      setIsPlaying(false);
      setHasStarted(false);
      setVoiceError(true);
      return;
    }
    setDuration(0);
    setElapsed(0);
    setActiveSectionIndex(0);
    setIsPreparingAudio(false);
    setIsPlaying(true);
    setHasStarted(true);

    const chunks = [dayIntroduction(config), ...APPROVED_SECTIONS.map(section => section.ttsScript)];
    const playChunk = (index: number) => {
      if (runId !== narrationRunRef.current) return;
      if (index >= chunks.length) {
        complete();
        return;
      }
      setActiveSectionIndex(Math.max(0, index - 1));
      void audioEngine.speakWithElevenLabsOrFallback(
        chunks[index],
        userProfile.voiceVolume ?? 0.9,
        () => { if (runId === narrationRunRef.current) setIsPlaying(true); },
        () => playChunk(index + 1),
        undefined,
        undefined,
        {
          voiceId: userProfile.voiceId || (userProfile.preferredVoiceGender === 'feminina' ? 'Rachel' : 'Marcus'),
          rate: userProfile.voiceRate ?? 0.84,
          pitch: userProfile.voicePitch ?? 1,
          lang: 'pt-BR',
          preferElevenLabs: false,
          userName: userProfile.name
        }
      );
    };
    playChunk(0);
  };

  const start = () => {
    resetPlayback(false);
    if (isEleganciaProfunda && !isElevenLabsVoiceId(userProfile.voiceId)) {
      setVoiceError(true);
      if (requiresNeuralVoice) playProtocolFrequency();
      return;
    }
    setVoiceError(false);
    audioEngine.unlock();
    prepareFrequencyForNarration();
    setIsPreparingAudio(true);
    setHasStarted(true);
    const runId = narrationRunRef.current;
    const parts = [dayIntroduction(config), ...APPROVED_SECTIONS.map(section => section.ttsScript)];

    void audioEngine.playGuidedMeditation(parts, {
      title: `Dia ${config.dia} — São Miguel, Chama Violeta e São Rafael`,
      subtitle: `${config.nome} • ${config.freq} Hz`,
      voiceId: isEleganciaProfunda
        ? userProfile.voiceId
        : isEssenciaLuminosa
          ? (isElevenLabsVoiceId(userProfile.voiceId) ? userProfile.voiceId : OFFICIAL_PROTOCOL_VOICE_ID)
          : userProfile.voiceId || (userProfile.preferredVoiceGender === 'feminina' ? 'Rachel' : 'Marcus'),
      volume: userProfile.voiceVolume ?? 0.9,
      userName: userProfile.name,
      requireExplicitVoiceId: isEleganciaProfunda || isEssenciaLuminosa,
      onStart: () => {
        if (runId !== narrationRunRef.current) return;
        prepareFrequencyForNarration();
        setIsPreparingAudio(false);
        setIsPlaying(true);
      },
      onPause: () => {
        if (runId !== narrationRunRef.current) return;
        setIsPlaying(false);
        if (requiresNeuralVoice) playProtocolFrequency();
        else {
          audioEngine.stopSynth();
          setIsProtocolFrequencyActive(false);
        }
      },
      onTimeUpdate: (seconds, realDuration) => {
        if (runId !== narrationRunRef.current) return;
        setElapsed(Number.isFinite(seconds) ? seconds : 0);
        setDuration(Number.isFinite(realDuration) && realDuration > 0 ? realDuration : 0);
      },
      onEnd: () => {
        if (runId === narrationRunRef.current) complete();
      },
      onError: () => {
        if (runId !== narrationRunRef.current) return;
        audioEngine.stopSpeech();
        if (requiresNeuralVoice) {
          playProtocolFrequency();
          setIsPreparingAudio(false);
          setIsPlaying(false);
          setHasStarted(false);
          setVoiceError(true);
          return;
        }
        startNativeFallback(runId);
      }
    });
  };

  const togglePlayback = () => {
    if (isPreparingAudio) return;
    if (isEleganciaProfunda && !isElevenLabsVoiceId(userProfile.voiceId)) {
      setVoiceError(true);
      return;
    }
    if (!hasStarted) {
      start();
      return;
    }
    if (isPlaying) {
      // The guided-audio onpause callback restores the daily frequency exactly once.
      audioEngine.pauseSpeech();
      return;
    }
    // Ao retomar a voz neural, interrompe novamente a frequência restaurada na pausa.
    if (requiresNeuralVoice) stopProtocolFrequency();
    audioEngine.resumeSpeech();
    if (!requiresNeuralVoice) {
      if (!isMisticoModerno) playProtocolFrequency();
      setIsPlaying(true);
    }
  };

  const selectDay = (day: number) => {
    resetPlayback();
    if (!DADOS_PROTOCOLO[day]) return;
    setDiaAtual(day);
    setShowRoteiro(false);
  };

  const seek = (offset: number) => {
    if (!hasKnownDuration) return;
    audioEngine.seekSpeech(offset);
  };

  return <div id="arcanjo-protocol-view" data-integrated-reiki="true" className="fixed inset-0 z-[100] overflow-y-auto bg-[#F8F4EC] text-[#2A2420]">
    <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_0,rgba(214,167,86,.12),transparent_30rem),linear-gradient(180deg,#FBF8F2,#F8F4EC)]" />
    <header className="sticky top-0 z-20 border-b border-[#B88736]/20 bg-[#F8F4EC]/92 px-4 py-4 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <button onClick={onClose} className="flex h-11 w-11 items-center justify-center text-[#B88736] shrink-0" aria-label="Voltar"><ChevronLeft size={25}/></button>
        <div className="text-center min-w-0">
          <div className="text-[10px] sm:text-xs uppercase tracking-[.22em] text-[#B88736] truncate">21 dias</div>
          <h1 className="mt-0.5 font-display text-base sm:text-lg truncate">Jornada Integrada</h1>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onLogout && (
            <button
              onClick={onLogout}
              className="min-h-11 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer shadow-sm"
              title="Encerrar sessão e sair da conta"
            >
              <LogOut size={13} className="text-rose-600" />
              <span>Sair</span>
            </button>
          )}
          <button onClick={onClose} className="flex h-11 w-11 items-center justify-center text-[#B88736]" aria-label="Fechar"><X size={23}/></button>
        </div>
      </div>
    </header>

    <main className="relative z-10 mx-auto w-full max-w-[500px] space-y-5 px-4 py-6 pb-16">
      <details className="ep-forest-panel rounded-3xl p-4 space-y-3">
        <summary className="cursor-pointer">Ver o mapa completo dos 21 dias</summary>
        <h2 id="integrated-journey-map-title" className="font-display text-xl">Jornada Integrada — Mapa Visual dos 21 Dias</h2>
        <p className="text-sm leading-relaxed">São Miguel: presença e proteção, dias 1 a 7. Chama Violeta: transmutação e libertação, dias 8 a 14. Arcanjo Rafael: integração e recomeço, dias 15 a 21.</p>
        <a href="/brand/jornada-integrada-21-dias-aprovada.jpg" target="_blank" rel="noopener noreferrer" className="block" aria-label="Ampliar o mapa visual completo dos 21 dias">
          <img src="/brand/jornada-integrada-21-dias-aprovada.jpg" alt="Mapa aprovado dos 21 dias, organizado em três ciclos com figuras humanas e luz azul-dourada, violeta e verde-esmeralda." className="w-full h-auto rounded-xl" />
          <span className="block mt-2 text-sm underline">Ampliar mapa dos 21 dias</span>
        </a>
      </details>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-center gap-2 text-sm text-[#5C6A60]"><ShieldCheck size={18} className="text-[#B88736]"/><span>Dia {config.dia} de 21</span><span className="text-[#B88736]/60">•</span><span>Solfeggio {config.freq} Hz</span></div>
        <p className="mb-4 text-center font-display text-xl">{config.subtitulo}</p>
        <IntegratedDayArtwork config={config}/>
      </section>

      <section className="space-y-5">
        <div className="ep-forest-panel rounded-[1.75rem] p-5 sm:p-7">
          <div className="mb-3 flex items-center justify-between gap-3 text-sm">
            <span className="text-[#B88736]">{hasKnownDuration ? 'Narração aprovada em reprodução' : activeSection?.title || 'Roteiro aprovado'}</span>
            <span className="font-mono text-[#d9e6dc]">{formatTime(elapsed)} / {hasKnownDuration ? formatTime(duration) : '--:--'}</span>
          </div>
          {hasKnownDuration ? (
            <div className="h-2 overflow-hidden rounded-full bg-black/30" role="progressbar" aria-label="Progresso da narração" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent || 0)}>
              <div className="h-full rounded-full transition-all duration-300" style={{width:`${progressPercent || 0}%`,background:`linear-gradient(90deg,#c69b3d,${config.corSecundaria})`,boxShadow:`0 0 12px ${config.cor}`}}/>
            </div>
          ) : (
            <div className="h-2 overflow-hidden rounded-full bg-black/30" role="progressbar" aria-label="Duração da narração ainda não disponível">
              {hasStarted && <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-transparent via-[#d4af37] to-transparent" />}
            </div>
          )}

          <div className="mt-6 flex items-center justify-center gap-5">
            <button disabled={!hasKnownDuration} className="flex h-11 w-11 items-center justify-center rounded-xl text-[#d7e2d8] disabled:opacity-30" aria-label="Voltar dez segundos" onClick={()=>seek(-10)}><RotateCcw/></button>
            <button onClick={togglePlayback} disabled={isPreparingAudio} className="ep-gold-button flex h-20 w-20 items-center justify-center rounded-full disabled:opacity-70" aria-label={isPreparingAudio?'Preparando voz humana':isPlaying?'Pausar':'Iniciar ou continuar'}>{isPreparingAudio?<Loader2 size={32} className="animate-spin"/>:isPlaying?<Pause size={34}/>:<Play size={35} className="ml-1"/>}</button>
            <button disabled={!hasKnownDuration} className="flex h-11 w-11 items-center justify-center rounded-xl text-[#d7e2d8] disabled:opacity-30" aria-label="Avançar dez segundos" onClick={()=>seek(10)}><RotateCw/></button>
          </div>

          {voiceError && <p role="alert" className="ep-voice-error mt-4 rounded-xl px-4 py-3 text-xs">{isEssenciaLuminosa ? 'A narração neural está indisponível. A voz do dispositivo não será usada.' : 'Selecione uma voz neural válida em Ajustes de áudio. O Estilo 2 não usará a voz do dispositivo.'}</p>}
          {!isMisticoModerno && <div role="status" aria-live="polite" className="mt-4 flex items-center justify-center gap-2 text-center text-sm text-[#bad0c4]">
            <Volume2 size={17}/>
            <span>
              {!userProfile.audioEnabled
                ? 'Áudio desativado — nenhuma frequência será reproduzida.'
                : requiresNeuralVoice
                  ? isPreparingAudio
                    ? `Preparando narração neural — Solfeggio ${config.freq} Hz suspenso.`
                    : isPlaying
                      ? `Narração neural ativa — Solfeggio ${config.freq} Hz suspenso.`
                      : isProtocolFrequencyActive
                        ? `Solfeggio ${config.freq} Hz ativo durante a pausa ou após a narração.`
                        : hasStarted
                          ? `Narração pausada — Solfeggio ${config.freq} Hz suspenso.`
                          : `Pronto — Solfeggio ${config.freq} Hz será ativado somente durante pausas ou após a narração.`
                  : isPreparingAudio
                    ? 'Preparando narração aprovada…'
                    : isPlaying
                      ? `Voz humana + Solfeggio ${config.freq} Hz ativos`
                      : hasStarted
                        ? `Pausado — Solfeggio ${config.freq} Hz interrompido`
                        : `Pronto — Solfeggio ${config.freq} Hz será reproduzido junto com a narração`}
            </span>
          </div>}
        </div>

        {!isMisticoModerno && <div className="ep-forest-panel rounded-[1.75rem] p-5 sm:p-7">
          <div className="flex items-center gap-2 text-[#B88736]"><Leaf size={18}/><span className="text-xs uppercase tracking-[.2em]">Intenção do dia</span></div>
          <h2 className="mt-3 font-display text-3xl font-semibold" style={{color:config.corSecundaria}}>{config.nome}</h2>
          <p className="mt-2 text-base text-[#e9f1e9]">{config.subtitulo}</p>
          <p className="mt-4 border-t border-[#B88736]/20 pt-4 text-center font-display text-xl italic leading-8 text-[#f5e8bd]">{config.intencao}.</p>
        </div>}

        {!isMisticoModerno && <div className="ep-forest-panel rounded-[1.75rem] p-5 sm:p-7">
          <div className="text-center">
            <p className="text-xs uppercase tracking-[.2em] text-[#B88736]">Roteiro aprovado reconectado</p>
            <p className="mt-2 text-sm text-[#e9f1e9]">Reiki São Miguel • Chama Violeta • Raio de Ouro e Verde de São Rafael</p>
          </div>
          <button onClick={()=>setShowRoteiro(!showRoteiro)} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#B88736]/35 px-4 py-3 text-sm text-[#f0d989]"><BookOpen size={17}/>{showRoteiro?'Ocultar roteiro':'Ler roteiro completo'}</button>
          {showRoteiro&&<div className="mt-4 whitespace-pre-line rounded-2xl bg-black/20 p-5 text-base leading-7 text-[#e6eee8]">{approvedDisplayScript(config)}</div>}
        </div>}

        {(!isMisticoModerno || !hasStarted) && <div className="ep-forest-panel rounded-[1.75rem] p-5 sm:p-7">
          <div className="mb-5 text-center"><h3 className="font-display text-2xl text-[#f5e8bd]">Seu progresso</h3><p className="mt-1 text-sm text-[#bad0c4]">Equilíbrio hoje, presença amanhã.</p></div>
          <div className="grid grid-cols-7 gap-2" aria-label="21 dias da Jornada Integrada">{INTEGRATED_REIKI_DAYS.map(({dia:day})=>{const dayConfig=DADOS_PROTOCOLO[day];const done=completedDays.includes(day);return <button key={day} onClick={()=>selectDay(day)} aria-current={diaAtual===day ? 'step' : undefined} aria-label={`Abrir dia ${day}, ${dayConfig.nome}`} className={`flex min-w-0 flex-col items-center gap-2 rounded-xl border px-1 py-3 ${diaAtual===day?'border-[#B88736] bg-[#e5c66f]/12':'border-[#B88736]/15 bg-black/10'}`}><span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold" style={{background:done||diaAtual===day?dayConfig.cor:'#214536',color:'#fff'}}>{done?'✓':day}</span><span className="hidden text-[11px] text-[#c8d8cc] sm:block">{dayConfig.nome}</span></button>})}</div>
        </div>}

        <button className="ep-gold-button flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 font-semibold" onClick={complete}><Heart size={18}/>Concluir o momento de hoje</button>
        <p className="px-4 text-center text-xs leading-5 text-[#5C6A60]">Prática espiritual e integrativa. Não substitui cuidados médicos, psicológicos ou outros tratamentos de saúde.</p>
      </section>
    </main>
  </div>;
}
