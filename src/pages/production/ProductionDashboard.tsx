import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ChevronLeft, AlertTriangle, Plus, PencilLine, Settings2, Briefcase, Eye, Users, MessageCircle, Heart } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { AccountForm, StatsForm, useProductionMeta } from '@/components/production/AccountForms';
import { api, money } from '@/lib/weddings';
import { ACCOUNT_STATUS, fmtNum, thisMonth, shiftMonth, monthLabel } from '@/lib/production';
import DepartmentFinance from '@/components/DepartmentFinance';
import StreakBadge from '@/components/StreakBadge';
import GoalProgress from '@/components/GoalProgress';

const RESULT_KEYS = ['reach', 'views', 'engagement', 'contacts', 'followers_gain'];
const CONTENT_KEYS = ['posts', 'reels', 'ads'];

export default function ProductionDashboard() {
  const meta = useProductionMeta();
  const [month, setMonth] = useState(thisMonth());
  const [d, setD] = useState<any>(null);
  const [statsFor, setStatsFor] = useState<any>(null);
  const [accForm, setAccForm] = useState<any>(null);
  const load = () => api(`/api/production/overview?month=${month}`).then(setD).catch(() => setD({ accounts: [], summary: {}, attention: [], jobs: {} }));
  useEffect(() => { setD(null); load(); }, [month]);
  if (!d) return <LoadingSpinner />;

  const s = d.summary;
  const pages = Object.keys(meta.pages).filter((p) => d.accounts.some((a: any) => a.page === p));
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const isCurrent = month === thisMonth();

  const Bar = ({ m }: { m: any; key?: any }) => {
    const pct = Math.min(100, m.pct || 0);
    const color = m.actual >= m.target ? '#22c55e' : m.behind ? '#ef4444' : '#3b82f6';
    return (
      <div>
        <div className="flex justify-between text-[11px] text-gray-600"><span>{m.label}</span><span><b>{fmtNum(m.actual)}</b> / {fmtNum(m.target)} {m.pct != null && <span className={m.behind ? 'text-red-600' : ''}>({m.pct}%)</span>}</span></div>
        <div className="relative h-1.5 bg-gray-200 rounded-full overflow-hidden mt-0.5">
          <div className="wd-chip h-full" style={{ width: `${pct}%`, ['--chip' as any]: color }} />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" dir="rtl">
      {statsFor && <StatsForm account={statsFor} month={month} onClose={() => setStatsFor(null)} onSaved={() => { setStatsFor(null); load(); }} />}
      {accForm && <AccountForm initial={accForm} onClose={() => setAccForm(null)} onSaved={() => { setAccForm(null); load(); }} />}
      <div className="flex justify-end"><StreakBadge /></div>
      <GoalProgress />
      <DepartmentFinance dept="production" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">أوسكار الإنتاج — حساباتنا</h1>
          <p className="text-sm text-gray-500">متابعة نشاط حسابات الاستوديو مقابل التارجت الشهري{isCurrent ? ` · مضى ${Math.round(d.pace * 100)}% من الشهر` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMonth(shiftMonth(month, -1))} className="p-2 border border-gray-300 rounded-lg"><ChevronRight className="w-4 h-4" /></button>
          <div className="font-bold w-36 text-center">{monthLabel(month)}</div>
          <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} className="p-2 border border-gray-300 rounded-lg disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setAccForm({})} className="flex items-center gap-1 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm"><Plus className="w-4 h-4" />حساب</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'حققت التارجت', value: s.achieved || 0, color: 'text-green-700' },
          { label: 'ضمن المسار', value: s.on_track || 0, color: 'text-blue-700' },
          { label: 'متأخرة / لم تحقق', value: s.behind || 0, color: (s.behind || 0) > 0 ? 'text-red-600' : 'text-gray-900' },
          { label: 'بلا أرقام هذا الشهر', value: s.no_data || 0, color: (s.no_data || 0) > 0 ? 'text-amber-600' : 'text-gray-900' },
          { label: 'المحتوى المنشور', value: `${s.posts || 0} + ${s.reels || 0}`, sub: 'بوست + ريلز', color: 'text-gray-900' },
          { label: 'الإعلانات', value: s.ads || 0, sub: s.ads_spend ? `صرف ${money(s.ads_spend)}` : '', color: 'text-gray-900' },
        ].map((x) => (
          <div key={x.label} className={`${card} !p-4`}><div className="text-xs text-gray-500">{x.label}</div><div className={`text-2xl font-bold ${x.color}`}>{x.value}</div>{(x as any).sub && <div className="text-[11px] text-gray-400">{(x as any).sub}</div>}</div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-gray-600 bg-white rounded-xl border border-gray-200 px-4 py-3">
        <span className="flex items-center gap-1"><Users className="w-4 h-4" />الوصول <b>{fmtNum(s.reach)}</b></span>
        <span className="flex items-center gap-1"><Eye className="w-4 h-4" />المشاهدات <b>{fmtNum(s.views)}</b></span>
        <span className="flex items-center gap-1"><Heart className="w-4 h-4" />التفاعل <b>{fmtNum(s.engagement)}</b></span>
        <span className="flex items-center gap-1"><MessageCircle className="w-4 h-4" />التواصل <b>{fmtNum(s.contacts)}</b></span>
        <Link to="/production/clients" className="flex items-center gap-1 mr-auto text-indigo-600"><Briefcase className="w-4 h-4" />أعمال العملاء المفتوحة {d.jobs.open || 0}{d.jobs.overdue ? <span className="text-red-600"> · {d.jobs.overdue} متأخر</span> : ''}</Link>
      </div>

      {d.attention.length > 0 && (
        <div className="wd-alert rounded-xl p-4">
          <div className="flex items-center gap-2 font-bold mb-2"><AlertTriangle className="w-4 h-4" />حسابات نحن مقصرون فيها</div>
          <div className="space-y-1 text-sm">
            {d.attention.map((a: any) => (
              <div key={a.id}>• <b>{a.name}</b> ({meta.platforms[a.platform]} · {meta.pages[a.page]}) — {ACCOUNT_STATUS[a.status].label}
                {a.behind_publishing.length > 0 && ` · تقصير في النشر: ${a.behind_publishing.join('، ')}`}
                {a.behind_results.length > 0 && ` · دون التارجت في: ${a.behind_results.join('، ')}`}
              </div>
            ))}
          </div>
        </div>
      )}

      {d.accounts.length === 0 && (
        <div className={card + ' text-center text-gray-500'}>لا توجد حسابات بعد. أضف حسابات الاستوديو (صفحة الأفراح، الأكاديمي، الإنتاج) مع التارجت الشهري لكل حساب.
          <div><button onClick={() => setAccForm({})} className="mt-3 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm">إضافة أول حساب</button></div>
        </div>
      )}

      {pages.map((p) => (
        <div key={p}>
          <h2 className="font-bold text-gray-900 mb-3">{meta.pages[p]}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {d.accounts.filter((a: any) => a.page === p).map((a: any) => {
              const st = ACCOUNT_STATUS[a.status] || ACCOUNT_STATUS.no_targets;
              const tracked = a.metrics.filter((m: any) => m.target > 0);
              return (
                <div key={a.id} className={`${card} border-t-4`} style={{ borderTopColor: st.dot }}>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div>
                      <div className="font-bold text-gray-900">{a.name}</div>
                      <div className="text-xs text-gray-500">{meta.platforms[a.platform]}{a.handle ? <span dir="ltr"> · {a.handle}</span> : ''}</div>
                    </div>
                    <div className="text-left">
                      <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${st.color}`}>{st.label}</span>
                      {a.score != null && a.stats && <div className="text-xs text-gray-500 mt-1">الإنجاز {a.score}%</div>}
                    </div>
                  </div>
                  {tracked.length === 0 ? <p className="text-xs text-gray-400 my-3">لم يُحدد تارجت لهذا الحساب</p> : (
                    <>
                      <div className="space-y-1.5 mt-3">{a.metrics.filter((m: any) => m.target > 0 && RESULT_KEYS.includes(m.key)).map((m: any) => <Bar key={m.key} m={m} />)}</div>
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {a.metrics.filter((m: any) => CONTENT_KEYS.includes(m.key)).map((m: any) => (
                          <div key={m.key} className={`rounded-lg px-2 py-1.5 text-center ${m.behind ? 'bg-red-50' : 'bg-gray-50'}`}>
                            <div className="text-[11px] text-gray-500">{m.label}</div>
                            <div className={`text-sm font-bold ${m.behind ? 'text-red-600' : m.target && m.actual >= m.target ? 'text-green-700' : 'text-gray-900'}`}>{m.actual}{m.target ? <span className="text-gray-400 font-normal">/{m.target}</span> : ''}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {a.prev && a.stats && a.stats.reach != null && a.prev.reach ? (
                    <div className="text-[11px] text-gray-500 mt-2">الوصول مقارنة بالشهر الماضي: <span className={a.stats.reach >= a.prev.reach ? 'text-green-700' : 'text-red-600'}>{a.stats.reach >= a.prev.reach ? '▲' : '▼'} {Math.abs(Math.round(((a.stats.reach - a.prev.reach) / a.prev.reach) * 100))}%</span></div>
                  ) : null}
                  {a.stats?.updated_at && <div className="text-[11px] text-gray-400 mt-1">آخر تحديث للأرقام {a.stats.updated_at}</div>}
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => setStatsFor(a)} className="flex-1 flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-1.5 text-xs"><PencilLine className="w-3.5 h-3.5" />{a.stats ? 'تحديث أرقام الشهر' : 'تسجيل أرقام الشهر'}</button>
                    <button onClick={() => setAccForm(a)} title="الحساب والتارجت" className="px-2 border border-gray-300 rounded-lg"><Settings2 className="w-4 h-4" /></button>
                    <Link to={`/production/accounts/${a.id}`} className="px-2 border border-gray-300 rounded-lg text-xs flex items-center">السجل</Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
