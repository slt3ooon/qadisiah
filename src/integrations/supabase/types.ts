export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_custom_items: {
        Row: {
          author_id: string
          author_name: string
          content: string | null
          created_at: string
          file_name: string | null
          file_url: string | null
          id: string
          images: Json | null
          school_id: string
          section_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          images?: Json | null
          school_id: string
          section_id: string
          title: string
        }
        Update: {
          author_id?: string
          author_name?: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          images?: Json | null
          school_id?: string
          section_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_custom_items_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_custom_items_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_custom_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "activity_custom_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_custom_sections: {
        Row: {
          author_id: string
          created_at: string
          id: string
          name: string
          school_id: string
          section_type: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          name: string
          school_id: string
          section_type?: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          name?: string
          school_id?: string
          section_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_custom_sections_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_custom_sections_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_plans: {
        Row: {
          author_id: string
          author_name: string
          content: string | null
          created_at: string
          file_name: string | null
          file_url: string | null
          id: string
          school_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          school_id: string
          title: string
        }
        Update: {
          author_id?: string
          author_name?: string
          content?: string | null
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          school_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_plans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_plans_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_programs: {
        Row: {
          author_id: string
          author_name: string
          content: string
          created_at: string
          id: string
          images: Json | null
          school_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          content: string
          created_at?: string
          id?: string
          images?: Json | null
          school_id: string
          title: string
        }
        Update: {
          author_id?: string
          author_name?: string
          content?: string
          created_at?: string
          id?: string
          images?: Json | null
          school_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_programs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_programs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          attachments: Json | null
          author_id: string
          author_name: string
          author_position: string | null
          content: string
          created_at: string
          id: string
          school_id: string
          target_audience: string
          title: string
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          author_id: string
          author_name: string
          author_position?: string | null
          content: string
          created_at?: string
          id?: string
          school_id: string
          target_audience?: string
          title: string
        }
        Update: {
          attachments?: Json | null
          author_id?: string
          author_name?: string
          author_position?: string | null
          content?: string
          created_at?: string
          id?: string
          school_id?: string
          target_audience?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          created_at: string
          date: string
          id: string
          notes: string | null
          status: string
          student_id: string
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          status: string
          student_id: string
          teacher_id?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          status?: string
          student_id?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_settings: {
        Row: {
          created_at: string
          dms_disabled: boolean
          require_approval: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dms_disabled?: boolean
          require_approval?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dms_disabled?: boolean
          require_approval?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          initiated_by: string
          last_message_at: string | null
          last_message_text: string | null
          participant_1_id: string
          participant_1_name: string
          participant_1_type: string
          participant_2_id: string
          participant_2_name: string
          participant_2_type: string
          school_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          initiated_by: string
          last_message_at?: string | null
          last_message_text?: string | null
          participant_1_id: string
          participant_1_name: string
          participant_1_type: string
          participant_2_id: string
          participant_2_name: string
          participant_2_type: string
          school_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          initiated_by?: string
          last_message_at?: string | null
          last_message_text?: string | null
          participant_1_id?: string
          participant_1_name?: string
          participant_1_type?: string
          participant_2_id?: string
          participant_2_name?: string
          participant_2_type?: string
          school_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      grade_components: {
        Row: {
          created_at: string
          id: string
          max_grade: number
          name: string
          school_level: string
          sort_order: number
          subjects: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max_grade?: number
          name: string
          school_level: string
          sort_order?: number
          subjects?: string[] | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          max_grade?: number
          name?: string
          school_level?: string
          sort_order?: number
          subjects?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      grade_records: {
        Row: {
          adjustment: number
          created_at: string
          current_grade: number
          date: string
          id: string
          max_grade: number
          notes: string | null
          original_grade: number
          reason: string | null
          student_id: string
          subject: string
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          adjustment?: number
          created_at?: string
          current_grade: number
          date?: string
          id?: string
          max_grade?: number
          notes?: string | null
          original_grade: number
          reason?: string | null
          student_id: string
          subject: string
          teacher_id?: string | null
        }
        Update: {
          adjustment?: number
          created_at?: string
          current_grade?: number
          date?: string
          id?: string
          max_grade?: number
          notes?: string | null
          original_grade?: number
          reason?: string | null
          student_id?: string
          subject?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grade_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grade_records_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_read: boolean
          message_type: string
          sender_id: string
          sender_name: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_type?: string
          sender_id: string
          sender_name: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_type?: string
          sender_id?: string
          sender_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          metadata: Json | null
          school_id: string
          student_id: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          metadata?: Json | null
          school_id: string
          student_id: string
          title: string
          type?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: Json | null
          school_id?: string
          student_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      outstanding_categories: {
        Row: {
          author_id: string
          created_at: string
          id: string
          name: string
          school_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          name: string
          school_id: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outstanding_categories_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outstanding_categories_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      outstanding_entries: {
        Row: {
          category_id: string
          created_at: string
          id: string
          school_id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          school_id: string
          student_name: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          school_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "outstanding_entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "outstanding_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outstanding_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outstanding_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          national_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          national_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          national_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          attempts: number
          blocked_until: string | null
          created_at: string
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          blocked_until?: string | null
          created_at?: string
          key: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          blocked_until?: string | null
          created_at?: string
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      school_settings: {
        Row: {
          key: string
          school_id: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          school_id: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          school_id?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "school_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          code: string
          created_at: string
          id: string
          invite_link_password_hash: string | null
          monthly_tests_url: string | null
          name: string
          school_level: string
          teacher_invite_token: string
          teacher_invite_token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          invite_link_password_hash?: string | null
          monthly_tests_url?: string | null
          name: string
          school_level?: string
          teacher_invite_token?: string
          teacher_invite_token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          invite_link_password_hash?: string | null
          monthly_tests_url?: string | null
          name?: string
          school_level?: string
          teacher_invite_token?: string
          teacher_invite_token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      student_credentials: {
        Row: {
          created_at: string
          password_hash: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          password_hash: string
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          password_hash?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_credentials_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          class: string
          created_at: string
          full_name: string
          grade: string
          id: string
          national_id: string
          school_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          class: string
          created_at?: string
          full_name: string
          grade: string
          id?: string
          national_id: string
          school_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          class?: string
          created_at?: string
          full_name?: string
          grade?: string
          id?: string
          national_id?: string
          school_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      teachers: {
        Row: {
          classes: string[] | null
          created_at: string
          full_name: string
          id: string
          is_approved: boolean | null
          national_id: string
          position: string | null
          school_id: string
          subjects: string[] | null
          teaching_pairs: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          classes?: string[] | null
          created_at?: string
          full_name: string
          id?: string
          is_approved?: boolean | null
          national_id: string
          position?: string | null
          school_id: string
          subjects?: string[] | null
          teaching_pairs?: Json | null
          updated_at?: string
        }
        Update: {
          classes?: string[] | null
          created_at?: string
          full_name?: string
          id?: string
          is_approved?: boolean | null
          national_id?: string
          position?: string | null
          school_id?: string
          subjects?: string[] | null
          teaching_pairs?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["user_role"]
          school_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          school_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      schools_public: {
        Row: {
          code: string | null
          created_at: string | null
          id: string | null
          name: string | null
          school_level: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          school_level?: string | null
          updated_at?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          school_level?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_delete_school: { Args: { p_school_id: string }; Returns: Json }
      admin_get_schools: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          created_at: string
          id: string
          name: string
          principal_name: string
          principal_user_id: string
          school_level: string
          student_count: number
          teacher_count: number
        }[]
      }
      admin_reset_principal_password: {
        Args: { p_new_password: string; p_school_id: string }
        Returns: Json
      }
      consume_rate_limit: {
        Args: {
          p_block_seconds: number
          p_key: string
          p_max_attempts: number
          p_reset?: boolean
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          retry_after: number
        }[]
      }
      get_chat_permissions: {
        Args: { _user_id: string }
        Returns: {
          dms_disabled: boolean
          require_approval: boolean
        }[]
      }
      get_my_password_hash: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_school_invite_info: {
        Args: { _school_id: string }
        Returns: {
          expires_at: string
          has_password: boolean
          teacher_invite_token: string
        }[]
      }
      get_system_holidays: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_id_by_national_id: {
        Args: { _national_id: string }
        Returns: string
      }
      get_user_school_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["user_role"]
          _user_id: string
        }
        Returns: boolean
      }
      refresh_teacher_invite_token: {
        Args: { _school_id: string }
        Returns: string
      }
      reset_student_password: {
        Args: {
          p_new_password?: string
          p_password_hash: string
          p_student_id: string
        }
        Returns: Json
      }
      reset_teacher_password: {
        Args: { p_new_password: string; p_teacher_id: string }
        Returns: Json
      }
      resolve_participant_name: {
        Args: { _fallback: string; _user_id: string }
        Returns: string
      }
      save_system_holidays: { Args: { p_holidays: Json }; Returns: Json }
      student_change_password: {
        Args: {
          p_new_hash: string
          p_new_password: string
          p_old_password: string
        }
        Returns: Json
      }
      validate_conversation_creation: {
        Args: { _initiator: string; _status: string; _target: string }
        Returns: boolean
      }
      validate_teacher_assignment: {
        Args: {
          _student_id: string
          _subject?: string
          _teacher_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      user_role: "admin" | "principal" | "teacher" | "student"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      user_role: ["admin", "principal", "teacher", "student"],
    },
  },
} as const
