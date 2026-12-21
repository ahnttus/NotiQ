export interface Env {
  META_APP_SECRET: string;
  META_VERIFY_TOKEN: string;
  META_PAGE_ACCESS_TOKEN: string;
  META_PAGE_ID?: string;
  META_GRAPH_API_VERSION?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ADMIN_API_SECRET?: string;
}
