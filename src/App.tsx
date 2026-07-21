import React, { useState, useEffect, useRef } from 'react';
import { supabase, SUPABASE_URL } from './lib/supabase';
import { Message, Profile, UserAccount, Group } from './types';
import ChatRoom from './components/ChatRoom';
import UserProfileModal from './components/UserProfileModal';
import NotificationBanner from './components/NotificationBanner';
import SupabaseSetupModal from './components/SupabaseSetupModal';
import KnockKnockLogo from './components/KnockKnockLogo';
import ThemeCustomizerModal from './components/ThemeCustomizerModal';
import VoiceCallOverlay from './components/VoiceCallOverlay';
import { playMessageTone, MessageToneType } from './lib/audio_synth';
import AdminPanelModal from './components/AdminPanelModal';
import ForgotPasswordModal from './components/ForgotPasswordModal';
import GoogleLoginModal from './components/GoogleLoginModal';
import AdminVerificationModal from './components/AdminVerificationModal';
import { 
  Users, 
  MessageSquare, 
  LogOut, 
  Settings, 
  Search, 
  UserPlus, 
  LogIn, 
  Lock, 
  User, 
  Smartphone,
  Shield,
  ShieldAlert,
  Send,
  Zap,
  Volume2,
  Palette,
  Mail,
  Chrome
} from 'lucide-react';

export default function App() {
  // Session State
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_username');
  });
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string | null>(() => {
    return localStorage.getItem('fastsend_avatar');
  });
  const [currentUserApproved, setCurrentUserApproved] = useState<boolean | null>(() => {
    const user = localStorage.getItem('fastsend_username');
    if (!user) return null;
    return user.toLowerCase() === 'hany' ? true : null;
  });
  const [showAdminPanelModal, setShowAdminPanelModal] = useState(false);
  const [showAdminVerifyModal, setShowAdminVerifyModal] = useState(false);
  const [isAdminVerified, setIsAdminVerified] = useState(false);

  // New states for email-based forgotten password and Google signup
  const [emailInput, setEmailInput] = useState('');
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [showGoogleLoginModal, setShowGoogleLoginModal] = useState(false);

  // Database Connection / Schema Status
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [dbErrorDetails, setDbErrorDetails] = useState<string>('');

  // UI Navigation States
  const [activeChatId, setActiveChatId] = useState<string>(''); // '' or 'group_xxxx' or username
  const [activeContact, setActiveContact] = useState<Profile | null>(null);
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [groupsList, setGroupsList] = useState<Group[]>([]);
  const [usersList, setUsersList] = useState<Profile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Active Voice Call State
  const [activeCall, setActiveCall] = useState<{ id: string; partner: string; role: 'caller' | 'receiver' } | null>(null);
  const endedCallsRef = useRef<Set<string>>(new Set());

  // Theme Customization States
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('knockknock_theme_mode') as 'light' | 'dark') || 'dark';
  });
  const [themeColor, setThemeColor] = useState<string>(() => {
    return localStorage.getItem('knockknock_theme_color') || 'teal';
  });
  const [chatWallpaper, setChatWallpaper] = useState<string>(() => {
    return localStorage.getItem('knockknock_chat_wallpaper') || '';
  });
  const [msgTone, setMsgTone] = useState<string>(() => {
    return localStorage.getItem('knockknock_msg_tone') || 'chime';
  });
  const [callTone, setCallTone] = useState<string>(() => {
    return localStorage.getItem('knockknock_call_tone') || 'classic_ring';
  });
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';
  });

  // Modals / Panels
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [notification, setNotification] = useState<{
    senderName: string;
    senderAvatar: string | null;
    messageText: string;
    isVoice: boolean;
    isFile: boolean;
    chatId: string;
  } | null>(null);
  const [unreadChats, setUnreadChats] = useState<Record<string, number>>({});

  const playChimeSound = () => {
    try {
      playMessageTone(msgTone as MessageToneType);
    } catch (e) {
      console.log('Audio chime ignored due to browser constraints:', e);
    }
  };

  // Form States (Auth Page)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // App loading state
  const [appLoading, setAppLoading] = useState(false);

  // Ref to track last message timestamp for fallback polling
  const lastMessageTimeRef = useRef<string>('1970-01-01T00:00:00.000Z');

  // Refs to keep the WebSocket subscription hook stable and prevent frequent teardown loops
  const usersListRef = useRef<Profile[]>([]);
  const groupsListRef = useRef<Group[]>([]);
  const activeChatIdRef = useRef<string>('');

  // Ref to track active background live-location watches
  const bgWatchesRef = useRef<Record<string, number>>({});

  // Background Live-Location Tracking Engine
  const startBackgroundLiveLocation = (watchId: string, receiverId: string, initialMsgId?: string | null) => {
    if (!navigator.geolocation || !currentUser) return;

    // Persist to localStorage
    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    let savedWatches: any[] = [];
    try {
      savedWatches = JSON.parse(savedWatchesStr);
    } catch (e) {
      savedWatches = [];
    }

    if (!savedWatches.some((w: any) => w.watchId === watchId)) {
      savedWatches.push({
        watchId,
        senderId: currentUser,
        receiverId,
        messageId: initialMsgId || null
      });
      localStorage.setItem('fastsend_bg_watches', JSON.stringify(savedWatches));
    }

    // Clear previous native watch for this watchId if exists
    if (bgWatchesRef.current[watchId]) {
      navigator.geolocation.clearWatch(bgWatchesRef.current[watchId]);
    }

    // Start watchPosition with maximum performance & accuracy (keep active on lock screens)
    const nativeWatchId = navigator.geolocation.watchPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        try {
          let msgId = initialMsgId;

          if (!msgId) {
            // Locate the original message record in Supabase to update it
            const { data: lastMsgs } = await supabase
              .from('fastsend_messages')
              .select('id')
              .eq('sender_id', currentUser)
              .eq('receiver_id', receiverId)
              .like('text', `LIVE_LOCATION:${watchId}:%`)
              .order('created_at', { ascending: false })
              .limit(1);

            if (lastMsgs && lastMsgs.length > 0) {
              msgId = lastMsgs[0].id;
              
              // Cache message ID in localStorage for faster subsequent updates
              const currentWatches = JSON.parse(localStorage.getItem('fastsend_bg_watches') || '[]');
              const index = currentWatches.findIndex((w: any) => w.watchId === watchId);
              if (index !== -1) {
                currentWatches[index].messageId = msgId;
                localStorage.setItem('fastsend_bg_watches', JSON.stringify(currentWatches));
              }
            }
          }

          if (msgId) {
            await supabase
              .from('fastsend_messages')
              .update({ text: `LIVE_LOCATION:${watchId}:${lat}:${lng}:active` })
              .eq('id', msgId);
          }
        } catch (err) {
          console.warn('Background live location update error:', err);
        }
      },
      (err) => {
        console.warn('Background live location watchPosition error:', err);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    bgWatchesRef.current[watchId] = nativeWatchId;
  };

  const stopBackgroundLiveLocation = async (watchId: string, receiverId: string, lat: string, lng: string, messageId?: string) => {
    // Clear browser-side watcher
    if (bgWatchesRef.current[watchId]) {
      navigator.geolocation.clearWatch(bgWatchesRef.current[watchId]);
      delete bgWatchesRef.current[watchId];
    }

    // Remove from local persistence
    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    try {
      let savedWatches = JSON.parse(savedWatchesStr);
      savedWatches = savedWatches.filter((w: any) => w.watchId !== watchId);
      localStorage.setItem('fastsend_bg_watches', JSON.stringify(savedWatches));
    } catch (e) {
      console.error('Error removing watch from localStorage:', e);
    }

    // Update state to stopped in Supabase
    try {
      let msgId = messageId;
      if (!msgId) {
        const { data: lastMsgs } = await supabase
          .from('fastsend_messages')
          .select('id')
          .eq('sender_id', currentUser || '')
          .eq('receiver_id', receiverId)
          .like('text', `LIVE_LOCATION:${watchId}:%`)
          .order('created_at', { ascending: false })
          .limit(1);

        if (lastMsgs && lastMsgs.length > 0) {
          msgId = lastMsgs[0].id;
        }
      }

      if (msgId) {
        await supabase
          .from('fastsend_messages')
          .update({ text: `LIVE_LOCATION:${watchId}:${lat}:${lng}:stopped` })
          .eq('id', msgId);
      }
    } catch (err) {
      console.error('Error finalising live location message in Supabase:', err);
    }
  };

  // Autoresume background location sharing on app startup / current user set
  useEffect(() => {
    if (!currentUser) {
      // Clean up all running background watches on logout
      Object.values(bgWatchesRef.current).forEach((id: any) => {
        navigator.geolocation.clearWatch(id);
      });
      bgWatchesRef.current = {};
      return;
    }

    const savedWatchesStr = localStorage.getItem('fastsend_bg_watches') || '[]';
    try {
      const savedWatches = JSON.parse(savedWatchesStr);
      savedWatches.forEach((w: any) => {
        if (w.senderId === currentUser) {
          startBackgroundLiveLocation(w.watchId, w.receiverId, w.messageId);
        }
      });
    } catch (e) {
      console.error('Error parsing/resuming background watches:', e);
    }

    return () => {
      // Do not clear the watches here because App.tsx is a root component,
      // keeping them alive is desirable until the tab is actually closed or user signs out.
    };
  }, [currentUser]);

  useEffect(() => {
    usersListRef.current = usersList;
  }, [usersList]);

  useEffect(() => {
    groupsListRef.current = groupsList;
  }, [groupsList]);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  // Load current user profile if logged in
  useEffect(() => {
    if (currentUser) {
      fetchMyProfile();
    }
  }, [currentUser]);

  const fetchMyProfile = async () => {
    if (!currentUser) return;
    if (currentUser.toLowerCase() === 'hany') {
      setCurrentUserApproved(true);
    }
    try {
      const { data, error } = await supabase
        .from('fastsend_profiles')
        .select('avatar_url, is_approved')
        .eq('username', currentUser)
        .single();

      if (error) {
        // Fallback for older database schemas lacking is_approved column
        if (error.code === '42703' || error.message?.includes('column "is_approved" does not exist')) {
          const { data: fallbackData } = await supabase
            .from('fastsend_profiles')
            .select('avatar_url')
            .eq('username', currentUser)
            .single();
          if (fallbackData) {
            setCurrentUserAvatar(fallbackData.avatar_url);
            localStorage.setItem('fastsend_avatar', fallbackData.avatar_url || '');
          }
          setCurrentUserApproved(true);
          return;
        }
        throw error;
      }

      if (data) {
        setCurrentUserAvatar(data.avatar_url);
        localStorage.setItem('fastsend_avatar', data.avatar_url || '');
        if (currentUser.toLowerCase() === 'hany') {
          setCurrentUserApproved(true);
        } else {
          setCurrentUserApproved(data.is_approved !== false);
        }
      }
    } catch (e) {
      console.warn('Error fetching personal profile:', e);
    }
  };

  // Theme Customization Handlers
  const handleThemeModeChange = (mode: 'light' | 'dark') => {
    setThemeMode(mode);
    localStorage.setItem('knockknock_theme_mode', mode);
  };

  const handleThemeColorChange = (color: string) => {
    setThemeColor(color);
    localStorage.setItem('knockknock_theme_color', color);
  };

  const handleChatWallpaperChange = (url: string) => {
    setChatWallpaper(url);
    localStorage.setItem('knockknock_chat_wallpaper', url);
  };

  const handleMsgToneChange = (tone: string) => {
    setMsgTone(tone);
    localStorage.setItem('knockknock_msg_tone', tone);
  };

  const handleCallToneChange = (tone: string) => {
    setCallTone(tone);
    localStorage.setItem('knockknock_call_tone', tone);
  };

  const requestNotifPermission = () => {
    if ('Notification' in window) {
      Notification.requestPermission().then((permission) => {
        setNotifPermission(permission);
      });
    }
  };

  // Dedicated Voice Call Polling Fallback to intercept incoming calls instantly in sandbox
  useEffect(() => {
    if (!currentUser) return;

    const triggerIncomingCallNotification = (caller: string, callId: string) => {
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const sysNotification = new Notification(`Knock Knock • مكالمة واردة من ${caller}`, {
            body: `لديك مكالمة صوتية حية جديدة من ${caller}. اضغط هنا لفتح التطبيق والرد!`,
            icon: '/src/assets/images/knock_knock_logo_1784081776552.jpg',
            tag: `call_${callId}`,
            requireInteraction: true
          });

          sysNotification.onclick = () => {
            window.focus();
          };
        } catch (e) {
          console.error('Failed to trigger native Notification for call:', e);
        }
      }
    };

    const checkIncomingCalls = async () => {
      try {
        const { data, error } = await supabase
          .from('fastsend_messages')
          .select('*')
          .eq('receiver_id', currentUser)
          .order('created_at', { ascending: false })
          .limit(6);

        if (error) throw error;
        if (data && data.length > 0) {
          // Look for any CALL_INITIATED message created in the last 20 seconds
          const now = new Date().getTime();
          for (const msg of data) {
            const msgTime = new Date(msg.created_at).getTime();
            if (now - msgTime < 20000 && msg.text && msg.text.startsWith('CALL_INITIATED:')) {
              const parts = msg.text.split(':');
              const callId = parts[1];
              const caller = parts[2];
              const receiver = parts[3];

              if (receiver === currentUser && !endedCallsRef.current.has(callId) && (!activeCall || activeCall.id !== callId)) {
                setActiveCall({
                  id: callId,
                  partner: caller,
                  role: 'receiver',
                  status: 'ringing'
                });
                playChimeSound();
                triggerIncomingCallNotification(caller, callId);
                break;
              }
            }
          }
        }
      } catch (err) {
        console.warn('Error checking incoming calls:', err);
      }
    };

    // Check incoming calls every 2.5 seconds
    const interval = setInterval(checkIncomingCalls, 2500);
    return () => clearInterval(interval);
  }, [currentUser, activeCall]);

  // 1. HEARTBEAT & STATUS UPDATE
  useEffect(() => {
    if (!currentUser) return;

    // Update status to online immediately on startup
    const sendHeartbeat = async () => {
      try {
        await supabase
          .from('fastsend_profiles')
          .update({
            status: 'online',
            last_seen: new Date().toISOString()
          })
          .eq('username', currentUser);
      } catch (err: any) {
        const errMsg = err?.message || String(err);
        if (errMsg.includes('Failed to fetch') || !navigator.onLine) {
          console.warn('Heartbeat update skipped (offline / network status):', errMsg);
        } else {
          console.error('Heartbeat update failed:', errMsg);
        }
      }
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 10000); // Heartbeat every 10 seconds

    // Set offline on tab closure or unmount
    const setOffline = () => {
      // Using keep-alive or beacon is ideal, but standard update is best effort
      const data = JSON.stringify({ status: 'offline', last_seen: new Date().toISOString(), is_typing: false });
      // Since supabase client might unmount, we trigger a direct fetch call if possible
      navigator.sendBeacon(
        `${SUPABASE_URL}/rest/v1/fastsend_profiles?username=eq.${currentUser}`,
        data
      );
    };

    window.addEventListener('beforeunload', setOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', setOffline);
    };
  }, [currentUser]);

  // 2. FETCH CONTACTS & USERS
  const fetchProfiles = async () => {
    try {
      const { data, error } = await supabase
        .from('fastsend_profiles')
        .select('*')
        .order('username', { ascending: true });

      if (error) {
        if (
          error.code === '42P01' || 
          error.code === '42501' || 
          error.message?.includes('does not exist') || 
          error.message?.includes('row-level security') ||
          error.message?.includes('policy')
        ) {
          setShowSetupModal(true);
          setDbErrorDetails(error.message);
        }
        throw error;
      }

      setUsersList(data || []);
    } catch (err: any) {
      console.warn('Error fetching profiles:', err);
    }
  };

  const fetchGroups = async () => {
    if (!currentUser) return;
    try {
      const { data, error } = await supabase
        .from('fastsend_groups')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        if (
          error.code === '42P01' || 
          error.code === '42501' ||
          error.message?.includes('does not exist') || 
          error.message?.includes('row-level security') ||
          error.message?.includes('policy')
        ) {
          setShowSetupModal(true);
          setDbErrorDetails(error.message);
          return; // Suppress error if table doesn't exist or needs policy setup
        }
        throw error;
      }

      const formattedUser = currentUser.toLowerCase();
      const filtered = (data || []).filter((g: Group) => {
        return g.members.split(',').map(m => m.trim().toLowerCase()).includes(formattedUser);
      });
      setGroupsList(filtered);
    } catch (err) {
      console.warn('Error fetching groups (the database may need setup/update):', err);
    }
  };

  // VOICE CALL INITIATION ACTION
  const handleInitiateVoiceCall = async (partnerName: string) => {
    if (!currentUser || !partnerName) return;
    const callId = `call_${Date.now()}`;
    try {
      await supabase
        .from('fastsend_messages')
        .insert({
          sender_id: currentUser,
          receiver_id: partnerName,
          text: `CALL_INITIATED:${callId}:${currentUser}:${partnerName}`,
          created_at: new Date().toISOString()
        });

      setActiveCall({
        id: callId,
        partner: partnerName,
        role: 'caller',
        status: 'ringing'
      });
    } catch (e) {
      console.error('Failed to initiate voice call:', e);
    }
  };

  // 3. FETCH MESSAGES FOR ACTIVE CHAT
  const fetchMessages = async (chatId: string) => {
    if (!currentUser || !chatId) {
      setMessages([]);
      return;
    }
    try {
      let query = supabase
        .from('fastsend_messages')
        .select('*');

      if (chatId === 'global') {
        query = query.eq('receiver_id', 'global');
      } else if (chatId.startsWith('group_')) {
        query = query.eq('receiver_id', chatId);
      } else {
        query = query.or(
          `and(sender_id.eq."${currentUser}",receiver_id.eq."${chatId}"),and(sender_id.eq."${chatId}",receiver_id.eq."${currentUser}")`
        );
      }

      const { data, error } = await query.order('created_at', { ascending: true });

      if (error) throw error;

      if (chatId !== activeChatIdRef.current) {
        console.log('Skipping stale fetch messages result for', chatId);
        return;
      }

      if (data) {
        setMessages(data);
        if (data.length > 0) {
          lastMessageTimeRef.current = data[data.length - 1].created_at;
        }
      } else {
        setMessages([]);
      }
    } catch (err: any) {
      console.warn('Error fetching messages:', err?.message || err);
    }
  };

  // 3.5 MARK MESSAGES AS READ
  const markMessagesAsRead = async (chatId: string) => {
    if (!currentUser || !chatId || chatId === 'global') return;
    try {
      let query = supabase
        .from('fastsend_messages')
        .update({ is_read: true });

      if (chatId.startsWith('group_')) {
        query = query
          .eq('receiver_id', chatId)
          .neq('sender_id', currentUser)
          .eq('is_read', false);
      } else {
        query = query
          .eq('sender_id', chatId)
          .eq('receiver_id', currentUser)
          .eq('is_read', false);
      }

      const { error } = await query;
      if (error) {
        console.warn('Could not mark messages as read:', error.message);
      }
    } catch (e) {
      console.warn('Failed to mark messages as read:', e);
    }
  };

  // Trigger loading when active conversation changes (Independent of users/groups lists updates)
  useEffect(() => {
    if (currentUser) {
      lastMessageTimeRef.current = '1970-01-01T00:00:00.000Z'; // Reset tracking on chat change
      fetchMessages(activeChatId);
      markMessagesAsRead(activeChatId);

      // Clear unread count for the newly activated conversation
      if (activeChatId) {
        setUnreadChats((prev) => {
          if (prev[activeChatId]) {
            return { ...prev, [activeChatId]: 0 };
          }
          return prev;
        });
      }
    }
  }, [activeChatId, currentUser]);

  // Keep active contact / group details updated when user or group lists refresh
  useEffect(() => {
    if (currentUser) {
      if (!activeChatId) {
        setActiveContact(null);
        setActiveGroup(null);
      } else if (activeChatId === 'global') {
        setActiveContact(null);
        setActiveGroup(null);
      } else if (activeChatId.startsWith('group_')) {
        setActiveContact(null);
        const groupObj = groupsList.find((g) => g.id === activeChatId);
        if (groupObj) setActiveGroup(groupObj);
      } else {
        setActiveGroup(null);
        const contact = usersList.find((u) => u.username === activeChatId);
        if (contact) setActiveContact(contact);
      }
    }
  }, [activeChatId, currentUser, usersList, groupsList]);

  // Periodic Polling + Real-time fallback (Ensures 100% sync reliability in all environments)
  useEffect(() => {
    if (!currentUser) return;

    fetchProfiles();
    fetchGroups();
    
    const intervalProfiles = setInterval(() => {
      fetchProfiles();
      fetchGroups();
    }, 5000); // Refresh users and groups every 5s

    // Message Polling Fallback (highly optimized to fetch only NEW deltas since last message)
    const pollNewMessages = async () => {
      const currentChatId = activeChatId;
      if (!currentChatId) return;
      try {
        let query = supabase
          .from('fastsend_messages')
          .select('*')
          .gt('created_at', lastMessageTimeRef.current);

        if (currentChatId === 'global') {
          query = query.eq('receiver_id', 'global');
        } else if (currentChatId.startsWith('group_')) {
          query = query.eq('receiver_id', currentChatId);
        } else {
          query = query.or(
            `and(sender_id.eq."${currentUser}",receiver_id.eq."${currentChatId}"),and(sender_id.eq."${currentChatId}",receiver_id.eq."${currentUser}")`
          );
        }

        const { data, error } = await query.order('created_at', { ascending: true });

        if (error) throw error;

        // Skip applying results if the user switched chat room while request was in-flight
        if (currentChatId !== activeChatIdRef.current) return;

        if (data && data.length > 0) {
          setMessages((prev) => {
            const combined = [...prev];
            data.forEach((newMsg) => {
              if (!combined.some((m) => m.id === newMsg.id)) {
                combined.push(newMsg);
              }
            });
            return combined;
          });
          lastMessageTimeRef.current = data[data.length - 1].created_at;

          // If there are incoming messages from the current partner, mark them as read
          const hasIncoming = data.some(m => m.sender_id === currentChatId);
          if (hasIncoming) {
            markMessagesAsRead(currentChatId);
          }
        }
      } catch (err: any) {
        const errMsg = err?.message || err?.details || String(err);
        if (errMsg.includes('Failed to fetch') || !navigator.onLine) {
          console.warn('Skipped polling due to offline / network status:', errMsg);
        } else {
          console.error('Error polling new messages:', errMsg);
        }
      }
    };

    const intervalMessages = setInterval(pollNewMessages, 3000); // Check for new messages every 3s

    return () => {
      clearInterval(intervalProfiles);
      clearInterval(intervalMessages);
    };
  }, [currentUser, activeChatId]);

  // Real-time Supabase Event Listener (WebSockets)
  useEffect(() => {
    if (!currentUser) return;

    // Listen to ALL inserts & deletes on fastsend_messages
    const messagesChannel = supabase
      .channel('realtime_chats')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'fastsend_messages' },
        (payload) => {
          const newMsg = payload.new as Message;
          const currentActiveChatId = activeChatIdRef.current;
          
          // Real-time call signaling interceptor
          if (newMsg.text && newMsg.text.startsWith('CALL_INITIATED:')) {
            const parts = newMsg.text.split(':');
            const callId = parts[1];
            const caller = parts[2];
            const receiver = parts[3];
            
            if (receiver === currentUser && !endedCallsRef.current.has(callId)) {
              setActiveCall({
                id: callId,
                partner: caller,
                role: 'receiver',
                status: 'ringing'
              });
              playChimeSound();

              // Trigger native browser notification
              if ('Notification' in window && Notification.permission === 'granted') {
                try {
                  const sysNotification = new Notification(`Knock Knock • مكالمة واردة من ${caller}`, {
                    body: `لديك مكالمة صوتية حية جديدة من ${caller}. اضغط هنا لفتح التطبيق والرد!`,
                    icon: '/src/assets/images/knock_knock_logo_1784081776552.jpg',
                    tag: `call_${callId}`,
                    requireInteraction: true
                  });

                  sysNotification.onclick = () => {
                    window.focus();
                  };
                } catch (e) {
                  console.error('Failed to trigger native Notification for call:', e);
                }
              }

              return; // Do not render signaling commands in standard chat message list
            }
          }
          
          // Verify if this message is relevant to the active chat
          const isGlobalMsg = newMsg.receiver_id === 'global' && currentActiveChatId === 'global';
          const isGroupMsg = newMsg.receiver_id.startsWith('group_') && currentActiveChatId === newMsg.receiver_id;
          const isDirectMsg = 
            (newMsg.sender_id === currentUser && newMsg.receiver_id === currentActiveChatId) ||
            (newMsg.sender_id === currentActiveChatId && newMsg.receiver_id === currentUser);

          if (isGlobalMsg || isGroupMsg || isDirectMsg) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });
            // Update last timestamp
            if (newMsg.created_at > lastMessageTimeRef.current) {
              lastMessageTimeRef.current = newMsg.created_at;
            }

            // Mark incoming messages as read if they are in the active chat and sent by other user
            if (newMsg.sender_id !== currentUser) {
              markMessagesAsRead(currentActiveChatId);
            }
          }

          // Trigger mobile/in-app notification banner
          if (newMsg.sender_id !== currentUser) {
            // Always play chime sound for incoming messages from others
            playChimeSound();

            // Only notify if message is NOT in the currently active view
            const inActiveView = 
              (newMsg.receiver_id === 'global' && currentActiveChatId === 'global') ||
              (newMsg.receiver_id.startsWith('group_') && currentActiveChatId === newMsg.receiver_id) ||
              (newMsg.receiver_id === currentUser && currentActiveChatId === newMsg.sender_id);

            if (!inActiveView) {
              const sender = usersListRef.current.find((u) => u.username === newMsg.sender_id);
              
              let senderLabel = newMsg.sender_id;
              let targetChatId = newMsg.sender_id;

              if (newMsg.receiver_id.startsWith('group_')) {
                const groupObj = groupsListRef.current.find(g => g.id === newMsg.receiver_id);
                senderLabel = `${newMsg.sender_id} @ ${groupObj?.name || 'مجموعة'}`;
                targetChatId = newMsg.receiver_id;
              } else if (newMsg.receiver_id === 'global') {
                senderLabel = `${newMsg.sender_id} @ الدردشة العامة`;
                targetChatId = 'global';
              }

              setNotification({
                senderName: senderLabel,
                senderAvatar: sender?.avatar_url || null,
                messageText: newMsg.text || 'أرسل لك مرفقاً',
                isVoice: !!newMsg.voice_url,
                isFile: !!newMsg.file_url,
                chatId: targetChatId,
              });

              // Increment unread count
              setUnreadChats((prev) => ({
                ...prev,
                [targetChatId]: (prev[targetChatId] || 0) + 1,
              }));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'fastsend_messages' },
        (payload) => {
          const deletedId = (payload.old as any).id;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'fastsend_messages' },
        (payload) => {
          const updatedMsg = payload.new as Message;
          setMessages((prev) =>
            prev.map((m) => (m.id === updatedMsg.id ? { ...m, ...updatedMsg } : m))
          );
        }
      )
      .subscribe();

    // Listen to changes in fastsend_profiles (status, avatars, typing indicators)
    const profilesChannel = supabase
      .channel('realtime_profiles')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fastsend_profiles' },
        (payload) => {
          console.log('Real-time profile change detected:', payload);
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const updatedProfile = payload.new as Profile;
            setUsersList((prev) => {
              const exists = prev.some((u) => u.username === updatedProfile.username);
              if (exists) {
                return prev.map((u) => u.username === updatedProfile.username ? { ...u, ...updatedProfile } : u);
              } else {
                return [...prev, updatedProfile];
              }
            });
            if (updatedProfile.username === currentUser) {
              fetchMyProfile();
            }
          } else if (payload.eventType === 'DELETE') {
            const oldProfile = payload.old as Profile;
            setUsersList((prev) => prev.filter((u) => u.username !== oldProfile.username));
          } else {
            // Fallback for other event types
            fetchProfiles();
            fetchMyProfile();
          }
        }
      )
      .subscribe();

    // Listen to changes in fastsend_groups
    const groupsChannel = supabase
      .channel('realtime_groups')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fastsend_groups' },
        () => {
          fetchGroups();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(profilesChannel);
      supabase.removeChannel(groupsChannel);
    };
  }, [currentUser]);

  // Request browser notification permissions on first user gesture for absolute reliability
  useEffect(() => {
    if ('Notification' in window) {
      if (Notification.permission === 'default') {
        // Try requesting on load
        Notification.requestPermission().then((perm) => {
          setNotifPermission(perm);
        }).catch(() => {});

        // Fallback: Request on first user gesture (click/touchstart)
        const handleGesture = () => {
          if (Notification.permission === 'default') {
            Notification.requestPermission().then((perm) => {
              setNotifPermission(perm);
            }).catch(() => {});
          }
          window.removeEventListener('click', handleGesture);
          window.removeEventListener('touchstart', handleGesture);
        };
        window.addEventListener('click', handleGesture);
        window.addEventListener('touchstart', handleGesture);
        return () => {
          window.removeEventListener('click', handleGesture);
          window.removeEventListener('touchstart', handleGesture);
        };
      }
    }
  }, []);

  // Show push notification on mobile if banner pops up
  useEffect(() => {
    if (notification && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const bodyText = notification.isVoice 
          ? '🎙️ رسالة صوتية جديدة' 
          : notification.isFile 
          ? '📁 ملف أو صورة جديدة' 
          : notification.messageText;

        new Notification(`Fast Send • ${notification.senderName}`, {
          body: bodyText,
          icon: notification.senderAvatar || '/public/favicon.ico',
        });
      } catch (e) {
        console.error('Failed to trigger native Notification API:', e);
      }
    }
  }, [notification]);

  // 4. AUTH ACTIONS (LOGIN & REGISTER)
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    const formattedUsername = usernameInput.trim().toLowerCase();
    const password = passwordInput;

    if (!formattedUsername || !password) {
      setAuthError('يرجى ملء جميع الحقول المطلوبة.');
      setAuthLoading(false);
      return;
    }

    if (formattedUsername.length < 3) {
      setAuthError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
      setAuthLoading(false);
      return;
    }

    try {
      if (authMode === 'login') {
        // Fetch user matching credentials
        const { data, error } = await supabase
          .from('fastsend_profiles')
          .select('*')
          .eq('username', formattedUsername)
          .single();

        if (error) {
          if (error.code === 'PGRST116') { // No rows returned
            setAuthError('اسم المستخدم غير مسجل، يرجى التبديل لإنشاء حساب جديد.');
          } else if (error.code === '42P01' || error.message?.includes('does not exist')) {
            setShowSetupModal(true);
            setDbErrorDetails(error.message);
            setAuthError('قاعدة البيانات غير مهيأة بعد. يرجى تهيئتها أولاً.');
          } else {
            setAuthError(`حدث خطأ أثناء البحث: ${error.message}`);
          }
          setAuthLoading(false);
          return;
        }

        if (data.password !== password) {
          setAuthError('كلمة المرور المدخلة غير صحيحة، يرجى المحاولة مرة أخرى.');
          setAuthLoading(false);
          return;
        }

        const isHany = formattedUsername === 'hany';
        const isApproved = isHany || (data.is_approved !== false);

        // Successfully authenticated
        localStorage.setItem('fastsend_username', data.username);
        localStorage.setItem('fastsend_avatar', data.avatar_url || '');
        setCurrentUser(data.username);
        setCurrentUserAvatar(data.avatar_url);
        setCurrentUserApproved(isApproved);

        // Update database to Online
        await supabase
          .from('fastsend_profiles')
          .update({ status: 'online', last_seen: new Date().toISOString() })
          .eq('username', data.username);

      } else {
        // Registration Mode
        // Check if username already exists
        const { data: existingUser, error: checkError } = await supabase
          .from('fastsend_profiles')
          .select('username')
          .eq('username', formattedUsername)
          .maybeSingle();

        if (checkError && checkError.code !== '42P01') {
          throw checkError;
        }

        if (existingUser) {
          setAuthError('اسم المستخدم هذا محجوز مسبقاً، يرجى اختيار اسم مستخدم آخر.');
          setAuthLoading(false);
          return;
        }

        // Create new user profile in database
        const isHany = formattedUsername === 'hany';
        const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
        
        const payload: any = {
          username: formattedUsername,
          password: password,
          avatar_url: defaultAvatar,
          status: 'online',
          last_seen: new Date().toISOString(),
          is_approved: isHany,
          email: emailInput.trim() || null
        };

        let { error: insertError } = await supabase
          .from('fastsend_profiles')
          .insert(payload);

        if (insertError) {
          const errMsg = insertError.message || '';
          if (insertError.code === '42703' || errMsg.includes('column') || errMsg.includes('is_approved') || errMsg.includes('email') || errMsg.includes('does not exist')) {
            console.warn('Retrying user registration with core columns only...', insertError);
            const { error: retryError } = await supabase
              .from('fastsend_profiles')
              .insert({
                username: formattedUsername,
                password: password,
                avatar_url: defaultAvatar,
                status: 'online',
                last_seen: new Date().toISOString()
              });
            insertError = retryError;
          }
        }

        if (insertError) {
          if (
            insertError.code === '42P01' || 
            insertError.code === '42501' ||
            insertError.message?.includes('does not exist') ||
            insertError.message?.includes('row-level security') ||
            insertError.message?.includes('policy')
          ) {
            setShowSetupModal(true);
            setDbErrorDetails(insertError.message);
          }
          throw insertError;
        }

        // Store session
        localStorage.setItem('fastsend_username', formattedUsername);
        localStorage.setItem('fastsend_avatar', defaultAvatar);
        setCurrentUser(formattedUsername);
        setCurrentUserAvatar(defaultAvatar);
        setCurrentUserApproved(isHany);
      }
    } catch (err: any) {
      console.error('Authentication error:', err);
      
      let customMsg = err.message || 'فشل الاتصال بخوادم Supabase. يرجى مراجعة إعدادات الشبكة.';
      
      if (
        err.code === '42501' || 
        err.message?.includes('row-level security') || 
        err.message?.includes('policy')
      ) {
        customMsg = 'خطأ في صلاحيات قاعدة البيانات (RLS). يرجى الضغط على زر تهيئة قاعدة البيانات في الأعلى، ثم نسخ الكود ولصقه وتشغيله في Supabase SQL Editor لتفعيل التسجيل فورا!';
        setShowSetupModal(true);
        setDbErrorDetails(err.message);
      } else if (err.code === '42P01' || err.message?.includes('does not exist')) {
        customMsg = 'قاعدة البيانات غير مهيأة بعد. الرجاء تشغيل كود التهيئة في Supabase SQL Editor لإنشاء الجداول.';
        setShowSetupModal(true);
        setDbErrorDetails(err.message);
      }

      setAuthError(customMsg);
    } finally {
      setAuthLoading(false);
    }
  };

  // LOGOUT ACTION
  const handleLogout = async () => {
    if (currentUser) {
      try {
        await supabase
          .from('fastsend_profiles')
          .update({ status: 'offline', last_seen: new Date().toISOString(), is_typing: false })
          .eq('username', currentUser);
      } catch (e) {
        console.error('Failed to update status to offline on logout:', e);
      }
    }

    localStorage.removeItem('fastsend_username');
    localStorage.removeItem('fastsend_avatar');
    setCurrentUser(null);
    setCurrentUserAvatar(null);
    setCurrentUserApproved(null);
    setActiveChatId('');
    setMessages([]);
  };

  // SEND MESSAGE HANDLER
  const handleSendMessage = async (
    text: string,
    fileData?: { base64: string; name: string; type: string } | null,
    voiceBase64?: string | null
  ) => {
    if (!currentUser) return;

    const tempId = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const newMessagePayload = {
      id: tempId,
      sender_id: currentUser,
      receiver_id: activeChatId,
      text: text || null,
      file_url: fileData ? fileData.base64 : null,
      file_name: fileData ? fileData.name : null,
      file_type: fileData ? fileData.type : null,
      voice_url: voiceBase64 || null,
      created_at: timestamp
    };

    // Optimistically update message screen
    setMessages((prev) => [...prev, newMessagePayload as Message]);
    lastMessageTimeRef.current = timestamp;

    try {
      const { error } = await supabase
        .from('fastsend_messages')
        .insert({
          id: tempId,
          sender_id: currentUser,
          receiver_id: activeChatId,
          text: text || null,
          file_url: fileData ? fileData.base64 : null,
          file_name: fileData ? fileData.name : null,
          file_type: fileData ? fileData.type : null,
          voice_url: voiceBase64 || null,
          created_at: timestamp
        });

      if (error) throw error;
    } catch (err) {
      console.error('Error inserting message into Supabase:', err);
      // Remove optimistic message on hard failure & alert
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      alert('فشل إرسال الرسالة، يرجى التحقق من اتصالك بالإنترنت ومن إنشاء جداول قاعدة البيانات.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      const { error } = await supabase
        .from('fastsend_messages')
        .delete()
        .eq('id', messageId);

      if (error) throw error;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      console.error('Error deleting message:', err);
    }
  };

  const handleCreateGroup = async (groupName: string, members: string[]) => {
    if (!currentUser) return;
    const groupId = `group_${Date.now()}`;
    const membersStr = members.join(',');
    try {
      const { error } = await supabase
        .from('fastsend_groups')
        .insert({
          id: groupId,
          name: groupName,
          creator_id: currentUser,
          members: membersStr
        });

      if (error) throw error;
      await fetchGroups();
      setActiveChatId(groupId);
    } catch (err) {
      console.error('Error creating group:', err);
      alert('حدث خطأ أثناء إنشاء المجموعة. تأكد من تهيئة جداول قاعدة البيانات.');
    }
  };

  const handleAddMembersToGroup = async (groupId: string, newMembers: string[]) => {
    if (!currentUser) return;
    try {
      const { data: group, error: fetchError } = await supabase
        .from('fastsend_groups')
        .select('members, name')
        .eq('id', groupId)
        .single();

      if (fetchError) throw fetchError;

      const currentMembers = group.members.split(',').map((m: string) => m.trim());
      const updatedMembers = Array.from(new Set([...currentMembers, ...newMembers]));
      const membersStr = updatedMembers.join(',');

      const { error: updateError } = await supabase
        .from('fastsend_groups')
        .update({ members: membersStr })
        .eq('id', groupId);

      if (updateError) throw updateError;

      await fetchGroups();

      // Send automated system notification message in the chat
      await supabase
        .from('fastsend_messages')
        .insert({
          sender_id: currentUser,
          receiver_id: groupId,
          text: `⚙️ قام ${currentUser} بإضافة أعضاء جدد إلى المجموعة: ${newMembers.join('، ')}`,
          created_at: new Date().toISOString()
        });

    } catch (err) {
      console.error('Error adding members to group:', err);
      alert('حدث خطأ أثناء إضافة الأعضاء.');
    }
  };

  // Profile Update handler (avatar and custom status)
  const handleProfileUpdated = (newAvatar: string, newCustomStatus: string | null) => {
    setCurrentUserAvatar(newAvatar);
    localStorage.setItem('fastsend_avatar', newAvatar);
    fetchProfiles(); // Refresh contact list with new avatar and custom status
  };

  // Helper to determine online state based on last_seen threshold
  const isUserOnline = (user: Profile) => {
    if (user.status === 'offline') return false;
    const lastSeenDate = new Date(user.last_seen);
    const diffInSeconds = (new Date().getTime() - lastSeenDate.getTime()) / 1000;
    return diffInSeconds < 25; // Mark offline if no heartbeat for 25 seconds
  };

  // Filter contacts based on search query, excluding yourself
  const filteredUsers = usersList.filter((user) => {
    const matchesQuery = user.username.toLowerCase().includes(searchQuery.toLowerCase());
    const isNotMe = user.username !== currentUser;
    const isApprovedOrAdmin = currentUser?.toLowerCase() === 'hany' || user.username === 'hany' || user.is_approved !== false;
    return matchesQuery && isNotMe && isApprovedOrAdmin;
  });

  // COUNT ONLINE USERS
  const onlineCount = usersList.filter((u) => u.username !== currentUser && isUserOnline(u) && (currentUser?.toLowerCase() === 'hany' || u.username === 'hany' || u.is_approved !== false)).length;

  return (
    <div className={`${currentUser ? 'h-screen h-[100dvh]' : 'min-h-screen'} font-sans flex flex-col justify-between overflow-hidden relative transition-all duration-300 ${
      themeMode === 'light'
        ? 'light-mode-eye-safe text-slate-800'
        : 'bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 text-white'
    }`}>
      
      {/* 1. AUTH SCREEN */}
      {!currentUser ? (
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative">
          
          {/* Subtle elegant background ambient lights */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-white/5 blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-pink-500/5 blur-3xl" />

          <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl overflow-hidden shadow-2xl relative" dir="rtl">
            <div className="bg-gradient-to-r from-white/25 via-white/5 to-transparent h-1.5 w-full" />
            
            <div className="p-8 space-y-6">
              {/* App Identity Banner */}
              <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-16 h-16">
                  <KnockKnockLogo className="w-full h-full animate-bounce" />
                </div>
                <h1 className="text-2xl font-black text-white tracking-tight flex items-center justify-center gap-2">
                  تطبيق <span className="text-teal-300">knock knock</span>
                </h1>
                <p className="text-xs text-white/80">تواصل فوري ذكي وصوتي • مشاركة ملفات ومواقع حية فائقة السرعة</p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSetupModal(true)}
                    className="inline-flex items-center gap-1 text-[10px] text-white/50 hover:text-white/90 underline cursor-pointer transition"
                  >
                    <span>إعداد وتهيئة قاعدة البيانات يدوياً 🛠️</span>
                  </button>
                </div>
              </div>

              {/* Toggle tabs */}
              <div className="grid grid-cols-2 p-1 bg-white/5 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setAuthError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    authMode === 'login' ? 'bg-white/20 text-white shadow' : 'text-white/60 hover:text-white'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setAuthError(null); }}
                  className={`py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    authMode === 'register' ? 'bg-white/20 text-white shadow' : 'text-white/60 hover:text-white'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>

              {authError && (
                <div className="bg-red-950/40 border border-red-900/50 text-red-300 p-3 rounded-xl text-xs text-center leading-relaxed animate-fadeIn">
                  {authError}
                </div>
              )}

              {/* Login/Signup Form */}
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/70 block">اسم المستخدم</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="أدخل اسم المستخدم بالإنجليزية (مثل: hany)"
                      className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 pl-4 pr-10 focus:outline-none focus:border-white/35 focus:ring-1 focus:ring-white/20 text-xs font-mono text-left"
                      dir="ltr"
                    />
                    <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/70 block">كلمة المرور</label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 pl-4 pr-10 focus:outline-none focus:border-white/35 focus:ring-1 focus:ring-white/20 text-xs text-left font-mono"
                      dir="ltr"
                    />
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                  </div>
                </div>

                {authMode === 'register' && (
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-xs font-semibold text-white/70 block">البريد الإلكتروني (لاسترجاع كلمة المرور)</label>
                    <div className="relative">
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="hany@example.com"
                        className="w-full bg-white/5 border border-white/10 text-white placeholder-white/45 rounded-xl py-2.5 pl-4 pr-10 focus:outline-none focus:border-white/35 focus:ring-1 focus:ring-white/20 text-xs text-left font-mono"
                        dir="ltr"
                      />
                      <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" />
                    </div>
                  </div>
                )}

                {authMode === 'login' && (
                  <div className="text-left pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowForgotPasswordModal(true)}
                      className="text-[10px] text-teal-300 hover:text-teal-200 underline cursor-pointer transition"
                    >
                      نسيت كلمة المرور؟ اضغط هنا للاسترجاع بواسطة اسم المستخدم 🔑
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 rounded-xl text-xs font-bold bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/20 text-white flex items-center justify-center gap-1.5 transition shadow-lg disabled:opacity-50 mt-2 cursor-pointer"
                >
                  {authMode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>{authLoading ? 'جاري التحقق والاتصال...' : authMode === 'login' ? 'دخول آمن للتطبيق' : 'إنشاء الحساب والتشغيل'}</span>
                </button>
              </form>

              <div className="relative flex items-center justify-center py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/10"></div>
                </div>
                <span className="relative px-3 bg-[#110f27] text-[9px] text-white/45 font-bold uppercase">أو طريقة سريعة أخرى</span>
              </div>

              <button
                type="button"
                onClick={() => setShowGoogleLoginModal(true)}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white flex items-center justify-center gap-2 transition shadow-lg cursor-pointer hover:border-teal-400"
              >
                <Chrome className="w-4.5 h-4.5 text-teal-300" />
                <span>التسجيل والدخول المباشر بـ Google Mail</span>
              </button>

              <div className="border-t border-white/10 pt-4 flex justify-between items-center text-[10px] text-white/50">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-white/80" />
                  <span>ربط آمن بـ Supabase Cloud</span>
                </span>
                <span className="font-mono">Fast Send • 2026</span>
              </div>



            </div>
          </div>
        </div>
      ) : currentUserApproved === false ? (
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 relative" dir="rtl">
          {/* Subtle elegant background ambient lights */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-white/5 blur-3xl animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-teal-500/5 blur-3xl" />

          <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl overflow-hidden shadow-2xl relative">
            <div className="bg-gradient-to-r from-amber-500/40 via-yellow-400/40 to-transparent h-1.5 w-full" />
            
            <div className="p-8 space-y-6 text-center">
              <div className="w-16 h-16 bg-amber-500/20 border border-amber-500/40 rounded-2xl flex items-center justify-center mx-auto animate-bounce">
                <ShieldAlert className="w-8 h-8 text-amber-300" />
              </div>
              
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-white tracking-tight">الحساب بانتظار تفعيل المسؤول هاني</h2>
                <p className="text-xs text-white/70">أهلاً بك <span className="text-teal-300 font-bold font-mono">@{currentUser}</span> في تطبيق knock knock</p>
              </div>

              <p className="text-xs text-white/80 leading-relaxed bg-white/5 p-4 rounded-2xl border border-white/10">
                لقد تم إنشاء حسابك بنجاح. ولكن كإجراء تنظيمي وأمني للتحكم في التطبيق، يجب أن يقوم المسؤول الرئيسي <span className="font-bold text-yellow-300">هاني (Hany)</span> بتفعيل حسابك والموافقة عليه قبل المراسلة.
              </p>

              <div className="text-[10px] text-teal-300/80 space-y-1 bg-teal-950/20 p-3 rounded-xl border border-teal-900/30">
                <p>🔄 يتم تحديث هذه الصفحة تلقائياً فور قيام هاني بالموافقة على حسابك!</p>
              </div>

              <button
                onClick={handleLogout}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/10 text-white flex items-center justify-center gap-1.5 transition shadow-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج والعودة</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        
        // 2. MAIN COMMUNICATION INTERFACE
        <div className="flex-1 flex overflow-hidden h-screen bg-transparent relative">
          
          {/* Main workspace division: Sidebar (Left on desktop) and Chat Room (Right on desktop) */}
          <div className="flex w-full h-full">
            
            {/* Sidebar List panel */}
            <div className={`w-full md:w-80 lg:w-96 border-l flex flex-col h-full shrink-0 transition-all duration-300 ${
              activeChatId ? 'hidden md:flex' : 'flex'
            } ${
              themeMode === 'light'
                ? 'bg-white/95 border-slate-200 text-slate-800 shadow-lg'
                : 'bg-slate-950/40 border-white/10 text-white backdrop-blur-md'
            }`}>
              
              {/* Sidebar Header */}
              <div className={`p-4 border-b flex flex-col gap-3 transition-colors duration-300 ${
                themeMode === 'light' ? 'border-slate-300' : 'border-white/10'
              }`} dir="rtl">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8">
                      <KnockKnockLogo className="w-full h-full" />
                    </div>
                    <h2 className={`text-base font-black font-sans flex items-center gap-1.5 tracking-tight transition-colors ${
                      themeMode === 'light' ? 'text-slate-800' : 'text-white'
                    }`}>
                      <span>knock knock</span>
                    </h2>
                  </div>
                  
                  {/* Edit Profile, Theme Customizer & Logout Action */}
                  <div className="flex items-center gap-1">
                    {currentUser?.toLowerCase() === 'hany' && (
                      <button
                        onClick={() => setShowAdminVerifyModal(true)}
                        className={`p-2 rounded-xl transition cursor-pointer relative ${
                          themeMode === 'light'
                            ? 'text-slate-500 hover:text-teal-600 hover:bg-slate-100'
                            : 'text-white/60 hover:text-teal-300 hover:bg-white/10'
                        }`}
                        title="إدارة الأعضاء والطلبات (لوحة هاني)"
                      >
                        <Shield className="w-4.5 h-4.5 text-teal-400" />
                        {usersList.filter((u) => u.username !== 'hany' && u.is_approved === false).length > 0 && (
                          <span className="absolute top-1 right-1 flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                          </span>
                        )}
                      </button>
                    )}
                    <button
                      onClick={() => setShowThemeModal(true)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-500 hover:text-teal-600 hover:bg-slate-100'
                          : 'text-white/60 hover:text-teal-300 hover:bg-white/10'
                      }`}
                      title="تخصيص مظهر التطبيق والوانه"
                    >
                      <Palette className="w-4.5 h-4.5 animate-pulse" />
                    </button>
                    <button
                      onClick={() => setShowProfileModal(true)}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                          : 'text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                      title="تعديل الحساب والصورة"
                    >
                      <Settings className="w-4.5 h-4.5" />
                    </button>
                    <button
                      onClick={handleLogout}
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        themeMode === 'light'
                          ? 'text-slate-500 hover:text-red-600 hover:bg-slate-100'
                          : 'text-white/60 hover:text-red-300 hover:bg-white/10'
                      }`}
                      title="تسجيل الخروج"
                    >
                      <LogOut className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </div>

                {/* Personal Card Profile */}
                <div className="bg-white/5 p-3 rounded-2xl border border-white/10 flex items-center gap-3 justify-between">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={currentUserAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'}
                      alt="My Profile"
                      className="w-10 h-10 rounded-xl object-cover border border-white/15 shadow-sm"
                      referrerPolicy="no-referrer"
                    />
                    <div className="text-right leading-tight font-sans">
                      <h4 className="text-xs font-bold text-white flex items-center gap-1.5 justify-end">
                        {(usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)) && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-teal-300 font-normal max-w-[100px] truncate" title={usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : '') || ''}>
                            {usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)}
                          </span>
                        )}
                        <span>{currentUser}</span>
                      </h4>
                      <span className="text-[10px] text-white/70 font-medium">حسابك نشط الآن</span>
                    </div>
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse shadow-glow shadow-green-400/50" />
                </div>

                {/* Search field */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ابحث عن أصدقاء..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder-white/40 rounded-xl py-2 px-3 pl-8 text-xs focus:outline-none focus:border-white/25 text-right font-sans"
                  />
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                </div>
              </div>

              {/* Sidebar Tabs / List body */}
              <div className="flex-1 overflow-y-auto space-y-4 p-3" dir="rtl">
                
                {/* 1. JOINT/GROUP CHATS LIST */}
                <div className="space-y-1.5 pt-2">
                  <span className={`text-[10px] font-bold px-2 tracking-wider block uppercase ${
                    themeMode === 'light' ? 'text-slate-500' : 'text-white/50'
                  }`}>المحادثات المشتركة ({groupsList.length})</span>
                  <div className="space-y-1">
                    {groupsList.length === 0 ? (
                      <div className={`text-center py-4 rounded-2xl border text-[10px] px-4 leading-relaxed ${
                        themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-white/5 border-white/5 text-white/40'
                      }`}>
                        لا توجد محادثات مشتركة حالياً. اضغط على أي صديق بالأسفل للدردشة معه ثم استخدم ميزة "إضافة أشخاص للمحادثة" لإضافة طرف ثالث أو رابع فوراً!
                      </div>
                    ) : (
                      groupsList.map((grp) => {
                        const isActive = activeChatId === grp.id;
                        return (
                          <button
                            key={grp.id}
                            onClick={() => setActiveChatId(grp.id)}
                            className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer ${
                              isActive
                                ? themeMode === 'light' ? 'bg-slate-100 border-slate-300 text-slate-800 shadow-sm' : 'bg-white/15 border-white/20 text-white shadow'
                                : themeMode === 'light' ? 'bg-transparent border-transparent hover:bg-slate-50 text-slate-600' : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                            }`}
                          >
                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                              themeMode === 'light' ? 'bg-teal-500/10 border border-teal-500/35 text-teal-600' : 'bg-teal-500/10 border border-teal-500/25 text-teal-300'
                            }`}>
                              <Users className="w-5 h-5" />
                            </div>
                            <div className="grow overflow-hidden leading-tight text-right min-w-0">
                              <h4 className={`text-xs font-bold truncate ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>{grp.name}</h4>
                              <p className={`text-[9px] truncate mt-1 ${themeMode === 'light' ? 'text-slate-500' : 'text-white/50'}`}>الأعضاء: {grp.members}</p>
                            </div>
                            {unreadChats[grp.id] > 0 && (
                              <div className="flex-shrink-0">
                                <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow">
                                  {unreadChats[grp.id]}
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. CONTACTS/SUBSCRIBERS LIST with 3D Effects */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between items-center px-2">
                    <span className={`text-[10px] font-bold tracking-wider uppercase ${
                      themeMode === 'light' ? 'text-slate-500' : 'text-white/50'
                    }`}>الأعضاء والمتصلون ({filteredUsers.length})</span>
                    {onlineCount > 0 && (
                      <span className={`text-[9px] px-2 py-0.5 rounded-full border ${
                        themeMode === 'light' ? 'bg-green-100 text-green-700 border-green-300' : 'bg-white/10 text-green-400 border-white/10'
                      }`}>
                        {onlineCount} متصل
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 perspective-container">
                    {filteredUsers.length === 0 ? (
                      <div className={`text-center p-6 text-xs leading-normal ${
                        themeMode === 'light' ? 'text-slate-500' : 'text-white/40'
                      }`}>
                        لا يوجد أعضاء آخرون مسجلون يطابقون بحثك.
                      </div>
                    ) : (
                      filteredUsers.map((user) => {
                         const isOnline = isUserOnline(user);
                         const isActive = activeChatId === user.username;
                         const hasUnread = unreadChats[user.username] > 0;
                         return (
                           <button
                             key={user.username}
                             onClick={() => setActiveChatId(user.username)}
                             className={`w-full p-3 rounded-2xl text-right transition flex items-center gap-3 border cursor-pointer subscriber-card-3d ${
                               isActive
                                 ? themeMode === 'light' ? 'bg-slate-100 border-slate-300 text-slate-800 shadow-md' : 'bg-white/15 border-white/20 text-white shadow-lg'
                                 : themeMode === 'light' ? 'bg-transparent border-transparent hover:bg-slate-50 text-slate-600' : 'bg-transparent border-transparent hover:bg-white/5 text-white/85'
                             } ${hasUnread ? `subscriber-glow-${themeColor}` : ''}`}
                           >
                            {/* Avatar with 3D Effect */}
                            <div className="relative shrink-0">
                              {user.avatar_url ? (
                                <img
                                  src={user.avatar_url}
                                  alt={user.username}
                                  className={`w-11 h-11 rounded-xl object-cover border avatar-3d ${
                                    themeMode === 'light' ? 'border-slate-300' : 'border-white/10'
                                  }`}
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center border avatar-3d ${
                                  themeMode === 'light' ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-white/5 text-white/80 border-white/10'
                                }`}>
                                  <User className="w-5.5 h-5.5" />
                                </div>
                              )}
                              
                              {/* Online status indicator dot */}
                              <span className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 shadow-md z-10 ${
                                isOnline ? 'bg-green-400 animate-pulse' : 'bg-red-500'
                              } ${
                                themeMode === 'light' ? 'border-white' : 'border-indigo-950'
                              }`} />
                            </div>

                            {/* Info */}
                            <div className="grow overflow-hidden leading-tight text-right font-sans">
                              <h4 className={`text-xs font-bold flex items-center gap-1.5 ${
                                themeMode === 'light' ? 'text-slate-800 text-3d-light' : 'text-white text-3d-dark'
                              }`}>
                                <span className={isOnline ? 'glowing-ring-3d px-1.5 py-0.5 rounded-lg' : ''}>{user.username}</span>
                                {(user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`)) && (
                                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-normal max-w-[120px] truncate shadow-sm border border-white/5 ${
                                    themeMode === 'light' ? 'bg-teal-50 text-teal-600 border-teal-200' : 'bg-white/10 text-teal-300'
                                  }`} title={user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`) || ''}>
                                    {user.custom_status || localStorage.getItem(`fastsend_custom_status_${user.username}`)}
                                  </span>
                                )}
                              </h4>
                              <p className={`text-[10px] truncate mt-0.5 ${
                                themeMode === 'light' ? 'text-slate-500' : 'text-white/60'
                              }`}>
                                {isOnline ? (
                                  <span className="text-green-500 font-medium">متصل الآن</span>
                                ) : (
                                  <span>آخر ظهور: {new Date(user.last_seen).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                                )}
                              </p>
                            </div>
                            {unreadChats[user.username] > 0 && (
                              <div className="flex-shrink-0">
                                <span className="text-[10px] font-bold bg-rose-500 text-white min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-bounce shadow-md">
                                  {unreadChats[user.username]}
                                </span>
                              </div>
                            )}

                           </button>
                         );
                       })
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* Chat Workspace (Renders ChatRoom or a pristine Greeting Screen if none selected) */}
            <div className={`flex-1 h-full relative ${
              !activeChatId ? 'hidden md:flex' : 'flex'
            }`}>
              {activeChatId ? (
                <ChatRoom
                  currentUser={currentUser}
                  activeChatId={activeChatId}
                  activeContact={activeContact}
                  activeGroup={activeGroup}
                  messages={messages}
                  onSendMessage={handleSendMessage}
                  onDeleteMessage={handleDeleteMessage}
                  onCreateGroup={handleCreateGroup}
                  onAddMembersToGroup={handleAddMembersToGroup}
                  usersList={usersList}
                  groupsList={groupsList}
                  onBack={() => setActiveChatId('')}
                  onInitiateCall={() => handleInitiateVoiceCall(activeChatId)}
                  themeMode={themeMode}
                  themeColor={themeColor}
                  chatWallpaper={chatWallpaper}
                  onStartLiveLocation={startBackgroundLiveLocation}
                  onStopLiveLocation={stopBackgroundLiveLocation}
                />
              ) : (
                <div className={`hidden md:flex flex-col items-center justify-center text-center p-12 grow space-y-4 rounded-3xl m-6 border transition-all duration-300 ${
                  themeMode === 'light'
                    ? 'bg-slate-100/60 backdrop-blur-md border-slate-300/60 text-slate-800 shadow-sm'
                    : 'bg-white/5 border-white/10 text-white backdrop-blur-md'
                }`} dir="rtl">
                  <div className="w-20 h-20 rounded-3xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shadow-xl">
                    <KnockKnockLogo className="w-12 h-12" />
                  </div>
                  <div className="space-y-1.5 max-w-sm">
                    <h2 className={`text-xl font-black ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>مرحباً بك في knock knock!</h2>
                    <p className={`text-xs leading-relaxed ${themeMode === 'light' ? 'text-slate-600' : 'text-white/70'}`}>
                      اختر جهة اتصال متصلة بنقطة خضراء لبدء محادثة خاصة فورية ومشفرة، أو ابدأ اتصالاً صوتياً حياً بضغطة زر، أو شارك الملفات والمواقع بكل سهولة!
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 max-w-md pt-4">
                    <div className={`p-4 border rounded-2xl text-right space-y-1 ${
                      themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                    }`}>
                      <Volume2 className={`w-5 h-5 ${themeMode === 'light' ? 'text-teal-600' : 'text-teal-400'}`} />
                      <h4 className={`text-xs font-bold ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>اتصال صوتي بجودة HD</h4>
                      <p className={`text-[10px] leading-normal ${themeMode === 'light' ? 'text-slate-500' : 'text-white/60'}`}>اتصل بجهات اتصالك فورياً مع واجهة اتصال جذابة ورنين وتفاعل حي للترددات.</p>
                    </div>
                    <div className={`p-4 border rounded-2xl text-right space-y-1 ${
                      themeMode === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10'
                    }`}>
                      <Settings className={`w-5 h-5 ${themeMode === 'light' ? 'text-indigo-600' : 'text-indigo-400'}`} />
                      <h4 className={`text-xs font-bold ${themeMode === 'light' ? 'text-slate-800' : 'text-white'}`}>مظهر وتخصيص كامل</h4>
                      <p className={`text-[10px] leading-normal ${themeMode === 'light' ? 'text-slate-500' : 'text-white/60'}`}>خصص مظهر تطبيقك والوانه، واختر من بين 6 ألوان رائعة مع إضافة خلفيات مخصصة للدردشة.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* 3. FLOATING MODALS */}
          {showProfileModal && (
            <UserProfileModal
              currentUsername={currentUser || ''}
              currentAvatarUrl={currentUserAvatar}
              currentCustomStatus={usersList.find((u) => u.username === currentUser)?.custom_status || (currentUser ? localStorage.getItem(`fastsend_custom_status_${currentUser}`) : null)}
              onClose={() => setShowProfileModal(false)}
              onUpdate={handleProfileUpdated}
            />
          )}

          {/* Admin Member Control Panel Modal for Hany */}
          {showAdminPanelModal && currentUser?.toLowerCase() === 'hany' && (
            <AdminPanelModal
              onClose={() => setShowAdminPanelModal(false)}
              usersList={usersList}
              onRefresh={fetchProfiles}
              themeMode={themeMode}
              onOpenSetupModal={() => setShowSetupModal(true)}
            />
          )}

          {/* Theme Customizer Modal */}
          {showThemeModal && (
            <ThemeCustomizerModal
              themeMode={themeMode}
              themeColor={themeColor}
              chatWallpaper={chatWallpaper}
              onClose={() => setShowThemeModal(false)}
              onThemeModeChange={handleThemeModeChange}
              onThemeColorChange={handleThemeColorChange}
              onChatWallpaperChange={handleChatWallpaperChange}
              msgTone={msgTone}
              onMsgToneChange={handleMsgToneChange}
              callTone={callTone}
              onCallToneChange={handleCallToneChange}
              notifPermission={notifPermission}
              onRequestNotifPermission={requestNotifPermission}
            />
          )}

          {/* Voice Call Overlay */}
          {activeCall && (
            <VoiceCallOverlay
              currentUser={currentUser!}
              partnerName={activeCall.partner}
              role={activeCall.role}
              callId={activeCall.id}
              onClose={() => {
                endedCallsRef.current.add(activeCall.id);
                setActiveCall(null);
              }}
              themeMode={themeMode}
              themeColor={themeColor}
              callTone={callTone}
            />
          )}

          {/* 4. NOTIFICATION TOAST/BANNER */}
          {notification && (
            <NotificationBanner
              senderName={notification.senderName}
              senderAvatar={notification.senderAvatar}
              messageText={notification.messageText}
              isVoice={notification.isVoice}
              isFile={notification.isFile}
              onClose={() => setNotification(null)}
              onClick={() => {
                setActiveChatId(notification.chatId);
                setNotification(null);
              }}
            />
          )}

          {/* Admin Security verification Modal */}
          {showAdminVerifyModal && (
            <AdminVerificationModal
              onClose={() => setShowAdminVerifyModal(false)}
              onVerifySuccess={() => {
                setShowAdminVerifyModal(false);
                setShowAdminPanelModal(true);
              }}
              themeMode={themeMode}
            />
          )}

          {/* Forgot Password Modal */}
          {showForgotPasswordModal && (
            <ForgotPasswordModal
              onClose={() => setShowForgotPasswordModal(false)}
              themeMode={themeMode}
            />
          )}

          {/* Google Sign-In Simulation Modal */}
          {showGoogleLoginModal && (
            <GoogleLoginModal
              onClose={() => setShowGoogleLoginModal(false)}
              themeMode={themeMode}
              onSuccess={(username, avatarUrl, isApproved) => {
                setCurrentUser(username);
                setCurrentUserAvatar(avatarUrl);
                setCurrentUserApproved(isApproved);
                setShowGoogleLoginModal(false);
                fetchProfiles();
              }}
            />
          )}

        </div>
      )}

      {/* 5. DATABASE ERROR SETUP MODAL (Only triggers if Postgres Tables are missing) */}
      {showSetupModal && (
        <SupabaseSetupModal 
          onClose={() => setShowSetupModal(false)} 
          errorDetails={dbErrorDetails}
        />
      )}

    </div>
  );
}
