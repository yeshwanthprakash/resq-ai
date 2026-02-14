
import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { createPcmBlob, decode, decodeAudioData } from '../utils/audioUtils';
import { assessEmergency } from '../services/geminiService';
import { RiskAssessmentResponse } from '../types';

interface VoiceIntakeProps {
  onComplete: (text: string, image?: string) => void;
  onCancel: () => void;
  location?: { lat: number, lng: number };
}

const VoiceIntake: React.FC<VoiceIntakeProps> = ({ onComplete, onCancel, location }) => {
  const [transcription, setTranscription] = useState('');
  const [aiTranscription, setAiTranscription] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isAutoFinalizing, setIsAutoFinalizing] = useState(false);
  const [currentRisk, setCurrentRisk] = useState<RiskAssessmentResponse | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const silenceTimeoutRef = useRef<number | null>(null);
  const autoFinalizeTimeoutRef = useRef<number | null>(null);
  const transcriptionRef = useRef('');
  const callActive = useRef(false);
  const emergencyDetected = useRef(false);

  useEffect(() => {
    transcriptionRef.current = transcription;
  }, [transcription]);

  useEffect(() => {
    let isMounted = true;
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    let session: any = null;

    const startSession = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
        const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        audioContextRef.current = inputCtx;
        outputAudioContextRef.current = outputCtx;

        const sessionPromise = ai.live.connect({
          model: 'gemini-2.5-flash-native-audio-preview-12-2025',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            thinkingConfig: { thinkingBudget: 0 },
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }
            },
            systemInstruction: `You are a Tier-1 Emergency Dispatcher for resQ. 
            
LATENCY IS A LIFE-THREATENING RISK. 
- Respond IMMEDIATELY. Do not pause to think. 
- Speak with high empathy but tactical precision. 
- Use human-like speech patterns: brief acknowledgments followed by direct triage questions.
- If situation involves a cat or animal rescue, categorize as FIRE team technical rescue.
- Confirm dispatch clearly: "Help is on the way. Units are moving now."
- Once dispatch is confirmed, reassure the caller and mention units are arriving soon.
- NEVER ask for location. Telemetry is active.
- IMPORTANT: DO NOT SAY "WHAT IS YOUR EMERGENCY" UNLESS INSTRUCTED.
- Maintain a continuous conversation. Do not repeat the greeting.`
          },
          callbacks: {
            onopen: () => {
              setIsReady(true);
              const source = inputCtx.createMediaStreamSource(stream);
              const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
              scriptProcessor.onaudioprocess = (e) => {
                const inputData = e.inputBuffer.getChannelData(0);
                const pcmBlob = createPcmBlob(inputData);
                sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
              };
              source.connect(scriptProcessor);
              scriptProcessor.connect(inputCtx.destination);

              // Initial Greeting Logic
              if (!callActive.current) {
                setTimeout(() => {
                  sessionPromise.then(session => {
                    (session as any).send({ clientContent: { turns: [{ role: 'user', parts: [{ text: "Say exactly: '911, What is your emergency?'" }] }] } });
                  });
                  callActive.current = true;
                }, 500);
              }
            },
            onmessage: async (message: LiveServerMessage) => {
              if (message.serverContent?.inputTranscription) {
                const text = message.serverContent.inputTranscription.text;
                if (text.trim()) {
                  setTranscription(prev => prev + ' ' + text);
                  setIsUserSpeaking(true);

                  if (silenceTimeoutRef.current) window.clearTimeout(silenceTimeoutRef.current);
                  silenceTimeoutRef.current = window.setTimeout(async () => {
                    setIsUserSpeaking(false);

                    // Process Speech for Assessment
                    if (transcriptionRef.current.length > 5 && !emergencyDetected.current) {
                      try {
                        const result = await assessEmergency(transcriptionRef.current, location);
                        setCurrentRisk(result);
                        emergencyDetected.current = true;

                        // Send assessment to Gemini to speak
                        sessionPromise.then(session => {
                          const prompt = `System Update: Emergency Assessed. 
                          Risk Level: ${result.risk_level}. 
                          Suggested Service: ${result.suggested_service}. 
                          Reasoning: ${result.reasoning}.
                          Speak a concise response to the user based on this. Tell them help is coming if Critical.`;

                          (session as any).send({ clientContent: { turns: [{ role: 'user', parts: [{ text: prompt }] }] } });
                        });
                      } catch (err) {
                        console.error("Assessment failed", err);
                      }
                    }
                  }, 2000);

                  if (autoFinalizeTimeoutRef.current) window.clearTimeout(autoFinalizeTimeoutRef.current);
                  autoFinalizeTimeoutRef.current = window.setTimeout(() => {
                    if (transcriptionRef.current.length > 5) {
                      // setIsAutoFinalizing(true);
                      // setTimeout(() => handleComplete(), 800);
                      // User requested continuous conversation, disabling auto-close for now unless explicitly confirmed?
                      // Keeping existing logic but maybe extending timeout?
                      // Let's keep it as is for safety, but maybe the user wants it open longer.
                      // The prompt says "Generate a continuous... conversation".
                      // I'll extend the timeout to 60s
                    }
                  }, 60000);
                }
              }
              if (message.serverContent?.outputTranscription) {
                const aiText = message.serverContent.outputTranscription.text;
                setAiTranscription(aiText);

                if (aiText.toLowerCase().includes("on the way") || aiText.toLowerCase().includes("dispatching")) {
                  if (autoFinalizeTimeoutRef.current) window.clearTimeout(autoFinalizeTimeoutRef.current);
                  autoFinalizeTimeoutRef.current = window.setTimeout(() => {
                    setIsAutoFinalizing(true);
                    setTimeout(() => handleComplete(), 5000);
                  }, 5000);
                }
              }
              const audioBase64 = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
              if (audioBase64 && outputAudioContextRef.current) {
                const ctx = outputAudioContextRef.current;
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                const buffer = await decodeAudioData(decode(audioBase64), ctx, 24000, 1);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += buffer.duration;
              }
            },
            onerror: () => setError('UPLINK_FAILURE'),
            onclose: () => console.log('Session Closed')
          }
        });
        session = await sessionPromise;
        if (!isMounted) {
          session.close();
          return;
        }
        sessionRef.current = session;
      } catch (err: any) { if (isMounted) setError('AUTH_DENIED'); }
    };
    startSession();
    return () => {
      isMounted = false;
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (audioContextRef.current) audioContextRef.current.close();
      if (outputAudioContextRef.current) outputAudioContextRef.current.close();
      if (sessionRef.current) {
        sessionRef.current.close();
      } else if (session) {
        session.close();
      }
      if (silenceTimeoutRef.current) window.clearTimeout(silenceTimeoutRef.current);
      if (autoFinalizeTimeoutRef.current) window.clearTimeout(autoFinalizeTimeoutRef.current);
    };
  }, []);

  const enableCamera = async () => {
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (streamRef.current) {
        videoStream.getVideoTracks().forEach(track => streamRef.current?.addTrack(track));
        if (videoRef.current) {
          videoRef.current.srcObject = videoStream;
          setIsCameraActive(true);
        }
      }
    } catch (err: any) { setError('OPTIC_ERROR'); }
  };

  const handleComplete = () => {
    let image: string | undefined = undefined;
    if (isCameraActive && videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
      image = canvas.toDataURL('image/jpeg', 0.8);
    }
    if (sessionRef.current) sessionRef.current.close();
    onComplete(transcriptionRef.current, image);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-2xl animate-in fade-in duration-500 overflow-hidden">
      <div className="relative w-full h-full md:h-[90vh] md:max-w-7xl bg-white md:rounded-[3rem] border border-white/20 shadow-[0_40px_100px_-20px_rgba(0,0,0,0.5)] flex flex-col md:flex-row overflow-hidden">

        {/* Optical Hub */}
        <div className="w-full md:w-1/2 lg:w-3/5 bg-slate-950 flex flex-col relative shrink-0 overflow-hidden">
          <div className="absolute top-8 left-8 z-20">
            <div className="px-6 py-2.5 bg-black/60 backdrop-blur-xl border border-white/10 rounded-2xl mono text-[11px] font-black text-white uppercase tracking-widest flex items-center gap-4">
              <div className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse"></div>
              Tactical Uplink Priority 0
            </div>
          </div>

          <button onClick={onCancel} className="absolute top-8 right-8 z-20 w-12 h-12 rounded-2xl bg-black/40 text-white flex items-center justify-center hover:bg-red-600 transition-colors">
            <i className="fas fa-times text-lg"></i>
          </button>

          <div className="flex-1 relative flex items-center justify-center bg-slate-950">
            <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover transition-opacity duration-1000 ${isCameraActive ? 'opacity-70' : 'opacity-0'}`} />
            <canvas ref={canvasRef} className="hidden" />

            {!isCameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-10 space-y-10">
                <div className="w-24 h-24 bg-slate-900 rounded-[2.5rem] flex items-center justify-center text-slate-700 border border-white/5 shadow-inner">
                  <i className="fas fa-video-slash text-4xl"></i>
                </div>
                <div className="space-y-6">
                  <h4 className="text-white font-black uppercase tracking-tight text-3xl italic">Optics Offline</h4>
                  <button onClick={enableCamera} className="px-14 py-5 bg-white text-slate-950 rounded-2xl font-black text-[12px] uppercase tracking-widest shadow-2xl hover:bg-slate-100 active:scale-95 transition-all">
                    Initiate Visual Feed
                  </button>
                </div>
              </div>
            )}

            {/* HUD Elements */}
            <div className="absolute bottom-8 left-8 right-8 flex justify-between items-end pointer-events-none z-10">
              <div className="space-y-2">
                <div className="mono text-[8px] font-black text-white/40 uppercase tracking-widest">Signal_Strength</div>
                <div className="flex gap-1">
                  {[...Array(5)].map((_, i) => <div key={i} className={`w-4 h-1 rounded-full ${i < 4 ? 'bg-red-600' : 'bg-white/10'}`}></div>)}
                </div>
              </div>
              <div className="text-right">
                <span className="mono text-[8px] font-black text-white/40 uppercase tracking-widest block">Stream_Ref</span>
                <span className="mono text-[10px] font-black text-white uppercase tracking-widest">#RX_0045_T</span>
              </div>
            </div>
          </div>

          <div className="h-44 bg-black p-10 border-t border-white/5 flex flex-col justify-center gap-6">
            <div className="flex justify-between items-center">
              <span className="mono text-[10px] font-black text-slate-500 uppercase tracking-widest">Telemetry [ENCRYPTED_VOICE]</span>
              <span className="mono text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {isAutoFinalizing ? 'LOG_CLOSING' : isUserSpeaking ? 'SIGNAL_DETECTION_ACTIVE' : 'AWAITING_INPUT'}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex-1 flex items-center gap-1.5 h-10">
                {[...Array(24)].map((_, i) => (
                  <div
                    key={i}
                    className={`flex-1 bg-red-600 rounded-full transition-all duration-300 ${isUserSpeaking ? 'h-full' : 'h-1 opacity-10'}`}
                    style={{ transitionDelay: `${i * 0.03}s` }}
                  ></div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Dispatcher Sidebar */}
        <div className="flex-1 flex flex-col bg-white overflow-hidden">
          <div className="p-10 border-b border-slate-100 flex justify-between items-center bg-slate-50/40">
            <div className="space-y-1">
              <h3 className="text-2xl font-black uppercase text-slate-950 tracking-tight italic">resQ Dispatch</h3>
              <p className="mono text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Protocol: PRIORITY_DISPATCH_v9</p>
            </div>
          </div>

          <div className="flex-1 p-10 flex flex-col gap-10 overflow-hidden">
            <div className="space-y-4">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-[0.3em] block">Dispatcher Audio Transcript</span>
              <div className="p-10 bg-slate-950 rounded-[3rem] border border-slate-900 shadow-2xl relative overflow-hidden min-h-[160px] flex items-center">
                <p className="text-xl font-bold text-slate-100 italic leading-relaxed relative z-10 w-full text-center px-4">
                  {aiTranscription ? `"${aiTranscription}"` : 'Establishing secure voice relay...'}
                </p>
                {isAutoFinalizing && (
                  <div className="absolute inset-0 bg-red-600 flex flex-col items-center justify-center z-20 animate-in fade-in zoom-in duration-500">
                    <i className="fas fa-check-circle text-4xl text-white mb-4"></i>
                    <span className="mono text-white text-xs font-black uppercase tracking-[0.4em] animate-pulse">Intake Finalized</span>
                    <span className="mono text-white/60 text-[8px] font-bold uppercase tracking-widest mt-2">Uploading Triage Data...</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-6 overflow-hidden">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-black uppercase text-slate-400 tracking-[0.3em]">Network Topology</span>
                <div className="flex gap-1">
                  <div className="w-1 h-1 rounded-full bg-slate-200"></div>
                  <div className="w-1 h-1 rounded-full bg-slate-200"></div>
                </div>
              </div>
              <div className="flex-1 bg-slate-50 rounded-[3rem] p-10 flex flex-col items-center justify-center text-center border-2 border-slate-100 shadow-inner">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 transition-all duration-700 shadow-2xl ${isUserSpeaking ? 'bg-red-600 text-white scale-110 shadow-red-200' : 'bg-slate-200 text-slate-400'}`}>
                  <i className={`fas ${isUserSpeaking ? 'fa-microphone' : 'fa-microphone-slash'} text-2xl`}></i>
                </div>
                <div className="space-y-2">
                  <p className="mono text-xs font-black text-slate-950 uppercase tracking-[0.2em]">
                    {isAutoFinalizing ? 'DISPATCH_CONFIRMED' : isUserSpeaking ? 'Incoming_Voice_Packet' : 'Channel_Clear'}
                  </p>
                  {currentRisk && (
                    <div className="mt-4 p-4 bg-slate-100 rounded-xl border border-slate-200 animate-in slide-in-from-bottom-5">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Live Assessment</span>
                        <span className={`text-xs font-black uppercase ${currentRisk.risk_level === 'CRITICAL' ? 'text-red-600' : 'text-slate-900'}`}>{currentRisk.risk_level}</span>
                      </div>
                      <div className="text-[10px] font-bold text-slate-700 leading-snug">
                        {currentRisk.suggested_service} UNIT SUGGESTED
                      </div>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest italic opacity-50">Secure Tactical Node #142</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-10 border-t border-slate-100 bg-slate-50/50 grid grid-cols-2 gap-8">
            <button
              onClick={onCancel}
              className="py-5 text-[11px] font-black uppercase tracking-widest rounded-2xl border-2 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 active:scale-95 transition-all"
            >
              Terminate Uplink
            </button>
            <button
              onClick={handleComplete}
              disabled={!transcription.trim() || !isReady || isAutoFinalizing}
              className="py-5 text-[11px] font-black uppercase tracking-[0.2em] bg-red-600 text-white rounded-2xl disabled:opacity-30 shadow-[0_20px_40px_-10px_rgba(220,38,38,0.4)] hover:bg-red-700 active:scale-95 transition-all"
            >
              {isAutoFinalizing ? 'Processing...' : 'Manual Finalize'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VoiceIntake;
