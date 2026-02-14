
import React from 'react';
import { AssessmentRecord, ServiceType, RecordStatus } from '../types';

interface ServiceStationProps {
  service: ServiceType;
  title: string;
  icon: string;
  colorClass: string;
  records: AssessmentRecord[];
  onStatusUpdate: (id: string, status: RecordStatus) => void;
}

const ServiceStation: React.FC<ServiceStationProps> = ({ service, title, icon, colorClass, records, onStatusUpdate }) => {
  const filtered = records.filter(r => !r.is_spam && (r.suggested_service === service || r.notify_all));

  return (
    <div className="flex-1 flex flex-col gap-6 overflow-hidden max-w-7xl mx-auto w-full">
      <header className="flex flex-col md:flex-row justify-between items-center md:items-end border-b-2 border-slate-200 pb-6 gap-6">
        <div className="flex items-center gap-6">
           <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center shadow-xl ${colorClass} text-white`}>
             <i className={`fas ${icon} text-2xl`}></i>
           </div>
           <div className="space-y-1">
             <span className="text-[9px] font-black uppercase text-slate-400 tracking-[0.4em]">Sector Command</span>
             <h2 className="text-3xl md:text-4xl font-black uppercase italic tracking-tighter text-slate-900 leading-none">{title}</h2>
           </div>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
           <div className="flex-1 ui-card px-6 py-3 text-center border-slate-100">
             <span className="text-[8px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Queued</span>
             <span className="text-xl font-black italic text-slate-900">{filtered.filter(r => r.status === 'PENDING').length}</span>
           </div>
           <div className="flex-1 ui-card px-6 py-3 text-center bg-emerald-50 border-emerald-100">
             <span className="text-[8px] font-black uppercase text-emerald-600 tracking-widest block mb-0.5">Active</span>
             <span className="text-xl font-black italic text-emerald-600">{filtered.filter(r => r.status === 'DISPATCHED').length}</span>
           </div>
        </div>
      </header>

      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center opacity-10 py-20">
           <i className={`fas ${icon} text-6xl mb-8`}></i>
           <span className="text-[10px] font-black uppercase tracking-[1em] animate-pulse">Monitoring Frequencies...</span>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-10 custom-scroll">
          {filtered.map(record => (
            <div key={record.id} className="ui-card flex flex-col md:flex-row overflow-hidden border-slate-200 hover:border-slate-400 transition-all group bg-white">
              {record.evidenceImage && (
                <div className="w-full md:w-64 h-48 md:h-auto relative overflow-hidden bg-slate-950 shrink-0">
                   <img src={record.evidenceImage} className="w-full h-full object-cover grayscale opacity-50 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700" alt="Incident" />
                   <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 to-transparent"></div>
                   <div className="absolute bottom-4 left-4">
                      <span className="mono text-[8px] font-black text-white/60 uppercase">Optic Relay Active</span>
                   </div>
                </div>
              )}
              
              <div className="flex-1 p-6 flex flex-col gap-5">
                <div className="flex justify-between items-start">
                  <div className="flex gap-3 items-center">
                    <span className={`px-3 py-1 rounded-md text-[8px] font-black uppercase tracking-widest ${record.risk_level === 'CRITICAL' ? 'bg-red-600 text-white animate-pulse' : record.risk_level === 'HIGH' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {record.risk_level}
                    </span>
                    <div className="flex flex-col">
                      <span className="mono text-[8px] font-bold text-slate-400 uppercase">LOG_ID: {record.id.slice(0, 8)}</span>
                      <span className="text-[9px] font-black text-slate-900">{new Date(record.timestamp).toLocaleTimeString([], { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                     <div className={`w-1.5 h-1.5 rounded-full ${record.status === 'PENDING' ? 'bg-red-500 animate-pulse' : record.status === 'DISPATCHED' ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                     <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{record.status}</span>
                  </div>
                </div>
                
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-2">Tactical Synthesis:</span>
                    <p className="text-xs font-bold text-slate-800 italic leading-relaxed">"{record.reasoning}"</p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-2">
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Unit Protocols:</span>
                    <ul className="space-y-1.5">
                      {record.action_points.slice(0, 3).map((p, i) => (
                        <li key={i} className="text-[10px] font-bold text-slate-600 flex gap-2">
                          <span className="text-slate-300 font-black">0{i+1}</span> {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex justify-end items-end gap-3">
                      {record.status === 'PENDING' ? (
                        <button onClick={() => onStatusUpdate(record.id, 'DISPATCHED')} className="ui-button-primary px-6 py-2.5 text-[8px] flex items-center gap-2">
                          <i className="fas fa-truck-fast"></i>
                          Dispatch Force
                        </button>
                      ) : (
                        <button onClick={() => onStatusUpdate(record.id, 'RESOLVED')} className="ui-button-secondary px-6 py-2.5 text-[8px] uppercase font-black tracking-widest hover:text-emerald-600 hover:border-emerald-200">
                          Clear Incident
                        </button>
                      )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ServiceStation;
