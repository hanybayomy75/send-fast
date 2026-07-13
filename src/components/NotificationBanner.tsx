import { useEffect } from 'react';
import { Bell, X, MessageSquare, Mic, FileText } from 'lucide-react';

interface NotificationBannerProps {
  senderName: string;
  senderAvatar: string | null;
  messageText: string;
  isVoice?: boolean;
  isFile?: boolean;
  onClose: () => void;
  onClick: () => void;
}

export default function NotificationBanner({
  senderName,
  senderAvatar,
  messageText,
  isVoice = false,
  isFile = false,
  onClose,
  onClick,
}: NotificationBannerProps) {
  
  // Auto-dismiss after 5 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 5000);

    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed top-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-4 shadow-2xl z-50 animate-[slideIn_0.3s_ease-out] select-none" dir="rtl">
      <div className="flex gap-3 items-start cursor-pointer" onClick={onClick}>
        
        {/* User avatar or icon */}
        <div className="relative shrink-0">
          {senderAvatar ? (
            <img
              src={senderAvatar}
              alt={senderName}
              className="w-11 h-11 rounded-full object-cover border border-white/10"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-white/5 flex items-center justify-center text-white border border-white/10">
              <MessageSquare className="w-5 h-5" />
            </div>
          )}
          <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 border-2 border-indigo-950 rounded-full" />
        </div>

        {/* Text detail */}
        <div className="grow space-y-0.5 text-right">
          <div className="flex items-center gap-1.5 justify-between">
            <span className="font-bold text-white text-sm">{senderName}</span>
            <span className="text-[10px] text-white font-medium flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded-full border border-white/10">
              <Bell className="w-2.5 h-2.5" />
              <span>رسالة جديدة</span>
            </span>
          </div>
          
          <div className="text-xs text-white/80 line-clamp-1">
            {isVoice ? (
              <span className="flex items-center gap-1 text-white font-medium">
                <Mic className="w-3.5 h-3.5" />
                <span>رسالة صوتية 🎙️</span>
              </span>
            ) : isFile ? (
              <span className="flex items-center gap-1 text-white font-medium">
                <FileText className="w-3.5 h-3.5" />
                <span>ملف أو صورة مشترك 📁</span>
              </span>
            ) : (
              <span>{messageText}</span>
            )}
          </div>
        </div>

        {/* Close Button */}
        <button
          onClick={(e) => {
            e.stopPropagation(); // Stop parent onClick
            onClose();
          }}
          className="text-white/60 hover:text-white hover:bg-white/10 p-1.5 rounded-full transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

      </div>
    </div>
  );
}
