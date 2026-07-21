import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Trash2, Send, Play, Pause, RefreshCw, X } from 'lucide-react';

interface AudioRecorderProps {
  onSendVoice: (audioBase64: string, durationSec: number) => void;
  onCancel: () => void;
  onRecordingStateChange?: (recording: boolean) => void;
}

export default function AudioRecorder({ onSendVoice, onCancel, onRecordingStateChange }: AudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Propagate recording state to parent component
  useEffect(() => {
    if (onRecordingStateChange) {
      onRecordingStateChange(isRecording);
    }
  }, [isRecording, onRecordingStateChange]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Time tracking
  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          if (prev >= 60) { // Limit to 1 minute
            handleStopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  const startRecording = async () => {
    try {
      setAudioUrl(null);
      setAudioBase64(null);
      setRecordingTime(0);
      audioChunksRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);

        // Convert blob to base64
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64String = reader.result as string;
          setAudioBase64(base64String);
        };

        // Stop all tracks on the stream to release microphone icon
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(250); // Get data chunks every 250ms
      setIsRecording(true);
    } catch (err) {
      console.error('Error starting audio recording:', err);
      alert('لا يمكن الوصول إلى الميكروفون. يرجى تفعيل الصلاحية من إعدادات المتصفح.');
      onCancel();
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Auto start on mount
  useEffect(() => {
    startRecording();
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handlePlayPause = () => {
    if (!audioUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(audioUrl);
      audioRef.current.onended = () => {
        setIsPlaying(false);
      };
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  // Format time (0:00)
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleSend = () => {
    if (audioBase64) {
      onSendVoice(audioBase64, recordingTime || 1);
    }
  };

  const handleReset = () => {
    setAudioUrl(null);
    setAudioBase64(null);
    setRecordingTime(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsPlaying(false);
    startRecording();
  };

  return (
    <div className="flex items-center gap-3 bg-white/5 border border-white/10 p-3 rounded-2xl w-full shadow-lg justify-between select-none backdrop-blur-md" dir="rtl">
      {/* Action buttons or status */}
      {isRecording ? (
        <div className="flex items-center gap-3 w-full justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-ping" />
            <span className="text-sm font-semibold text-red-300 font-mono" dir="ltr">
              {formatTime(recordingTime)}
            </span>
          </div>

          {/* Wave animation */}
          <div className="flex items-end gap-[3px] h-6 px-4 py-1 grow justify-center max-w-[200px]">
            <span className="w-1 bg-red-400 rounded-full animate-[bounce_0.6s_infinite_0s] h-4" />
            <span className="w-1 bg-white rounded-full animate-[bounce_0.6s_infinite_0.15s] h-6" />
            <span className="w-1 bg-red-400 rounded-full animate-[bounce_0.6s_infinite_0.3s] h-3" />
            <span className="w-1 bg-white rounded-full animate-[bounce_0.6s_infinite_0.45s] h-5" />
            <span className="w-1 bg-red-400 rounded-full animate-[bounce_0.6s_infinite_0.6s] h-2" />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onCancel}
              className="px-2.5 py-1.5 text-[11px] text-white/70 hover:text-rose-400 bg-white/5 hover:bg-white/10 rounded-xl transition cursor-pointer flex items-center gap-1"
              title="إلغاء والرجوع للكتابة"
            >
              <X className="w-3.5 h-3.5" />
              <span className="font-bold">إلغاء وتراجع</span>
            </button>
            <button
              onClick={handleStopRecording}
              className="p-3 bg-red-500/80 hover:bg-red-500 text-white border border-white/10 rounded-xl transition shadow-md flex items-center justify-center cursor-pointer"
              title="إيقاف التسجيل"
            >
              <Square className="w-5 h-5 fill-white" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 w-full justify-between">
          {/* Audio Review Player */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePlayPause}
              className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl transition flex items-center justify-center border border-white/10 cursor-pointer"
              title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
            </button>
            <span className="text-xs text-white/70 font-mono" dir="ltr">
              جاهز للإرسال ({formatTime(recordingTime)})
            </span>
          </div>

          {/* Action Tools */}
          <div className="flex items-center gap-2">
            <button
              onClick={onCancel}
              className="px-2.5 py-1.5 text-[11px] text-white/70 hover:text-rose-400 bg-white/5 hover:bg-white/10 rounded-xl transition cursor-pointer flex items-center gap-1"
              title="إلغاء والرجوع للكتابة"
            >
              <X className="w-3.5 h-3.5" />
              <span className="font-bold">إلغاء وتراجع</span>
            </button>
            <button
              onClick={handleReset}
              className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
              title="إعادة تسجيل"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
            <button
              onClick={handleSend}
              className="px-5 py-2.5 bg-white/20 hover:bg-white/30 text-white border border-white/10 rounded-xl transition font-medium shadow-md flex items-center gap-1.5 cursor-pointer"
              title="إرسال"
            >
              <span>إرسال</span>
              <Send className="w-4 h-4 transform rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
