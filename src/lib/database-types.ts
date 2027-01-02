export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocked_id_fkey";
            columns: ["blocked_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      board_hides: {
        Row: {
          created_at: string;
          hidden_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          hidden_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          hidden_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "board_hides_hidden_id_fkey";
            columns: ["hidden_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "board_hides_hidden_id_fkey";
            columns: ["hidden_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "board_hides_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "board_hides_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_messages: {
        Row: {
          body: string | null;
          clip_id: string | null;
          created_at: string;
          day: string | null;
          id: string;
          kind: Database["public"]["Enums"]["chat_item_kind"];
          poll_id: string | null;
          sender_id: string | null;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          clip_id?: string | null;
          created_at?: string;
          day?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["chat_item_kind"];
          poll_id?: string | null;
          sender_id?: string | null;
          trip_id: string;
        };
        Update: {
          body?: string | null;
          clip_id?: string | null;
          created_at?: string;
          day?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["chat_item_kind"];
          poll_id?: string | null;
          sender_id?: string | null;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "trip_polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      cities: {
        Row: {
          country: string;
          country_code: string;
          id: number;
          latitude: number;
          longitude: number;
          name: string;
          photo_credit: string | null;
          photo_url: string | null;
          region: string | null;
        };
        ComputedFields: never;
        Insert: {
          country: string;
          country_code: string;
          id: number;
          latitude: number;
          longitude: number;
          name: string;
          photo_credit?: string | null;
          photo_url?: string | null;
          region?: string | null;
        };
        Update: {
          country?: string;
          country_code?: string;
          id?: number;
          latitude?: number;
          longitude?: number;
          name?: string;
          photo_credit?: string | null;
          photo_url?: string | null;
          region?: string | null;
        };
        Relationships: [];
      };
      clip_place_flags: {
        Row: {
          clip_id: string;
          created_at: string;
          place_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          clip_id: string;
          created_at?: string;
          place_id: string;
          user_id: string;
        };
        Update: {
          clip_id?: string;
          created_at?: string;
          place_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clip_place_flags_clip_id_place_id_fkey";
            columns: ["clip_id", "place_id"];
            isOneToOne: false;
            referencedRelation: "clip_places";
            referencedColumns: ["clip_id", "place_id"];
          },
          {
            foreignKeyName: "clip_place_flags_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clip_place_flags_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      clip_places: {
        Row: {
          at_second: number;
          clip_id: string;
          confidence: number | null;
          is_confirmed: boolean;
          place_id: string;
        };
        ComputedFields: never;
        Insert: {
          at_second?: number;
          clip_id: string;
          confidence?: number | null;
          is_confirmed?: boolean;
          place_id: string;
        };
        Update: {
          at_second?: number;
          clip_id?: string;
          confidence?: number | null;
          is_confirmed?: boolean;
          place_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clip_places_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clip_places_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
        ];
      };
      clip_signals: {
        Row: {
          clip_id: string;
          embedding: string | null;
          is_travel: boolean | null;
          quality_score: number | null;
          tags: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clip_id: string;
          embedding?: string | null;
          is_travel?: boolean | null;
          quality_score?: number | null;
          tags?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          clip_id?: string;
          embedding?: string | null;
          is_travel?: boolean | null;
          quality_score?: number | null;
          tags?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clip_signals_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: true;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
        ];
      };
      clips: {
        Row: {
          caption: string;
          city_id: number | null;
          confirmed_ownership_at: string | null;
          cover_second: number | null;
          created_at: string;
          deleted_at: string | null;
          duration_seconds: number | null;
          id: string;
          like_count: number;
          published_at: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          shows_nightlife: boolean | null;
          source: Database["public"]["Enums"]["clip_source"];
          status: Database["public"]["Enums"]["clip_status"];
          status_reason: string | null;
          uploader_id: string | null;
          video_asset_id: string | null;
          video_playback_id: string | null;
          video_upload_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          caption?: string;
          city_id?: number | null;
          confirmed_ownership_at?: string | null;
          cover_second?: number | null;
          created_at?: string;
          deleted_at?: string | null;
          duration_seconds?: number | null;
          id?: string;
          like_count?: number;
          published_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          shows_nightlife?: boolean | null;
          source: Database["public"]["Enums"]["clip_source"];
          status?: Database["public"]["Enums"]["clip_status"];
          status_reason?: string | null;
          uploader_id?: string | null;
          video_asset_id?: string | null;
          video_playback_id?: string | null;
          video_upload_id?: string | null;
        };
        Update: {
          caption?: string;
          city_id?: number | null;
          confirmed_ownership_at?: string | null;
          cover_second?: number | null;
          created_at?: string;
          deleted_at?: string | null;
          duration_seconds?: number | null;
          id?: string;
          like_count?: number;
          published_at?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          shows_nightlife?: boolean | null;
          source?: Database["public"]["Enums"]["clip_source"];
          status?: Database["public"]["Enums"]["clip_status"];
          status_reason?: string | null;
          uploader_id?: string | null;
          video_asset_id?: string | null;
          video_playback_id?: string | null;
          video_upload_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "clips_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clips_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clips_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clips_uploader_id_fkey";
            columns: ["uploader_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clips_uploader_id_fkey";
            columns: ["uploader_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      code_requests: {
        Row: {
          cost_usd: number | null;
          country_code: string | null;
          created_at: string;
          device_hash: string | null;
          id: string;
          phone_hash: string;
          result: string | null;
        };
        ComputedFields: never;
        Insert: {
          cost_usd?: number | null;
          country_code?: string | null;
          created_at?: string;
          device_hash?: string | null;
          id?: string;
          phone_hash: string;
          result?: string | null;
        };
        Update: {
          cost_usd?: number | null;
          country_code?: string | null;
          created_at?: string;
          device_hash?: string | null;
          id?: string;
          phone_hash?: string;
          result?: string | null;
        };
        Relationships: [];
      };
      comparisons: {
        Row: {
          created_at: string;
          id: string;
          is_tie: boolean;
          loser_id: string;
          user_id: string;
          winner_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_tie?: boolean;
          loser_id: string;
          user_id: string;
          winner_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_tie?: boolean;
          loser_id?: string;
          user_id?: string;
          winner_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comparisons_loser_id_fkey";
            columns: ["loser_id"];
            isOneToOne: false;
            referencedRelation: "rankings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comparisons_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comparisons_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comparisons_winner_id_fkey";
            columns: ["winner_id"];
            isOneToOne: false;
            referencedRelation: "rankings";
            referencedColumns: ["id"];
          },
        ];
      };
      config: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      consents: {
        Row: {
          accepted_at: string;
          document: Database["public"]["Enums"]["consent_document"];
          id: string;
          user_id: string;
          version: string;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          document: Database["public"]["Enums"]["consent_document"];
          id?: string;
          user_id: string;
          version: string;
          withdrawn_at?: string | null;
        };
        Update: {
          accepted_at?: string;
          document?: Database["public"]["Enums"]["consent_document"];
          id?: string;
          user_id?: string;
          version?: string;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_lookups: {
        Row: {
          day: string;
          numbers: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          numbers: number;
          user_id: string;
        };
        Update: {
          day?: string;
          numbers?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_lookups_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_lookups_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      creators: {
        Row: {
          bio: string | null;
          city_id: number | null;
          signed_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          city_id?: number | null;
          signed_at?: string;
          user_id: string;
        };
        Update: {
          bio?: string | null;
          city_id?: number | null;
          signed_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creators_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "creators_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "creators_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      files_to_delete: {
        Row: {
          id: string;
          listed_at: string;
          video_asset_id: string | null;
          video_upload_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          listed_at?: string;
          video_asset_id?: string | null;
          video_upload_id?: string | null;
        };
        Update: {
          id?: string;
          listed_at?: string;
          video_asset_id?: string | null;
          video_upload_id?: string | null;
        };
        Relationships: [];
      };
      follows: {
        Row: {
          created_at: string;
          creator_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          creator_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          creator_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "follows_creator_id_fkey";
            columns: ["creator_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_creator_id_fkey";
            columns: ["creator_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      friendships: {
        Row: {
          accepted_at: string | null;
          addressee_id: string;
          created_at: string;
          requester_id: string;
          status: Database["public"]["Enums"]["friendship_status"];
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          addressee_id: string;
          created_at?: string;
          requester_id: string;
          status?: Database["public"]["Enums"]["friendship_status"];
        };
        Update: {
          accepted_at?: string | null;
          addressee_id?: string;
          created_at?: string;
          requester_id?: string;
          status?: Database["public"]["Enums"]["friendship_status"];
        };
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey";
            columns: ["addressee_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friendships_addressee_id_fkey";
            columns: ["addressee_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friendships_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friendships_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      interactions: {
        Row: {
          clip_id: string;
          liked_at: string | null;
          not_interested_at: string | null;
          seconds_watched: number;
          shared_at: string | null;
          times_finished: number;
          times_skipped: number;
          times_watched: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          clip_id: string;
          liked_at?: string | null;
          not_interested_at?: string | null;
          seconds_watched?: number;
          shared_at?: string | null;
          times_finished?: number;
          times_skipped?: number;
          times_watched?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clip_id?: string;
          liked_at?: string | null;
          not_interested_at?: string | null;
          seconds_watched?: number;
          shared_at?: string | null;
          times_finished?: number;
          times_skipped?: number;
          times_watched?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interactions_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      licenses: {
        Row: {
          accepted_at: string;
          clip_id: string | null;
          id: string;
          kind: Database["public"]["Enums"]["license_kind"];
          licensee_email: string | null;
          proof_method: string;
          revoked_at: string | null;
          terms_version: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          clip_id?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["license_kind"];
          licensee_email?: string | null;
          proof_method: string;
          revoked_at?: string | null;
          terms_version: string;
          user_id?: string | null;
        };
        Update: {
          accepted_at?: string;
          clip_id?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["license_kind"];
          licensee_email?: string | null;
          proof_method?: string;
          revoked_at?: string | null;
          terms_version?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "licenses_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "licenses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "licenses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_settings: {
        Row: {
          board: boolean;
          friend_request: boolean;
          message: boolean;
          plan_change: boolean;
          suggestion: boolean;
          user_id: string;
          vote: boolean;
        };
        ComputedFields: never;
        Insert: {
          board?: boolean;
          friend_request?: boolean;
          message?: boolean;
          plan_change?: boolean;
          suggestion?: boolean;
          user_id: string;
          vote?: boolean;
        };
        Update: {
          board?: boolean;
          friend_request?: boolean;
          message?: boolean;
          plan_change?: boolean;
          suggestion?: boolean;
          user_id?: string;
          vote?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "notification_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          body: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          opens: NonNullable<Json>;
          poll_id: string | null;
          read_at: string | null;
          trip_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          opens: NonNullable<Json>;
          poll_id?: string | null;
          read_at?: string | null;
          trip_id?: string | null;
          user_id: string;
        };
        Update: {
          actor_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          opens?: NonNullable<Json>;
          poll_id?: string | null;
          read_at?: string | null;
          trip_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "trip_polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      past_trips: {
        Row: {
          added_from: Database["public"]["Enums"]["past_trip_source"];
          created_at: string;
          ends_on: string | null;
          id: string;
          month: string | null;
          name: string;
          starts_on: string | null;
          trip_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_from: Database["public"]["Enums"]["past_trip_source"];
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          month?: string | null;
          name: string;
          starts_on?: string | null;
          trip_id?: string | null;
          user_id: string;
        };
        Update: {
          added_from?: Database["public"]["Enums"]["past_trip_source"];
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          month?: string | null;
          name?: string;
          starts_on?: string | null;
          trip_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "past_trips_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "past_trips_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "past_trips_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      place_signals: {
        Row: {
          embedding: string | null;
          place_id: string;
          quality_score: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          embedding?: string | null;
          place_id: string;
          quality_score?: number | null;
          updated_at?: string;
        };
        Update: {
          embedding?: string | null;
          place_id?: string;
          quality_score?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "place_signals_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: true;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
        ];
      };
      places: {
        Row: {
          address: string | null;
          area_id: string | null;
          category: string | null;
          city_id: number;
          confidence: number | null;
          cost_amount: number | null;
          cost_checked_on: string | null;
          cost_currency: string | null;
          created_at: string;
          description: string | null;
          foursquare_id: string | null;
          hours: Json | null;
          hours_checked_on: string | null;
          hours_source: string | null;
          id: string;
          is_adult_venue: boolean;
          is_closed: boolean;
          kind: Database["public"]["Enums"]["place_kind"];
          latitude: number;
          location: unknown;
          longitude: number;
          mapbox_id: string | null;
          minimum_age: number | null;
          name: string;
          neighborhood: string | null;
          overture_id: string | null;
          photo_credit: string | null;
          photo_url: string | null;
          source_updated_at: string | null;
          sources: string[];
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          area_id?: string | null;
          category?: string | null;
          city_id: number;
          confidence?: number | null;
          cost_amount?: number | null;
          cost_checked_on?: string | null;
          cost_currency?: string | null;
          created_at?: string;
          description?: string | null;
          foursquare_id?: string | null;
          hours?: Json | null;
          hours_checked_on?: string | null;
          hours_source?: string | null;
          id?: string;
          is_adult_venue?: boolean;
          is_closed?: boolean;
          kind: Database["public"]["Enums"]["place_kind"];
          latitude: number;
          location?: never;
          longitude: number;
          mapbox_id?: string | null;
          minimum_age?: number | null;
          name: string;
          neighborhood?: string | null;
          overture_id?: string | null;
          photo_credit?: string | null;
          photo_url?: string | null;
          source_updated_at?: string | null;
          sources?: string[];
          website?: string | null;
        };
        Update: {
          address?: string | null;
          area_id?: string | null;
          category?: string | null;
          city_id?: number;
          confidence?: number | null;
          cost_amount?: number | null;
          cost_checked_on?: string | null;
          cost_currency?: string | null;
          created_at?: string;
          description?: string | null;
          foursquare_id?: string | null;
          hours?: Json | null;
          hours_checked_on?: string | null;
          hours_source?: string | null;
          id?: string;
          is_adult_venue?: boolean;
          is_closed?: boolean;
          kind?: Database["public"]["Enums"]["place_kind"];
          latitude?: number;
          location?: never;
          longitude?: number;
          mapbox_id?: string | null;
          minimum_age?: number | null;
          name?: string;
          neighborhood?: string | null;
          overture_id?: string | null;
          photo_credit?: string | null;
          photo_url?: string | null;
          source_updated_at?: string | null;
          sources?: string[];
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "places_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_runs: {
        Row: {
          brief: NonNullable<Json>;
          cost_usd: number | null;
          created_at: string;
          id: string;
          latency_ms: number | null;
          model: string | null;
          pool_size: number | null;
          prompt_version: string | null;
          requested_by: string | null;
          retries: number;
          tool_calls: number | null;
          trigger: Database["public"]["Enums"]["plan_trigger"];
          trip_id: string | null;
          used_fallback: boolean;
          validation_errors: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          brief: NonNullable<Json>;
          cost_usd?: number | null;
          created_at?: string;
          id?: string;
          latency_ms?: number | null;
          model?: string | null;
          pool_size?: number | null;
          prompt_version?: string | null;
          requested_by?: string | null;
          retries?: number;
          tool_calls?: number | null;
          trigger: Database["public"]["Enums"]["plan_trigger"];
          trip_id?: string | null;
          used_fallback?: boolean;
          validation_errors?: NonNullable<Json>;
        };
        Update: {
          brief?: NonNullable<Json>;
          cost_usd?: number | null;
          created_at?: string;
          id?: string;
          latency_ms?: number | null;
          model?: string | null;
          pool_size?: number | null;
          prompt_version?: string | null;
          requested_by?: string | null;
          retries?: number;
          tool_calls?: number | null;
          trigger?: Database["public"]["Enums"]["plan_trigger"];
          trip_id?: string | null;
          used_fallback?: boolean;
          validation_errors?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "plan_runs_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_runs_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_runs_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_votes: {
        Row: {
          answer: Database["public"]["Enums"]["poll_answer"];
          cast_at: string;
          poll_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: Database["public"]["Enums"]["poll_answer"];
          cast_at?: string;
          poll_id: string;
          user_id: string;
        };
        Update: {
          answer?: Database["public"]["Enums"]["poll_answer"];
          cast_at?: string;
          poll_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "trip_polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      push_tokens: {
        Row: {
          token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "push_tokens_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      rankings: {
        Row: {
          city_id: number | null;
          country_code: string | null;
          id: string;
          kind: Database["public"]["Enums"]["rank_kind"];
          past_trip_id: string | null;
          position: number;
          ranked_at: string;
          reaction: Database["public"]["Enums"]["reaction"];
          score: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          city_id?: number | null;
          country_code?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["rank_kind"];
          past_trip_id?: string | null;
          position: number;
          ranked_at?: string;
          reaction: Database["public"]["Enums"]["reaction"];
          score: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          city_id?: number | null;
          country_code?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["rank_kind"];
          past_trip_id?: string | null;
          position?: number;
          ranked_at?: string;
          reaction?: Database["public"]["Enums"]["reaction"];
          score?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rankings_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rankings_past_trip_id_user_id_fkey";
            columns: ["past_trip_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "past_trips";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "rankings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rankings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      removal_requests: {
        Row: {
          address: string | null;
          clip_location: string;
          details: string | null;
          due_at: string;
          email: string;
          handled_at: string | null;
          kind: Database["public"]["Enums"]["removal_request_kind"];
          on_behalf_of: string | null;
          original_work: string | null;
          outcome: string | null;
          phone: string | null;
          received_at: string;
          reference: string;
          shows_minor: boolean;
          signature: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          clip_location: string;
          details?: string | null;
          due_at?: string;
          email: string;
          handled_at?: string | null;
          kind: Database["public"]["Enums"]["removal_request_kind"];
          on_behalf_of?: string | null;
          original_work?: string | null;
          outcome?: string | null;
          phone?: string | null;
          received_at?: string;
          reference: string;
          shows_minor?: boolean;
          signature: string;
        };
        Update: {
          address?: string | null;
          clip_location?: string;
          details?: string | null;
          due_at?: string;
          email?: string;
          handled_at?: string | null;
          kind?: Database["public"]["Enums"]["removal_request_kind"];
          on_behalf_of?: string | null;
          original_work?: string | null;
          outcome?: string | null;
          phone?: string | null;
          received_at?: string;
          reference?: string;
          shows_minor?: boolean;
          signature?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          clip_id: string | null;
          created_at: string;
          handled_at: string | null;
          id: string;
          message_id: string | null;
          note: string | null;
          outcome: string | null;
          person_id: string | null;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          clip_id?: string | null;
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          message_id?: string | null;
          note?: string | null;
          outcome?: string | null;
          person_id?: string | null;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id?: string | null;
        };
        Update: {
          clip_id?: string | null;
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          message_id?: string | null;
          note?: string | null;
          outcome?: string | null;
          person_id?: string | null;
          reason?: Database["public"]["Enums"]["report_reason"];
          reporter_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "chat_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_person_id_fkey";
            columns: ["person_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_person_id_fkey";
            columns: ["person_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      search_misses: {
        Row: {
          last_at: string;
          query: string;
          times: number;
        };
        ComputedFields: never;
        Insert: {
          last_at?: string;
          query: string;
          times?: number;
        };
        Update: {
          last_at?: string;
          query?: string;
          times?: number;
        };
        Relationships: [];
      };
      story_cards: {
        Row: {
          id: string;
          made_at: string;
          past_trip_id: string | null;
          shows: Database["public"]["Enums"]["card_number"][];
          shows_starting_city: boolean;
          style: Database["public"]["Enums"]["card_style"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          made_at?: string;
          past_trip_id?: string | null;
          shows?: Database["public"]["Enums"]["card_number"][];
          shows_starting_city?: boolean;
          style: Database["public"]["Enums"]["card_style"];
          user_id: string;
        };
        Update: {
          id?: string;
          made_at?: string;
          past_trip_id?: string | null;
          shows?: Database["public"]["Enums"]["card_number"][];
          shows_starting_city?: boolean;
          style?: Database["public"]["Enums"]["card_style"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "story_cards_past_trip_id_user_id_fkey";
            columns: ["past_trip_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "past_trips";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "story_cards_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "story_cards_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      strae_shorts: {
        Row: {
          clip_id: string;
          created_at: string;
          facts: NonNullable<Json>;
          footage: NonNullable<Json>;
          music_credit: string | null;
          music_track_id: string | null;
          shot_list: NonNullable<Json>;
          shown_words: string[] | null;
          voice_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          clip_id: string;
          created_at?: string;
          facts?: NonNullable<Json>;
          footage: NonNullable<Json>;
          music_credit?: string | null;
          music_track_id?: string | null;
          shot_list: NonNullable<Json>;
          shown_words?: string[] | null;
          voice_id?: string | null;
        };
        Update: {
          clip_id?: string;
          created_at?: string;
          facts?: NonNullable<Json>;
          footage?: NonNullable<Json>;
          music_credit?: string | null;
          music_track_id?: string | null;
          shot_list?: NonNullable<Json>;
          shown_words?: string[] | null;
          voice_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "strae_shorts_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: true;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
        ];
      };
      strikes: {
        Row: {
          clip_id: string | null;
          created_at: string;
          id: string;
          is_warning: boolean;
          reason: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          clip_id?: string | null;
          created_at?: string;
          id?: string;
          is_warning?: boolean;
          reason: string;
          user_id: string;
        };
        Update: {
          clip_id?: string | null;
          created_at?: string;
          id?: string;
          is_warning?: boolean;
          reason?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "strikes_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "strikes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "strikes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      suggestion_places: {
        Row: {
          message_id: string;
          place_id: string;
          poll_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          message_id: string;
          place_id: string;
          poll_id?: string | null;
        };
        Update: {
          message_id?: string;
          place_id?: string;
          poll_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "suggestion_places_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "chat_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suggestion_places_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suggestion_places_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "trip_polls";
            referencedColumns: ["id"];
          },
        ];
      };
      taste_profiles: {
        Row: {
          embedding: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          embedding: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          embedding?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "taste_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "taste_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      travel_times: {
        Row: {
          checked_at: string;
          from_place_id: string;
          is_estimate: boolean;
          meters: number | null;
          minutes: number;
          mode: Database["public"]["Enums"]["transport_mode"];
          to_place_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          from_place_id: string;
          is_estimate?: boolean;
          meters?: number | null;
          minutes: number;
          mode: Database["public"]["Enums"]["transport_mode"];
          to_place_id: string;
        };
        Update: {
          checked_at?: string;
          from_place_id?: string;
          is_estimate?: boolean;
          meters?: number | null;
          minutes?: number;
          mode?: Database["public"]["Enums"]["transport_mode"];
          to_place_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "travel_times_from_place_id_fkey";
            columns: ["from_place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "travel_times_to_place_id_fkey";
            columns: ["to_place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_ideas: {
        Row: {
          added_by: string | null;
          clip_id: string | null;
          created_at: string;
          id: string;
          is_from_strae: boolean;
          place_id: string;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          clip_id?: string | null;
          created_at?: string;
          id?: string;
          is_from_strae?: boolean;
          place_id: string;
          trip_id: string;
        };
        Update: {
          added_by?: string | null;
          clip_id?: string | null;
          created_at?: string;
          id?: string;
          is_from_strae?: boolean;
          place_id?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_ideas_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_ideas_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_ideas_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_ideas_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_ideas_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_invites: {
        Row: {
          created_by: string | null;
          expires_at: string;
          id: string;
          token_hash: string;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          token_hash: string;
          trip_id: string;
        };
        Update: {
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          token_hash?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_invites_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_invites_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_invites_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_items: {
        Row: {
          clip_id: string | null;
          cost_amount: number | null;
          cost_checked_on: string | null;
          cost_currency: string | null;
          created_at: string;
          day: string;
          ends_at: string;
          id: string;
          place_id: string;
          poll_id: string | null;
          reason: string;
          starts_at: string;
          travel_line: string | null;
          travel_meters: number | null;
          travel_minutes: number | null;
          travel_mode: Database["public"]["Enums"]["transport_mode"] | null;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          clip_id?: string | null;
          cost_amount?: number | null;
          cost_checked_on?: string | null;
          cost_currency?: string | null;
          created_at?: string;
          day: string;
          ends_at: string;
          id?: string;
          place_id: string;
          poll_id?: string | null;
          reason: string;
          starts_at: string;
          travel_line?: string | null;
          travel_meters?: number | null;
          travel_minutes?: number | null;
          travel_mode?: Database["public"]["Enums"]["transport_mode"] | null;
          trip_id: string;
        };
        Update: {
          clip_id?: string | null;
          cost_amount?: number | null;
          cost_checked_on?: string | null;
          cost_currency?: string | null;
          created_at?: string;
          day?: string;
          ends_at?: string;
          id?: string;
          place_id?: string;
          poll_id?: string | null;
          reason?: string;
          starts_at?: string;
          travel_line?: string | null;
          travel_meters?: number | null;
          travel_minutes?: number | null;
          travel_mode?: Database["public"]["Enums"]["transport_mode"] | null;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_items_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_items_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_items_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "trip_polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_items_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_legs: {
        Row: {
          arrives_at: string;
          day: string;
          departs_at: string;
          distance_meters: number | null;
          fare_amount: number | null;
          fare_checked_on: string | null;
          fare_currency: string | null;
          from_city_id: number | null;
          from_stop: string | null;
          id: string;
          line: string | null;
          mode: Database["public"]["Enums"]["transport_mode"];
          position: number;
          service_name: string | null;
          stop_count: number | null;
          to_city_id: number | null;
          to_stop: string | null;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          arrives_at: string;
          day: string;
          departs_at: string;
          distance_meters?: number | null;
          fare_amount?: number | null;
          fare_checked_on?: string | null;
          fare_currency?: string | null;
          from_city_id?: number | null;
          from_stop?: string | null;
          id?: string;
          line?: string | null;
          mode: Database["public"]["Enums"]["transport_mode"];
          position: number;
          service_name?: string | null;
          stop_count?: number | null;
          to_city_id?: number | null;
          to_stop?: string | null;
          trip_id: string;
        };
        Update: {
          arrives_at?: string;
          day?: string;
          departs_at?: string;
          distance_meters?: number | null;
          fare_amount?: number | null;
          fare_checked_on?: string | null;
          fare_currency?: string | null;
          from_city_id?: number | null;
          from_stop?: string | null;
          id?: string;
          line?: string | null;
          mode?: Database["public"]["Enums"]["transport_mode"];
          position?: number;
          service_name?: string | null;
          stop_count?: number | null;
          to_city_id?: number | null;
          to_stop?: string | null;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_legs_from_city_id_fkey";
            columns: ["from_city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_legs_to_city_id_fkey";
            columns: ["to_city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_legs_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_members: {
        Row: {
          is_contributor: boolean;
          joined_at: string;
          keep_offline: boolean;
          past_trip_added_at: string | null;
          trip_id: string;
          user_id: string;
          vote_notifications: boolean;
        };
        ComputedFields: never;
        Insert: {
          is_contributor?: boolean;
          joined_at?: string;
          keep_offline?: boolean;
          past_trip_added_at?: string | null;
          trip_id: string;
          user_id: string;
          vote_notifications?: boolean;
        };
        Update: {
          is_contributor?: boolean;
          joined_at?: string;
          keep_offline?: boolean;
          past_trip_added_at?: string | null;
          trip_id?: string;
          user_id?: string;
          vote_notifications?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "trip_members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_polls: {
        Row: {
          clip_id: string | null;
          closed_at: string | null;
          closes_at: string;
          id: string;
          is_from_strae: boolean;
          kind: Database["public"]["Enums"]["poll_kind"];
          nudged_at: string | null;
          opened_at: string;
          place_id: string;
          proposed_by: string | null;
          replaces_place_id: string | null;
          result: Database["public"]["Enums"]["poll_result"] | null;
          result_day: string | null;
          result_starts_at: string | null;
          status: Database["public"]["Enums"]["poll_status"];
          trip_id: string;
          trip_item_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          clip_id?: string | null;
          closed_at?: string | null;
          closes_at?: string;
          id?: string;
          is_from_strae?: boolean;
          kind: Database["public"]["Enums"]["poll_kind"];
          nudged_at?: string | null;
          opened_at?: string;
          place_id: string;
          proposed_by?: string | null;
          replaces_place_id?: string | null;
          result?: Database["public"]["Enums"]["poll_result"] | null;
          result_day?: string | null;
          result_starts_at?: string | null;
          status?: Database["public"]["Enums"]["poll_status"];
          trip_id: string;
          trip_item_id?: string | null;
        };
        Update: {
          clip_id?: string | null;
          closed_at?: string | null;
          closes_at?: string;
          id?: string;
          is_from_strae?: boolean;
          kind?: Database["public"]["Enums"]["poll_kind"];
          nudged_at?: string | null;
          opened_at?: string;
          place_id?: string;
          proposed_by?: string | null;
          replaces_place_id?: string | null;
          result?: Database["public"]["Enums"]["poll_result"] | null;
          result_day?: string | null;
          result_starts_at?: string | null;
          status?: Database["public"]["Enums"]["poll_status"];
          trip_id?: string;
          trip_item_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "trip_polls_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_proposed_by_fkey";
            columns: ["proposed_by"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_proposed_by_fkey";
            columns: ["proposed_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_replaces_place_id_fkey";
            columns: ["replaces_place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_polls_trip_item_id_fkey";
            columns: ["trip_item_id"];
            isOneToOne: false;
            referencedRelation: "trip_items";
            referencedColumns: ["id"];
          },
        ];
      };
      trips: {
        Row: {
          budget_amount: number | null;
          budget_currency: string | null;
          city_id: number;
          created_at: string;
          ends_on: string | null;
          id: string;
          name: string;
          owner_id: string | null;
          plan_checked_at: string | null;
          starts_from_city_id: number | null;
          starts_on: string | null;
          strae_may_suggest: boolean;
        };
        ComputedFields: never;
        Insert: {
          budget_amount?: number | null;
          budget_currency?: string | null;
          city_id: number;
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          name: string;
          owner_id?: string | null;
          plan_checked_at?: string | null;
          starts_from_city_id?: number | null;
          starts_on?: string | null;
          strae_may_suggest?: boolean;
        };
        Update: {
          budget_amount?: number | null;
          budget_currency?: string | null;
          city_id?: number;
          created_at?: string;
          ends_on?: string | null;
          id?: string;
          name?: string;
          owner_id?: string | null;
          plan_checked_at?: string | null;
          starts_from_city_id?: number | null;
          starts_on?: string | null;
          strae_may_suggest?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "trips_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_starts_from_city_id_fkey";
            columns: ["starts_from_city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          allows_ai_planning: boolean | null;
          birth_date: string;
          created_at: string;
          daily_budget_amount: number | null;
          daily_budget_currency: string | null;
          findable_by_phone: boolean;
          id: string;
          name: string | null;
          onboarding_step: Database["public"]["Enums"]["onboarding_step"];
          pace: Database["public"]["Enums"]["pace"] | null;
          phone_verified_at: string | null;
          photo_path: string | null;
          sign_up_method: Database["public"]["Enums"]["sign_up_method"];
          travels_for: Database["public"]["Enums"]["travels_for"][];
          travels_with: Database["public"]["Enums"]["travels_with"] | null;
          upload_tier: Database["public"]["Enums"]["upload_tier"];
          username: string | null;
          visibility: Database["public"]["Enums"]["visibility"];
        };
        ComputedFields: never;
        Insert: {
          allows_ai_planning?: boolean | null;
          birth_date: string;
          created_at?: string;
          daily_budget_amount?: number | null;
          daily_budget_currency?: string | null;
          findable_by_phone: boolean;
          id: string;
          name?: string | null;
          onboarding_step?: Database["public"]["Enums"]["onboarding_step"];
          pace?: Database["public"]["Enums"]["pace"] | null;
          phone_verified_at?: string | null;
          photo_path?: string | null;
          sign_up_method: Database["public"]["Enums"]["sign_up_method"];
          travels_for?: Database["public"]["Enums"]["travels_for"][];
          travels_with?: Database["public"]["Enums"]["travels_with"] | null;
          upload_tier?: Database["public"]["Enums"]["upload_tier"];
          username?: string | null;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Update: {
          allows_ai_planning?: boolean | null;
          birth_date?: string;
          created_at?: string;
          daily_budget_amount?: number | null;
          daily_budget_currency?: string | null;
          findable_by_phone?: boolean;
          id?: string;
          name?: string | null;
          onboarding_step?: Database["public"]["Enums"]["onboarding_step"];
          pace?: Database["public"]["Enums"]["pace"] | null;
          phone_verified_at?: string | null;
          photo_path?: string | null;
          sign_up_method?: Database["public"]["Enums"]["sign_up_method"];
          travels_for?: Database["public"]["Enums"]["travels_for"][];
          travels_with?: Database["public"]["Enums"]["travels_with"] | null;
          upload_tier?: Database["public"]["Enums"]["upload_tier"];
          username?: string | null;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Relationships: [];
      };
      visits: {
        Row: {
          before_joining: boolean;
          city_id: number;
          created_at: string;
          days: number | null;
          id: string;
          is_over: boolean;
          miles_from_previous: number | null;
          over_on: string | null;
          past_trip_id: string | null;
          position: number;
          source: Database["public"]["Enums"]["visit_source"];
          travel_mode: Database["public"]["Enums"]["transport_mode"] | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          before_joining?: boolean;
          city_id: number;
          created_at?: string;
          days?: number | null;
          id?: string;
          is_over: boolean;
          miles_from_previous?: number | null;
          over_on?: string | null;
          past_trip_id?: string | null;
          position?: number;
          source: Database["public"]["Enums"]["visit_source"];
          travel_mode?: Database["public"]["Enums"]["transport_mode"] | null;
          user_id: string;
        };
        Update: {
          before_joining?: boolean;
          city_id?: number;
          created_at?: string;
          days?: number | null;
          id?: string;
          is_over?: boolean;
          miles_from_previous?: number | null;
          over_on?: string | null;
          past_trip_id?: string | null;
          position?: number;
          source?: Database["public"]["Enums"]["visit_source"];
          travel_mode?: Database["public"]["Enums"]["transport_mode"] | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visits_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_past_trip_id_user_id_fkey";
            columns: ["past_trip_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "past_trips";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "visits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      want_to: {
        Row: {
          city_id: number | null;
          clip_id: string | null;
          created_at: string;
          friend_id: string | null;
          id: string;
          place_id: string | null;
          reason: Database["public"]["Enums"]["want_to_reason"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          city_id?: number | null;
          clip_id?: string | null;
          created_at?: string;
          friend_id?: string | null;
          id?: string;
          place_id?: string | null;
          reason: Database["public"]["Enums"]["want_to_reason"];
          user_id: string;
        };
        Update: {
          city_id?: number | null;
          clip_id?: string | null;
          created_at?: string;
          friend_id?: string | null;
          id?: string;
          place_id?: string | null;
          reason?: Database["public"]["Enums"]["want_to_reason"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "want_to_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_clip_id_fkey";
            columns: ["clip_id"];
            isOneToOne: false;
            referencedRelation: "clips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_friend_id_fkey";
            columns: ["friend_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_friend_id_fkey";
            columns: ["friend_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_place_id_fkey";
            columns: ["place_id"];
            isOneToOne: false;
            referencedRelation: "places";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "want_to_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      people: {
        Row: {
          has_creator_badge: boolean | null;
          id: string;
          name: string | null;
          photo_path: string | null;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          has_creator_badge?: never;
          id?: string | null;
          name?: string | null;
          photo_path?: string | null;
          username?: string | null;
        };
        Update: {
          has_creator_badge?: never;
          id?: string | null;
          name?: string | null;
          photo_path?: string | null;
          username?: string | null;
        };
        Relationships: [];
      };
      shared_rankings: {
        Row: {
          city_id: number | null;
          country_code: string | null;
          kind: Database["public"]["Enums"]["rank_kind"];
          position: number | null;
          reaction: Database["public"]["Enums"]["reaction"];
          score: number;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "rankings_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rankings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rankings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      shared_visits: {
        Row: {
          city_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "visits_city_id_fkey";
            columns: ["city_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      add_finished_trips: { Args: Record<PropertyKey, never>; Returns: string[] };
      add_past_trips: { Args: { trips: Json }; Returns: string[] };
      add_trip_ideas: {
        Args: { clip_id?: string; place_ids: string[]; trip_id: string };
        Returns: undefined;
      };
      approve_clip: {
        Args: {
          caption?: string;
          clip_id: string;
          person: string;
          remove_places?: string[];
          shows_nightlife: boolean;
        };
        Returns: undefined;
      };
      cast_vote: {
        Args: { answer: Database["public"]["Enums"]["poll_answer"]; poll_id: string };
        Returns: Database["public"]["Enums"]["poll_status"];
      };
      check_uploader: { Args: { person: string }; Returns: string };
      clear_old_clips: {
        Args: { for_real?: boolean };
        Returns: {
          clip_id: string;
          why: string;
        }[];
      };
      complete_signup: { Args: { birth_date: string; terms_version: string }; Returns: string };
      create_trip_invite: {
        Args: { trip_id: string };
        Returns: {
          expires_at: string;
          token: string;
        }[];
      };
      delete_upload: {
        Args: { clip_id: string; person: string };
        Returns: {
          id: string;
          listed_at: string;
          video_asset_id: string | null;
          video_upload_id: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "files_to_delete";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json };
      get_board: {
        Args: { after?: number; audience: string; measure: string };
        Returns: {
          behind: number;
          countries: number;
          days_away: number;
          is_me: boolean;
          line: number;
          name: string;
          people_count: number;
          photo_path: string;
          place: number;
          user_id: string;
          username: string;
          value: number;
        }[];
      };
      get_booking_links: {
        Args: { person: string; place_id?: string; trip_id?: string };
        Returns: {
          is_tracked: boolean;
          link_id: string;
          partner: string;
          price_amount: number;
          price_checked_on: string;
          price_currency: string;
          spot_id: string;
          url: string;
        }[];
      };
      get_creator: {
        Args: { person_id: string };
        Returns: {
          bio: string;
          city_id: number;
          clip_count: number;
          follower_count: number;
          has_creator_badge: boolean;
          id: string;
          is_followed: boolean;
          name: string;
          photo_path: string;
          place_count: number;
          posting_since: string;
          username: string;
        }[];
      };
      get_friend_activity: {
        Args: Record<PropertyKey, never>;
        Returns: {
          city_id: number;
          did: string;
          id: string;
          name: string;
          photo_path: string;
          user_id: string;
          username: string;
        }[];
      };
      get_friend_requests: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          knows: string[];
          name: string;
          photo_path: string;
          username: string;
        }[];
      };
      get_friends: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cities: number;
          countries: number;
          id: string;
          name: string;
          photo_path: string;
          username: string;
        }[];
      };
      get_globe_counts: {
        Args: { person_id: string };
        Returns: {
          cities: number;
          countries: number;
          days_away: number;
        }[];
      };
      get_hidden_trip_likes: {
        Args: { trip_id: string };
        Returns: {
          bar_id: string;
          liked_by: string[];
        }[];
      };
      get_person: {
        Args: { person_id: string };
        Returns: {
          id: string;
          joined_in: string;
          name: string;
          photo_path: string;
          username: string;
        }[];
      };
      get_review_queue: { Args: { person: string; skip?: number }; Returns: Json };
      get_saved_count: {
        Args: { city_id?: number; country_code?: string; place_id?: string };
        Returns: number;
      };
      get_saved_this_week: {
        Args: Record<PropertyKey, never>;
        Returns: {
          city_id: number;
          people: number;
          place_id: string;
        }[];
      };
      get_short_credits: {
        Args: { clip_ids: string[] };
        Returns: {
          clip_id: string;
          footage: Json;
          has_ai_voice: boolean;
          music: string;
        }[];
      };
      get_trip_bars: {
        Args: { trip_id: string };
        Returns: {
          city_id: number;
          id: string;
          latitude: number;
          longitude: number;
          minimum_age: number;
          name: string;
        }[];
      };
      get_trip_invite: {
        Args: { token: string };
        Returns: {
          city_id: number;
          ends_on: string;
          invited_by: string;
          inviter_name: string;
          inviter_photo_path: string;
          inviter_username: string;
          is_member: boolean;
          member_count: number;
          starts_on: string;
          trip_id: string;
          trip_name: string;
        }[];
      };
      get_trip_likes: {
        Args: { trip_id: string };
        Returns: {
          clip_id: string;
          user_id: string;
        }[];
      };
      is_reviewer: { Args: { person: string }; Returns: boolean };
      is_username_free: { Args: { username: string }; Returns: boolean };
      join_trip: { Args: { token: string }; Returns: string };
      leave_trip: { Args: { next_owner_id?: string; trip_id: string }; Returns: undefined };
      match_contacts: {
        Args: { phone_hashes: string[] };
        Returns: {
          id: string;
          name: string;
          photo_path: string;
          username: string;
        }[];
      };
      move_ranking: { Args: { place: number; ranking_id: string }; Returns: undefined };
      nudge_voters: { Args: { trip_id: string }; Returns: undefined };
      post_upload: {
        Args: {
          caption: string;
          city_id: number;
          clip_id: string;
          confirms_ownership: boolean;
          cover_second: number;
          places: Json;
        };
        Returns: undefined;
      };
      propose_places: {
        Args: { clip_id?: string; place_ids: string[]; trip_id: string };
        Returns: string[];
      };
      propose_removal: { Args: { trip_item_id: string }; Returns: string };
      propose_suggestion: { Args: { message_id: string; place_id: string }; Returns: string };
      record_city_visit: { Args: { city_id: number; from_main_city: boolean }; Returns: undefined };
      reject_clip: {
        Args: { clip_id: string; person: string; reason: string };
        Returns: undefined;
      };
      remove_trip_idea: { Args: { idea_id: string }; Returns: undefined };
      replace_past_trip: { Args: { past_trip_id: string; trip: Json }; Returns: undefined };
      save_booking_tap: {
        Args: { link_id: string; person: string; trip_item_id?: string };
        Returns: undefined;
      };
      save_push_token: { Args: { token: string }; Returns: undefined };
      save_ranking: {
        Args: {
          answers?: Json;
          city_id?: number;
          country_code?: string;
          past_trip_id?: string;
          place: number;
          reaction: Database["public"]["Enums"]["reaction"];
        };
        Returns: string;
      };
      search_clips: { Args: { in_city?: number; query: string }; Returns: string[] };
      search_missed: { Args: { query: string }; Returns: string };
      search_people: {
        Args: { query: string };
        Returns: {
          city_id: number;
          clip_count: number;
          id: string;
          name: string;
          photo_path: string;
          username: string;
        }[];
      };
      search_places: {
        Args: { in_city?: number; query: string };
        Returns: {
          city_id: number;
          place_id: string;
        }[];
      };
      start_code_request: { Args: { device_hash: string; phone_hash: string }; Returns: string };
      start_upload: {
        Args: { person: string; seconds: number; upload_id: string };
        Returns: string;
      };
      take_down_clip: {
        Args: { clip_id: string; person: string; reason: string };
        Returns: undefined;
      };
    };
    Enums: {
      card_number: "days" | "cities" | "photos" | "miles" | "score" | "friends" | "plan";
      card_style:
        | "boarding-pass"
        | "receipt"
        | "route"
        | "in-four"
        | "title-card"
        | "contact-sheet"
        | "invite-tag"
        | "globe"
        | "place";
      chat_item_kind: "message" | "clip" | "vote" | "suggestion" | "joined";
      clip_source: "strae-short" | "user-upload" | "creator-upload";
      clip_status:
        | "uploading"
        | "processing"
        | "in-review"
        | "team-only"
        | "live"
        | "rejected"
        | "removed";
      consent_document:
        | "terms"
        | "privacy-policy"
        | "community-rules"
        | "upload-terms"
        | "ai-planning";
      friendship_status: "requested" | "accepted";
      license_kind: "upload" | "creator" | "stock" | "own-footage";
      notification_kind:
        | "vote"
        | "plan-change"
        | "message"
        | "friend-request"
        | "board"
        | "suggestion";
      onboarding_step:
        | "name"
        | "home"
        | "travels-for"
        | "with-and-pace"
        | "past-trips"
        | "visibility"
        | "done";
      pace: "relaxed" | "balanced" | "packed";
      past_trip_source: "photos" | "by-hand" | "strae";
      place_kind:
        | "food"
        | "cafe"
        | "nightlife"
        | "sight"
        | "worship"
        | "culture"
        | "show"
        | "outdoors"
        | "fun"
        | "shopping";
      plan_trigger: "new" | "edit";
      poll_answer: "yes" | "yes-without-me" | "no";
      poll_kind: "add" | "remove" | "swap";
      poll_result: "placed" | "kept-as-idea" | "no-room" | "removed" | "left-as-is";
      poll_status: "open" | "passed" | "failed";
      rank_kind: "country" | "city" | "trip";
      reaction: "loved" | "fine" | "not-for-me";
      removal_request_kind: "copyright" | "intimate-image";
      report_reason:
        | "wrong-place"
        | "impersonation"
        | "scam"
        | "unsafe"
        | "nudity"
        | "harassment"
        | "filmed-without-consent"
        | "copyright"
        | "other";
      sign_up_method: "apple" | "google" | "phone" | "email";
      transport_mode: "walk" | "transit" | "train" | "bus" | "car" | "boat" | "plane";
      travels_for: "food" | "culture" | "nightlife" | "budget" | "slow" | "overland";
      travels_with: "alone" | "friends" | "partner";
      upload_tier: "viewer" | "uploader" | "creator";
      visibility: "only-me" | "friends" | "everyone";
      visit_source: "photos" | "by-hand" | "strae" | "app-open";
      want_to_reason: "clip" | "search" | "friend";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      card_number: ["days", "cities", "photos", "miles", "score", "friends", "plan"],
      card_style: [
        "boarding-pass",
        "receipt",
        "route",
        "in-four",
        "title-card",
        "contact-sheet",
        "invite-tag",
        "globe",
        "place",
      ],
      chat_item_kind: ["message", "clip", "vote", "suggestion", "joined"],
      clip_source: ["strae-short", "user-upload", "creator-upload"],
      clip_status: [
        "uploading",
        "processing",
        "in-review",
        "team-only",
        "live",
        "rejected",
        "removed",
      ],
      consent_document: [
        "terms",
        "privacy-policy",
        "community-rules",
        "upload-terms",
        "ai-planning",
      ],
      friendship_status: ["requested", "accepted"],
      license_kind: ["upload", "creator", "stock", "own-footage"],
      notification_kind: [
        "vote",
        "plan-change",
        "message",
        "friend-request",
        "board",
        "suggestion",
      ],
      onboarding_step: [
        "name",
        "home",
        "travels-for",
        "with-and-pace",
        "past-trips",
        "visibility",
        "done",
      ],
      pace: ["relaxed", "balanced", "packed"],
      past_trip_source: ["photos", "by-hand", "strae"],
      place_kind: [
        "food",
        "cafe",
        "nightlife",
        "sight",
        "worship",
        "culture",
        "show",
        "outdoors",
        "fun",
        "shopping",
      ],
      plan_trigger: ["new", "edit"],
      poll_answer: ["yes", "yes-without-me", "no"],
      poll_kind: ["add", "remove", "swap"],
      poll_result: ["placed", "kept-as-idea", "no-room", "removed", "left-as-is"],
      poll_status: ["open", "passed", "failed"],
      rank_kind: ["country", "city", "trip"],
      reaction: ["loved", "fine", "not-for-me"],
      removal_request_kind: ["copyright", "intimate-image"],
      report_reason: [
        "wrong-place",
        "impersonation",
        "scam",
        "unsafe",
        "nudity",
        "harassment",
        "filmed-without-consent",
        "copyright",
        "other",
      ],
      sign_up_method: ["apple", "google", "phone", "email"],
      transport_mode: ["walk", "transit", "train", "bus", "car", "boat", "plane"],
      travels_for: ["food", "culture", "nightlife", "budget", "slow", "overland"],
      travels_with: ["alone", "friends", "partner"],
      upload_tier: ["viewer", "uploader", "creator"],
      visibility: ["only-me", "friends", "everyone"],
      visit_source: ["photos", "by-hand", "strae", "app-open"],
      want_to_reason: ["clip", "search", "friend"],
    },
  },
} as const;
