
import React from 'react';
import { AssessmentRecord } from '../types';

interface HistoryListProps {
  history: AssessmentRecord[];
  onSelect: (record: AssessmentRecord) => void;
  activeId?: string;
}

const HistoryList: React.FC<HistoryListProps> = ({ history, onSelect, activeId }) => {
  const getLevelColor = (level: string) => {
    switch (level) {
      case 'CRITICAL': return 'bg-red-100 text-red-700 border-red-200';
      case 'HIGH': return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'MEDIUM': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      default: return 'bg-green-100 text-green-700 border-green-200';
    }
  };

  if (history.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400">
        <i className="fas fa-history text-4xl mb-3 opacity-20"></i>
        <p>No assessment history yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-1">
      {history.map((item) => (
        <button
          key={item.id}
          onClick={() => onSelect(item)}
          className={`w-full text-left p-4 rounded-xl border transition-all hover:shadow-md ${
            activeId === item.id 
              ? 'border-blue-500 bg-blue-50/50 shadow-sm' 
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex justify-between items-start mb-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getLevelColor(item.risk_level)}`}>
              {item.risk_level}
            </span>
            <span className="text-[10px] text-slate-400">
              {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <p className="text-sm font-medium text-slate-700 line-clamp-2">
            {item.inputText}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1 flex-1 bg-slate-100 rounded-full overflow-hidden">
               <div 
                 className={`h-full ${item.risk_score > 80 ? 'bg-red-500' : item.risk_score > 60 ? 'bg-orange-500' : item.risk_score > 40 ? 'bg-yellow-500' : 'bg-green-500'}`} 
                 style={{ width: `${item.risk_score}%` }}
               />
            </div>
            <span className="text-xs font-bold text-slate-600">{item.risk_score}</span>
          </div>
        </button>
      ))}
    </div>
  );
};

export default HistoryList;
