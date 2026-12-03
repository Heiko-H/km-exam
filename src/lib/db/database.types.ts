
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "public": {
          Tables: {
            "candidate_examiners": {
                  Row: {
                    "candidate_id": string,"event_id": string,"examiner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"event_id": string,"examiner_id": string
                  }
                  Update: {
                    "candidate_id"?: string,"event_id"?: string,"examiner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "candidate_examiners_candidate_id_event_id_fkey"
      columns: ["candidate_id","event_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "candidate_examiners_examiner_id_fkey"
      columns: ["examiner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"candidate_levels": {
                  Row: {
                    "candidate_id": string,"event_id": string,"level": string
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"event_id": string,"level": string
                  }
                  Update: {
                    "candidate_id"?: string,"event_id"?: string,"level"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "candidate_levels_candidate_id_event_id_fkey"
      columns: ["candidate_id","event_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "candidate_levels_level_tag_fkey"
      columns: ["level"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    }
                  ]
                },"candidates": {
                  Row: {
                    "cancelled": boolean,"email": string | null,"event_id": string,"id": string,"modification_date": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled"?: boolean,"email"?: string | null,"event_id": string,"id": string,"modification_date": string,"name": string
                  }
                  Update: {
                    "cancelled"?: boolean,"email"?: string | null,"event_id"?: string,"id"?: string,"modification_date"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "candidates_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "exam_events"
      referencedColumns: ["id"]
    }
                  ]
                },"evaluations": {
                  Row: {
                    "candidate_id": string,"event_id": string,"exam_id": string,"examiner_id": string,"general_note": string | null,"modification_date": string,"passed": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"event_id": string,"exam_id": string,"examiner_id": string,"general_note"?: string | null,"modification_date": string,"passed"?: boolean | null
                  }
                  Update: {
                    "candidate_id"?: string,"event_id"?: string,"exam_id"?: string,"examiner_id"?: string,"general_note"?: string | null,"modification_date"?: string,"passed"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "evaluations_candidate_id_event_id_fkey"
      columns: ["candidate_id","event_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "evaluations_exam_id_event_id_fkey"
      columns: ["exam_id","event_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id","event_id"]
    }
                  ]
                },"exam_event_examiners": {
                  Row: {
                    "event_id": string,"examiner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"examiner_id": string
                  }
                  Update: {
                    "event_id"?: string,"examiner_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_event_examiners_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "exam_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_event_examiners_examiner_id_fkey"
      columns: ["examiner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_events": {
                  Row: {
                    "archived": boolean,"created_by": string,"details": string | null,"exam_date": string,"id": string,"location": string,"modification_date": string,"start_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_by": string,"details"?: string | null,"exam_date": string,"id": string,"location": string,"modification_date": string,"start_time": string
                  }
                  Update: {
                    "archived"?: boolean,"created_by"?: string,"details"?: string | null,"exam_date"?: string,"id"?: string,"location"?: string,"modification_date"?: string,"start_time"?: string
                  }
                  Relationships: [
                    
                  ]
                },"exam_techniques": {
                  Row: {
                    "event_id": string,"exam_id": string,"order_index": number,"technique_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"exam_id": string,"order_index": number,"technique_id": string
                  }
                  Update: {
                    "event_id"?: string,"exam_id"?: string,"order_index"?: number,"technique_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_techniques_exam_id_event_id_fkey"
      columns: ["exam_id","event_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "exam_techniques_technique_id_fkey"
      columns: ["technique_id"]
isOneToOne: false
      referencedRelation: "techniques"
      referencedColumns: ["id"]
    }
                  ]
                },"exams": {
                  Row: {
                    "event_id": string,"id": string,"kind": string,"level": string | null,"modification_date": string,"name": string,"random_config": Json | null,"seed_number": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"id": string,"kind": string,"level": string | null,"modification_date": string,"name": string,"random_config"?: Json | null,"seed_number"?: number | null
                  }
                  Update: {
                    "event_id"?: string,"id"?: string,"kind"?: string,"level"?: string | null,"modification_date"?: string,"name"?: string,"random_config"?: Json | null,"seed_number"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exams_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "exam_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exams_level_tag_fkey"
      columns: ["level"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "code": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"sort"?: number
                  }
                  Update: {
                    "code"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "country": string,"details": string | null,"email": string,"id": string,"modification_date": string,"name": string,"shortcode": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country": string,"details"?: string | null,"email": string,"id": string,"modification_date": string,"name": string,"shortcode": string
                  }
                  Update: {
                    "country"?: string,"details"?: string | null,"email"?: string,"id"?: string,"modification_date"?: string,"name"?: string,"shortcode"?: string
                  }
                  Relationships: [
                    
                  ]
                },"role_permissions": {
                  Row: {
                    "permission": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission": string,"role_id": string
                  }
                  Update: {
                    "permission"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_fkey"
      columns: ["permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "description": string | null,"id": string,"is_default": boolean,"modification_date": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"id"?: string,"is_default"?: boolean,"modification_date"?: string,"name": string
                  }
                  Update: {
                    "description"?: string | null,"id"?: string,"is_default"?: boolean,"modification_date"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tag_translations": {
                  Row: {
                    "language": string,"tag_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "language": string,"tag_id": string,"title": string
                  }
                  Update: {
                    "language"?: string,"tag_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tag_translations_tag_id_fkey"
      columns: ["tag_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    }
                  ]
                },"tags": {
                  Row: {
                    "id": string,"is_exam_level": boolean,"is_general_task": boolean,"modification_date": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"is_exam_level"?: boolean,"is_general_task"?: boolean,"modification_date": string,"title": string
                  }
                  Update: {
                    "id"?: string,"is_exam_level"?: boolean,"is_general_task"?: boolean,"modification_date"?: string,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"task_evaluations": {
                  Row: {
                    "candidate_id": string,"event_id": string,"exam_id": string,"examiner_id": string,"modification_date": string,"note": string | null,"passed": boolean,"rating_conditioning": number | null,"rating_reflexes": number | null,"rating_stability": number | null,"rating_technique": number | null,"repeated": boolean,"technique_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"event_id": string,"exam_id": string,"examiner_id": string,"modification_date": string,"note"?: string | null,"passed"?: boolean,"rating_conditioning"?: number | null,"rating_reflexes"?: number | null,"rating_stability"?: number | null,"rating_technique"?: number | null,"repeated"?: boolean,"technique_id": string
                  }
                  Update: {
                    "candidate_id"?: string,"event_id"?: string,"exam_id"?: string,"examiner_id"?: string,"modification_date"?: string,"note"?: string | null,"passed"?: boolean,"rating_conditioning"?: number | null,"rating_reflexes"?: number | null,"rating_stability"?: number | null,"rating_technique"?: number | null,"repeated"?: boolean,"technique_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_evaluations_exam_id_candidate_id_examiner_id_event_id_fkey"
      columns: ["exam_id","candidate_id","examiner_id","event_id"]
isOneToOne: false
      referencedRelation: "evaluations"
      referencedColumns: ["exam_id","candidate_id","examiner_id","event_id"]
    },{
      foreignKeyName: "task_evaluations_technique_id_fkey"
      columns: ["technique_id"]
isOneToOne: false
      referencedRelation: "techniques"
      referencedColumns: ["id"]
    }
                  ]
                },"technique_tags": {
                  Row: {
                    "tag_id": string,"technique_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "tag_id": string,"technique_id": string
                  }
                  Update: {
                    "tag_id"?: string,"technique_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "technique_tags_tag_id_fkey"
      columns: ["tag_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "technique_tags_technique_id_fkey"
      columns: ["technique_id"]
isOneToOne: false
      referencedRelation: "techniques"
      referencedColumns: ["id"]
    }
                  ]
                },"technique_translations": {
                  Row: {
                    "details_html": string | null,"language": string,"teaser": string | null,"technique_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "details_html"?: string | null,"language": string,"teaser"?: string | null,"technique_id": string,"title": string
                  }
                  Update: {
                    "details_html"?: string | null,"language"?: string,"teaser"?: string | null,"technique_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "technique_translations_technique_id_fkey"
      columns: ["technique_id"]
isOneToOne: false
      referencedRelation: "techniques"
      referencedColumns: ["id"]
    }
                  ]
                },"techniques": {
                  Row: {
                    "details_html": string | null,"id": string,"modification_date": string,"teaser": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "details_html"?: string | null,"id": string,"modification_date": string,"teaser"?: string | null,"title": string
                  }
                  Update: {
                    "details_html"?: string | null,"id"?: string,"modification_date"?: string,"teaser"?: string | null,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_permissions": {
                  Row: {
                    "permission": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission": string,"user_id": string
                  }
                  Update: {
                    "permission"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_permissions_permission_fkey"
      columns: ["permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "user_permissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "role_id": string,"user_id": string
                  }
                  Update: {
                    "role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "can_access_event":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"can_read_event":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"create_profile_for_user":
{ Args: { "p_email": string,"p_id": string,"p_meta": Json }; Returns: undefined
                           },
"current_examiner_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"effective_permissions":
{ Args: { "p_user_id"?: string }; Returns: (string)[]
                           },
"has_permission":
{ Args: { "p_code": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin_user":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"save_evaluation":
{ Args: { "payload": Json }; Returns: undefined
                           },
"save_exam_event":
{ Args: { "payload": Json }; Returns: undefined
                           },
"unique_profile_shortcode":
{ Args: { "p_name": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
