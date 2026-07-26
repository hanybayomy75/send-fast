import React, { useState, useRef, useEffect } from 'react';
import { X, Sun, Moon, Palette, Image as ImageIcon, Check, Upload, Trash2, Bell, Volume2, Music } from 'lucide-react';
import { MESSAGE_TONES, CALL_TONES, playMessageTone, playCallRingtone, MessageToneType, CallToneType } from '../lib/audio_synth';

interface ThemeCustomizerModalProps {
  themeMode: 'light' | 'dark';
  themeColor: string;
  chatWallpaper: string;
  onClose: () => void;
  onThemeModeChange: (mode: 'light' | 'dark') => void;
  onThemeColorChange: (color: string) => void;
  onChatWallpaperChange: (wallpaperUrl: string) => void;
  msgTone: string;
  onMsgToneChange: (tone: string) => void;
  callTone: string;
  onCallToneChange: (tone: string) => void;
  notifPermission: string;
  onRequestNotifPermission: () => void;
}

const ACCENT_COLORS = [
  { id: 'teal', name: 'أخضر مزرق (Teal)', hex: '#0ea5e9', class: 'bg-teal-500' },
  { id: 'blue', name: 'أزرق ملكي (Blue)', hex: '#3b82f6', class: 'bg-blue-500' },
  { id: 'purple', name: 'بنفسجي ملكي (Purple)', hex: '#a855f7', class: 'bg-purple-500' },
  { id: 'rose', name: 'وردي رقيق (Rose)', hex: '#f43f5e', class: 'bg-rose-500' },
  { id: 'emerald', name: 'أخضر زمردي (Emerald)', hex: '#10b981', class: 'bg-emerald-500' },
  { id: 'amber', name: 'أصفر ذهبي (Amber)', hex: '#f59e0b', class: 'bg-amber-500' },
];

const PRESET_WALLPAPERS = [
  {
    name: 'تدرج هادئ',
    url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=800&auto=format&fit=crop&q=60',
  },
  {
    name: 'نجوم وفضاء',
    url: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?w=800&auto=format&fit=crop&q=60',
  },
  {
    name: 'أوراق الشجر',
    url: 'https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=800&auto=format&fit=crop&q=60',
  },
  {
    name: 'خطوط متباينة',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=60',
  },
  {
    name: 'أمواج البحر',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop&q=60',
  },
  {
    name: 'رخام فخم',
    url: 'https://images.unsplash.com/photo-1533090161767-e6ffed986c88?w=800&auto=format&fit=crop&q=60',
  },
];

export default function ThemeCustomizerModal({
  themeMode,
  themeColor,
  chatWallpaper,
  onClose,
  onThemeModeChange,
  onThemeColorChange,
  onChatWallpaperChange,
  msgTone,
  onMsgToneChange,
  callTone,
  onCallToneChange,
  notifPermission,
  onRequestNotifPermission,
}: ThemeCustomizerModalProps) {
  const [customUrl, setCustomUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  
  // Audio preview states
  const [playingCallTone, setPlayingCallTone] = useState<string | null>(null);
  const callToneStopRef = useRef<{ stop: () => void } | null>(null);

  // Stop ringtone when switching tones or closing
  const stopCurrentRingtone = () => {
    if (callToneStopRef.current) {
      callToneStopRef.current.stop();
      callToneStopRef.current = null;
    }
    setPlayingCallTone(null);
  };

  useEffect(() => {
    return () => {
      stopCurrentRingtone();
    };
  }, []);

  const handlePreviewCallTone = (toneId: CallToneType) => {
    if (playingCallTone === toneId) {
      stopCurrentRingtone();
    } else {
      stopCurrentRingtone();
      const playback = playCallRingtone(toneId);
      callToneStopRef.current = playback;
      setPlayingCallTone(toneId);

      // Auto stop after 5 seconds
      setTimeout(() => {
        if (callToneStopRef.current === playback) {
          stopCurrentRingtone();
        }
      }, 5000);
    }
  };

  const handlePreviewMsgTone = (toneId: MessageToneType) => {
    playMessageTone(toneId);
  };

  // Handle local image upload to base64
  const handleLocalImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1.5 * 1024 * 1024) {
      setUploadError('الحد الأقصى لحجم الخلفية هو 1.5 ميجابايت لضمان سرعة التحميل.');
      return;
    }

    setUploadError('');
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Data = reader.result as string;
      onChatWallpaperChange(base64Data);
    };
    reader.readAsDataURL(file);
  };

  // Helper to get accent borders and text based on current color
  const getActiveBorderColor = () => {
    switch (themeColor) {
      case 'blue': return 'border-blue-500';
      case 'purple': return 'border-purple-500';
      case 'rose': return 'border-rose-500';
      case 'emerald': return 'border-emerald-500';
      case 'amber': return 'border-amber-500';
      case 'teal':
      default: return 'border-teal-500';
    }
  };

  const getActiveBgColor = () => {
    switch (themeColor) {
      case 'blue': return 'bg-blue-500';
      case 'purple': return 'bg-purple-500';
      case 'rose': return 'bg-rose-500';
      case 'emerald': return 'bg-emerald-500';
      case 'amber': return 'bg-amber-500';
      case 'teal':
      default: return 'bg-teal-500';
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4" dir="rtl">
      <div className={`w-full max-w-lg rounded-3xl overflow-hidden border shadow-2xl transition-all duration-300 ${
        themeMode === 'light' 
          ? 'bg-white border-slate-200 text-slate-800' 
          : 'bg-slate-900 border-white/10 text-white'
      }`}>
        {/* Modal Header */}
        <div className={`p-5 border-b flex justify-between items-center ${
          themeMode === 'light' ? 'border-slate-100 bg-slate-50' : 'border-white/10 bg-slate-950/20'
        }`}>
          <div className="flex items-center gap-2">
            <Palette className={`w-5.5 h-5.5 ${themeMode === 'light' ? 'text-slate-700' : 'text-teal-400'}`} />
            <h3 className="font-bold text-base">تخصيص مظهر التطبيق والوان خلفية الدردشة</h3>
          </div>
          <button
            onClick={onClose}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5 font-bold text-xs ${
              themeMode === 'light' 
                ? 'bg-slate-200/80 hover:bg-rose-600 hover:text-white text-slate-800' 
                : 'bg-white/10 hover:bg-rose-600 hover:text-white text-white/90'
            }`}
            title="إغلاق النافذة"
          >
            <span>إغلاق</span>
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
          
          {/* Section 1: Day / Night mode */}
          <div className="space-y-3">
            <label className={`text-xs font-bold uppercase tracking-wider block ${
              themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
            }`}>
              1. وضع المظهر العام (نهاري / ليلي)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => onThemeModeChange('light')}
                className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition cursor-pointer ${
                  themeMode === 'light'
                    ? `border-2 bg-slate-100/90 font-bold text-slate-900 shadow-sm ${getActiveBorderColor()}`
                    : 'border-white/5 bg-white/5 hover:bg-white/10 text-white/70'
                }`}
              >
                <Sun className={`w-6 h-6 ${themeMode === 'light' ? 'text-amber-500' : 'text-white/40'}`} />
                <span className="text-xs">الوضع النهاري (Light Mode)</span>
              </button>

              <button
                onClick={() => onThemeModeChange('dark')}
                className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition cursor-pointer ${
                  themeMode === 'dark'
                    ? `border-2 bg-slate-800 font-bold ${getActiveBorderColor()}`
                    : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold'
                }`}
              >
                <Moon className={`w-6 h-6 ${themeMode === 'dark' ? 'text-indigo-400' : 'text-slate-600'}`} />
                <span className="text-xs">الوضع الليلي (Dark Mode)</span>
              </button>
            </div>
          </div>

          {/* Section 2: Accent Color */}
          <div className="space-y-3">
            <label className={`text-xs font-bold uppercase tracking-wider block ${
              themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
            }`}>
              2. اللون المميّز للتطبيق (Accent Color)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {ACCENT_COLORS.map((color) => {
                const isSelected = themeColor === color.id;
                return (
                  <button
                    key={color.id}
                    onClick={() => onThemeColorChange(color.id)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition text-center cursor-pointer ${
                      isSelected
                        ? themeMode === 'light' ? 'bg-slate-200 border-slate-400 text-slate-900' : 'bg-white/10 border-white/20'
                        : 'border-transparent hover:bg-white/5 text-slate-700'
                    }`}
                    title={color.name}
                  >
                    <div className={`w-6 h-6 rounded-full ${color.class} flex items-center justify-center text-white shadow`}>
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <span className="text-[10px] font-bold truncate max-w-full">
                      {color.id === 'teal' ? 'افتراضي' : color.id}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Chat Wallpaper */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <label className={`text-xs font-bold uppercase tracking-wider block ${
                themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
              }`}>
                3. خلفية المحادثة والدردشات
              </label>
              {chatWallpaper && (
                <button
                  onClick={() => onChatWallpaperChange('')}
                  className="text-rose-600 hover:text-rose-700 flex items-center gap-1 text-[10px] font-bold"
                  title="إلغاء خلفية المحادثة"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>إزالة الخلفية</span>
                </button>
              )}
            </div>

            {/* Presets Grid */}
            <div className="grid grid-cols-3 gap-2">
              {PRESET_WALLPAPERS.map((preset) => {
                const isSelected = chatWallpaper === preset.url;
                return (
                  <button
                    key={preset.name}
                    onClick={() => onChatWallpaperChange(preset.url)}
                    className="relative rounded-xl overflow-hidden aspect-video border border-black/10 shadow hover:opacity-90 transition cursor-pointer group"
                  >
                    <img
                      src={preset.url}
                      alt={preset.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-[10px] font-bold text-white">{preset.name}</span>
                    </div>
                    {isSelected && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${getActiveBgColor()}`}>
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom URL and File Upload Input */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Upload local file */}
                <div className="space-y-1.5">
                  <span className={`text-[10px] font-bold block ${
                    themeMode === 'light' ? 'text-slate-800' : 'text-white/50'
                  }`}>
                    رفع صورة خلفية من جهازك:
                  </span>
                  <label className={`w-full flex items-center justify-center gap-2 border-2 border-dashed rounded-xl py-2 px-3 cursor-pointer transition text-xs font-bold ${
                    themeMode === 'light' ? 'border-slate-300 hover:bg-slate-100 text-slate-800' : 'border-white/10 hover:bg-white/5 text-white/80'
                  }`}>
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>اختر ملف صورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLocalImageUpload}
                      className="hidden"
                    />
                  </label>
                  {uploadError && <p className="text-[10px] text-rose-500 font-bold">{uploadError}</p>}
                </div>

                {/* Custom URL input */}
                <div className="space-y-1.5">
                  <span className={`text-[10px] font-bold block ${
                    themeMode === 'light' ? 'text-slate-800' : 'text-white/50'
                  }`}>
                    أو ضع رابط صورة مباشر:
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="https://..."
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      className={`flex-1 rounded-xl py-2 px-3 text-[11px] font-mono focus:outline-none focus:ring-1 ${
                        themeMode === 'light'
                          ? 'bg-slate-50 border border-slate-300 text-slate-900 font-bold focus:ring-slate-400'
                          : 'bg-slate-950 border border-white/10 text-white focus:ring-teal-500'
                      }`}
                    />
                    <button
                      onClick={() => {
                        if (customUrl.trim().startsWith('http')) {
                          onChatWallpaperChange(customUrl.trim());
                        } else {
                          alert('يرجى وضع رابط صحيح يبدأ بـ http:// أو https://');
                        }
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold text-white transition cursor-pointer ${getActiveBgColor()}`}
                    >
                      تطبيق
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Preview wallpaper box */}
            {chatWallpaper && (
              <div className="pt-2">
                <span className={`text-[10px] font-bold block mb-1.5 ${
                  themeMode === 'light' ? 'text-slate-800' : 'text-white/50'
                }`}>
                  معاينة الخلفية النشطة:
                </span>
                <div className="rounded-2xl h-16 w-full border border-black/10 overflow-hidden relative shadow-inner">
                  <img src={chatWallpaper} alt="Active preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                    <span className="text-[10px] font-bold text-white bg-black/60 px-2.5 py-1 rounded-full border border-white/10">
                      خلفية مخصصة نشطة الآن بنجاح
                    </span>
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* Section 4: Message Notification Tone */}
          <div className={`space-y-3 pt-4 border-t ${themeMode === 'light' ? 'border-slate-200' : 'border-white/10'}`}>
            <label className={`text-xs font-bold uppercase tracking-wider block ${
              themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
            }`}>
              4. نغمة تنبيه الرسائل الجديدة (Message Tone)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MESSAGE_TONES.map((tone) => {
                const isSelected = msgTone === tone.id;
                return (
                  <div
                    key={tone.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                      isSelected
                        ? themeMode === 'light'
                          ? `bg-slate-100 border-2 ${getActiveBorderColor()}`
                          : `bg-slate-800 border-2 ${getActiveBorderColor()}`
                        : themeMode === 'light'
                          ? 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                          : 'border-white/5 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex-1 min-w-0 pr-1 text-right">
                      <span className={`text-xs font-bold block ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>{tone.name}</span>
                      <span className={`text-[10px] block truncate ${
                        themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/40'
                      }`}>{tone.description}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handlePreviewMsgTone(tone.id as MessageToneType)}
                        className={`p-2 rounded-xl text-xs font-bold transition hover:scale-105 active:scale-95 cursor-pointer ${
                          themeMode === 'light'
                            ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                        title="تشغيل تجريبي"
                      >
                        <Volume2 className="w-4 h-4 text-teal-600" />
                      </button>

                      <button
                        onClick={() => onMsgToneChange(tone.id)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                          isSelected
                            ? getActiveBgColor() + ' text-white'
                            : themeMode === 'light' ? 'bg-slate-200 hover:bg-slate-300' : 'bg-white/10 hover:bg-white/20'
                        }`}
                        title="اختيار هذه النغمة"
                      >
                        {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <div className="w-2.5 h-2.5 rounded-full bg-slate-400" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 5: Voice Call Ringtone */}
          <div className={`space-y-3 pt-4 border-t ${themeMode === 'light' ? 'border-slate-200' : 'border-white/10'}`}>
            <label className={`text-xs font-bold uppercase tracking-wider block ${
              themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
            }`}>
              5. نغمة رنين المكالمات الصوتية (Call Ringtone)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CALL_TONES.map((tone) => {
                const isSelected = callTone === tone.id;
                const isPlaying = playingCallTone === tone.id;
                return (
                  <div
                    key={tone.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                      isSelected
                        ? themeMode === 'light'
                          ? `bg-slate-100 border-2 ${getActiveBorderColor()}`
                          : `bg-slate-800 border-2 ${getActiveBorderColor()}`
                        : themeMode === 'light'
                          ? 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                          : 'border-white/5 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex-1 min-w-0 pr-1 text-right">
                      <span className={`text-xs font-bold block ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>{tone.name}</span>
                      <span className={`text-[10px] block truncate ${
                        themeMode === 'light' ? 'text-slate-700 font-medium' : 'text-white/40'
                      }`}>{tone.description}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handlePreviewCallTone(tone.id as CallToneType)}
                        className={`p-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 hover:scale-105 active:scale-95 cursor-pointer ${
                          isPlaying
                            ? 'bg-rose-500/20 border border-rose-500/30 text-rose-600 font-bold scale-105'
                            : themeMode === 'light'
                              ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                        title={isPlaying ? "إيقاف التشغيل" : "تشغيل تجريبي"}
                      >
                        <Music className={`w-4 h-4 ${isPlaying ? 'animate-bounce text-rose-600' : 'text-teal-600'}`} />
                        {isPlaying && <span className="text-[9px]">يرن</span>}
                      </button>

                      <button
                        onClick={() => onCallToneChange(tone.id)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                          isSelected
                            ? getActiveBgColor() + ' text-white'
                            : themeMode === 'light' ? 'bg-slate-200 hover:bg-slate-300' : 'bg-white/10 hover:bg-white/20'
                        }`}
                        title="اختيار هذه النغمة"
                      >
                        {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <div className="w-2.5 h-2.5 rounded-full bg-slate-400" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 6: Permanent Device Notifications */}
          <div className={`space-y-3 pt-4 border-t ${themeMode === 'light' ? 'border-slate-200' : 'border-white/10'}`}>
            <label className={`text-xs font-bold uppercase tracking-wider block ${
              themeMode === 'light' ? 'text-slate-900 font-extrabold' : 'text-white/50'
            }`}>
              6. إشعارات الجهاز الدائمة (Push Notifications)
            </label>
            <div className={`p-4 rounded-2xl border transition-all ${
              notifPermission === 'granted'
                ? themeMode === 'light' ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                : notifPermission === 'denied'
                ? themeMode === 'light' ? 'bg-rose-50 border-rose-300 text-rose-950' : 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                : themeMode === 'light' ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-amber-950/20 border-amber-500/30 text-amber-300'
            }`}>
              <div className="flex items-start gap-3">
                <Bell className={`w-5 h-5 shrink-0 mt-0.5 ${
                  notifPermission === 'granted' ? 'text-emerald-600' : notifPermission === 'denied' ? 'text-rose-600' : 'text-amber-600'
                }`} />
                <div className="flex-1 text-right">
                  <span className={`text-xs font-bold block mb-1 ${themeMode === 'light' ? 'text-slate-900' : ''}`}>حالة إشعارات الجهاز:</span>
                  {notifPermission === 'granted' && (
                    <p className={`text-[11px] leading-relaxed font-medium ${themeMode === 'light' ? 'text-emerald-950' : ''}`}>
                      مفعلة دائمًا ونشطة بنجاح! ✅ ستصلك الرسائل والمكالمات في الخلفية مع النغمات المميزة التي قمت باختيارها دون الحاجة لتفعيلها مرة أخرى.
                    </p>
                  )}
                  {notifPermission === 'denied' && (
                    <p className={`text-[11px] leading-relaxed font-medium ${themeMode === 'light' ? 'text-rose-950' : ''}`}>
                      الإشعارات محظورة من قِبل إعدادات المتصفح على هذا الجهاز. ❌ يرجى تمكينها من خلال النقر على أيقونة القفل أو الإعدادات في شريط العنوان بالمتصفح لتشغيلها بشكل مستمر.
                    </p>
                  )}
                  {notifPermission === 'default' && (
                    <div className="space-y-2">
                      <p className={`text-[11px] leading-relaxed font-medium ${themeMode === 'light' ? 'text-amber-950' : ''}`}>
                        لم يتم تفعيل الإشعارات بعد. اضغط على الزر أدناه لتفعيلها دفعة واحدة وبشكل مستمر دون أن يطلب منك التطبيق ذلك مجددًا.
                      </p>
                      <button
                        onClick={onRequestNotifPermission}
                        className="w-full py-2 px-4 rounded-xl text-xs font-bold transition hover:scale-[1.02] active:scale-[0.98] shadow-sm flex items-center justify-center gap-2 cursor-pointer bg-amber-500 hover:bg-amber-600 text-white"
                      >
                        <Bell className="w-4 h-4" />
                        تفعيل إشعارات الجهاز دائمًا
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className={`p-4 border-t flex justify-end gap-2 ${
          themeMode === 'light' ? 'border-slate-100 bg-slate-50' : 'border-white/10 bg-slate-950/20'
        }`}>
          <button
            onClick={onClose}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              themeMode === 'light' 
                ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' 
                : 'bg-white/5 hover:bg-white/10 text-white'
            }`}
          >
            إغلاق وحفظ التغييرات
          </button>
        </div>
      </div>
    </div>
  );
}
