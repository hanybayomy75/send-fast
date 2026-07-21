import React, { useState, useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Volume2, VolumeX, ShieldAlert, Lock, Unlock, Smartphone } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { playCallRingtone, CallToneType } from '../lib/audio_synth';

interface VoiceCallOverlayProps {
  currentUser: string;
  partnerName: string;
  role: 'caller' | 'receiver'; // caller: initiated, receiver: receiving
  callId: string;
  onClose: () => void;
  themeMode?: 'light' | 'dark';
  themeColor?: string;
  callTone?: string;
}

export default function VoiceCallOverlay({
  currentUser,
  partnerName,
  role,
  callId,
  onClose,
  themeMode = 'dark',
  themeColor = 'teal',
  callTone = 'classic_ring',
}: VoiceCallOverlayProps) {
  const [status, setStatus] = useState<'ringing' | 'active' | 'ended' | 'rejected'>('ringing');
  const [partnerCustomStatus, setPartnerCustomStatus] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [speakerActive, setSpeakerActive] = useState(true);
  const speakerActiveRef = useRef(true);
  const [micError, setMicError] = useState(false);
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [autoLockEnabled, setAutoLockEnabled] = useState(true);
  const lastTapRef = useRef<number>(0);

  // Audio elements & timers
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const ringOscillatorRef = useRef<OscillatorNode | null>(null);

  // WebRTC refs
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteAudioContextRef = useRef<AudioContext | null>(null);
  const remoteGainNodeRef = useRef<GainNode | null>(null);
  const remoteSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set<string>());
  const pendingCandidatesRef = useRef<any[]>([]);
  const rtcChannelRef = useRef<any>(null);

  // Sound effects generator via Web Audio API
  const playSoundEffect = (type: 'ring' | 'accept' | 'end') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      if (type === 'ring') {
        // Continuous ringing using our custom chosen call tone
        const ringtone = playCallRingtone(callTone as CallToneType);
        ringOscillatorRef.current = ringtone as any;
      } else if (type === 'accept') {
        // High beep beep for connection
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else if (type === 'end') {
        // Low beep for disconnect
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(330, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
      }
    } catch (e) {
      console.warn('Audio effects not allowed/supported:', e);
    }
  };

  const stopRingSound = () => {
    try {
      if (ringOscillatorRef.current) {
        ringOscillatorRef.current.stop();
        ringOscillatorRef.current = null;
      }
    } catch (e) {
      // Ignored
    }
  };

  const initAudioAmplifier = () => {
    if (!remoteAudioRef.current) return;
    if (remoteAudioContextRef.current) return; // Already initialized

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        console.warn('VoiceCallOverlay: Web Audio API not supported in this browser');
        return;
      }

      const ctx = new AudioContextClass();
      const gain = ctx.createGain();
      
      // Keep audio volume at 1.0 on the element so we get maximum resolution into gain node
      remoteAudioRef.current.volume = 1.0;
      
      const source = ctx.createMediaElementSource(remoteAudioRef.current);

      source.connect(gain);
      gain.connect(ctx.destination);

      // Set highly amplified initial gain based on current speaker status (4.0 for speaker, 0.35 for earpiece)
      gain.gain.value = speakerActiveRef.current ? 4.0 : 0.35;

      remoteAudioContextRef.current = ctx;
      remoteGainNodeRef.current = gain;
      remoteSourceNodeRef.current = source;
      
      console.log('VoiceCallOverlay: Web Audio API remote amplifier initialized successfully with gain', gain.gain.value);
    } catch (err) {
      console.error('VoiceCallOverlay: Failed to initialize Web Audio API remote amplifier:', err);
    }
  };

  const resumeRemoteAudioContext = async () => {
    if (remoteAudioContextRef.current && remoteAudioContextRef.current.state === 'suspended') {
      try {
        await remoteAudioContextRef.current.resume();
        console.log('VoiceCallOverlay: Remote AudioContext resumed successfully');
      } catch (err) {
        console.warn('VoiceCallOverlay: Failed to resume Remote AudioContext:', err);
      }
    }
  };

  // Helper to send a signaling message
  const sendSignal = async (text: string) => {
    try {
      // 1. Broadcast instantly via the active channel reference for ultra-low latency connection
      if (rtcChannelRef.current) {
        rtcChannelRef.current.send({
          type: 'broadcast',
          event: 'signal',
          payload: { text }
        });
      }

      // 2. Insert to database as a reliable fallback
      await supabase.from('fastsend_messages').insert({
        sender_id: currentUser,
        receiver_id: partnerName,
        text: text,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to send WebRTC signal:', err);
    }
  };

  // Initialize WebRTC PeerConnection
  const initializePeerConnection = async (stream: MediaStream) => {
    if (peerConnectionRef.current) return peerConnectionRef.current;

    console.log('VoiceCallOverlay: Initializing RTCPeerConnection');
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
      ]
    });
    peerConnectionRef.current = pc;

    // Add local tracks to transmit microphone stream
    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    // Handle ice candidate generation
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal(`ICE_CANDIDATE:${callId}:${JSON.stringify(event.candidate)}`);
      }
    };

    // Handle incoming remote audio track
    pc.ontrack = (event) => {
      console.log('VoiceCallOverlay: Received remote audio stream track', event.streams);
      if (remoteAudioRef.current) {
        let stream = event.streams[0];
        if (!stream && event.track) {
          console.log('VoiceCallOverlay: event.streams[0] is empty, fallback to track stream');
          stream = new MediaStream([event.track]);
        }
        if (stream) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.volume = speakerActiveRef.current ? 1.0 : 0.25;
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.play().then(() => {
            initAudioAmplifier();
          }).catch((e) => {
            console.warn('Remote audio autoplay failed, waiting for user interaction:', e);
            initAudioAmplifier();
          });
        }
      }
    };

    return pc;
  };

  // Process queued ICE candidates when peer connection and remoteDescription are ready
  const processPendingCandidates = async (pc: RTCPeerConnection) => {
    console.log(`VoiceCallOverlay: Flushing ${pendingCandidatesRef.current.length} queued ICE candidates`);
    for (const cand of pendingCandidatesRef.current) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
        console.log('VoiceCallOverlay: Successfully applied queued ICE candidate');
      } catch (e) {
        console.warn('VoiceCallOverlay: Failed to apply queued ICE candidate:', e);
      }
    }
    pendingCandidatesRef.current = [];
  };

  // Process incoming database signaling message
  const handleIncomingSignal = async (txt: string) => {
    if (processedSignalsRef.current.has(txt)) return;
    processedSignalsRef.current.add(txt);

    try {
      if (txt.startsWith(`CALL_ACCEPTED:${callId}`)) {
        if (role === 'caller' && status === 'ringing') {
          stopRingSound();
          playSoundEffect('accept');
          setStatus('active');
          startCallTimer();
        }
      } else if (txt.startsWith(`SDP_OFFER:${callId}:`)) {
        if (role === 'receiver') {
          const sdpStr = txt.substring(`SDP_OFFER:${callId}:`.length);
          const offer = JSON.parse(sdpStr);

          // Receiver must have accepted and have local microphone stream
          const stream = localStreamRef.current;
          if (!stream) {
            // Re-queue to process later once user accepts
            processedSignalsRef.current.delete(txt);
            return;
          }

          try {
            const pc = await initializePeerConnection(stream);
            if (!pc.remoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(offer));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await sendSignal(`SDP_ANSWER:${callId}:${JSON.stringify(answer)}`);
              console.log('VoiceCallOverlay: Set remote description and sent SDP Answer');
              await processPendingCandidates(pc);
            }
          } catch (offerError) {
            console.error('Error processing SDP Offer:', offerError);
          }
        }
      } else if (txt.startsWith(`SDP_ANSWER:${callId}:`)) {
        if (role === 'caller') {
          const sdpStr = txt.substring(`SDP_ANSWER:${callId}:`.length);
          const answer = JSON.parse(sdpStr);
          const pc = peerConnectionRef.current;
          if (pc) {
            try {
              if (!pc.remoteDescription) {
                await pc.setRemoteDescription(new RTCSessionDescription(answer));
                console.log('VoiceCallOverlay: Set remote description from SDP Answer');
                await processPendingCandidates(pc);
              }
            } catch (sdpError) {
              console.error('Error setting remote description from SDP Answer:', sdpError);
            }
          } else {
            // Re-queue to process later
            processedSignalsRef.current.delete(txt);
          }
        }
      } else if (txt.startsWith(`ICE_CANDIDATE:${callId}:`)) {
        const candidateStr = txt.substring(`ICE_CANDIDATE:${callId}:`.length);
        const candidate = JSON.parse(candidateStr);
        const pc = peerConnectionRef.current;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('VoiceCallOverlay: Successfully added ICE candidate directly');
          } catch (iceError) {
            console.warn('Failed to add ICE candidate directly:', iceError);
          }
        } else {
          console.log('VoiceCallOverlay: Queueing ICE candidate for later execution');
          pendingCandidatesRef.current.push(candidate);
        }
      } else if (txt.startsWith(`CALL_REJECTED:${callId}`)) {
        stopRingSound();
        setStatus('rejected');
        setTimeout(() => handleCleanClose(), 2000);
      } else if (txt.startsWith(`CALL_ENDED:${callId}`)) {
        stopRingSound();
        setStatus('ended');
        playSoundEffect('end');
        setTimeout(() => handleCleanClose(), 2000);
      }
    } catch (e) {
      console.warn('Error processing signaling:', e);
    }
  };

  // Poll call status and signaling messages
  const pollCallStatus = async () => {
    try {
      const { data, error } = await supabase
        .from('fastsend_messages')
        .select('text, sender_id')
        .or(`receiver_id.eq."${currentUser}",sender_id.eq."${currentUser}"`)
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw error;
      if (!data) return;

      // Handle signaling sequentially in chronological order
      const orderedData = [...data].reverse();
      for (const msg of orderedData) {
        const txt = msg.text || '';
        if (txt.includes(callId)) {
          await handleIncomingSignal(txt);
        }
      }
    } catch (err) {
      console.warn('Error polling call signals:', err);
    }
  };

  // Fetch partner's custom status on mount
  useEffect(() => {
    const fetchPartnerStatus = async () => {
      try {
        const { data, error } = await supabase
          .from('fastsend_profiles')
          .select('custom_status')
          .eq('username', partnerName)
          .single();
        if (data && data.custom_status) {
          setPartnerCustomStatus(data.custom_status);
        }
      } catch (e) {
        console.warn('Error fetching partner status:', e);
      }
    };
    fetchPartnerStatus();
  }, [partnerName]);

  // Main Call Signaling & Polling Loop
  useEffect(() => {
    playSoundEffect('ring');

    // Subscribe to instantaneous Supabase Realtime signaling broadcast
    const channelName = `webrtc_signaling_${callId}`;
    const rtcChannel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false }
      }
    });
    rtcChannelRef.current = rtcChannel;

    rtcChannel
      .on('broadcast', { event: 'signal' }, ({ payload }) => {
        if (payload && payload.text) {
          console.log('Received Realtime WebRTC signal broadcast:', payload.text);
          handleIncomingSignal(payload.text);
        }
      })
      .subscribe((subStatus) => {
        console.log(`Realtime WebRTC signaling subscription status for ${channelName}:`, subStatus);
      });

    // Poll every 1.5 seconds as a robust fallback
    pollIntervalRef.current = setInterval(pollCallStatus, 1500);

    // Caller initiates WebRTC immediately to push offer to database
    if (role === 'caller') {
      const initCallerWebRTC = async () => {
        try {
          const stream = await startMicrophoneCapture();
          if (stream) {
            const pc = await initializePeerConnection(stream);
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
            });
            await pc.setLocalDescription(offer);
            await sendSignal(`SDP_OFFER:${callId}:${JSON.stringify(offer)}`);
          }
        } catch (e) {
          console.error('Caller WebRTC setup error:', e);
        }
      };
      initCallerWebRTC();
    }

    return () => {
      stopRingSound();
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
      stopMicrophoneCapture();
      if (rtcChannelRef.current) {
        supabase.removeChannel(rtcChannelRef.current);
        rtcChannelRef.current = null;
      }
      if (peerConnectionRef.current) {
        try {
          peerConnectionRef.current.close();
        } catch (e) {
          // Ignore
        }
      }
      if (remoteAudioContextRef.current && remoteAudioContextRef.current.state !== 'closed') {
        try {
          remoteAudioContextRef.current.close();
        } catch (e) {
          // Ignore
        }
        remoteAudioContextRef.current = null;
      }
    };
  }, [callId, currentUser]);

  // Handle immediate accept by the receiver
  const handleAcceptCall = async () => {
    try {
      stopRingSound();
      playSoundEffect('accept');
      
      // Send CALL_ACCEPTED message to caller
      await sendSignal(`CALL_ACCEPTED:${callId}`);

      setStatus('active');
      startCallTimer();
      
      // Acquire local microphone and trigger poll immediately to process offer
      const stream = await startMicrophoneCapture();
      if (stream) {
        pollCallStatus();
      }
    } catch (err) {
      console.error('Failed to accept incoming call:', err);
    }
  };

  // Reject Call (Receiver side)
  const handleRejectCall = async () => {
    try {
      stopRingSound();
      playSoundEffect('end');
      
      await sendSignal(`CALL_REJECTED:${callId}`);

      setStatus('rejected');
      setTimeout(() => handleCleanClose(), 1500);
    } catch (err) {
      console.error('Failed to reject call:', err);
      handleCleanClose();
    }
  };

  // End Active Call (Either side)
  const handleEndCall = async () => {
    try {
      stopRingSound();
      playSoundEffect('end');
      
      await sendSignal(`CALL_ENDED:${callId}`);

      setStatus('ended');
      setTimeout(() => handleCleanClose(), 1500);
    } catch (err) {
      console.error('Failed to end call:', err);
      handleCleanClose();
    }
  };

  // Synchronize mic mute and speaker states
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !isMuted;
      });
    }
  }, [isMuted]);

  // Freeze background scrolling and shift issues on mobile Safari/Chrome when active call is open
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    const originalPosition = document.body.style.position;
    const originalWidth = document.body.style.width;
    const originalHeight = document.body.style.height;

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.width = '100%';
    document.body.style.height = '100%';

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.position = originalPosition;
      document.body.style.width = originalWidth;
      document.body.style.height = originalHeight;
    };
  }, []);

  useEffect(() => {
    speakerActiveRef.current = speakerActive;
    if (remoteGainNodeRef.current) {
      remoteGainNodeRef.current.gain.value = speakerActive ? 4.0 : 0.35;
      console.log('VoiceCallOverlay: Updated remote gain to', remoteGainNodeRef.current.gain.value);
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = speakerActive ? 1.0 : 0.25;
    }
    resumeRemoteAudioContext();
  }, [speakerActive]);

  // Play/Resume remote audio explicitly when call becomes active or speaker toggle is changed (triggered by user interaction)
  useEffect(() => {
    if (status === 'active' && remoteAudioRef.current && remoteAudioRef.current.srcObject) {
      console.log('VoiceCallOverlay: Explicitly playing remote audio due to status change to active');
      if (remoteGainNodeRef.current) {
        remoteGainNodeRef.current.gain.value = speakerActive ? 4.0 : 0.35;
      }
      remoteAudioRef.current.volume = speakerActive ? 1.0 : 0.25;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.play().catch((e) => {
        console.warn('Explicit remote audio play failed:', e);
      });
      resumeRemoteAudioContext();
    }
  }, [status, speakerActive]);

  // Device orientation effect for ear proximity simulation (proximity sensor workaround)
  useEffect(() => {
    if (status !== 'active' || !autoLockEnabled) {
      setIsScreenLocked(false);
      return;
    }

    let lastState = false;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const beta = event.beta; // Pitch (-180 to 180)
      const gamma = event.gamma; // Roll (-90 to 90)
      
      if (beta !== null) {
        // When holding the phone upright next to the ear:
        // - Pitch (beta) is high, typically between 70 and 110 degrees
        // - Roll (gamma) is small, typically between -40 and 40 degrees
        const isHeldToEar = Math.abs(beta) > 70 && Math.abs(beta) < 110 && Math.abs(gamma ?? 0) < 40;
        
        if (isHeldToEar !== lastState) {
          lastState = isHeldToEar;
          if (isHeldToEar) {
            setIsScreenLocked(true);
            console.log('VoiceCallOverlay: Ear posture detected - Auto Lock Screen');
          } else {
            setIsScreenLocked(false);
            console.log('VoiceCallOverlay: Lowered posture detected - Auto Unlock Screen');
          }
        }
      }
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      setIsScreenLocked(false);
    };
  }, [status, autoLockEnabled]);

  // Start duration timer
  const startCallTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setDuration((prev) => prev + 1);
    }, 1000);
  };

  // Capture local microphone stream
  const startMicrophoneCapture = async () => {
    if (typeof window === 'undefined') return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      audioContextRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      drawWaveform();
      return stream;
    } catch (err) {
      console.warn('Microphone permission denied or unavailable:', err);
      setMicError(true);
      drawSimulatedWaveform();
      return null;
    }
  };

  const stopMicrophoneCapture = () => {
    try {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
    } catch (e) {
      // Ignored
    }
  };

  // Draw mic capture waveforms on canvas
  const drawWaveform = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      if (status !== 'active') return;
      animationFrameRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const width = canvas.width;
      const height = canvas.height;
      const barWidth = (width / bufferLength) * 1.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = (dataArray[i] / 255) * height * 0.85;

        let fillStyle = '#06b6d4'; // default teal
        if (themeColor === 'blue') fillStyle = '#3b82f6';
        if (themeColor === 'purple') fillStyle = '#a855f7';
        if (themeColor === 'rose') fillStyle = '#f43f5e';
        if (themeColor === 'emerald') fillStyle = '#10b981';
        if (themeColor === 'amber') fillStyle = '#f59e0b';

        ctx.fillStyle = fillStyle;
        const yPos = (height - barHeight) / 2;
        ctx.fillRect(x, yPos, barWidth - 1, barHeight);
        x += barWidth;
      }
    };

    draw();
  };

  // Draw beautiful simulated waves when mic permission is rejected
  const drawSimulatedWaveform = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let step = 0;
    const draw = () => {
      if (status !== 'active') return;
      animationFrameRef.current = requestAnimationFrame(draw);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = canvas.width;
      const height = canvas.height;

      ctx.beginPath();
      ctx.lineWidth = 3;

      let strokeStyle = '#06b6d4';
      if (themeColor === 'blue') strokeStyle = '#3b82f6';
      if (themeColor === 'purple') strokeStyle = '#a855f7';
      if (themeColor === 'rose') strokeStyle = '#f43f5e';
      if (themeColor === 'emerald') strokeStyle = '#10b981';
      if (themeColor === 'amber') strokeStyle = '#f59e0b';
      
      ctx.strokeStyle = strokeStyle;

      for (let i = 0; i < width; i += 2) {
        const y = height / 2 + 
          Math.sin(i * 0.05 + step) * 12 * Math.sin(step * 0.3) + 
          Math.cos(i * 0.02 - step) * 6;
        
        if (i === 0) {
          ctx.moveTo(i, y);
        } else {
          ctx.lineTo(i, y);
        }
      }
      ctx.stroke();
      step += 0.08;
    };

    draw();
  };

  const handleCleanClose = () => {
    stopRingSound();
    stopMicrophoneCapture();
    
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch (e) {
        // Ignored
      }
      peerConnectionRef.current = null;
    }
    if (remoteAudioContextRef.current && remoteAudioContextRef.current.state !== 'closed') {
      try {
        remoteAudioContextRef.current.close();
      } catch (e) {
        // Ignored
      }
      remoteAudioContextRef.current = null;
    }
    onClose();
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remSecs.toString().padStart(2, '0')}`;
  };

  const handleScreenTouch = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setIsScreenLocked(false);
      console.log('VoiceCallOverlay: Screen unlocked via double tap');
    }
    lastTapRef.current = now;
  };

  return (
    <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-2xl flex flex-col items-center justify-start md:justify-center overflow-y-auto z-50 p-4 pt-8 pb-32 md:py-12 md:pb-36 font-sans text-white select-none" dir="rtl">
      
      {/* Ambient Floating Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-teal-500/10 blur-[100px] animate-pulse" />

      {/* Main Calling Card */}
      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-8 relative z-10">
        
        {/* Connection Status Label */}
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-teal-400/80 bg-teal-950/40 px-3 py-1 rounded-full border border-teal-500/20">
            {role === 'caller' ? 'اتصال صادر • OUTGOING CALL' : 'اتصال وارد • INCOMING CALL'}
          </span>
          <p className="text-xs text-white/50 font-mono tracking-wide mt-1">ID: {callId}</p>
        </div>

        {/* User Info Avatar Area */}
        <div className="flex flex-col items-center space-y-3.5">
          <div className="relative">
            {/* Pulsing visual circles for active calling */}
            <span className="absolute inset-0 rounded-full bg-teal-500/20 border border-teal-500/40 animate-ping" />
            <div className="w-24 h-24 rounded-full bg-slate-800 border-2 border-white/20 flex items-center justify-center text-3xl font-black shadow-2xl relative overflow-hidden">
              {partnerName.slice(0, 2).toUpperCase()}
            </div>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-xl font-black text-white">{partnerName}</h3>
            {partnerCustomStatus && (
              <p className="text-xs text-teal-300 font-medium px-3 py-0.5 bg-teal-500/10 border border-teal-500/20 rounded-full inline-block max-w-[280px] truncate" title={partnerCustomStatus}>
                {partnerCustomStatus}
              </p>
            )}
            <p className="text-xs text-white/60 font-semibold mt-1">
              {status === 'ringing' && (role === 'caller' ? 'جاري الاتصال والتبادل الآمن...' : 'يتصل بك الآن...')}
              {status === 'active' && 'مكالمة نشطة فائقة الوضوح (صوت مباشر متبادل)'}
              {status === 'rejected' && 'تم رفض المكالمة'}
              {status === 'ended' && 'انتهت المكالمة'}
            </p>
          </div>
        </div>

        {/* Audio Live Waveform Visualizer (Active Calling Only) */}
        {status === 'active' && (
          <div className="w-full space-y-2">
            <div className="h-20 bg-slate-900/60 border border-white/5 rounded-2xl p-2.5 flex flex-col justify-center shadow-inner relative overflow-hidden">
              <canvas ref={canvasRef} className="w-full h-full" width={320} height={80} />
            </div>
            {micError ? (
              <p className="text-[10px] text-amber-400 flex items-center justify-center gap-1 font-semibold">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>يرجى تفعيل الميكروفون بالمتصفح ليتمكن الطرف الآخر من سماعك.</span>
              </p>
            ) : (
              <p className="text-[10px] text-emerald-400 flex items-center justify-center gap-1 font-semibold animate-pulse">
                <Volume2 className="w-3.5 h-3.5" />
                <span>الصوت الحي مفعل طرف-إلى-طرف مباشرة!</span>
              </p>
            )}
            
            {/* Active call duration timer */}
            <div className="text-2xl font-black font-mono text-white tracking-widest pt-1 animate-pulse">
              {formatTime(duration)}
            </div>
          </div>
        )}

        {/* Device Feature toggles (Active Calling Only) */}
        {status === 'active' && (
          <div className="flex gap-4">
            <button
              onClick={() => setIsMuted(!isMuted)}
              className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 min-w-[110px] ${
                isMuted 
                  ? 'bg-rose-500/20 border-rose-500/30 text-rose-400 hover:bg-rose-500/30' 
                  : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
              }`}
              title={isMuted ? 'إلغاء كتم الصوت' : 'كتم الميكروفون'}
            >
              {isMuted ? <MicOff className="w-5 h-5 animate-pulse" /> : <Mic className="w-5 h-5" />}
              <span className="text-[10px] font-bold">{isMuted ? 'صامت مفعل' : 'كتم الصوت'}</span>
            </button>
            <button
              onClick={() => setSpeakerActive(!speakerActive)}
              className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 min-w-[110px] ${
                speakerActive 
                  ? 'bg-teal-500/20 border-teal-500/30 text-teal-400 hover:bg-teal-500/30' 
                  : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
              }`}
              title="مكبر الصوت"
            >
              {speakerActive ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              <span className="text-[10px] font-bold">{speakerActive ? 'مكبر الصوت' : 'سماعة الأذن'}</span>
            </button>
          </div>
        )}

        {/* Accidental touch protection controls (Active Calling Only) */}
        {status === 'active' && (
          <div className="w-full bg-slate-900/40 border border-white/5 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between" dir="rtl">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-teal-400" />
                <span className="text-xs font-bold text-white">حماية اللمس (مستشعر التقريب)</span>
              </div>
              <button
                onClick={() => setAutoLockEnabled(!autoLockEnabled)}
                className={`text-[10px] px-2.5 py-1 rounded-full font-bold border transition-all cursor-pointer ${
                  autoLockEnabled 
                    ? 'bg-teal-500/10 border-teal-500/30 text-teal-300' 
                    : 'bg-white/5 border-white/10 text-white/50'
                }`}
              >
                {autoLockEnabled ? 'التقريب التلقائي: نشط' : 'التقريب التلقائي: معطل'}
              </button>
            </div>
            
            <p className="text-[10px] text-white/50 text-right leading-relaxed" dir="rtl">
              يقوم مستشعر الميل والتقريب بإطفاء الشاشة تلقائيًا عند رفع الهاتف إلى أذنك لمنع نقرات الخد أو الأذن بالخطأ.
            </p>

            <button
              onClick={() => setIsScreenLocked(true)}
              className="w-full py-2.5 bg-teal-600/25 hover:bg-teal-600/40 border border-teal-500/30 text-teal-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              dir="rtl"
            >
              <Lock className="w-4 h-4" />
              <span>تعتيم وقفل الشاشة يدويًا لمنع اللمس</span>
            </button>
          </div>
        )}

        {/* Dynamic Action Buttons depending on call status (Fixed at the bottom of viewport) */}
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 flex justify-center gap-6 z-30 w-full max-w-xs px-4">
          {status === 'ringing' && role === 'receiver' && (
            <>
              {/* Accept button (green) */}
              <button
                onClick={handleAcceptCall}
                className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/40 hover:scale-105 active:scale-95 transition cursor-pointer text-white animate-pulse"
                title="قبول المكالمة والرد"
              >
                <Phone className="w-6 h-6 animate-bounce" />
              </button>

              {/* Decline button (red) */}
              <button
                onClick={handleRejectCall}
                className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-500/40 hover:scale-105 active:scale-95 transition cursor-pointer text-white"
                title="رفض المكالمة"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </>
          )}

          {status === 'ringing' && role === 'caller' && (
            <button
              onClick={handleRejectCall} // Cancels outgoing ringing
              className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-500/40 hover:scale-105 active:scale-95 transition cursor-pointer text-white"
              title="إلغاء الاتصال"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          )}

          {status === 'active' && (
            <button
              onClick={handleEndCall}
              className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-500/40 hover:scale-105 active:scale-95 transition cursor-pointer text-white"
              title="إنهاء المكالمة"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          )}
        </div>

        {/* Security note footer (Moved inside Main Calling Card) */}
        <div className="text-[9px] text-white/30 flex items-center gap-1 justify-center pt-2">
          <span>تشفير صوتي طرف-إلى-طرف مباشر • knock knock WebRTC Live Engine</span>
        </div>

      </div>

      {/* Hidden HTML5 WebRTC Audio element to play remote stream */}
      <audio 
        ref={remoteAudioRef} 
        autoPlay 
        playsInline 
        controls={false}
        className="absolute pointer-events-none opacity-[0.01] w-1 h-1 -top-40 -left-40"
      />

      {/* Accidental touch prevention overlay (OLED black screen) */}
      {isScreenLocked && (
        <div 
          id="screen-protector-overlay"
          className="fixed inset-0 bg-black z-[9999] flex flex-col items-center justify-between py-24 px-6 cursor-pointer select-none"
          onTouchStart={handleScreenTouch}
          onDoubleClick={() => setIsScreenLocked(false)}
        >
          <div className="flex-1 flex flex-col items-center justify-center space-y-6">
            <div className="p-4 bg-slate-900/40 border border-white/5 rounded-full animate-pulse">
              <Lock className="w-16 h-16 text-teal-400/60" />
            </div>
            <div className="space-y-2 text-center" dir="rtl">
              <h4 className="text-white text-base font-bold">تم تعتيم الشاشة لحماية المكالمة</h4>
              <p className="text-white/40 text-xs font-semibold leading-relaxed max-w-xs mx-auto">
                تم قفل جميع مفاتيح اللمس تلقائيًا لمنع نقرات الخد أو الأذن العشوائية أثناء وضع الهاتف بالقرب من وجهك.
              </p>
            </div>
          </div>
          
          <div className="space-y-4 w-full max-w-xs flex flex-col items-center">
            <button
              onClick={() => setIsScreenLocked(false)}
              className="px-6 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-xs font-bold text-white/80 transition cursor-pointer"
            >
              انقر هنا لفتح الشاشة
            </button>
            <div className="text-[11px] text-teal-400/50 font-bold bg-teal-500/5 border border-teal-500/10 px-4 py-2 rounded-full animate-pulse text-center" dir="rtl">
              أو انقر مرتين متتاليتين في أي مكان لإضاءة الشاشة 📱
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
