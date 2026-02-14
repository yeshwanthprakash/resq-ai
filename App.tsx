
import React, { useState, useEffect, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { AssessmentRecord, RiskAssessmentResponse, AppView, ServiceType, RecordStatus } from './types';
import { assessEmergency } from './services/geminiService';
import VoiceIntake from './components/VoiceIntake';
import ServiceStation from './components/ServiceStation';

type UserRole = 'CALLER' | 'OPERATOR' | null;

const App: React.FC = () => {
  const [role, setRole] = useState<UserRole>(null);
  const [view, setView] = useState<AppView>('dispatcher');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | undefined>(undefined);
  const [currentAssessment, setCurrentAssessment] = useState<AssessmentRecord | null>(null);
  const [history, setHistory] = useState<AssessmentRecord[]>([]);
  const [notification, setNotification] = useState<{type: 'ALERT' | 'ERROR' | 'INFO', message: string, action?: () => void, actionLabel?: string} | null>(null);
  const [hasCustomKey, setHasCustomKey] = useState(false);

  const refreshLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => console.warn("LOC_REFRESH_ERR", err),
        { enableHighAccuracy: true }
      );
    }
  };

  useEffect(() => {
    const checkKey = async () => {
      const aistudio = (window as any).aistudio;
      if (aistudio) {
        const selected = await aistudio.hasSelectedApiKey();
        setHasCustomKey(selected);
      }
    };
    checkKey();
    refreshLocation();
  }, []);

  const handleOpenKeySelector = async () => {
    const aistudio = (window as any).aistudio;
    if (aistudio) {
      await aistudio.openSelectKey();
      setHasCustomKey(true);
      setNotification(null);
    }
  };

  const performAnalysis = async (text: string, image?: string) => {
    setIsAnalyzing(true);
    refreshLocation();
    
    try {
      const result = await assessEmergency(text, userLocation, image);
      const isVerifiedEmergency = !result.is_spam && (result.risk_level === 'CRITICAL' || result.risk_level === 'HIGH');
      const initialStatus: RecordStatus = isVerifiedEmergency ? 'DISPATCHED' : 'PENDING';

      const record: AssessmentRecord = {
        ...result,
        id: uuidv4(),
        timestamp: Date.now(),
        inputText: text.trim(),
        status: initialStatus,
        location: userLocation,
        evidenceImage: image
      };
      
      setCurrentAssessment(record);
      setHistory(prev => [record, ...prev]);

      if (isVerifiedEmergency) {
        setNotification({ 
          type: 'ALERT', 
          message: `SYSTEM_ALERT: ${result.suggested_service} FORCE DISPATCHED FOR LOG_${record.id.slice(0, 4)}` 
        });
        setTimeout(() => setNotification(null), 6000);
      }
    } catch (err: any) {
      if (err?.message?.includes('429') || err?.status === 429) {
        setNotification({
          type: 'ERROR',
          message: "API AUTHORIZATION REQUIRED",
          action: handleOpenKeySelector,
          actionLabel: "UPGRADE KEY"
        });
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateStatus = (id: string, status: RecordStatus) => {
    setHistory(prev => prev.map(h => h.id === id ? { ...h, status } : h));
    if (currentAssessment?.id === id) {
      setCurrentAssessment(prev => prev ? { ...prev, status } : null);
    }
  };

  const stats = useMemo(() => {
    const validHistory = history.filter(h => !h.is_spam);
    return {
      total: history.length,
      spam: history.filter(h => h.is_spam).length,
      critical: validHistory.filter(h => h.risk_level === 'CRITICAL' && h.status !== 'RESOLVED').length,
      medical: validHistory.filter(h => (h.suggested_service === 'MEDICAL' || h.notify_all) && h.status !== 'RESOLVED').length,
      police: validHistory.filter(h => (h.suggested_service === 'POLICE' || h.notify_all) && h.status !== 'RESOLVED').length,
      fire: validHistory.filter(h => (h.suggested_service === 'FIRE' || h.notify_all) && h.status !== 'RESOLVED').length,
    };
  }, [history]);

  if (!role) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-950 p-6 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(185,28,28,0.1),transparent)] pointer-events-none"></div>
        <div className="text-center mb-16 space-y-6 z-10">
          <div className="w-20 h-20 bg-red-600 rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-[0_0_50px_rgba(220,38,38,0.3)] animate-pulse">
            <i className="fas fa-bolt text-3xl text-white"></i>
          </div>
          <div className="space-y-2">
            <h1 className="text-5xl font-black text-white uppercase italic tracking-tighter">resQ Core</h1>
            <p className="text-slate-500 text-[11px] font-bold uppercase tracking-[0.6em]">Triage & Dispatch Matrix</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-3xl z-10">
          <button 
            onClick={() => { setRole('CALLER'); setView('dispatcher'); }}
            className="group flex flex-col items-center gap-8 p-12 bg-slate-900/50 backdrop-blur-xl border border-white/5 rounded-[3rem] hover:border-red-600/50 hover:bg-slate-900 transition-all shadow-2xl"
          >
            <div className="w-20 h-20 bg-slate-800 rounded-3xl flex items-center justify-center text-red-600 group-hover:scale-110 group-hover:bg-red-600 group-hover:text-white transition-all duration-500">
               <i className="fas fa-phone-volume text-4xl"></i>
            </div>
            <div className="text-center">
              <span className="block text-white font-black uppercase text-xl tracking-tight">Emergency Link</span>
              <span className="text-[10px] text-slate-500 uppercase font-bold tracking-[0.2em] mt-2 block">Mobile Caller Node</span>
            </div>
          </button>
          <button 
            onClick={() => { setRole('OPERATOR'); setView('admin'); }}
            className="group flex flex-col items-center gap-8 p-12 bg-slate-900/50 backdrop-blur-xl border border-white/5 rounded-[3rem] hover:border-blue-600/50 hover:bg-slate-900 transition-all shadow-2xl"
          >
            <div className="w-20 h-20 bg-slate-800 rounded-3xl flex items-center justify-center text-blue-600 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500">
               <i className="fas fa-tower-observation text-4xl"></i>
            </div>
            <div className="text-center">
              <span className="block text-white font-black uppercase text-xl tracking-tight">Command Hub</span>
              <span className="text-[10px] text-slate-500 uppercase font-bold tracking-[0.2em] mt-2 block">Central Station View</span>
            </div>
          </button>
        </div>
        <div className="absolute bottom-10 mono text-[9px] font-bold text-slate-700 uppercase tracking-widest">
           v3.1.2_DEPLOYED_STABLE
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50">
      {isVoiceMode && <VoiceIntake location={userLocation} onComplete={(t, img) => { setIsVoiceMode(false); if(t) performAnalysis(t, img); }} onCancel={() => setIsVoiceMode(false)} />}
      
      <nav className="h-16 flex items-center justify-between px-6 md:px-10 bg-white border-b border-slate-200 z-50 shadow-sm shrink-0">
        <div className="flex items-center gap-6 md:gap-14">
          <div className="flex items-center gap-4">
            <button onClick={() => setRole(null)} className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition-all active:scale-95">
              <i className="fas fa-power-off text-sm"></i>
            </button>
            <div className="flex flex-col hidden sm:flex">
              <span className="font-black text-sm uppercase tracking-tighter text-slate-950 leading-none">resQ Platform</span>
              <div className="flex items-center gap-2 mt-1">
                 <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                 <span className="mono text-[8px] font-black text-slate-400 uppercase tracking-widest">{role}_TERMINAL_01</span>
              </div>
            </div>
          </div>
          
          {role === 'OPERATOR' && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              {[
                { id: 'admin', label: 'Monitor', icon: 'fa-chart-line' },
                { id: 'hospital', label: 'Med', icon: 'fa-heart-pulse' },
                { id: 'fire', label: 'Fire', icon: 'fa-fire' },
                { id: 'police', label: 'Tactical', icon: 'fa-shield' }
              ].map((nav) => (
                <button 
                  key={nav.id}
                  onClick={() => setView(nav.id as AppView)} 
                  className={`flex items-center gap-3 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap border-2 ${view === nav.id ? 'bg-slate-900 text-white border-slate-900 shadow-lg' : 'text-slate-400 border-transparent hover:text-slate-900 hover:bg-slate-100'}`}
                >
                  <i className={`fas ${nav.icon} text-xs ${view === nav.id ? 'opacity-100' : 'opacity-40'}`}></i>
                  {nav.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-6">
           <div className={`hidden lg:flex px-4 py-1.5 rounded-xl border text-[9px] font-black items-center gap-3 ${hasCustomKey ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
             <i className={`fas ${hasCustomKey ? 'fa-lock' : 'fa-unlock'} text-[10px]`}></i>
             {hasCustomKey ? 'ENCRYPTED_UPLINK' : 'SYSTEM_SECURE'}
           </div>
           <div className="flex flex-col items-end">
              <span className="mono text-[11px] font-black text-slate-950">
                {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Global Clock</span>
           </div>
        </div>
      </nav>

      <div className="flex-1 overflow-hidden relative flex flex-col">
        {notification && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-[100] w-full max-w-xl px-4 animate-in slide-in-from-top-12">
            <div className={`flex items-center gap-5 p-5 rounded-3xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] border-2 ${notification.type === 'ALERT' ? 'bg-red-600 border-red-500 text-white' : 'bg-slate-950 border-slate-800 text-white'}`}>
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center animate-pulse">
                <i className="fas fa-radiation text-lg"></i>
              </div>
              <div className="flex-1 text-[11px] font-black uppercase tracking-[0.15em] leading-relaxed">{notification.message}</div>
              <button onClick={() => setNotification(null)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center">
                 <i className="fas fa-times text-xs"></i>
              </button>
            </div>
          </div>
        )}

        <main className={`flex-1 flex flex-col overflow-hidden ${role === 'CALLER' ? 'p-4 md:p-12' : 'p-4 md:p-10'}`}>
          {view === 'dispatcher' && (
            <div className={`flex-1 flex flex-col gap-10 max-w-7xl mx-auto w-full ${role === 'CALLER' ? 'justify-center' : ''}`}>
              <div className={`${role === 'CALLER' ? 'h-full flex flex-col justify-center' : 'h-3/5'} flex items-center justify-center ui-card relative overflow-hidden bg-white shadow-2xl border-slate-200 rounded-[3rem]`}>
                <div className="absolute top-0 left-0 w-full h-1 bg-slate-50">
                  {isAnalyzing && <div className="scan-line bg-red-600 h-full"></div>}
                </div>
                
                <div className="text-center space-y-12 z-10 px-8 max-w-2xl">
                  <div className="space-y-6">
                    <div className="mono text-[10px] font-black text-red-600 uppercase tracking-[0.5em] mb-4">Tactical Intake Portal</div>
                    <h2 className={`font-black uppercase tracking-tighter text-slate-950 ${role === 'CALLER' ? 'text-5xl' : 'text-6xl'} italic`}>resQ Intake</h2>
                    <p className="text-[11px] uppercase font-black text-slate-400 tracking-[0.6em] leading-relaxed">
                       Live GPS Telemetry & Biometric Triage Active
                    </p>
                  </div>

                  <button 
                    onClick={() => { refreshLocation(); setIsVoiceMode(true); }}
                    className={`ui-button-primary flex flex-col items-center gap-5 group bg-red-600 hover:bg-red-700 w-full md:w-auto mx-auto shadow-[0_20px_50px_rgba(220,38,38,0.25)] ${role === 'CALLER' ? 'py-16 px-16 rounded-[4rem]' : 'py-10 px-24 rounded-3xl'}`}
                  >
                    <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                      <i className={`fas fa-phone-volume ${role === 'CALLER' ? 'text-4xl' : 'text-3xl'}`}></i>
                    </div>
                    <div className="space-y-2">
                       <span className={`font-black uppercase tracking-[0.3em] block ${role === 'CALLER' ? 'text-2xl' : 'text-sm'}`}>Establish Link</span>
                       <span className="text-[9px] font-black text-white/50 uppercase tracking-widest block">Priority Dispatch Channel</span>
                    </div>
                  </button>

                  {isAnalyzing && (
                    <div className="mono text-[11px] font-black text-red-600 flex items-center justify-center gap-4 animate-pulse uppercase tracking-[0.2em]">
                      <span className="w-2 h-2 rounded-full bg-red-600"></span>
                      Syncing_Tactical_Data_0%_100%
                    </div>
                  )}
                </div>
                
                <div className="absolute bottom-10 left-0 w-full px-12 flex justify-between items-center hidden md:flex">
                   <div className="flex gap-4">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-200"></div>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-200"></div>
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-200"></div>
                   </div>
                   <span className="mono text-[9px] font-black text-slate-300 uppercase tracking-widest">End_To_End_Encrypted</span>
                </div>
              </div>

              {role === 'OPERATOR' && currentAssessment && (
                <div className="flex-1 flex flex-col md:flex-row gap-8 animate-in slide-in-from-bottom-12 duration-700">
                  <div className="w-full md:w-2/5 ui-card overflow-hidden bg-slate-950 min-h-[250px] flex items-center justify-center relative rounded-[2.5rem] border-slate-900">
                    {currentAssessment.evidenceImage ? (
                      <>
                        <img src={currentAssessment.evidenceImage} className="w-full h-full object-cover opacity-60" alt="Evidence" />
                        <div className="absolute inset-0 bg-gradient-to-tr from-slate-950 via-transparent to-transparent"></div>
                      </>
                    ) : (
                      <div className="text-center space-y-4">
                         <i className="fas fa-camera-slash text-5xl text-slate-800"></i>
                         <span className="mono text-[10px] font-black text-slate-700 block uppercase">No Visual Uplink</span>
                      </div>
                    )}
                    <div className="absolute top-6 left-6 flex items-center gap-3">
                       <div className="w-2 h-2 rounded-full bg-red-600 animate-pulse"></div>
                       <span className="mono text-[9px] font-black text-white uppercase tracking-widest">Live_Optic_Relay</span>
                    </div>
                  </div>
                  <div className="flex-1 ui-card p-10 flex flex-col gap-8 bg-white overflow-y-auto rounded-[2.5rem]">
                    <div className="flex justify-between items-start border-b border-slate-50 pb-6">
                      <div className="space-y-1">
                         <span className="text-[9px] font-black uppercase text-slate-400 tracking-[0.4em]">Sector Result</span>
                         <h3 className="text-3xl font-black uppercase text-slate-950 italic tracking-tighter">{currentAssessment.is_spam ? 'FILTERED_SIGNAL' : `${currentAssessment.suggested_service}_RESPONSE`}</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Risk Probability</span>
                        <span className={`text-4xl font-black italic tracking-tighter ${currentAssessment.risk_score > 75 ? 'text-red-600' : 'text-slate-900'}`}>{currentAssessment.risk_score}%</span>
                      </div>
                    </div>
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                           <i className="fas fa-brain text-xs text-slate-400"></i>
                           <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest block">AI Synthesis reasoning</span>
                        </div>
                        <p className="text-lg font-bold text-slate-800 italic leading-relaxed border-l-4 border-slate-900 pl-6 py-1">
                          "{currentAssessment.reasoning}"
                        </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {role === 'OPERATOR' && view === 'admin' && (
            <div className="flex-1 flex flex-col gap-8 max-w-7xl mx-auto w-full animate-in fade-in duration-500">
               <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6">
                 {[
                   { label: 'Total Logs', count: stats.total, color: 'text-slate-950', bg: 'bg-white' },
                   { label: 'Critical', count: stats.critical, color: 'text-white', bg: 'bg-red-600' },
                   { label: 'Med Units', count: stats.medical, color: 'text-emerald-700', bg: 'bg-emerald-50' },
                   { label: 'Fire Teams', count: stats.fire, color: 'text-orange-700', bg: 'bg-orange-50' },
                   { label: 'Tactical', count: stats.police, color: 'text-blue-700', bg: 'bg-blue-50' }
                 ].map((s) => (
                   <div key={s.label} className={`ui-card p-6 flex flex-col gap-2 shadow-sm border-transparent ${s.bg}`}>
                     <span className={`text-[9px] font-black uppercase tracking-[0.2em] ${s.color} opacity-60`}>{s.label}</span>
                     <span className={`text-3xl font-black italic tracking-tighter ${s.color}`}>{s.count}</span>
                   </div>
                 ))}
               </div>
               <div className="flex-1 ui-card flex flex-col overflow-hidden bg-white rounded-[2.5rem] border-slate-200 shadow-sm">
                 <div className="px-8 py-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                       <i className="fas fa-list-check text-slate-400"></i>
                       <span className="text-[10px] font-black uppercase text-slate-600 tracking-[0.3em]">Global Tactical Feed</span>
                    </div>
                    <div className="flex items-center gap-4">
                       <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                          <span className="mono text-[8px] font-black text-slate-400">FEED_SYNCED</span>
                       </div>
                    </div>
                 </div>
                 <div className="flex-1 overflow-auto custom-scroll">
                    <table className="w-full text-left">
                      <thead className="sticky top-0 bg-white shadow-sm z-10">
                        <tr className="border-b border-slate-100">
                          <th className="px-8 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Timestamp</th>
                          <th className="px-8 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Deployment Sector</th>
                          <th className="px-8 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest">Risk Index</th>
                          <th className="px-8 py-5 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Operational Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {history.filter(h => !h.is_spam).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-8 py-20 text-center opacity-30 italic text-sm">Awaiting initial tactical intake...</td>
                          </tr>
                        ) : (
                          history.filter(h => !h.is_spam).map(h => (
                            <tr key={h.id} className="hover:bg-slate-50 transition-colors group">
                              <td className="px-8 py-5 mono text-[11px] font-bold text-slate-500">{new Date(h.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'})}</td>
                              <td className="px-8 py-5">
                                <span className={`px-3 py-1 rounded-md text-[9px] font-black uppercase tracking-widest text-white ${h.suggested_service === 'MEDICAL' ? 'bg-emerald-600' : h.suggested_service === 'FIRE' ? 'bg-orange-600' : h.suggested_service === 'POLICE' ? 'bg-slate-900' : 'bg-slate-400'}`}>
                                  {h.suggested_service}
                                </span>
                              </td>
                              <td className="px-8 py-5">
                                <div className="flex items-center gap-3">
                                   <div className={`w-2 h-2 rounded-full ${h.risk_level === 'CRITICAL' ? 'bg-red-600 animate-pulse' : 'bg-slate-300'}`}></div>
                                   <span className={`text-[11px] font-black uppercase italic ${h.risk_level === 'CRITICAL' ? 'text-red-600' : 'text-slate-950'}`}>{h.risk_level}</span>
                                </div>
                              </td>
                              <td className="px-8 py-5 text-right">
                                <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest bg-slate-100 px-3 py-1 rounded-lg">{h.status}</span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                 </div>
               </div>
            </div>
          )}

          {role === 'OPERATOR' && view === 'hospital' && <ServiceStation service="MEDICAL" title="Medical Hub" icon="fa-heart-pulse" colorClass="bg-emerald-600" records={history} onStatusUpdate={updateStatus} />}
          {role === 'OPERATOR' && view === 'fire' && <ServiceStation service="FIRE" title="Fire Station" icon="fa-fire" colorClass="bg-orange-600" records={history} onStatusUpdate={updateStatus} />}
          {role === 'OPERATOR' && view === 'police' && <ServiceStation service="POLICE" title="Tactical Police" icon="fa-shield-halved" colorClass="bg-slate-950" records={history} onStatusUpdate={updateStatus} />}
        </main>
      </div>
    </div>
  );
};

export default App;
