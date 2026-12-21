import { isQadisiyahProjectId } from '../../../supabase/functions/_shared/school-project';
import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { schoolRpc, type SchoolLiveProfile } from './api';
import './identity.css';

const kashoufi = { name: 'كشوفي', mark: '/logo.png', home: '/' };
const qadisiyah = { name: 'متوسطة القادسية', mark: '/qadisiyah/mark.svg', home: '/qadisiyah' };
export const isQadisiyahProject = isQadisiyahProjectId(import.meta.env.VITE_SUPABASE_PROJECT_ID);

const SchoolIdentityContext = createContext<{
  identity: typeof kashoufi;
  branded: boolean;
  userId: string | null | undefined;
  profile: SchoolLiveProfile | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}>({ identity: kashoufi, branded: false, userId: null, profile: null, loading: false, error: null, reload: () => {} });

export function SchoolIdentityProvider({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const [userId, setUserId] = useState<string | null | undefined>();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const current = useQuery({
    queryKey: ['school-live-profile', userId],
    queryFn: () => schoolRpc('school_live_profile', {}),
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
  });

  const branded = isQadisiyahProject || current.data?.brand === 'qadisiyah' || pathname.startsWith('/qadisiyah')
    || pathname === '/parent'
    || pathname === '/auth' && new URLSearchParams(search).get('school') === 'qadisiyah';
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-qadisiyah', branded);
    if (!branded) return;
    const assets = [
      ['link[rel="manifest"]', 'href', '/qadisiyah/manifest.json'],
      ['link[rel="icon"]', 'href', '/qadisiyah/icon-192.png'],
      ['link[rel="apple-touch-icon"]', 'href', '/qadisiyah/apple-touch-icon.png'],
      ['meta[name="theme-color"]', 'content', '#382f42'],
    ];
    const restore = assets.map(([selector, attribute, value]) => {
      const element = document.querySelector(selector);
      const previous = element?.getAttribute(attribute);
      element?.setAttribute(attribute, value);
      return () => {
        if (previous == null) element?.removeAttribute(attribute);
        else element?.setAttribute(attribute, previous);
      };
    });
    return () => {
      document.documentElement.removeAttribute('data-qadisiyah');
      restore.forEach((undo) => undo());
    };
  }, [branded]);

  return (
    <SchoolIdentityContext.Provider value={{
      identity: branded ? qadisiyah : kashoufi,
      branded,
      userId,
      profile: current.data ?? null,
      loading: userId === undefined || Boolean(userId && current.isPending),
      error: current.error,
      reload: () => { void current.refetch(); },
    }}>
      {children}
    </SchoolIdentityContext.Provider>
  );
}

export const useSchoolIdentity = () => useContext(SchoolIdentityContext);
