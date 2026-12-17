export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      memories: {
        Row: {
          id: string
          user_id: string
          title: string
          created_at: string
          updated_at: string
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          paid_at: string | null
          theme: string
          share_to_universe: boolean
          /** Creator's language. Reaction notifications to the owner are rendered in it. */
          locale: string
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_content: string | null
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          created_at?: string
          updated_at?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          paid_at?: string | null
          theme?: string
          share_to_universe?: boolean
          locale?: string
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          created_at?: string
          updated_at?: string
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          paid_at?: string | null
          theme?: string
          share_to_universe?: boolean
          locale?: string
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
        }
        Relationships: []
      }
      stories: {
        Row: {
          id: string
          memory_id: string
          type: string
          priority: number
          title: string | null
          content: Json
          created_at: string
        }
        Insert: {
          id?: string
          memory_id: string
          type: string
          priority: number
          title?: string | null
          content?: Json
          created_at?: string
        }
        Update: {
          id?: string
          memory_id?: string
          type?: string
          priority?: number
          title?: string | null
          content?: Json
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stories_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      user_referrals: {
        Row: {
          id: string
          user_id: string
          referral_code: string
          referred_by: string | null
          has_used_referral_discount: boolean
          paid_referral_count: number
          pending_discount_claims: number
          total_discounts_claimed: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          referral_code: string
          referred_by?: string | null
          has_used_referral_discount?: boolean
          paid_referral_count?: number
          pending_discount_claims?: number
          total_discounts_claimed?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          referral_code?: string
          referred_by?: string | null
          has_used_referral_discount?: boolean
          paid_referral_count?: number
          pending_discount_claims?: number
          total_discounts_claimed?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_referrals_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_referrals_referred_by_fkey"
            columns: ["referred_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      referral_conversions: {
        Row: {
          id: string
          referrer_id: string
          referred_id: string
          memory_id: string
          converted_at: string
          discount_claimed: boolean
          claimed_at: string | null
        }
        Insert: {
          id?: string
          referrer_id: string
          referred_id: string
          memory_id: string
          converted_at?: string
          discount_claimed?: boolean
          claimed_at?: string | null
        }
        Update: {
          id?: string
          referrer_id?: string
          referred_id?: string
          memory_id?: string
          converted_at?: string
          discount_claimed?: boolean
          claimed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_conversions_referrer_id_fkey"
            columns: ["referrer_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_conversions_referred_id_fkey"
            columns: ["referred_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_conversions_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      credit_packages: {
        Row: {
          id: string
          name: string
          credits: number
          price_thb: number
          price_satang: number
          discount_percent: number
          is_popular: boolean
          is_active: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          credits: number
          price_thb: number
          price_satang: number
          discount_percent?: number
          is_popular?: boolean
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          credits?: number
          price_thb?: number
          price_satang?: number
          discount_percent?: number
          is_popular?: boolean
          is_active?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_credits: {
        Row: {
          id: string
          user_id: string
          balance: number
          total_purchased: number
          total_used: number
          push_credits_claimed: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          balance?: number
          total_purchased?: number
          total_used?: number
          push_credits_claimed?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          balance?: number
          total_purchased?: number
          total_used?: number
          push_credits_claimed?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_credits_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      credit_transactions: {
        Row: {
          id: string
          user_id: string
          type: string
          amount: number
          balance_after: number
          package_id: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          memory_id: string | null
          description: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          amount: number
          balance_after: number
          package_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          memory_id?: string | null
          description?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          amount?: number
          balance_after?: number
          package_id?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          memory_id?: string | null
          description?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_package_id_fkey"
            columns: ["package_id"]
            referencedRelation: "credit_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      app_sessions: {
        Row: {
          id: string
          user_id: string
          started_at: string
          last_event_at: string
          duration_seconds: number
          page_views: number
          locale: string | null
          is_pwa: boolean
          created_at: string
        }
        Insert: {
          id: string
          user_id: string
          started_at?: string
          last_event_at?: string
          duration_seconds?: number
          page_views?: number
          locale?: string | null
          is_pwa?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          started_at?: string
          last_event_at?: string
          duration_seconds?: number
          page_views?: number
          locale?: string | null
          is_pwa?: boolean
          created_at?: string
        }
        Relationships: []
      }
      payment_reports: {
        Row: {
          id: string
          memory_id: string
          user_id: string
          slip_path: string
          status: 'open' | 'unlocked' | 'not_found'
          stripe_check: Json
          admin_note: string | null
          created_at: string
          resolved_at: string | null
        }
        Insert: {
          id?: string
          memory_id: string
          user_id: string
          slip_path: string
          status?: 'open' | 'unlocked' | 'not_found'
          stripe_check?: Json
          admin_note?: string | null
          created_at?: string
          resolved_at?: string | null
        }
        Update: {
          id?: string
          memory_id?: string
          user_id?: string
          slip_path?: string
          status?: 'open' | 'unlocked' | 'not_found'
          stripe_check?: Json
          admin_note?: string | null
          created_at?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'payment_reports_memory_id_fkey'
            columns: ['memory_id']
            isOneToOne: false
            referencedRelation: 'memories'
            referencedColumns: ['id']
          }
        ]
      }
      checkout_failures: {
        Row: {
          id: number
          stripe_event_id: string
          checkout_session_id: string
          outcome: 'async_payment_failed' | 'expired'
          purchase_type: string
          memory_id: string | null
          user_id: string | null
          payment_method: string | null
          failure_code: string | null
          failure_message: string | null
          amount_total: number | null
          currency: string | null
          locale: string | null
          session_created_at: string | null
          created_at: string
        }
        Insert: {
          id?: number
          stripe_event_id: string
          checkout_session_id: string
          outcome: 'async_payment_failed' | 'expired'
          purchase_type?: string
          memory_id?: string | null
          user_id?: string | null
          payment_method?: string | null
          failure_code?: string | null
          failure_message?: string | null
          amount_total?: number | null
          currency?: string | null
          locale?: string | null
          session_created_at?: string | null
          created_at?: string
        }
        Update: {
          id?: number
          stripe_event_id?: string
          checkout_session_id?: string
          outcome?: 'async_payment_failed' | 'expired'
          purchase_type?: string
          memory_id?: string | null
          user_id?: string | null
          payment_method?: string | null
          failure_code?: string | null
          failure_message?: string | null
          amount_total?: number | null
          currency?: string | null
          locale?: string | null
          session_created_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      cartoon_generations: {
        Row: {
          id: string
          user_id: string
          original_image_url: string | null
          cartoon_image_url: string | null
          credits_used: number
          prompt: string | null
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          original_image_url?: string | null
          cartoon_image_url?: string | null
          credits_used?: number
          prompt?: string | null
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          original_image_url?: string | null
          cartoon_image_url?: string | null
          credits_used?: number
          prompt?: string | null
          status?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cartoon_generations_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      referral_claims: {
        Row: {
          id: string
          user_id: string
          user_email: string
          amount: number
          payment_method: string
          payment_info: string
          bank_name: string | null
          account_name: string | null
          status: string
          admin_note: string | null
          created_at: string
          processed_at: string | null
          slip_url: string | null
        }
        Insert: {
          id?: string
          user_id: string
          user_email: string
          amount?: number
          payment_method: string
          payment_info: string
          bank_name?: string | null
          account_name?: string | null
          status?: string
          admin_note?: string | null
          created_at?: string
          processed_at?: string | null
          slip_url?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          user_email?: string
          amount?: number
          payment_method?: string
          payment_info?: string
          bank_name?: string | null
          account_name?: string | null
          status?: string
          admin_note?: string | null
          created_at?: string
          processed_at?: string | null
          slip_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_claims_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      pwa_installs: {
        Row: {
          id: string
          device_id: string
          user_id: string | null
          platform: string | null
          installed_at: string
          last_seen_at: string
          created_at: string
        }
        Insert: {
          id?: string
          device_id: string
          user_id?: string | null
          platform?: string | null
          installed_at?: string
          last_seen_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          device_id?: string
          user_id?: string | null
          platform?: string | null
          installed_at?: string
          last_seen_at?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pwa_installs_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      memory_views: {
        Row: {
          id: string
          memory_id: string
          viewer_id: string
          is_owner: boolean
          stories_total: number
          max_story_reached: number
          completed: boolean
          duration_seconds: number
          started_at: string
          last_event_at: string
          created_at: string
        }
        Insert: {
          id?: string
          memory_id: string
          viewer_id: string
          is_owner?: boolean
          stories_total?: number
          max_story_reached?: number
          completed?: boolean
          duration_seconds?: number
          started_at?: string
          last_event_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          memory_id?: string
          viewer_id?: string
          is_owner?: boolean
          stories_total?: number
          max_story_reached?: number
          completed?: boolean
          duration_seconds?: number
          started_at?: string
          last_event_at?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_views_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      memory_reactions: {
        Row: {
          id: string
          memory_id: string
          viewer_id: string
          emoji: string
          message: string | null
          is_owner: boolean
          created_at: string
        }
        Insert: {
          id?: string
          memory_id: string
          viewer_id: string
          emoji?: string
          message?: string | null
          is_owner?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          memory_id?: string
          viewer_id?: string
          emoji?: string
          message?: string | null
          is_owner?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_reactions_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      notifications: {
        Row: {
          id: string
          user_id: string | null
          title: string
          body: string
          url: string | null
          icon: string | null
          type: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          title: string
          body: string
          url?: string | null
          icon?: string | null
          type?: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          title?: string
          body?: string
          url?: string | null
          icon?: string | null
          type?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          notification_id: string
          user_id: string
          read_at: string | null
          dismissed_at: string | null
        }
        Insert: {
          notification_id: string
          user_id: string
          read_at?: string | null
          dismissed_at?: string | null
        }
        Update: {
          notification_id?: string
          user_id?: string
          read_at?: string | null
          dismissed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          }
        ]
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          last_used_at: string
        }
        Insert: {
          id?: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          user_agent?: string | null
          created_at?: string
          last_used_at?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          id: string
          user_id: string
          phone: string | null
          birthday: string | null
          gender: string | null
          job: string | null
          relationship_status: string | null
          occasion_type: string | null
          profile_credits_claimed: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          phone?: string | null
          birthday?: string | null
          gender?: string | null
          job?: string | null
          relationship_status?: string | null
          occasion_type?: string | null
          profile_credits_claimed?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          phone?: string | null
          birthday?: string | null
          gender?: string | null
          job?: string | null
          relationship_status?: string | null
          occasion_type?: string | null
          profile_credits_claimed?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      user_consents: {
        Row: {
          id: string
          user_id: string
          version: string
          accepted_at: string
          source: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          version: string
          accepted_at?: string
          source?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          version?: string
          accepted_at?: string
          source?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_consents_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      universe_reactions: {
        Row: {
          id: string
          story_id: string
          memory_id: string
          user_id: string
          emoji: string
          removed_at: string | null
          notified_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          story_id: string
          memory_id: string
          user_id: string
          emoji: string
          removed_at?: string | null
          notified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          story_id?: string
          memory_id?: string
          user_id?: string
          emoji?: string
          removed_at?: string | null
          notified_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "universe_reactions_memory_id_fkey"
            columns: ["memory_id"]
            referencedRelation: "memories"
            referencedColumns: ["id"]
          }
        ]
      }
      krathong_floats: {
        Row: {
          id: string
          user_id: string | null
          guest_id: string
          display_name: string
          design: string
          kind: string
          wish: string
          to_name: string | null
          color: string | null
          room: number | null
          scene: string | null
          year: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          guest_id: string
          display_name: string
          design: string
          kind?: string
          wish: string
          to_name?: string | null
          color?: string | null
          room?: number | null
          scene?: string | null
          year?: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          guest_id?: string
          display_name?: string
          design?: string
          kind?: string
          wish?: string
          to_name?: string | null
          color?: string | null
          room?: number | null
          scene?: string | null
          year?: number
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_insights: {
        Args: { p_days?: number }
        Returns: {
          funnel: { signedUp: number; created: number; paid: number }
          overallPayRate: number
          byStoryCount: Array<{ bucket: string; memories: number; paid: number; payRate: number }>
          byStoryType: Array<{ type: string; memories: number; paid: number; payRate: number }>
          byTheme: Array<{ theme: string; memories: number; paid: number; payRate: number }>
          byReferred: {
            referred: { memories: number; paid: number; payRate: number }
            organic: { memories: number; paid: number; payRate: number }
          }
          byProfileComplete: {
            complete: { memories: number; paid: number; payRate: number }
            incomplete: { memories: number; paid: number; payRate: number }
          }
          recipient: {
            sessions: number
            avgDwellSecs: number
            completionPct: number
            dropoff: Array<{ story: number; reached: number }>
          }
          revenue: {
            paidMemories: number
            memoryRevenueThbEst: number
            creditRevenueThb: number
            payingUsers: number
            daily: Array<{ day: string; paidMemories: number; revenueThbEst: number }>
          }
        }
      }
      get_engagement_stats: {
        Args: { p_days?: number }
        Returns: {
          totals: {
            sessions: number
            activeUsers: number
            totalSeconds: number
            avgSessionSeconds: number
            secondsPerUser: number
          }
          daily: Array<{
            day: string
            sessions: number
            activeUsers: number
            totalSeconds: number
            avgSessionSeconds: number
          }>
          topUsers: Array<{
            userId: string
            email: string
            sessions: number
            totalSeconds: number
            lastSeenAt: string
          }>
          stickiness: { dau: number; mau: number }
        }
      }
      get_credit_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          packageSales: Record<string, number>
          totalCreditsSold: number
          totalCreditsUsed: number
          totalCreditsRefunded: number
          totalCreditsBonus: number
        }
      }
      get_user_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_user_growth: {
        Args: { p_days?: number }
        Returns: { day: string; signups: number }[]
      }
      admin_users_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          user_email: string
          created_at: string
          last_sign_in_at: string | null
          referral_code: string | null
          referred_by: string | null
          memory_count: number
          paid_memory_count: number
          credit_balance: number
          has_referral_code: boolean
          is_profile_complete: boolean
        }[]
      }
      get_shared_memory: {
        Args: { p_id: string }
        Returns: Json
      }
      verify_memory_gate: {
        Args: { p_memory_id: string; p_story_id: string; p_answer: string }
        Returns: Json
      }
      get_universe_feed: {
        Args: {
          p_seed: string
          p_limit?: number
          p_offset?: number
        }
        Returns: {
          story_id: string
          story_type: string
          story_title: string | null
          story_content: Json
          story_created_at: string
          memory_id: string
          memory_title: string
          memory_theme: string
          owner_name: string
          owner_avatar: string | null
          reaction_counts: Json
          my_emoji: string | null
        }[]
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
