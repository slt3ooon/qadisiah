REVOKE EXECUTE ON FUNCTION public.validate_conversation_creation(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_conversation_creation(uuid, uuid, text) TO authenticated;