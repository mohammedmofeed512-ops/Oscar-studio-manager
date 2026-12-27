import React, { useState } from 'react';
import { Film } from 'lucide-react';
import { api, SEG_EDIT_STATUS, EDITOR_GROUPS } from '@/lib/weddings';

// Editing progress for every covered part of a wedding (party/zaffa → boys, hall/outdoor → girls by default)
export default function SegmentEdits({ bookingId, parts, onChange, onError }: { bookingId: string | number; parts: any[]; onChange: () => void; onError: (e: any) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!parts?.length) return null;
  const save = async (segment: string, patch: any) => {
    setBusy(segment);
    try { await api(`/api/weddings/${bookingId}/segment-edit`, 'PUT', { segment, ...patch, by: localStorage.getItem('studio_user') }); onChange(); }
    catch (e) { onError(e); }
    finally { setBusy(null); }
  };
  const done = parts.filter((p) => p.status === 'ready').length;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="font-bold text-gray-900 flex items-center gap-2"><Film className="w-5 h-5 text-indigo-600" />مونتاج الأجزاء</h2>
        <span className="text-xs text-gray-500">{done} من {parts.length} جاهز{done === parts.length ? ' — الفرح جاهز للتسليم ✅' : ''}</span>
      </div>
      <SegmentBar parts={parts} big />
      <div className="space-y-2 mt-3">
        {parts.map((p) => (
          <div key={p.segment} className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 ${busy === p.segment ? 'opacity-60' : ''} ${SEG_EDIT_STATUS[p.status]?.row}`}>
            <b className="text-sm w-36">{p.label}</b>
            <select className="text-xs border border-gray-300 rounded px-2 py-1 bg-white" value={p.status} onChange={(e) => save(p.segment, { status: e.target.value })}>
              {Object.entries(SEG_EDIT_STATUS).map(([k, v]: any) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="text-xs border border-gray-300 rounded px-2 py-1 bg-white" value={p.editor_group || ''} onChange={(e) => save(p.segment, { editor_group: e.target.value })} title="مين عليه">
              <option value="">— مين عليه —</option>
              {Object.entries(EDITOR_GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input defaultValue={p.note || ''} placeholder="ملاحظة (مثلاً: بدو ريندر)" onBlur={(e) => e.target.value !== (p.note || '') && save(p.segment, { note: e.target.value })}
              className="text-xs border border-gray-200 rounded px-2 py-1 flex-1 min-w-[120px] bg-white" />
            {p.updated_at && <span className="text-[11px] text-gray-400">{new Date(p.updated_at).toLocaleDateString('ar')}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Small bar: one block per covered part, coloured by its editing state
export function SegmentBar({ parts, big = false }: { parts: any[]; big?: boolean }) {
  if (!parts?.length) return null;
  return (
    <div className={`flex gap-0.5 ${big ? 'h-2.5' : 'h-1.5 w-20'}`} title={parts.map((p) => `${p.label || p.segment}: ${SEG_EDIT_STATUS[p.status]?.label}`).join(' · ')}>
      {parts.map((p) => <div key={p.segment} className="flex-1 rounded-full wd-chip" style={{ ['--chip' as any]: SEG_EDIT_STATUS[p.status]?.hex, background: SEG_EDIT_STATUS[p.status]?.hex }} />)}
    </div>
  );
}
