import { useState } from 'react';
import { SETUP_SQL_SCRIPT, RESET_SQL_SCRIPT } from '../lib/supabase';
import { Terminal, Copy, Check, ExternalLink, HelpCircle, AlertTriangle, RefreshCw } from 'lucide-react';

interface SupabaseSetupModalProps {
  onClose?: () => void;
  errorDetails?: string;
}

export default function SupabaseSetupModal({ onClose, errorDetails }: SupabaseSetupModalProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'setup' | 'reset'>('reset'); // Default to reset since they are troubleshooting duplication issues

  const currentScript = activeTab === 'setup' ? SETUP_SQL_SCRIPT : RESET_SQL_SCRIPT;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl my-8">
        {/* Header */}
        <div className="bg-white/5 px-6 py-4 flex justify-between items-center text-white border-b border-white/10">
          <div className="flex items-center gap-2">
            <Terminal className="w-6 h-6 animate-pulse" />
            <h2 className="text-xl font-bold font-sans">تهيئة قاعدة بيانات Supabase</h2>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white transition bg-white/5 hover:bg-white/15 rounded-full p-1.5 w-8 h-8 flex items-center justify-center text-lg cursor-pointer"
            >
              ×
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-right" dir="rtl">
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-200 p-4 rounded-xl text-sm flex gap-3 items-start leading-relaxed">
            <HelpCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
            <div>
              <p className="font-semibold mb-1">مرحباً بك! لقد قمت بلصق الكود مرتين أو واجهت مشكلة في التهيئة؟</p>
              <p className="text-amber-200/80 text-xs">
                لا تقلق، يمكنك حل هذا وحذف كافة الجداول القديمة المتكررة للبدء من جديد بكل سهولة. اختر علامة التبويب <strong>"كود مسح وإعادة إنشاء الجداول"</strong> في الأسفل، ثم قم بنسخه وتشغيله مرة واحدة في محرر SQL.
              </p>
              {errorDetails && (
                <p className="mt-2 font-mono text-[11px] bg-black/30 p-1.5 rounded border border-amber-500/20 text-amber-300/90 overflow-x-auto text-left" dir="ltr">
                  Error Detail: {errorDetails}
                </p>
              )}
            </div>
          </div>

          {/* Tab Selector */}
          <div className="flex bg-black/20 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => {
                setActiveTab('reset');
                setCopied(false);
              }}
              className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'reset'
                  ? 'bg-white/20 text-white shadow-md'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${activeTab === 'reset' ? 'animate-spin' : ''}`} />
              <span>1. كود مسح وإعادة إنشاء الجداول (مستحسن للحل)</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('setup');
                setCopied(false);
              }}
              className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'setup'
                  ? 'bg-white/20 text-white shadow-md'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>2. كود تهيئة عادي (إنشاء فقط)</span>
            </button>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-white text-sm">خطوات الحل والتخلص من التكرار والخطأ:</h3>
            <ol className="list-decimal list-inside text-xs text-white/70 space-y-2 leading-relaxed pr-2">
              <li>
                افتح لوحة تحكم Supabase الخاصة بك عبر هذا الرابط المباشر للمشروع:
                <a 
                  href="https://supabase.com/dashboard/project/yhqwqdsfpjgqpknzzwyp/sql" 
                  target="_blank" 
                  rel="noreferrer" 
                  className="text-white hover:underline inline-flex items-center gap-1 mx-1 font-mono text-[11px] font-semibold"
                  dir="ltr"
                >
                  yhqwqdsfpjgqpknzzwyp <ExternalLink className="w-3.5 h-3.5 inline" />
                </a>
              </li>
              <li>
                انقر على زر <strong className="text-white">"New Query"</strong> لفتح صفحة استعلامات نظيفة وجديدة بالكامل.
              </li>
              <li>
                اضغط على زر <strong className="text-green-400">"نسخ الكود"</strong> بالأسفل، ثم قم بلصقه في الصفحة الجديدة.
              </li>
              <li>
                انقر على زر <strong className="bg-emerald-600/50 text-white px-1.5 py-0.5 rounded text-[10px]">Run</strong> الأخضر في الزاوية العلوية اليمنى لتنفيذ الكود!
              </li>
            </ol>
          </div>

          {/* SQL Editor Block */}
          <div className="relative mt-4">
            <div className="flex justify-between items-center bg-black/20 px-4 py-2 rounded-t-xl border-t border-x border-white/10">
              <span className="text-[10px] font-mono text-white/40">
                {activeTab === 'reset' ? 'reset_and_setup.sql' : 'setup_only.sql'}
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-xs text-white hover:bg-white/20 bg-white/10 px-3 py-1 rounded border border-white/10 transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-400" />
                    <span className="text-green-400 font-semibold">تم النسخ!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الكود</span>
                  </>
                )}
              </button>
            </div>
            <pre className="bg-black/30 p-4 rounded-b-xl border-b border-x border-white/10 overflow-x-auto text-left font-mono text-xs text-green-300 h-48 leading-relaxed selection:bg-white/20 selection:text-white" dir="ltr">
              {currentScript}
            </pre>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
            {onClose && (
              <button
                onClick={onClose}
                className="px-5 py-2 rounded-xl text-sm font-medium bg-transparent hover:bg-white/5 border border-white/5 hover:border-white/10 text-white/80 transition cursor-pointer"
              >
                إغلاق ومحاولة الاستخدام
              </button>
            )}
            <a
              href="https://supabase.com/dashboard/project/yhqwqdsfpjgqpknzzwyp/sql"
              target="_blank"
              rel="noreferrer"
              className="px-5 py-2 rounded-xl text-sm font-medium bg-white/20 hover:bg-white/30 border border-white/10 text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <span>الذهاب إلى Supabase SQL Editor</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
