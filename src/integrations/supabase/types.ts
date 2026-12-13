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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          balance: number
          book_id: string
          created_at: string
          id: string
          name: string
          type: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          book_id: string
          created_at?: string
          id?: string
          name: string
          type: string
        }
        Update: {
          balance?: number
          book_id?: string
          created_at?: string
          id?: string
          name?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      books: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          icon: string
          id: string
          name: string
          sort_order: number | null
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon: string
          id?: string
          name: string
          sort_order?: number | null
          type?: string
        }
        Update: {
          created_at?: string
          icon?: string
          id?: string
          name?: string
          sort_order?: number | null
          type?: string
        }
        Relationships: []
      }
      event_config: {
        Row: {
          birthday_date: string
          created_at: string
          event_key: string
          gift_close_date: string
          gift_open_date: string
          id: string
          letter_content: string | null
          letter_date: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birthday_date: string
          created_at?: string
          event_key: string
          gift_close_date: string
          gift_open_date: string
          id?: string
          letter_content?: string | null
          letter_date: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          birthday_date?: string
          created_at?: string
          event_key?: string
          gift_close_date?: string
          gift_open_date?: string
          id?: string
          letter_content?: string | null
          letter_date?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      gift_categories: {
        Row: {
          created_at: string
          display_order: number
          event_key: string
          icon: string | null
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          event_key?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number
          event_key?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      gift_items: {
        Row: {
          category_id: string
          created_at: string
          description: string | null
          display_order: number
          id: string
          image_url: string | null
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "gift_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_selections: {
        Row: {
          category_id: string
          created_at: string
          event_key: string
          gift_item_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          event_key?: string
          gift_item_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          event_key?: string
          gift_item_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_selections_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "gift_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_selections_gift_item_id_fkey"
            columns: ["gift_item_id"]
            isOneToOne: false
            referencedRelation: "gift_items"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          book_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          book_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          book_id: string
          category_id: string
          created_at: string
          date: string
          description: string | null
          id: string
          member_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          book_id: string
          category_id: string
          created_at?: string
          date: string
          description?: string | null
          id?: string
          member_id: string
          type: string
        }
        Update: {
          account_id?: string
          amount?: number
          book_id?: string
          category_id?: string
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          member_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_transactions: {
        Row: {
          amount: number
          book_id: string
          created_at: string
          date: string
          description: string | null
          from_account_id: string
          id: string
          member_id: string
          to_account_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          book_id: string
          created_at?: string
          date: string
          description?: string | null
          from_account_id: string
          id?: string
          member_id: string
          to_account_id: string
        }
        Update: {
          amount?: number
          book_id?: string
          created_at?: string
          date?: string
          description?: string | null
          from_account_id?: string
          id?: string
          member_id?: string
          to_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_transactions_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_transactions_from_account_id_fkey"
            columns: ["from_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_booking_items: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          trip_item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          trip_item_id: string
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          trip_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_booking_items_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "trip_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_booking_items_trip_item_id_fkey"
            columns: ["trip_item_id"]
            isOneToOne: false
            referencedRelation: "trip_items"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_bookings: {
        Row: {
          booking_date: string | null
          category: string
          created_at: string
          expected_deposit_amount: number | null
          id: string
          name: string
          notes: string | null
          payment_arrangement: string
          receipt_url: string | null
          reference_number: string | null
          supplier: string | null
          total_price: number
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_date?: string | null
          category?: string
          created_at?: string
          expected_deposit_amount?: number | null
          id?: string
          name: string
          notes?: string | null
          payment_arrangement?: string
          receipt_url?: string | null
          reference_number?: string | null
          supplier?: string | null
          total_price?: number
          trip_id: string
          updated_at?: string
        }
        Update: {
          booking_date?: string | null
          category?: string
          created_at?: string
          expected_deposit_amount?: number | null
          id?: string
          name?: string
          notes?: string | null
          payment_arrangement?: string
          receipt_url?: string | null
          reference_number?: string | null
          supplier?: string | null
          total_price?: number
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_bookings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_days: {
        Row: {
          created_at: string
          date: string
          id: string
          notes: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_days_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_destinations: {
        Row: {
          created_at: string
          end_date: string
          id: string
          name: string
          sort_order: number
          start_date: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          name: string
          sort_order?: number
          start_date: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          name?: string
          sort_order?: number
          start_date?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_destinations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_items: {
        Row: {
          address: string | null
          category: string
          created_at: string
          end_date: string | null
          end_time: string | null
          id: string
          latitude: number | null
          location: string | null
          longitude: number | null
          name: string
          notes: string | null
          sort_order: number
          start_time: string | null
          trip_day_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string
          created_at?: string
          end_date?: string | null
          end_time?: string | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          name: string
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          trip_day_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          category?: string
          created_at?: string
          end_date?: string | null
          end_time?: string | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          name?: string
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          trip_day_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_items_trip_day_id_fkey"
            columns: ["trip_day_id"]
            isOneToOne: false
            referencedRelation: "trip_days"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_preparations: {
        Row: {
          created_at: string
          due_date: string | null
          id: string
          is_complete: boolean
          notes: string | null
          sort_order: number
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_date?: string | null
          id?: string
          is_complete?: boolean
          notes?: string | null
          sort_order?: number
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          id?: string
          is_complete?: boolean
          notes?: string | null
          sort_order?: number
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_preparations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_transactions: {
        Row: {
          booking_id: string | null
          created_at: string
          id: string
          payment_stage: string | null
          transaction_id: string
          trip_id: string
          trip_item_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          id?: string
          payment_stage?: string | null
          transaction_id: string
          trip_id: string
          trip_item_id?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          id?: string
          payment_stage?: string | null
          transaction_id?: string
          trip_id?: string
          trip_item_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "trip_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_transactions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: true
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_transactions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_transactions_trip_item_id_fkey"
            columns: ["trip_item_id"]
            isOneToOne: false
            referencedRelation: "trip_items"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          archived_at: string | null
          budget: number | null
          created_at: string
          description: string | null
          destination: string
          end_date: string
          id: string
          name: string
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          budget?: number | null
          created_at?: string
          description?: string | null
          destination: string
          end_date: string
          id?: string
          name: string
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          budget?: number | null
          created_at?: string
          description?: string | null
          destination?: string
          end_date?: string
          id?: string
          name?: string
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_transaction: {
        Args: {
          p_book_id: string
          p_amount: number
          p_type: string
          p_category_id: string
          p_account_id: string
          p_member_id: string
          p_date: string
          p_description: string
        }
        Returns: string
      }
      create_transfer: {
        Args: {
          p_book_id: string
          p_amount: number
          p_from_account_id: string
          p_to_account_id: string
          p_member_id: string
          p_date: string
          p_description: string
        }
        Returns: string
      }
      decrement_balance: {
        Args: { account_id_param: string; amount_param: number }
        Returns: number
      }
      delete_transaction: {
        Args: { p_book_id: string; p_transaction_id: string }
        Returns: string
      }
      delete_transfer: {
        Args: { p_book_id: string; p_transfer_id: string }
        Returns: string
      }
      increment_balance: {
        Args: { account_id_param: string; amount_param: number }
        Returns: number
      }
      update_transaction: {
        Args: {
          p_book_id: string
          p_transaction_id: string
          p_amount: number
          p_type: string
          p_category_id: string
          p_account_id: string
          p_member_id: string
          p_date: string
          p_description: string
        }
        Returns: string
      }
      update_transfer: {
        Args: {
          p_book_id: string
          p_transfer_id: string
          p_amount: number
          p_from_account_id: string
          p_to_account_id: string
          p_member_id: string
          p_date: string
          p_description: string
        }
        Returns: string
      }
      user_owns_book: { Args: { book_id_param: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
