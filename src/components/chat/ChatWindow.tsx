import { useState, useEffect, useRef, useCallback } from 'react';
import { Send, ChevronRight, Clock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import StatusMark from '@/components/ui/StatusMark';
import { schoolToday } from '@/features/school-life/api';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  message_type: string;
  is_read: boolean;
  created_at: string;
}

interface ChatWindowProps {
  conversationId: string;
  currentUserId: string;
  currentUserName: string;
  otherParticipantName: string;
  otherParticipantType: string;
  conversationStatus: string;
  isPendingForMe: boolean; // true if I need to accept this request
  onBack: () => void;
  monitor?: boolean;
  onRead?: (id: string) => void;
  onAccept?: () => void;
  onReject?: () => void;
}

export function ChatWindow({
  conversationId,
  currentUserId,
  currentUserName,
  otherParticipantName,
  otherParticipantType,
  conversationStatus,
  isPendingForMe,
  onBack,
  monitor = false,
  onRead,
  onAccept,
  onReject,
}: ChatWindowProps) {
  const participantLabel = otherParticipantType === 'principal' && (!otherParticipantName || otherParticipantName === 'مستخدم')
    ? 'مدير المدرسة' : otherParticipantName;
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  // Delivery can arrive through Realtime before or after the HTTP response.
  const receive = useCallback((message: Message) => {
    if (message.conversation_id !== conversationId) return;
    setMessages(prev => prev.some(m => m.id === message.id) ? prev : [...prev, message]);
  }, [conversationId]);

  // Fetch messages
  const fetchMessages = useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      setLoadError(true);
      toast({ title: 'تعذر تحميل الرسائل', description: 'حاول مرة أخرى بعد قليل.', variant: 'destructive' });
    } else if (data) {
      setMessages(prev => {
        const ids = new Set(data.map(m => m.id));
        return [...data, ...prev.filter(m => !ids.has(m.id))];
      });
      // Mark unread messages as read
      const unread = data.filter(m => !m.is_read && m.sender_id !== currentUserId);
      if (!monitor && unread.length > 0) {
        const { error: markReadError } = await supabase
          .from('messages')
          .update({ is_read: true })
          .in('id', unread.map(m => m.id));
        if (!markReadError) onRead?.(conversationId);
      }
    }
    setIsLoading(false);
  }, [conversationId, currentUserId, monitor, onRead, toast]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Scroll on new messages
  useEffect(() => {
    const id = setTimeout(scrollToBottom, 100);
    return () => clearTimeout(id);
  }, [messages]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel(`messages-${conversationId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      }, (payload) => {
        const newMsg = payload.new as Message;
        receive(newMsg);
        // Mark as read if not from me
        if (!monitor && newMsg.sender_id !== currentUserId) {
          void supabase.from('messages').update({ is_read: true }).eq('id', newMsg.id).then(({ error }) => {
            if (!error) onRead?.(conversationId);
          });
          // Browser notification
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(newMsg.sender_name, {
              body: 'وصلتك رسالة مدرسية جديدة',
              icon: '/favicon.svg',
            });
          }
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [conversationId, currentUserId, monitor, receive, onRead]);

  const sendMessage = async () => {
    const text = newMessage.trim();
    if (!text || isSending || !canSend || isLoading || loadError || monitor) return;

    setIsSending(true);
    try {
      const { data, error } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: currentUserId,
        sender_name: currentUserName,
        content: text,
        message_type: 'text',
      }).select('*').single();

      if (error || !data) throw error;
      receive(data);
      setNewMessage('');
    } catch {
      toast({ title: 'تعذّر إرسال الرسالة', description: 'تحقّق من الاتصال وحالة المحادثة ثم حاول مجددًا.', variant: 'destructive' });
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  };

  const getRoleLabel = (type: string) => {
    switch (type) {
      case 'student': return 'طالب';
      case 'teacher': return 'معلم';
      case 'principal': return 'مدير';
      default: return type;
    }
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('ar-SA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Asia/Riyadh' });
  };

  // Group messages by date
  const groupedMessages: { date: string; messages: Message[] }[] = [];
  messages.forEach(msg => {
    const date = schoolToday(new Date(msg.created_at));
    const lastGroup = groupedMessages[groupedMessages.length - 1];
    if (lastGroup && lastGroup.date === date) {
      lastGroup.messages.push(msg);
    } else {
      groupedMessages.push({ date, messages: [msg] });
    }
  });

  const canSend = conversationStatus === 'active' || 
    (conversationStatus === 'pending' && !isPendingForMe && messages.length === 0);

  return (
    <div className="flex min-w-0 flex-col h-full bg-background">
      {/* Header with notch safe area padding on mobile */}
      <div className="flex items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-3.5 border-b border-border/60 bg-card/90 backdrop-blur-md shrink-0">
        <Button
          variant="ghost"
          size="sm"
          className="h-9 px-2.5 rounded-xl shrink-0 border border-border/60 bg-muted/60 hover:bg-muted text-foreground font-bold text-xs gap-1 active:scale-95 transition-all cursor-pointer shadow-2xs"
          onClick={onBack}
          title="العودة لقائمة المحادثات"
        >
          <ChevronRight className="h-4 w-4" />
          <span>رجوع</span>
        </Button>
        <Avatar className="h-10 w-10 shrink-0 rounded-2xl border border-border/40 shadow-2xs">
          <AvatarFallback className={cn(
            'text-sm font-bold rounded-2xl',
            otherParticipantType === 'teacher' ? 'bg-success/10 text-success' :
            otherParticipantType === 'principal' ? 'bg-primary/10 text-primary' : 'bg-muted'
          )}>
            {participantLabel.charAt(0)}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold truncate text-foreground">{participantLabel}</p>
          <Badge variant="secondary" className="text-[10px] h-4.5 px-2 rounded-md font-semibold mt-0.5">
            {getRoleLabel(otherParticipantType)}
          </Badge>
        </div>
        {conversationStatus === 'pending' && (
          <Badge variant="outline" className="gap-1 text-amber-600 bg-amber-500/10 border-amber-500/30 rounded-lg text-xs font-semibold py-1 px-2 shrink-0">
            <Clock className="h-3.5 w-3.5" /> <span className="hidden sm:inline">بانتظار القبول</span>
          </Badge>
        )}
      </div>

      {/* Messages Scroll Area */}
      <div role="log" aria-label="رسائل المحادثة" ref={scrollRef} className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 overscroll-contain">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <StatusMark status="running" label="جارٍ تحميل المحادثة…" />
          </div>
        ) : loadError ? (
          <Button variant="outline" onClick={() => void fetchMessages()}>إعادة تحميل الرسائل</Button>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/40 border border-border/40 mb-3 shadow-2xs">
              <Send className="h-6 w-6 opacity-30" />
            </div>
            <p className="text-sm font-semibold text-foreground">لا توجد رسائل بعد</p>

          </div>
        ) : (
          groupedMessages.map(group => (
            <div key={group.date}>
              <div className="flex items-center justify-center my-3 sm:my-4">
                <span className="text-[11px] font-semibold text-muted-foreground bg-muted/70 border border-border/50 px-3.5 py-1 rounded-full shadow-2xs backdrop-blur-xs">
                  {formatDate(group.messages[0].created_at)}
                </span>
              </div>
              {group.messages.map((msg) => {
                const isMe = msg.sender_id === currentUserId;
                return (
                  <div key={msg.id} className={cn('flex mb-2', msg.id === messages[messages.length - 1]?.id && 'q-arrive', isMe ? 'justify-start' : 'justify-end')}>
                    <div className={cn(
                      'max-w-[85%] sm:max-w-[75%] px-3.5 py-2.5 sm:px-4 sm:py-2.5 text-sm shadow-xs transition-all leading-relaxed',
                      isMe
                        ? 'bg-primary text-primary-foreground rounded-2xl rounded-br-xs'
                        : 'bg-card text-foreground border border-border/70 rounded-2xl rounded-bl-xs'
                    )}>
                      {monitor && <p className="mb-1 text-xs font-bold text-primary">{msg.sender_name}</p>}
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      <p className={cn(
                        'text-xs mt-1 font-mono-numbers text-left',
                        isMe ? 'text-primary-foreground' : 'text-muted-foreground'
                      )}>
                        {formatTime(msg.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Pending request banner */}
      {monitor && <p className="border-t bg-card p-3 text-center text-sm text-muted-foreground">عرض إداري للقراءة فقط</p>}
      {!monitor && isPendingForMe && (
        <div className="p-3 sm:p-3.5 border-t border-amber-500/20 bg-amber-500/10 flex items-center gap-2.5 shrink-0">
          <p className="text-xs sm:text-sm font-medium text-foreground flex-1">يريد {participantLabel} بدء محادثة معك</p>
          <Button size="sm" className="h-9 px-3 rounded-xl font-semibold shadow-2xs active:scale-95 transition-transform" onClick={onAccept}>قبول</Button>
          <Button size="sm" variant="outline" className="h-9 px-3 rounded-xl border-border/60 active:scale-95 transition-transform" onClick={onReject}>رفض</Button>
        </div>
      )}

      {/* Input area: text-base on mobile prevents iOS Safari zoom */}
      {!monitor && !loadError && !isLoading && conversationStatus !== 'rejected' && !isPendingForMe && (
        <div className="p-2.5 sm:p-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-border/60 bg-card/95 backdrop-blur-xl shrink-0">
          {!canSend ? (
            <p className="text-center text-xs text-muted-foreground py-2 font-medium bg-muted/30 rounded-xl border border-border/40">
              بانتظار قبول الطلب لإرسال المزيد من الرسائل
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <Input
                aria-label="نص الرسالة"
                maxLength={4000}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="اكتب رسالة..."
                className="flex-1 rounded-xl h-11 border-border/60 bg-background/90 focus-visible:ring-primary/20 text-base sm:text-sm px-3.5"
                disabled={isSending}
              />
              <Button
                size="icon"
                aria-label="إرسال الرسالة"
                onClick={sendMessage}
                disabled={!newMessage.trim() || isSending}
                className="h-11 w-11 shrink-0 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs active:scale-90 transition-transform"
              >
                {isSending ? <StatusMark status="running" /> : <Send aria-hidden="true" className="h-4 w-4" />}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
