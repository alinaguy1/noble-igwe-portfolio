import { createClient } from 'https://esm.sh/@sanity/client@8.18.0';

export const sanityClient = createClient({
  projectId: 'la88d1p5',
  dataset: 'production',
  apiVersion: '2025-01-01',
  useCdn: true,
});