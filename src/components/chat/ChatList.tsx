import { useState, useEffect } from 'react';
import { Search, MessageCircle, Clock, CheckCheck, User, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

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
  school_id?: string;
  [key: string]: any;
}

interface ChatListProps {
  conversations: Conversation[];
  currentUserId: string;
  selectedConversationId: string | null;
  onSelectConversation: (conv: Conversation) => void;
  onAcceptRequest?: (convId: string) => void;
  onRejectRequest?: (convId: string) => void;
  isLoading?: boolean;
}

export function ChatList({
  conversations,
  currentUserId,
  selectedConversationId,
  onSelectConversation,
  onAcceptRequest,
  onRejectRequest,
  isLoading,
}: ChatListProps) {
  const [search, setSearch] = useState('');

  const getOtherParticipant = (conv: Conversation) => {
    if (conv.participant_1_id === currentUserId) {
      return { name: conv.participant_2_name, type: conv.participant_2_type, id: conv.participant_2_id };
    }
    return { name: conv.participant_1_name, type: conv.participant_1_type, id: conv.participant_1_id };
  };

  const getRoleLabel = (type: string) => {
    switch (type) {
      case 'student': return 'طالب';
      case 'teacher': return 'معلم';
      case 'principal': return 'مدير';
      default: return type;
    }
  };

  const getRoleBadgeVariant = (type: string) => {
    switch (type) {
      case 'teacher': return 'success' as const;
      case 'principal': return 'default' as const;
      default: return 'secondary' as const;
    }
  };

  const pendingRequests = conversations.filter(c => c.status === 'pending' && c.initiated_by !== currentUserId);
  const activeConversations = conversations.filter(c => c.status === 'active' || (c.status === 'pending' && c.initiated_by === currentUserId));

  const filteredActive = (() => {
    if (!search.trim()) return activeConversations;
    const q = search.trim().toLowerCase();
    return activeConversations.filter(c => {
      const other = getOtherParticipant(c);
      return other.name.toLowerCase().includes(q);
    });
  })();

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    if (diff < 60000) return 'الآن';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}د`;
    if (diff < 86400000) return date.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    return date.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' });
  };

  return (
    <div className="flex flex-col h-full border-l border-border/60 bg-card/50">
      {/* Search header */}
      <div className="p-3 sm:p-3.5 border-b border-border/60">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="ابحث عن محادثة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pr-9 pl-8 h-10 sm:h-10 rounded-xl border-border/60 bg-background/80 focus-visible:ring-primary/20 text-base sm:text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-90 transition-transform"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <ScrollArea className="flex-1">
        {/* Pending requests */}
        {pendingRequests.length > 0 && (
          <div className="p-3 border-b border-border/60 bg-amber-500/5">
            <div className="flex items-center gap-2 px-1 mb-2.5">
              <Badge variant="destructive" className="h-5 min-w-[20px] text-[10px] rounded-full">{pendingRequests.length}</Badge>
              <p className="text-xs font-bold text-foreground">طلبات محادثة جديدة</p>
            </div>
            {pendingRequests.map(conv => {
              const other = getOtherParticipant(conv);
              return (
                <div key={conv.id} className="rounded-2xl border border-amber-500/30 bg-card/90 p-3 mb-2 shadow-2xs">
                  <div className="flex items-center gap-2.5 mb-2">
                    <Avatar className="h-10 w-10 rounded-xl border border-amber-500/20">
                      <AvatarFallback className="text-xs bg-amber-500/10 text-amber-600 font-bold rounded-xl">
                        {other.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate text-foreground">{other.name}</p>
                      <Badge variant={getRoleBadgeVariant(other.type)} className="text-[10px] h-4 rounded-md">
                        {getRoleLabel(other.type)}
                      </Badge>
                    </div>
                  </div>
                  {conv.last_message_text && (
                    <p className="text-xs text-muted-foreground mb-2.5 line-clamp-2 bg-muted/40 p-2 rounded-lg leading-relaxed">{conv.last_message_text}</p>
                  )}
                  <div className="flex gap-2">
                    <Button size="sm" className="flex-1 h-9 sm:h-7 text-xs rounded-xl font-semibold shadow-2xs active:scale-95 transition-transform" onClick={() => onAcceptRequest?.(conv.id)}>
                      قبول
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1 h-9 sm:h-7 text-xs rounded-xl border-border/60 active:scale-95 transition-transform" onClick={() => onRejectRequest?.(conv.id)}>
                      رفض
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active conversations - Note: pb-28 on mobile clears the docked MobileBottomNav */}
        <div className="p-2 sm:p-2.5 space-y-1.5 pb-28 sm:pb-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin h-7 w-7 border-2 border-primary border-t-transparent rounded-full" />
            </div>
          ) : filteredActive.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted/50 border border-border/40 mx-auto mb-3">
                <MessageCircle className="h-6 w-6 opacity-40" />
              </div>
              <p className="text-sm font-medium">لا توجد محادثات</p>
            </div>
          ) : (
            filteredActive
              .sort((a, b) => {
                const aTime = a.last_message_at || a.created_at;
                const bTime = b.last_message_at || b.created_at;
                return new Date(bTime).getTime() - new Date(aTime).getTime();
              })
              .map(conv => {
                const other = getOtherParticipant(conv);
                const isSelected = conv.id === selectedConversationId;
                const isPending = conv.status === 'pending';
                return (
                  <button
                    key={conv.id}
                    onClick={() => onSelectConversation(conv)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-2xl p-3 text-right transition-all duration-200 min-h-[64px] active:scale-[0.99] touch-manipulation',
                      isSelected
                        ? 'bg-primary/10 border border-primary/25 shadow-xs'
                        : 'hover:bg-muted/50 border border-transparent active:bg-muted/70'
                    )}
                  >
                    <Avatar className="h-11 w-11 shrink-0 rounded-2xl border border-border/40 shadow-2xs">
                      <AvatarFallback className={cn(
                        'text-sm font-bold rounded-2xl',
                        other.type === 'teacher' ? 'bg-success/10 text-success' :
                        other.type === 'principal' ? 'bg-primary/10 text-primary' :
                        'bg-muted'
                      )}>
                        {other.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-semibold truncate text-foreground">{other.name}</span>
                        <span className="text-[10px] text-muted-foreground font-mono-numbers shrink-0 mr-2">
                          {formatTime(conv.last_message_at || conv.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isPending && <Clock className="h-3 w-3 text-amber-500 shrink-0" />}
                        <p className="text-xs text-muted-foreground truncate font-normal leading-normal">
                          {isPending ? 'بانتظار القبول...' : conv.last_message_text || 'ابدأ المحادثة'}
                        </p>
                      </div>
                    </div>
                    {(conv.unread_count ?? 0) > 0 && (
                      <Badge variant="destructive" className="h-5 min-w-[20px] text-[10px] rounded-full shrink-0 shadow-2xs font-semibold">
                        {conv.unread_count}
                      </Badge>
                    )}
                  </button>
                );
              })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
