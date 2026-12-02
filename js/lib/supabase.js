import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY
} from '../../supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export { supabase };

export async function getClient() {
  return supabase;
}
