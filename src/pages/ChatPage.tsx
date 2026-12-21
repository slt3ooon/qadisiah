import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MessageCircle, Plus, Loader2, Users, GraduationCap, Shield, Settings, Lock, LockOpen, Bell, CheckSquare, Square, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/Header';
import { ChatList } from '@/components/chat/ChatList';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import SquishSwitch from '@/components/ui/SquishSwitch';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SCHOOL_STUDENT_TABLE, supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { matchesTeacherClass } from '@/lib/schoolConfig';
import RubberSegment from '@/components/ui/RubberSegment';
import { MobileTabNav } from '@/components/MobileTabNav';
import { useTheme } from '@/components/ThemeProvider';

interface UserInfo {
  userId: string;
  name: string;
  role: 'student' | 'teacher' | 'principal';
  schoolId: string;
}

interface Conversation {
  id: string;
  participant_1_id: string;
  participant_1_name: string;
  participant_1_type: string;
  participant_2_id: string;
  participant_2_name: string;
  participant_2_type: string;
  status: string;
  initiated_by: string;
  last_message_text: string | null;
  last_message_at: string | null;
  created_at: string;
  unread_count?: number;
  school_id: string;
}

interface ContactOption {
  userId: string;
  name: string;
  type: 'student' | 'teacher' | 'principal';
  grade?: string;
  class_name?: string;
}

interface ChatSettings {
  dms_disabled: boolean;
  require_approval: boolean;
}

// Conversation start rules:
// - principal: always starts an active conversation
// - student: always requires approval (appears as a request)
// - others (teacher/...): request only if the recipient requires approval
function resolveConversationStatus(senderRole: string, targetRequiresApproval: boolean): string {
  if (senderRole === 'principal') return 'active';
  if (senderRole === 'student') return 'pending';
  return targetRequiresApproval ? 'pending' : 'active';
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function findExistingConversation(firstUserId: string, secondUserId: string): Promise<Conversation | null> {
  const [forward, reverse] = await Promise.all([
    supabase.from('conversations').select('*')
      .eq('participant_1_id', firstUserId).eq('participant_2_id', secondUserId)
      .neq('status', 'rejected').limit(1),
    supabase.from('conversations').select('*')
      .eq('participant_1_id', secondUserId).eq('participant_2_id', firstUserId)
      .neq('status', 'rejected').limit(1),
  ]);
  if (forward.error) throw forward.error;
  if (reverse.error) throw reverse.error;
  return (forward.data?.[0] || reverse.data?.[0] || null) as Conversation | null;
}



export default function ChatPage() {
  const { resolvedTheme, theme } = useTheme();
  const isDark = resolvedTheme === 'dark' || theme === 'dark';
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  const [chatSettings, setChatSettings] = useState<ChatSettings>({ dms_disabled: false, require_approval: true });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('chats');
  const [contactTab, setContactTab] = useState<string>('teachers');
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Broadcast / Bulk Messaging State
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastGrade, setBroadcastGrade] = useState<string>('all');
  const [broadcastClass, setBroadcastClass] = useState<string>('all');
  const [selectedBroadcastUserIds, setSelectedBroadcastUserIds] = useState<Set<string>>(new Set());
  const [broadcastMessageText, setBroadcastMessageText] = useState<string>('');
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);

  // Available Grades for Broadcast
  const availableGrades = useMemo(() => {
    const set = new Set<string>();
    contacts.filter(c => c.type === 'student').forEach(c => {
      if (c.grade) set.add(c.grade);
    });
    return Array.from(set).sort();
  }, [contacts]);

  // Available Classes for Broadcast
  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    contacts.filter(c => c.type === 'student').forEach(c => {
      if (c.class_name) set.add(c.class_name);
    });
    return Array.from(set).sort();
  }, [contacts]);

  // Filtered Students for Broadcast
  const filteredBroadcastStudents = useMemo(() => {
    return contacts.filter(c => {
      if (c.type !== 'student') return false;
      if (broadcastGrade !== 'all' && c.grade !== broadcastGrade) return false;
      if (broadcastClass !== 'all' && c.class_name !== broadcastClass) return false;
      return true;
    });
  }, [contacts, broadcastGrade, broadcastClass]);

  const selectAllFiltered = () => {
    setSelectedBroadcastUserIds(prev => {
      const next = new Set(prev);
      filteredBroadcastStudents.forEach(s => next.add(s.userId));
      return next;
    });
  };

  const deselectAllFiltered = () => {
    setSelectedBroadcastUserIds(prev => {
      const next = new Set(prev);
      filteredBroadcastStudents.forEach(s => next.delete(s.userId));
      return next;
    });
  };

  const toggleBroadcastStudent = (userId: string) => {
    setSelectedBroadcastUserIds(prev => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const handleSendBroadcast = async () => {
    if (!userInfo || selectedBroadcastUserIds.size === 0 || !broadcastMessageText.trim()) return;
    if (broadcastMessageText.trim().length > 4000) {
      toast({ title: 'الرسالة طويلة', description: 'الحد الأقصى 4000 حرف.', variant: 'destructive' });
      return;
    }

    setIsSendingBroadcast(true);
    const targetUserIds = Array.from(selectedBroadcastUserIds);
    let successCount = 0;
    const failures: string[] = [];

    try {
      for (const studentUserId of targetUserIds) {
        const studentContact = contacts.find(c => c.userId === studentUserId);
        const studentName = studentContact?.name || 'طالب';
        try {
          let convId = '';
          const existing = conversations.find(c =>
            c.status !== 'rejected' && isConversationBetweenUsers(c, userInfo.userId, studentUserId)
          );

          if (existing) {
            convId = existing.id;
          } else {
            const { data: permissionRows, error: permissionError } = await (supabase.rpc('get_chat_permissions' as any, { _user_id: studentUserId }) as any);
            if (permissionError) throw permissionError;
            const targetSettings = Array.isArray(permissionRows) ? permissionRows[0] : permissionRows;
            if (targetSettings?.dms_disabled) throw new Error('الرسائل الخاصة مغلقة');
            const status = resolveConversationStatus(userInfo.role, targetSettings?.require_approval ?? true);
            const { data: newConv, error: convErr } = await supabase.from('conversations').insert({
              school_id: userInfo.schoolId,
              participant_1_id: userInfo.userId,
              participant_1_name: userInfo.name,
              participant_1_type: userInfo.role,
              participant_2_id: studentUserId,
              participant_2_name: studentName,
              participant_2_type: 'student',
              status,
              initiated_by: userInfo.userId,
            }).select().single();
            if (convErr || !newConv) throw convErr || new Error('تعذر إنشاء المحادثة');
            convId = newConv.id;
          }

          const { error: messageError } = await supabase.from('messages').insert({
            conversation_id: convId,
            sender_id: userInfo.userId,
            sender_name: userInfo.name,
            content: broadcastMessageText.trim(),
            message_type: 'text',
          });
          if (messageError) throw messageError;

          successCount++;
        } catch (error: any) {
          failures.push(`${studentName}: ${error?.message || 'تعذر الإرسال'}`);
        }
      }

      toast({
        title: failures.length ? 'اكتمل الإرسال جزئياً' : 'تم إرسال الرسالة الجماعية بنجاح 🎉',
        description: failures.length
          ? `نجح ${successCount} وفشل ${failures.length}. ${failures.slice(0, 3).join('، ')}`
          : `تم إرسال الرسالة لـ ${successCount} طالب بنجاح.`,
        variant: failures.length ? 'destructive' : 'default',
      });

      setShowBroadcastModal(false);
      setBroadcastMessageText('');
      setSelectedBroadcastUserIds(new Set());
      await fetchConversations();
    } catch (err: any) {
      toast({ title: 'خطأ في الإرسال الجماعي', description: err.message, variant: 'destructive' });
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  // Detect user
  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }

      const uid = session.user.id;
      const { data: roles, error: rolesError } = await supabase.from('user_roles').select('role, school_id').eq('user_id', uid);
      if (rolesError) throw rolesError;
      if (!roles || roles.length === 0) { navigate('/'); return; }

      const roleData = roles.find(({ role }) => role === 'principal')
        || roles.find(({ role }) => role === 'teacher')
        || roles.find(({ role }) => role === 'student');
      if (!roleData) { navigate('/'); return; }
      const role = roleData.role as 'student' | 'teacher' | 'principal';
      const schoolId = roleData.school_id || '';

      let name = '';
      if (role === 'student') {
        const { data } = await supabase.from(SCHOOL_STUDENT_TABLE).select('full_name').eq('user_id', uid).single();
        name = data?.full_name || 'طالب';
      } else {
        const { data: profile } = await supabase.from('profiles').select('full_name').eq('user_id', uid).single();
        name = profile?.full_name || 'مستخدم';
      }

      setUserInfo({ userId: uid, name, role, schoolId });

      // Load chat settings
      const { data: settings } = await (supabase.from('chat_settings' as any).select('*').eq('user_id', uid).maybeSingle() as any);
      if (settings) {
        setChatSettings({ dms_disabled: settings.dms_disabled, require_approval: settings.require_approval });
      }
    };
    init().catch((error) => {
      console.error('Unable to initialize chat:', error);
      setIsLoading(false);
      toast({ title: 'تعذر فتح المحادثات', description: 'تحقق من الجلسة والصلاحيات ثم حاول مرة أخرى.', variant: 'destructive' });
    });
  }, [navigate, toast]);

  // Fetch conversations
  const fetchConversations = useCallback(async () => {
    if (!userInfo) return;
    
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .neq('status', 'rejected')
      .order('updated_at', { ascending: false });

    if (error) {
      setIsLoading(false);
      toast({ title: 'تعذر تحميل المحادثات', description: error.message, variant: 'destructive' });
      return;
    }
    let unreadByConversation = new Map<string, number>();
    try {
      const { data: unreadRows, error: unreadError } = await (supabase.rpc('get_conversation_unread_counts' as never) as any);
      if (!unreadError && Array.isArray(unreadRows)) {
        unreadByConversation = new Map(
          unreadRows.map((row: any) => [row.conversation_id, Number(row.unread_count) || 0]),
        );
      } else {
        // Fallback: query messages table directly if RPC is not present in database
        const convIds = (data || []).map((conv: any) => conv.id);
        if (convIds.length > 0) {
          const { data: unreadMsgs } = await supabase
            .from('messages')
            .select('conversation_id')
            .in('conversation_id', convIds)
            .eq('is_read', false)
            .neq('sender_id', userInfo.userId);

          if (unreadMsgs) {
            for (const msg of unreadMsgs) {
              unreadByConversation.set(
                msg.conversation_id,
                (unreadByConversation.get(msg.conversation_id) || 0) + 1,
              );
            }
          }
        }
      }
    } catch {
      // Gracefully continue without throwing toast
    }

    setConversations((data || []).map((conversation) => ({
      ...conversation,
      unread_count: unreadByConversation.get(conversation.id) || 0,
    })));
    setSelectedConv(previous => previous ? data?.find(c => c.id === previous.id) ?? null : null);
    setIsLoading(false);
  }, [userInfo, toast]);

  const markConversationRead = useCallback((id: string) => {
    setConversations(rows => rows.map(row => row.id === id ? { ...row, unread_count: 0 } : row));
  }, []);

  const isConversationBetweenUsers = useCallback((conv: Conversation, firstUserId: string, secondUserId: string) => {
    return (
      (conv.participant_1_id === firstUserId && conv.participant_2_id === secondUserId) ||
      (conv.participant_1_id === secondUserId && conv.participant_2_id === firstUserId)
    );
  }, []);

  const isUserParticipant = useCallback((conv: Conversation, currentUserId: string) => {
    return conv.participant_1_id === currentUserId || conv.participant_2_id === currentUserId;
  }, []);

  useEffect(() => {
    if (userInfo) fetchConversations();
  }, [userInfo, fetchConversations]);

  // Auto-open or auto-create conversation from URL params
  const autoCreateRef = useRef<string | null>(null);
  useEffect(() => {
    const targetUserId = searchParams.get('with');
    const targetName = searchParams.get('name');
    const rawTargetType = searchParams.get('type');
    const targetType = rawTargetType && ['student', 'teacher', 'principal'].includes(rawTargetType)
      ? rawTargetType as 'student' | 'teacher' | 'principal'
      : null;

    if (!targetUserId || !UUID_PATTERN.test(targetUserId) || !userInfo || isLoading || targetUserId === userInfo.userId) return;

    // Check in local state first
    const existing = conversations.find(c =>
      isConversationBetweenUsers(c, userInfo.userId, targetUserId) &&
      c.status !== 'rejected'
    );

    if (existing) {
      if (selectedConv?.id !== existing.id) setSelectedConv(existing);
      return;
    }

    // Only ever attempt creation once per target user (per page mount)
    if (targetName && targetType && autoCreateRef.current !== targetUserId) {
      autoCreateRef.current = targetUserId;
      const autoCreate = async () => {
        try {
          // Double-check in DB to avoid duplicates
          const dbExisting = await findExistingConversation(userInfo.userId, targetUserId);
          if (dbExisting) {
            setSelectedConv(dbExisting);
            await fetchConversations();
            return;
          }

          // Check target's chat settings for require_approval
          const { data: permRows, error: permissionsError } = await (supabase.rpc('get_chat_permissions' as any, { _user_id: targetUserId }) as any);
          if (permissionsError) throw permissionsError;
          const targetSettings = Array.isArray(permRows) ? permRows[0] : permRows;

          if (targetSettings?.dms_disabled && userInfo.role === 'student') {
            toast({ title: 'غير متاح', description: `${targetName} أغلق الرسائل الخاصة`, variant: 'destructive' });
            return;
          }

          const targetRequiresApproval = targetSettings?.require_approval ?? true;
          const status = resolveConversationStatus(userInfo.role, targetRequiresApproval);


          const { data, error } = await supabase.from('conversations').insert({
            school_id: userInfo.schoolId,
            participant_1_id: userInfo.userId,
            participant_1_name: userInfo.name,
            participant_1_type: userInfo.role,
            participant_2_id: targetUserId,
            participant_2_name: targetName,
            participant_2_type: targetType,
            status,
            initiated_by: userInfo.userId,
          }).select().single();

          if (error) throw error;
          setSelectedConv(data);
          await fetchConversations();
        } catch (error: any) {
          toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
        }
      };
      autoCreate();
    }
  }, [searchParams, userInfo, conversations, isLoading, selectedConv?.id, fetchConversations, toast, isConversationBetweenUsers]);


  // Realtime
  useEffect(() => {
    if (!userInfo) return;
    const channel = supabase
      .channel('conversations-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => fetchConversations())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => fetchConversations())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userInfo, fetchConversations]);

  // Load contacts for new chat
  const loadContacts = async () => {
    if (!userInfo) return;
    setIsLoadingContacts(true);
    const contactsList: ContactOption[] = [];

    // Load teachers from same school
    const { data: teachers } = await supabase
      .from('teachers')
      .select('id, full_name, national_id')
      .eq('school_id', userInfo.schoolId)
      .eq('is_approved', true);

    if (teachers) {
      for (const t of teachers) {
        const { data: uid } = await supabase.rpc('get_user_id_by_national_id', { _national_id: t.national_id });
        if (uid && uid !== userInfo.userId) {
          contactsList.push({ userId: uid, name: t.full_name, type: 'teacher' });
        }
      }
    }

    // Load students
    if (userInfo.role === 'teacher') {
      const { data: profile } = await supabase.from('profiles').select('national_id').eq('user_id', userInfo.userId).single();
      if (profile) {
        const { data: teacherData } = await supabase.from('teachers').select('classes, position').eq('national_id', profile.national_id).eq('school_id', userInfo.schoolId).single();
        
        const isCounselorOrAdmin = teacherData?.position === 'counselor' ||
                                   teacherData?.position === 'student_counselor' ||
                                   teacherData?.position === 'student_affairs_deputy' ||
                                   teacherData?.position === 'educational_deputy' ||
                                   teacherData?.position === 'activity_leader' ||
                                   (Boolean(teacherData?.position) && teacherData?.position !== 'teacher');

        const { data: students } = await supabase
          .from(SCHOOL_STUDENT_TABLE)
          .select('id, full_name, grade, class, user_id')
          .eq('school_id', userInfo.schoolId);

        if (students) {
          for (const s of students) {
            if (!s.user_id || s.user_id === userInfo.userId) continue;

            if (isCounselorOrAdmin || !teacherData?.classes || teacherData.classes.length === 0) {
              contactsList.push({
                userId: s.user_id,
                name: s.full_name,
                type: 'student',
                grade: s.grade,
                class_name: s.class,
              });
            } else {
              const classKey = `${s.grade}|${s.class}`;
              const isAssigned = teacherData.classes.some((c: string) => c === classKey || c === s.class || matchesTeacherClass(s.grade, s.class, c));
              if (isAssigned) {
                contactsList.push({
                  userId: s.user_id,
                  name: s.full_name,
                  type: 'student',
                  grade: s.grade,
                  class_name: s.class,
                });
              }
            }
          }
        }
      }
    } else {
      const { data: students } = await supabase
        .from(SCHOOL_STUDENT_TABLE)
        .select('id, full_name, grade, class, user_id')
        .eq('school_id', userInfo.schoolId)
        .not('user_id', 'is', null);

      if (students) {
        students.forEach(s => {
          if (s.user_id && s.user_id !== userInfo.userId) {
            contactsList.push({
              userId: s.user_id,
              name: s.full_name,
              type: 'student',
              grade: s.grade,
              class_name: s.class,
            });
          }
        });
      }
    }

    setContacts(contactsList);
    setIsLoadingContacts(false);
  };

  const startConversation = async (contact: ContactOption) => {
    if (!userInfo) return;
    if (contact.userId === userInfo.userId) return;
    try {
      const { data: permRows, error: permissionsError } = await (supabase.rpc('get_chat_permissions' as any, { _user_id: contact.userId }) as any);
      if (permissionsError) throw permissionsError;
      const targetSettings = Array.isArray(permRows) ? permRows[0] : permRows;

      if (targetSettings?.dms_disabled) {
        toast({ title: 'غير متاح', description: `${contact.name} أغلق الرسائل الخاصة`, variant: 'destructive' });
        return;
      }

      const existing = conversations.find(c =>
        c.status !== 'rejected' && isConversationBetweenUsers(c, userInfo.userId, contact.userId)
      );

      if (existing) {
        setSelectedConv(existing);
        setShowNewChat(false);
        return;
      }

      // The database trigger also serializes concurrent creations. This check
      // keeps the common path fast and gives the existing row back immediately.
      const dbExisting = await findExistingConversation(userInfo.userId, contact.userId);
      if (dbExisting) {
        setSelectedConv(dbExisting);
        setShowNewChat(false);
        await fetchConversations();
        return;
      }

      const targetRequiresApproval = targetSettings?.require_approval ?? true;
      const status = resolveConversationStatus(userInfo.role, targetRequiresApproval);

      const { data, error } = await supabase.from('conversations').insert({
        school_id: userInfo.schoolId,
        participant_1_id: userInfo.userId,
        participant_1_name: userInfo.name,
        participant_1_type: userInfo.role,
        participant_2_id: contact.userId,
        participant_2_name: contact.name,
        participant_2_type: contact.type,
        status,
        initiated_by: userInfo.userId,
      }).select().single();

      if (error) throw error;
      setShowNewChat(false);
      setSelectedConv(data);
      fetchConversations();
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  };

  const handleAcceptRequest = async (convId: string) => {
    const { error } = await supabase.from('conversations').update({ status: 'active' }).eq('id', convId);
    if (error) { toast({ title: 'تعذر قبول الطلب', description: error.message, variant: 'destructive' }); return; }
    fetchConversations();
    toast({ title: 'تم القبول ✅' });
  };

  const handleRejectRequest = async (convId: string) => {
    const { error } = await supabase.from('conversations').update({ status: 'rejected' }).eq('id', convId);
    if (error) { toast({ title: 'تعذر رفض الطلب', description: error.message, variant: 'destructive' }); return; }
    fetchConversations();
    toast({ title: 'تم الرفض' });
  };

  const getOtherParticipant = (conv: Conversation) => {
    if (!userInfo) return { name: '', type: '', id: '' };
    if (conv.participant_1_id === userInfo.userId) {
      return { name: conv.participant_2_name, type: conv.participant_2_type, id: conv.participant_2_id };
    }
    return { name: conv.participant_1_name, type: conv.participant_1_type, id: conv.participant_1_id };
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleBackFromChat = useCallback(() => {
    setSelectedConv(null);
    void fetchConversations();
    if (searchParams.get('with')) {
      const newParams = new URLSearchParams(searchParams);
      newParams.delete('with');
      newParams.delete('name');
      newParams.delete('type');
      setSearchParams(newParams, { replace: true });
    }
  }, [searchParams, setSearchParams, fetchConversations]);

  const goBack = () => {
    if (selectedConv) {
      handleBackFromChat();
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    const dashMap: Record<string, string> = {
      student: '/student-dashboard-new',
      teacher: '/teacher-dashboard-new',
      principal: '/principal-dashboard',
      admin: '/admin-dashboard',
    };
    navigate((userInfo && dashMap[userInfo.role]) || '/');
  };

  const saveSettings = async (newSettings: ChatSettings) => {
    if (!userInfo) return;
    setIsSavingSettings(true);
    try {
      const { error } = await (supabase.from('chat_settings' as any).upsert({
        user_id: userInfo.userId,
        ...newSettings,
        updated_at: new Date().toISOString(),
      } as any) as any);
      if (error) throw error;
      setChatSettings(newSettings);
      toast({ title: 'تم الحفظ ✅' });
    } catch (error: any) {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const teacherContacts = contacts.filter(c => c.type === 'teacher');
  const studentContacts = contacts.filter(c => c.type === 'student');
  
  const filteredTeachers = contactSearch.trim()
    ? teacherContacts.filter(c => c.name.toLowerCase().includes(contactSearch.trim().toLowerCase()))
    : teacherContacts;
  const filteredStudents = contactSearch.trim()
    ? studentContacts.filter(c => c.name.toLowerCase().includes(contactSearch.trim().toLowerCase()))
    : studentContacts;

  const myConversations = conversations.filter(c => isUserParticipant(c, userInfo.userId));

  // Separate pending requests (where I need to respond)
  const pendingRequests = myConversations.filter(c => c.status === 'pending' && c.initiated_by !== userInfo.userId);

  // For principal monitoring - conversations they're NOT part of
  const monitoredConversations = userInfo?.role === 'principal'
    ? conversations.filter(c => !isUserParticipant(c, userInfo.userId))
    : [];

  if (!userInfo || isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
            <div className="absolute inset-0 animate-ping h-10 w-10 border-2 border-primary/20 rounded-full" />
          </div>
          <p className="text-sm text-muted-foreground animate-pulse font-medium">جاري تحميل المحادثات...</p>
        </div>
      </div>
    );
  }

  const renderContactItem = (contact: ContactOption) => (
    <button
      key={contact.userId}
      onClick={() => startConversation(contact)}
      className="w-full flex items-center gap-3 rounded-2xl p-3 border border-transparent hover:border-border/60 hover:bg-muted/40 active:bg-muted/60 transition-all text-right min-h-[56px] active:scale-[0.99] touch-manipulation"
    >
      <Avatar className="h-10 w-10 shrink-0 rounded-2xl border border-border/40 shadow-2xs">
        <AvatarFallback className={cn(
          'text-sm font-bold rounded-2xl',
          contact.type === 'teacher' ? 'bg-success/10 text-success' :
          contact.type === 'principal' ? 'bg-primary/10 text-primary' : 'bg-muted'
        )}>
          {contact.name.charAt(0)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-foreground truncate">{contact.name}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <Badge variant="secondary" className="text-[10px] h-4 rounded-md font-medium">
            {contact.type === 'teacher' ? 'معلم' : contact.type === 'principal' ? 'مدير' : 'طالب'}
          </Badge>
          {contact.grade && (
            <span className="text-[11px] text-muted-foreground font-mono-numbers">{contact.grade} - {contact.class_name}</span>
          )}
        </div>
      </div>
    </button>
  );

  const getRoleLabel = (type: string) => {
    switch (type) {
      case 'student': return 'طالب';
      case 'teacher': return 'معلم';
      case 'principal': return 'مدير';
      default: return type;
    }
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] bg-background flex flex-col overflow-hidden">
      <div className={cn(selectedConv ? "hidden lg:block shrink-0" : "block shrink-0")}>
        <Header user={{ name: userInfo.name, role: userInfo.role }} onLogout={handleLogout} />
      </div>

      <div className={cn(
        "flex-1 flex flex-col min-h-0 overflow-hidden",
        selectedConv ? "p-0 lg:container lg:py-4" : "container px-3 sm:px-4 py-3 sm:py-4"
      )}>
        <div className={cn("items-center justify-between mb-2.5 sm:mb-3 shrink-0", selectedConv ? "hidden lg:flex" : "flex")}>
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={goBack}
              className="h-9 w-9 sm:w-auto p-0 sm:px-3 rounded-xl gap-1 text-muted-foreground hover:text-foreground text-xs sm:text-sm shrink-0 border border-border/40 sm:border-transparent active:scale-95 transition-transform"
              title="العودة للرئيسية"
            >
              <ChevronRight className="h-4 w-4" />
              <span className="hidden sm:inline">رجوع</span>
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-xs shrink-0">
                <MessageCircle className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <h1 className="text-base sm:text-xl font-bold text-foreground truncate">المحادثات</h1>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {userInfo.role !== 'student' && (
              <>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-9 px-2 sm:px-3 gap-1.5 rounded-xl border-primary/30 text-primary hover:bg-primary/10 font-bold text-xs sm:text-sm active:scale-95 transition-transform" 
                  onClick={() => { setShowBroadcastModal(true); loadContacts(); }}
                  title="مراسلة جماعية للطلاب"
                >
                  <Users className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">مراسلة جماعية 📢</span>
                  <span className="sm:hidden text-xs">جماعية</span>
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-xl border-border/60 hover:bg-muted/50 shrink-0 active:scale-95 transition-transform"
                  onClick={() => setShowSettings(true)}
                  title="إعدادات المحادثات"
                >
                  <Settings className="h-4 w-4" />
                </Button>
              </>
            )}
            <Button
              size="sm"
              className="h-9 px-2.5 sm:px-3 gap-1.5 rounded-xl shadow-xs font-bold text-xs sm:text-sm active:scale-95 transition-transform"
              onClick={() => { setShowNewChat(true); loadContacts(); }}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">محادثة جديدة</span>
              <span className="sm:hidden">جديدة</span>
            </Button>
          </div>
        </div>

        {/* Mobile Tab Nav (< sm) */}
        <div className={cn("mb-2 shrink-0 sm:hidden", selectedConv ? "hidden lg:block" : "block")}>
          <MobileTabNav
            items={[
              { value: 'chats', label: 'المحادثات', icon: <MessageCircle className="h-4 w-4" /> },
              {
                value: 'requests',
                label: 'الطلبات',
                icon: <Bell className="h-4 w-4" />,
                badge: pendingRequests.length > 0 ? pendingRequests.length : undefined
              },
              ...(userInfo?.role === 'principal' ? [
                { value: 'monitor', label: 'الإشراف', icon: <Shield className="h-4 w-4" /> }
              ] : [])
            ]}
            value={activeTab}
            onChange={(val) => setActiveTab(val)}
            activeColorClass={
              userInfo?.role === 'teacher'
                ? 'bg-emerald-600 text-white shadow-xs'
                : userInfo?.role === 'principal'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-primary text-primary-foreground shadow-xs'
            }
          />
        </div>

        {/* Desktop RubberSegment (>= sm) */}
        <div className={cn("mb-3 overflow-x-auto pb-1 max-w-full no-scrollbar shrink-0 hidden sm:block", selectedConv ? "hidden lg:block" : "sm:block")}>
          <RubberSegment
            className="border border-border/50 shadow-sm"
            items={[
              { value: 'chats', label: 'المحادثات', icon: <MessageCircle className="h-4 w-4" /> },
              {
                value: 'requests',
                label: (
                  <span className="flex items-center gap-1.5">
                    <span>الطلبات</span>
                    {pendingRequests.length > 0 && (
                      <Badge variant="destructive" className="h-4 px-1 text-[10px] font-bold">
                        {pendingRequests.length}
                      </Badge>
                    )}
                  </span>
                ),
                icon: <Bell className="h-4 w-4" />
              },
              ...(userInfo?.role === 'principal' ? [
                { value: 'monitor', label: 'الإشراف', icon: <Shield className="h-4 w-4" /> }
              ] : [])
            ]}
            value={activeTab}
            onChange={(val) => setActiveTab(val)}
            size="md"
            radius={12}
            inset={3}
            equalSlots={false}
            stretch={100}
            squash={3}
            speed={1}
            glide={75}
            trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
            thumbColor={
              userInfo?.role === 'teacher'
                ? (isDark ? '#22c55e' : '#15803d')
                : userInfo?.role === 'principal'
                  ? (isDark ? '#f59e0b' : '#d97706')
                  : (isDark ? '#3b82f6' : '#1d4ed8')
            }
            textColor={isDark ? '#94a3b8' : '#64748b'}
            activeTextColor="#ffffff"
            draggable
          />
        </div>

        {activeTab === 'chats' && (
          <Card className={cn(
            "flex-1 flex overflow-hidden bg-card/95 backdrop-blur-sm min-h-0",
            selectedConv ? "border-0 rounded-none lg:rounded-2xl lg:border lg:border-border/60 lg:shadow-md" : "rounded-2xl border border-border/60 shadow-md"
          )}>
            <div className={cn('w-full lg:w-80 shrink-0 h-full min-h-0', selectedConv && 'hidden lg:flex lg:flex-col')}>
              <ChatList
                conversations={myConversations.filter(c => c.status === 'active' || (c.status === 'pending' && c.initiated_by === userInfo.userId))}
                currentUserId={userInfo.userId}
                selectedConversationId={selectedConv?.id || null}
                onSelectConversation={(conv) => setSelectedConv(conv as Conversation)}
                onAcceptRequest={handleAcceptRequest}
                onRejectRequest={handleRejectRequest}
                isLoading={isLoading}
              />
            </div>

            <div className={cn('flex-1 flex flex-col h-full min-h-0', !selectedConv && 'hidden lg:flex')}>
              {selectedConv ? (
                <ChatWindow
                  key={userInfo.userId + selectedConv.id}
                  monitor={!isUserParticipant(selectedConv, userInfo.userId)}
                  onRead={markConversationRead}
                  conversationId={selectedConv.id}
                  currentUserId={userInfo.userId}
                  currentUserName={userInfo.name}
                  otherParticipantName={getOtherParticipant(selectedConv).name}
                  otherParticipantType={getOtherParticipant(selectedConv).type}
                  conversationStatus={selectedConv.status}
                  isPendingForMe={selectedConv.status === 'pending' && selectedConv.initiated_by !== userInfo.userId}
                  onBack={handleBackFromChat}
                  onAccept={() => handleAcceptRequest(selectedConv.id)}
                  onReject={() => handleRejectRequest(selectedConv.id)}
                />
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground p-8">
                  <div className="text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 border border-border/50 mx-auto mb-4 text-muted-foreground/50">
                      <MessageCircle className="h-8 w-8" />
                    </div>
                    <p className="font-medium text-foreground">اختر محادثة أو ابدأ واحدة جديدة</p>
                    <p className="text-xs text-muted-foreground mt-1">تواصل مع المعلمين وإدارة المدرسة بسهولة وأمان</p>
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {activeTab === 'requests' && (
          <Card className="flex-1 flex flex-col overflow-hidden rounded-2xl border border-border/60 shadow-md bg-card/95 backdrop-blur-sm min-h-0">
            <ScrollArea className="h-full p-3 sm:p-5">
              <div className="pb-28 sm:pb-4 max-w-2xl mx-auto w-full">
                {pendingRequests.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 sm:py-20 text-muted-foreground">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/40 border border-border/40 mb-3 shadow-2xs">
                      <Bell className="h-7 w-7 opacity-40" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">لا توجد طلبات محادثة معلقة</p>
                  </div>
                ) : (
                  <div className="space-y-3 sm:space-y-4">
                    <h3 className="font-bold text-foreground text-sm sm:text-base">طلبات المحادثة ({pendingRequests.length})</h3>
                    {pendingRequests.map(conv => {
                      const other = getOtherParticipant(conv);
                      return (
                        <div key={conv.id} className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 sm:p-4.5 shadow-xs transition-all">
                          <div className="flex items-center gap-3 mb-2.5">
                            <Avatar className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl border border-amber-500/20 shadow-2xs">
                              <AvatarFallback className="bg-amber-500/10 text-amber-600 font-bold rounded-2xl">{other.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-foreground text-sm truncate">{other.name}</p>
                              <Badge variant="secondary" className="text-[10px] h-4.5 mt-0.5 rounded-md font-medium">{getRoleLabel(other.type)}</Badge>
                            </div>
                            <span className="text-[11px] text-muted-foreground font-mono-numbers shrink-0">
                              {new Date(conv.created_at).toLocaleDateString('ar-SA')}
                            </span>
                          </div>
                          {conv.last_message_text && (
                            <p className="text-xs sm:text-sm text-foreground/90 mb-3 bg-card/90 p-3 rounded-xl border border-border/40 leading-relaxed">{conv.last_message_text}</p>
                          )}
                          <div className="flex gap-2">
                            <Button size="sm" className="flex-1 h-9 rounded-xl font-bold text-xs shadow-xs active:scale-95 transition-transform" onClick={() => handleAcceptRequest(conv.id)}>قبول</Button>
                            <Button size="sm" variant="outline" className="flex-1 h-9 rounded-xl border-border/60 text-xs font-semibold active:scale-95 transition-transform" onClick={() => handleRejectRequest(conv.id)}>رفض</Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </ScrollArea>
          </Card>
        )}

        {activeTab === 'monitor' && userInfo.role === 'principal' && (
          <Card className="flex-1 flex flex-col overflow-hidden rounded-2xl border border-border/60 shadow-md bg-card/95 backdrop-blur-sm min-h-0">
            <ScrollArea className="h-full p-3 sm:p-5">
              <div className="pb-28 sm:pb-4 max-w-3xl mx-auto w-full">
                <h3 className="font-bold text-foreground mb-3 text-sm sm:text-base">جميع المحادثات في المدرسة ({monitoredConversations.length})</h3>
                {monitoredConversations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 sm:py-20 text-muted-foreground">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/40 border border-border/40 mb-3 shadow-2xs">
                      <Shield className="h-7 w-7 opacity-40" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">لا توجد محادثات</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {monitoredConversations
                      .sort((a, b) => new Date(b.last_message_at || b.created_at).getTime() - new Date(a.last_message_at || a.created_at).getTime())
                      .map(conv => {
                        return (
                          <button
                            key={conv.id}
                            onClick={() => { setSelectedConv(conv); setActiveTab('chats'); }}
                            className="w-full flex items-center gap-3 rounded-2xl border border-border/60 p-3 hover:border-primary/30 hover:bg-muted/40 active:bg-muted/60 transition-all text-right bg-card shadow-2xs min-h-[64px] active:scale-[0.99] touch-manipulation"
                          >
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Avatar className="h-9 w-9 rounded-xl border border-primary/20">
                                <AvatarFallback className="text-xs bg-primary/10 text-primary font-bold rounded-xl">{conv.participant_1_name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <span className="text-xs text-muted-foreground">↔</span>
                              <Avatar className="h-9 w-9 rounded-xl border border-success/20">
                                <AvatarFallback className="text-xs bg-success/10 text-success font-bold rounded-xl">{conv.participant_2_name.charAt(0)}</AvatarFallback>
                              </Avatar>
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-bold truncate text-foreground">{conv.participant_1_name}</span>
                                <Badge variant="secondary" className="text-[9px] h-4 rounded-md">{getRoleLabel(conv.participant_1_type)}</Badge>
                                <span className="text-xs text-muted-foreground">↔</span>
                                <span className="text-xs sm:text-sm font-bold truncate text-foreground">{conv.participant_2_name}</span>
                                <Badge variant="secondary" className="text-[9px] h-4 rounded-md">{getRoleLabel(conv.participant_2_type)}</Badge>
                              </div>
                              <p className="text-xs text-muted-foreground truncate mt-1 font-normal">
                                {conv.last_message_text || 'بدون رسائل'}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0 mr-1">
                              <Badge variant={conv.status === 'active' ? 'default' : 'outline'} className="text-[10px] h-4.5 rounded-md font-medium">
                                {conv.status === 'active' ? 'نشطة' : conv.status === 'pending' ? 'معلقة' : conv.status}
                              </Badge>
                              <span className="text-[10px] text-muted-foreground font-mono-numbers">
                                {conv.last_message_at ? new Date(conv.last_message_at).toLocaleDateString('ar-SA') : ''}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </ScrollArea>
          </Card>
        )}
      </div>

      {/* New chat dialog */}
      <Dialog open={showNewChat} onOpenChange={setShowNewChat}>
        <DialogContent className="w-[94vw] max-w-md rounded-3xl p-4 sm:p-6 max-h-[85dvh] flex flex-col" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg font-bold">محادثة جديدة</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <Input
              placeholder="ابحث بالاسم أو التخصص..."
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              className="rounded-xl border-border/60 text-base sm:text-sm h-11"
            />
            {isLoadingContacts ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <Tabs value={contactTab} onValueChange={setContactTab} dir="rtl">
                <div className="mb-3 overflow-x-auto pb-1 max-w-full">
                  <RubberSegment
                    className="w-full border border-border/40 shadow-xs"
                    items={[
                      { value: 'teachers', label: `المعلمين (${filteredTeachers.length})`, icon: <GraduationCap className="h-4 w-4" /> },
                      { value: 'students', label: `الطلاب (${filteredStudents.length})`, icon: <Users className="h-4 w-4" /> },
                    ]}
                    value={contactTab}
                    onChange={(val) => setContactTab(val)}
                    size="sm"
                    radius={10}
                    inset={2}
                    equalSlots
                    stretch={100}
                    squash={3}
                    speed={1}
                    glide={75}
                    trackColor={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.04)'}
                    thumbColor={isDark ? '#3b82f6' : '#1d4ed8'}
                    textColor={isDark ? '#94a3b8' : '#64748b'}
                    activeTextColor="#ffffff"
                    draggable
                  />
                </div>
                <TabsContent value="teachers" className="mt-2">
                  <ScrollArea className="h-[300px]">
                    {filteredTeachers.length === 0 ? (
                      <p className="text-center text-sm text-muted-foreground py-8">لا يوجد معلمين</p>
                    ) : (
                      <div className="space-y-1">{filteredTeachers.map(renderContactItem)}</div>
                    )}
                  </ScrollArea>
                </TabsContent>
                <TabsContent value="students" className="mt-2">
                  <ScrollArea className="h-[300px]">
                    {filteredStudents.length === 0 ? (
                      <p className="text-center text-sm text-muted-foreground py-8">لا يوجد طلاب</p>
                    ) : (
                      <div className="space-y-1">{filteredStudents.map(renderContactItem)}</div>
                    )}
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="w-[94vw] max-w-sm rounded-3xl p-4 sm:p-6" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold">
              <Settings className="h-5 w-5 text-primary" />
              إعدادات المحادثات
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 sm:space-y-5 py-3">
            <div className="flex items-center justify-between p-3 rounded-2xl border border-border/50 bg-muted/20">
              <div className="space-y-0.5">
                <Label htmlFor="chat-setting-dms" className="font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer">
                  {chatSettings.dms_disabled ? <Lock className="h-4 w-4 text-destructive" /> : <LockOpen className="h-4 w-4 text-success" />}
                  إغلاق الرسائل الخاصة
                </Label>
                <p className="text-[11px] text-muted-foreground">لن يتمكن أحد من مراسلتك</p>
              </div>
              <SquishSwitch
                id="chat-setting-dms"
                checked={chatSettings.dms_disabled}
                onChange={(checked) => saveSettings({ ...chatSettings, dms_disabled: checked })}
                disabled={isSavingSettings}
                ariaLabel="إغلاق الرسائل الخاصة"
                width={56}
                height={30}
                radius={15}
                trackColor={isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0'}
                trackOnColor={isDark ? '#ef4444' : '#dc2626'}
                thumbColor={isDark ? '#a1a1aa' : '#ffffff'}
                thumbOnColor="#ffffff"
                speed={55}
                stretch={40}
              />
            </div>
            
            <div className="flex items-center justify-between p-3 rounded-2xl border border-border/50 bg-muted/20">
              <div className="space-y-0.5">
                <Label htmlFor="chat-setting-approval" className="font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer">
                  <Shield className="h-4 w-4 text-primary" />
                  طلب موافقة
                </Label>
                <p className="text-[11px] text-muted-foreground">يجب قبول الطلب قبل بدء المحادثة</p>
              </div>
              <SquishSwitch
                id="chat-setting-approval"
                checked={chatSettings.require_approval}
                onChange={(checked) => saveSettings({ ...chatSettings, require_approval: checked })}
                disabled={isSavingSettings || chatSettings.dms_disabled}
                ariaLabel="طلب موافقة"
                width={56}
                height={30}
                radius={15}
                trackColor={isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0'}
                trackOnColor={isDark ? '#3b82f6' : '#2563eb'}
                thumbColor={isDark ? '#a1a1aa' : '#ffffff'}
                thumbOnColor="#ffffff"
                speed={55}
                stretch={40}
              />
            </div>

            <div className="text-[11px] text-muted-foreground border-t border-border/40 pt-3">
              <p>💡 ملاحظة: المعلمون والمدير يمكنهم دائماً مراسلتك بغض النظر عن إعداداتك.</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة المراسلة الجماعية للطلاب */}
      <Dialog open={showBroadcastModal} onOpenChange={setShowBroadcastModal}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[92dvh] flex flex-col p-4 sm:p-6 rounded-3xl" dir="rtl">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-base sm:text-xl flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <span>إرسال رسالة جماعية للطلاب 📢</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-1">
            {/* 1. الفلاتر: الصف والفصل */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">الصف الدراسي</Label>
                <Select value={broadcastGrade} onValueChange={setBroadcastGrade}>
                  <SelectTrigger className="h-9 sm:h-10 text-xs sm:text-sm rounded-xl"><SelectValue placeholder="اختر الصف" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">جميع الصفوف ({contacts.filter(c => c.type === 'student').length})</SelectItem>
                    {availableGrades.map(g => (
                      <SelectItem key={g} value={g}>{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">الفصل الدراسي</Label>
                <Select value={broadcastClass} onValueChange={setBroadcastClass}>
                  <SelectTrigger className="h-9 sm:h-10 text-xs sm:text-sm rounded-xl"><SelectValue placeholder="اختر الفصل" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">جميع الفصول</SelectItem>
                    {availableClasses.map(c => (
                      <SelectItem key={c} value={c}>فصل {c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 2. التحكم في تحديد الطلاب */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={selectAllFiltered} className="h-8 text-xs font-semibold gap-1 rounded-xl active:scale-95 transition-transform">
                  <CheckSquare className="h-3.5 w-3.5 text-primary" />
                  تحديد الكل ({filteredBroadcastStudents.length})
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={deselectAllFiltered} className="h-8 text-xs text-muted-foreground gap-1 rounded-xl active:scale-95 transition-transform">
                  <Square className="h-3.5 w-3.5" />
                  إلغاء
                </Button>
              </div>
              <Badge variant="secondary" className="text-xs font-bold rounded-lg px-2 py-0.5">
                المحددون: {selectedBroadcastUserIds.size} طالب
              </Badge>
            </div>

            {/* 3. قائمة الطلاب المحددين بالشيك بوكس */}
            <div className="border border-border/50 rounded-2xl p-2 max-h-44 sm:max-h-48 overflow-y-auto space-y-1 bg-muted/20">
              {filteredBroadcastStudents.length === 0 ? (
                <p className="text-xs text-center text-muted-foreground py-4">لا يوجد طلاب يطابقون الفلتر المحدد</p>
              ) : (
                filteredBroadcastStudents.map(student => {
                  const isChecked = selectedBroadcastUserIds.has(student.userId);
                  return (
                    <label
                      key={student.userId}
                      className={cn(
                        "flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all active:scale-[0.99] touch-manipulation",
                        isChecked ? "bg-primary/10 border-primary/40 font-semibold" : "bg-card border-border/40 hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleBroadcastStudent(student.userId)}
                        />
                        <span className="truncate">{student.name}</span>
                      </div>
                      <span className="text-[11px] text-muted-foreground font-mono shrink-0 mr-2">
                        {student.grade} - فصل {student.class_name}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {/* 4. نص الرسالة الجماعية */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">محتوى الرسالة الجماعية</Label>
              <Textarea
                placeholder="اكتب الرسالة التي تريد إرسالها لجميع الطلاب المحددين بنفس الوقت..."
                value={broadcastMessageText}
                onChange={(e) => setBroadcastMessageText(e.target.value)}
                className="min-h-[100px] text-base sm:text-sm resize-none rounded-2xl"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button
              variant="hero"
              onClick={handleSendBroadcast}
              disabled={isSendingBroadcast || selectedBroadcastUserIds.size === 0 || !broadcastMessageText.trim()}
              className="w-full sm:w-auto gap-2 font-bold h-11 rounded-xl active:scale-95 transition-transform"
            >
              {isSendingBroadcast ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  جاري إرسال الرسالة...
                </>
              ) : (
                <>
                  <Users className="h-4 w-4" />
                  إرسال الرسالة إلى {selectedBroadcastUserIds.size} طالب
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
