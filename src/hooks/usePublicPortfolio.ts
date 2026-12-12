import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchPublicPortfolio } from '../services/portfolioService';
import type { PublicPortfolioData } from '../types/portfolio';

const EMPTY_DATA: PublicPortfolioData = {
  profile: null,
  categories: [],
  experiences: [],
  skills: [],
  education: [],
  projects: [],
  certificates: [],
  languages: [],
  customContents: [],
  snapshots: [],
  careerProfile: null,
  resumeSettings: null,
  siteSettings: null,
};

export function triggerPublicPortfolioRefresh(): void {
  window.dispatchEvent(new CustomEvent('portfolio:refresh'));
}

export function usePublicPortfolio() {
  const [data, setData] = useState<PublicPortfolioData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const result = await fetchPublicPortfolio();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portfolio data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);

    const handleManualRefresh = () => {
      void load(false);
    };
    window.addEventListener('portfolio:refresh', handleManualRefresh);

    if (!isSupabaseConfigured) {
      return () => {
        window.removeEventListener('portfolio:refresh', handleManualRefresh);
      };
    }

    const watchedTables = [
      'profiles',
      'categories',
      'experiences',
      'skills',
      'education',
      'projects',
      'certificates',
      'languages',
      'custom_contents',
      'career_profiles',
      'resume_settings',
      'site_settings',
    ];

    const channel = supabase.channel('public-portfolio-live');
    watchedTables.forEach((tbl) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tbl },
        () => {
          void load(false);
        }
      );
    });
    channel.subscribe();

    return () => {
      window.removeEventListener('portfolio:refresh', handleManualRefresh);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  return { data, loading, error, reload: () => load(true) };
}
