
-- Conversations table for 1-to-1 chats
CREATE TABLE public.conversations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL,
  participant_1_id UUID NOT NULL,
  participant_1_type TEXT NOT NULL, -- 'student', 'teacher', 'principal'
  participant_1_name TEXT NOT NULL,
  participant_2_id UUID NOT NULL,
  participant_2_type TEXT NOT NULL,
  participant_2_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'pending', 'active', 'rejected'
  initiated_by UUID NOT NULL, -- who started the conversation
  last_message_text TEXT,
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(participant_1_id, participant_2_id)
);

-- Messages table
CREATE TABLE public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  sender_name TEXT NOT NULL,
  content TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'text', -- 'text' for now, 'voice', 'file' later
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;

-- Conversations RLS: participants can see their own conversations
CREATE POLICY "Users can view own conversations"
ON public.conversations FOR SELECT
TO authenticated
USING (
  participant_1_id = auth.uid() OR participant_2_id = auth.uid()
);

-- Principals can view all conversations in their school (monitoring)
CREATE POLICY "Principals can view all school conversations"
ON public.conversations FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'principal'::user_role) AND school_id = get_user_school_id(auth.uid())
);

-- Users can create conversations
CREATE POLICY "Users can create conversations"
ON public.conversations FOR INSERT
TO authenticated
WITH CHECK (
  (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
  AND school_id = get_user_school_id(auth.uid())
);

-- Users can update conversations they are part of (for status changes, last_message)
CREATE POLICY "Users can update own conversations"
ON public.conversations FOR UPDATE
TO authenticated
USING (
  participant_1_id = auth.uid() OR participant_2_id = auth.uid()
);

-- Messages RLS: conversation participants can view messages
CREATE POLICY "Users can view conversation messages"
ON public.messages FOR SELECT
TO authenticated
USING (
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE participant_1_id = auth.uid() OR participant_2_id = auth.uid()
  )
);

-- Principals can view all messages in their school
CREATE POLICY "Principals can view all school messages"
ON public.messages FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'principal'::user_role) AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE school_id = get_user_school_id(auth.uid())
  )
);

-- Users can send messages to conversations they participate in
CREATE POLICY "Users can send messages"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid() AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE (participant_1_id = auth.uid() OR participant_2_id = auth.uid())
      AND status = 'active'
  )
);

-- Users can update their own messages (mark as read)
CREATE POLICY "Users can update messages"
ON public.messages FOR UPDATE
TO authenticated
USING (
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE participant_1_id = auth.uid() OR participant_2_id = auth.uid()
  )
);

-- Allow sending first message in pending conversations (for chat requests)
CREATE POLICY "Users can send request message"
ON public.messages FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid() AND
  conversation_id IN (
    SELECT id FROM public.conversations
    WHERE initiated_by = auth.uid() AND status = 'pending'
  )
);
