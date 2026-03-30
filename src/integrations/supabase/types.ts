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
      activity_logs: {
        Row: {
          action: string
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ad_spend: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          id: string
          notes: string | null
          period_end: string
          period_start: string
          platform: string
          product: Database["public"]["Enums"]["product_type"]
          spend_cents: number
          updated_at: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          platform?: string
          product: Database["public"]["Enums"]["product_type"]
          spend_cents?: number
          updated_at?: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          platform?: string
          product?: Database["public"]["Enums"]["product_type"]
          spend_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      meta_ad_integrations: {
        Row: {
          access_token: string
          ad_account_id: string
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          id: string
          is_active: boolean
          last_sync_at: string | null
          last_sync_error: string | null
          last_sync_status: string
          name: string
          updated_at: string
        }
        Insert: {
          access_token: string
          ad_account_id: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_status?: string
          name?: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          ad_account_id?: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_status?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      meta_campaign_spend: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_id: string
          campaign_name: string | null
          created_at: string
          currency: string | null
          id: string
          lead_source_id: string
          meta_integration_id: string
          product: Database["public"]["Enums"]["product_type"]
          spend_cents: number
          spend_date: string
          synced_at: string
          updated_at: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_id: string
          campaign_name?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          lead_source_id: string
          meta_integration_id: string
          product: Database["public"]["Enums"]["product_type"]
          spend_cents?: number
          spend_date: string
          synced_at?: string
          updated_at?: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_id?: string
          campaign_name?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          lead_source_id?: string
          meta_integration_id?: string
          product?: Database["public"]["Enums"]["product_type"]
          spend_cents?: number
          spend_date?: string
          synced_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_campaign_spend_lead_source_id_fkey"
            columns: ["lead_source_id"]
            isOneToOne: false
            referencedRelation: "lead_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_campaign_spend_meta_integration_id_fkey"
            columns: ["meta_integration_id"]
            isOneToOne: false
            referencedRelation: "meta_ad_integrations"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          is_active: boolean
          partner_id: string
          start_date: string
          terms: Json | null
        }
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          partner_id: string
          start_date: string
          terms?: Json | null
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          partner_id?: string
          start_date?: string
          terms?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_requests: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          distribution_id: string
          id: string
          notes: string | null
          partner_id: string
          reason: Database["public"]["Enums"]["credit_reason"]
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["credit_status"]
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          distribution_id: string
          id?: string
          notes?: string | null
          partner_id: string
          reason: Database["public"]["Enums"]["credit_reason"]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["credit_status"]
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          distribution_id?: string
          id?: string
          notes?: string | null
          partner_id?: string
          reason?: Database["public"]["Enums"]["credit_reason"]
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["credit_status"]
        }
        Relationships: [
          {
            foreignKeyName: "credit_requests_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "distributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_requests_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_settings: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          cross_partner_enabled: boolean
          cross_partner_min_accept_ratio: number
          id: string
          max_credit_enforcement: boolean
          test_mode_enabled: boolean
          test_mode_enabled_at: string | null
          test_mode_enabled_by: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          cross_partner_enabled?: boolean
          cross_partner_min_accept_ratio?: number
          id?: string
          max_credit_enforcement?: boolean
          test_mode_enabled?: boolean
          test_mode_enabled_at?: string | null
          test_mode_enabled_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          cross_partner_enabled?: boolean
          cross_partner_min_accept_ratio?: number
          id?: string
          max_credit_enforcement?: boolean
          test_mode_enabled?: boolean
          test_mode_enabled_at?: string | null
          test_mode_enabled_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      delivery_logs: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          channel: string
          created_at: string
          distribution_id: string
          error_message: string | null
          id: string
          response_body: string | null
          status: string
          status_code: number | null
          target_url: string | null
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          channel: string
          created_at?: string
          distribution_id: string
          error_message?: string | null
          id?: string
          response_body?: string | null
          status: string
          status_code?: number | null
          target_url?: string | null
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          channel?: string
          created_at?: string
          distribution_id?: string
          error_message?: string | null
          id?: string
          response_body?: string | null
          status?: string
          status_code?: number | null
          target_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_logs_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "distributions"
            referencedColumns: ["id"]
          },
        ]
      }
      distributions: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          delivered_at: string | null
          delivery_status: Database["public"]["Enums"]["delivery_status"]
          id: string
          is_non_qualified: boolean
          lead_id: string
          non_qualified_at: string | null
          non_qualified_by: string | null
          non_qualified_reason: string | null
          partner_id: string
          price_cents: number
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          delivered_at?: string | null
          delivery_status?: Database["public"]["Enums"]["delivery_status"]
          id?: string
          is_non_qualified?: boolean
          lead_id: string
          non_qualified_at?: string | null
          non_qualified_by?: string | null
          non_qualified_reason?: string | null
          partner_id: string
          price_cents?: number
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          delivered_at?: string | null
          delivery_status?: Database["public"]["Enums"]["delivery_status"]
          id?: string
          is_non_qualified?: boolean
          lead_id?: string
          non_qualified_at?: string | null
          non_qualified_by?: string | null
          non_qualified_reason?: string | null
          partner_id?: string
          price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "distributions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distributions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          id: string
          partner_id: string
          period_end: string
          period_start: string
          status: string
          total_amount_cents: number
          total_leads: number
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          partner_id: string
          period_end: string
          period_start: string
          status?: string
          total_amount_cents?: number
          total_leads?: number
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          id?: string
          partner_id?: string
          period_end?: string
          period_start?: string
          status?: string
          total_amount_cents?: number
          total_leads?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_source_forward_logs: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          error_message: string | null
          id: string
          lead_id: string
          lead_source_id: string
          response_body: string | null
          status: string
          status_code: number | null
          target_url: string | null
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id: string
          lead_source_id: string
          response_body?: string | null
          status: string
          status_code?: number | null
          target_url?: string | null
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          error_message?: string | null
          id?: string
          lead_id?: string
          lead_source_id?: string
          response_body?: string | null
          status?: string
          status_code?: number | null
          target_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_source_forward_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_source_forward_logs_lead_source_id_fkey"
            columns: ["lead_source_id"]
            isOneToOne: false
            referencedRelation: "lead_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_quality_checks: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          block_distribution: boolean
          created_at: string
          email_result: string
          email_score: number
          id: string
          lead_id: string
          manual_override_applied: boolean
          manual_override_note: string | null
          name_result: string
          name_score: number
          phone_active: boolean | null
          phone_e164: string | null
          phone_format_valid: boolean
          phone_line_status: string | null
          phone_line_type: string | null
          phone_normalized: string | null
          phone_result: string
          phone_score: number
          score: number
          status: string
          summary: string | null
          trigger_source: string
          triggered_by: string | null
          twilio_error_message: string | null
          twilio_lookup_success: boolean
          twilio_request_id: string | null
          twilio_response: Json
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          block_distribution?: boolean
          created_at?: string
          email_result?: string
          email_score?: number
          id?: string
          lead_id: string
          manual_override_applied?: boolean
          manual_override_note?: string | null
          name_result?: string
          name_score?: number
          phone_active?: boolean | null
          phone_e164?: string | null
          phone_format_valid?: boolean
          phone_line_status?: string | null
          phone_line_type?: string | null
          phone_normalized?: string | null
          phone_result?: string
          phone_score?: number
          score?: number
          status: string
          summary?: string | null
          trigger_source?: string
          triggered_by?: string | null
          twilio_error_message?: string | null
          twilio_lookup_success?: boolean
          twilio_request_id?: string | null
          twilio_response?: Json
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          block_distribution?: boolean
          created_at?: string
          email_result?: string
          email_score?: number
          id?: string
          lead_id?: string
          manual_override_applied?: boolean
          manual_override_note?: string | null
          name_result?: string
          name_score?: number
          phone_active?: boolean | null
          phone_e164?: string | null
          phone_format_valid?: boolean
          phone_line_status?: string | null
          phone_line_type?: string | null
          phone_normalized?: string | null
          phone_result?: string
          phone_score?: number
          score?: number
          status?: string
          summary?: string | null
          trigger_source?: string
          triggered_by?: string | null
          twilio_error_message?: string | null
          twilio_lookup_success?: boolean
          twilio_request_id?: string | null
          twilio_response?: Json
        }
        Relationships: [
          {
            foreignKeyName: "lead_quality_checks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_sources: {
        Row: {
          api_key: string
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          capture_raw_payload: boolean
          created_at: string
          default_campaign_source: string | null
          default_consent_source: string | null
          default_consent_text: string | null
          default_max_distributions: number
          default_product: Database["public"]["Enums"]["product_type"] | null
          extra_config: Json
          forward_auth_header: string | null
          forward_auth_token: string | null
          forward_include_raw_payload: boolean
          forward_include_tracking: boolean
          forward_lead_enabled: boolean
          forward_webhook_url: string | null
          id: string
          ingest_key: string
          is_active: boolean
          lead_cost_cents: number
          name: string
          notes: string | null
          platform: string
          slug: string
          updated_at: string
        }
        Insert: {
          api_key?: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          capture_raw_payload?: boolean
          created_at?: string
          default_campaign_source?: string | null
          default_consent_source?: string | null
          default_consent_text?: string | null
          default_max_distributions?: number
          default_product?: Database["public"]["Enums"]["product_type"] | null
          extra_config?: Json
          forward_auth_header?: string | null
          forward_auth_token?: string | null
          forward_include_raw_payload?: boolean
          forward_include_tracking?: boolean
          forward_lead_enabled?: boolean
          forward_webhook_url?: string | null
          id?: string
          ingest_key?: string
          is_active?: boolean
          lead_cost_cents?: number
          name: string
          notes?: string | null
          platform?: string
          slug: string
          updated_at?: string
        }
        Update: {
          api_key?: string
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          capture_raw_payload?: boolean
          created_at?: string
          default_campaign_source?: string | null
          default_consent_source?: string | null
          default_consent_text?: string | null
          default_max_distributions?: number
          default_product?: Database["public"]["Enums"]["product_type"] | null
          extra_config?: Json
          forward_auth_header?: string | null
          forward_auth_token?: string | null
          forward_include_raw_payload?: boolean
          forward_include_tracking?: boolean
          forward_lead_enabled?: boolean
          forward_webhook_url?: string | null
          id?: string
          ingest_key?: string
          is_active?: boolean
          lead_cost_cents?: number
          name?: string
          notes?: string | null
          platform?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      leads: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_source: string | null
          consent_at: string | null
          consent_given: boolean
          consent_ip: string | null
          consent_source: string | null
          consent_text: string | null
          created_at: string
          email: string | null
          external_lead_id: string | null
          first_name: string | null
          housing_data: Json | null
          id: string
          last_name: string | null
          lead_source_id: string | null
          legal_basis: string | null
          max_distributions: number
          name: string
          phone: string | null
          postcode: string
          product: Database["public"]["Enums"]["product_type"]
          quality_block_distribution: boolean
          quality_checked_at: string | null
          quality_manual_override: boolean
          quality_manual_override_at: string | null
          quality_manual_override_by: string | null
          quality_manual_override_note: string | null
          quality_phone_active: boolean | null
          quality_phone_line_status: string | null
          quality_phone_line_type: string | null
          quality_score: number
          quality_status: string
          quality_summary: string | null
          rejection_reason: string | null
          source_payload: Json
          status: Database["public"]["Enums"]["lead_status"]
          tracking_data: Json
          updated_at: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_source?: string | null
          consent_at?: string | null
          consent_given?: boolean
          consent_ip?: string | null
          consent_source?: string | null
          consent_text?: string | null
          created_at?: string
          email?: string | null
          external_lead_id?: string | null
          first_name?: string | null
          housing_data?: Json | null
          id?: string
          last_name?: string | null
          lead_source_id?: string | null
          legal_basis?: string | null
          max_distributions?: number
          name: string
          phone?: string | null
          postcode: string
          product: Database["public"]["Enums"]["product_type"]
          quality_block_distribution?: boolean
          quality_checked_at?: string | null
          quality_manual_override?: boolean
          quality_manual_override_at?: string | null
          quality_manual_override_by?: string | null
          quality_manual_override_note?: string | null
          quality_phone_active?: boolean | null
          quality_phone_line_status?: string | null
          quality_phone_line_type?: string | null
          quality_score?: number
          quality_status?: string
          quality_summary?: string | null
          rejection_reason?: string | null
          source_payload?: Json
          status?: Database["public"]["Enums"]["lead_status"]
          tracking_data?: Json
          updated_at?: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          campaign_source?: string | null
          consent_at?: string | null
          consent_given?: boolean
          consent_ip?: string | null
          consent_source?: string | null
          consent_text?: string | null
          created_at?: string
          email?: string | null
          external_lead_id?: string | null
          first_name?: string | null
          housing_data?: Json | null
          id?: string
          last_name?: string | null
          lead_source_id?: string | null
          legal_basis?: string | null
          max_distributions?: number
          name?: string
          phone?: string | null
          postcode?: string
          product?: Database["public"]["Enums"]["product_type"]
          quality_block_distribution?: boolean
          quality_checked_at?: string | null
          quality_manual_override?: boolean
          quality_manual_override_at?: string | null
          quality_manual_override_by?: string | null
          quality_manual_override_note?: string | null
          quality_phone_active?: boolean | null
          quality_phone_line_status?: string | null
          quality_phone_line_type?: string | null
          quality_score?: number
          quality_status?: string
          quality_summary?: string | null
          rejection_reason?: string | null
          source_payload?: Json
          status?: Database["public"]["Enums"]["lead_status"]
          tracking_data?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_lead_source_id_fkey"
            columns: ["lead_source_id"]
            isOneToOne: false
            referencedRelation: "lead_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          is_read: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      partner_products: {
        Row: {
          created_at: string
          custom_price_cents: number | null
          delivery_email: string | null
          email_template_config: Json
          distribution_type: Database["public"]["Enums"]["distribution_type"]
          id: string
          lead_price_cents: number
          max_credit_percentage: number
          max_leads_per_day: number | null
          max_leads_per_month: number | null
          partner_id: string
          priority_score: number
          product: Database["public"]["Enums"]["product_type"]
          teamleader_config: Json
          webhook_config: Json
          webhook_url: string | null
        }
        Insert: {
          created_at?: string
          custom_price_cents?: number | null
          delivery_email?: string | null
          email_template_config?: Json
          distribution_type?: Database["public"]["Enums"]["distribution_type"]
          id?: string
          lead_price_cents?: number
          max_credit_percentage?: number
          max_leads_per_day?: number | null
          max_leads_per_month?: number | null
          partner_id: string
          priority_score?: number
          product: Database["public"]["Enums"]["product_type"]
          teamleader_config?: Json
          webhook_config?: Json
          webhook_url?: string | null
        }
        Update: {
          created_at?: string
          custom_price_cents?: number | null
          delivery_email?: string | null
          email_template_config?: Json
          distribution_type?: Database["public"]["Enums"]["distribution_type"]
          id?: string
          lead_price_cents?: number
          max_credit_percentage?: number
          max_leads_per_day?: number | null
          max_leads_per_month?: number | null
          partner_id?: string
          priority_score?: number
          product?: Database["public"]["Enums"]["product_type"]
          teamleader_config?: Json
          webhook_config?: Json
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_products_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_regions: {
        Row: {
          created_at: string
          id: string
          is_blacklisted: boolean
          partner_id: string
          postcode_prefix: string
          product: Database["public"]["Enums"]["product_type"] | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_blacklisted?: boolean
          partner_id: string
          postcode_prefix: string
          product?: Database["public"]["Enums"]["product_type"] | null
        }
        Update: {
          created_at?: string
          id?: string
          is_blacklisted?: boolean
          partner_id?: string
          postcode_prefix?: string
          product?: Database["public"]["Enums"]["product_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_regions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_primary: boolean
          name: string | null
          partner_id: string
          phone: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name?: string | null
          partner_id: string
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name?: string | null
          partner_id?: string
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_contacts_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          crm_api_key: string | null
          distribution_type: Database["public"]["Enums"]["distribution_type"]
          google_sheet_url: string | null
          id: string
          lead_price_cents: number
          max_leads_per_day: number | null
          max_leads_per_month: number | null
          name: string
          notes: string | null
          priority_score: number
          status: Database["public"]["Enums"]["partner_status"]
          teamleader_connection_config: Json
          updated_at: string
          user_id: string | null
          webhook_url: string | null
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          crm_api_key?: string | null
          distribution_type?: Database["public"]["Enums"]["distribution_type"]
          google_sheet_url?: string | null
          id?: string
          lead_price_cents?: number
          max_leads_per_day?: number | null
          max_leads_per_month?: number | null
          name: string
          notes?: string | null
          priority_score?: number
          status?: Database["public"]["Enums"]["partner_status"]
          teamleader_connection_config?: Json
          updated_at?: string
          user_id?: string | null
          webhook_url?: string | null
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          crm_api_key?: string | null
          distribution_type?: Database["public"]["Enums"]["distribution_type"]
          google_sheet_url?: string | null
          id?: string
          lead_price_cents?: number
          max_leads_per_day?: number | null
          max_leads_per_month?: number | null
          name?: string
          notes?: string | null
          priority_score?: number
          status?: Database["public"]["Enums"]["partner_status"]
          teamleader_connection_config?: Json
          updated_at?: string
          user_id?: string | null
          webhook_url?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      round_robin_state: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          id: string
          last_partner_id: string | null
          product: string
          updated_at: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          id?: string
          last_partner_id?: string | null
          product: string
          updated_at?: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          id?: string
          last_partner_id?: string | null
          product?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_state_last_partner_id_fkey"
            columns: ["last_partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      routing_rules: {
        Row: {
          app_namespace: Database["public"]["Enums"]["shared_app_namespace"]
          cooldown_minutes: number
          created_at: string
          cross_product_dedup: boolean
          description: string | null
          id: string
          is_active: boolean
          max_distributions_per_lead: number
          name: string
          product: Database["public"]["Enums"]["product_type"] | null
          strategy: Database["public"]["Enums"]["distribution_strategy"]
          updated_at: string
        }
        Insert: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          cooldown_minutes?: number
          created_at?: string
          cross_product_dedup?: boolean
          description?: string | null
          id?: string
          is_active?: boolean
          max_distributions_per_lead?: number
          name: string
          product?: Database["public"]["Enums"]["product_type"] | null
          strategy?: Database["public"]["Enums"]["distribution_strategy"]
          updated_at?: string
        }
        Update: {
          app_namespace?: Database["public"]["Enums"]["shared_app_namespace"]
          cooldown_minutes?: number
          created_at?: string
          cross_product_dedup?: boolean
          description?: string | null
          id?: string
          is_active?: boolean
          max_distributions_per_lead?: number
          name?: string
          product?: Database["public"]["Enums"]["product_type"] | null
          strategy?: Database["public"]["Enums"]["distribution_strategy"]
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      evaluate_credit_request: {
        Args: { _credit_request_id: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_initial_setup_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      replace_partner_contacts: {
        Args: { _contacts?: Json; _partner_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "super_admin" | "account_manager" | "finance" | "support"
      credit_reason:
        | "geen_koopintentie"
        | "project_meer_dan_1_jaar"
        | "niet_aan_lijn_gekregen"
        | "dubbele_lead"
      credit_status: "pending" | "approved" | "rejected"
      delivery_status: "pending" | "sent" | "delivered" | "failed"
      distribution_strategy: "priority" | "round_robin" | "capacity_first"
      distribution_type: "exclusive" | "shared"
      lead_status:
        | "new"
        | "distributed"
        | "rejected"
        | "duplicate"
        | "blacklisted"
      partner_status: "active" | "paused" | "blocked"
      shared_app_namespace: "testaannemer" | "vastgoedmatch_os"
      product_type:
        | "thuisbatterijen_zonnepanelen"
        | "gevelwerken"
        | "dakwerken"
        | "ramen_en_deuren"
        | "vochtbestrijding"
        | "vastgoed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  vastgoedmatch_os: {
    Tables: {
      partner_website_screening_matches: {
        Row: {
          created_at: string
          evidence_capture_error: string | null
          evidence_capture_status: string
          evidence_captured_at: string | null
          evidence_focus_path: string | null
          evidence_full_page_path: string | null
          id: string
          lead_id: string
          match_score: number
          matched_address: string
          matched_excerpt: string | null
          matched_title: string | null
          matched_url: string
          partner_id: string
          run_id: string
          target_id: string
        }
        Insert: {
          created_at?: string
          evidence_capture_error?: string | null
          evidence_capture_status?: string
          evidence_captured_at?: string | null
          evidence_focus_path?: string | null
          evidence_full_page_path?: string | null
          id?: string
          lead_id: string
          match_score?: number
          matched_address: string
          matched_excerpt?: string | null
          matched_title?: string | null
          matched_url: string
          partner_id: string
          run_id: string
          target_id: string
        }
        Update: {
          created_at?: string
          evidence_capture_error?: string | null
          evidence_capture_status?: string
          evidence_captured_at?: string | null
          evidence_focus_path?: string | null
          evidence_full_page_path?: string | null
          id?: string
          lead_id?: string
          match_score?: number
          matched_address?: string
          matched_excerpt?: string | null
          matched_title?: string | null
          matched_url?: string
          partner_id?: string
          run_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_website_screening_matches_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_website_screening_matches_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_website_screening_matches_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "partner_website_screening_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_website_screening_matches_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "partner_website_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_website_screening_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          lead_count: number
          match_count: number
          partner_id: string
          scanned_page_count: number
          scanned_url_count: number
          started_at: string
          status: string
          target_id: string
          triggered_by: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          lead_count?: number
          match_count?: number
          partner_id: string
          scanned_page_count?: number
          scanned_url_count?: number
          started_at?: string
          status?: string
          target_id: string
          triggered_by?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          lead_count?: number
          match_count?: number
          partner_id?: string
          scanned_page_count?: number
          scanned_url_count?: number
          started_at?: string
          status?: string
          target_id?: string
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_website_screening_runs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_website_screening_runs_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "partner_website_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_website_targets: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string | null
          last_run_at: string | null
          last_run_error: string | null
          last_run_status: string | null
          notes: string | null
          partner_id: string
          sitemap_url: string | null
          updated_at: string
          website_url: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          last_run_at?: string | null
          last_run_error?: string | null
          last_run_status?: string | null
          notes?: string | null
          partner_id: string
          sitemap_url?: string | null
          updated_at?: string
          website_url: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          last_run_at?: string | null
          last_run_error?: string | null
          last_run_status?: string | null
          notes?: string | null
          partner_id?: string
          sitemap_url?: string | null
          updated_at?: string
          website_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_website_targets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["super_admin", "account_manager", "finance", "support"],
      credit_reason: [
        "geen_koopintentie",
        "project_meer_dan_1_jaar",
        "niet_aan_lijn_gekregen",
        "dubbele_lead",
      ],
      credit_status: ["pending", "approved", "rejected"],
      delivery_status: ["pending", "sent", "delivered", "failed"],
      distribution_strategy: ["priority", "round_robin", "capacity_first"],
      distribution_type: ["exclusive", "shared"],
      lead_status: [
        "new",
        "distributed",
        "rejected",
        "duplicate",
        "blacklisted",
      ],
      partner_status: ["active", "paused", "blocked"],
      shared_app_namespace: ["testaannemer", "vastgoedmatch_os"],
      product_type: [
        "thuisbatterijen_zonnepanelen",
        "gevelwerken",
        "dakwerken",
        "ramen_en_deuren",
        "vochtbestrijding",
        "vastgoed",
      ],
    },
  },
} as const
