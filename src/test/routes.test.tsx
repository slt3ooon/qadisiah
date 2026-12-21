import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

// Mock recharts ResponsiveContainer to avoid size observer issues in test
vi.mock('recharts', async () => {
  const actual: any = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => <div data-testid="responsive-container">{children}</div>,
  };
});

describe('Page Components Render Check', () => {
  it('renders Index without crashing', async () => {
    const Index = (await import('@/pages/Index')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/']}>
            <Index />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  });

  it('renders AuthLogin without crashing', async () => {
    const AuthLogin = (await import('@/pages/AuthLogin')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/auth']}>
            <AuthLogin />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  });

  it('renders StudentDashboardNew without crashing', async () => {
    const StudentDashboardNew = (await import('@/pages/StudentDashboardNew')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/student-dashboard-new']}>
            <StudentDashboardNew />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  }, 20000);

  it('renders TeacherDashboardNew without crashing', async () => {
    const TeacherDashboardNew = (await import('@/pages/TeacherDashboardNew')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/teacher-dashboard-new']}>
            <TeacherDashboardNew />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  });

  it('renders PrincipalDashboard without crashing', async () => {
    const PrincipalDashboard = (await import('@/pages/PrincipalDashboard')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/principal-dashboard']}>
            <PrincipalDashboard />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  });

  it('renders ActivitiesPage without crashing', async () => {
    const ActivitiesPage = (await import('@/pages/ActivitiesPage')).default;
    const { container } = render(
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/activities']}>
            <ActivitiesPage />
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>
    );
    expect(container).toBeDefined();
  });

  it('Header hides chat and activities on home page, but shows them on dashboards', async () => {
    const { Header } = await import('@/components/Header');

    // 1. Home page render
    const homeRender = render(
      <MemoryRouter initialEntries={['/']}>
        <Header />
      </MemoryRouter>
    );
    expect(homeRender.queryByTitle('الأنشطة')).toBeNull();
    expect(homeRender.queryByTitle('المحادثات')).toBeNull();
    homeRender.unmount();

    // 2. Teacher Dashboard render
    const teacherRender = render(
      <MemoryRouter initialEntries={['/teacher-dashboard-new']}>
        <Header user={{ name: 'أ. أحمد', role: 'teacher' }} />
      </MemoryRouter>
    );
    expect(teacherRender.getByTitle('الأنشطة')).toBeDefined();
    expect(teacherRender.getByTitle('المحادثات')).toBeDefined();
    teacherRender.unmount();

    // 3. Student Dashboard render
    const studentRender = render(
      <MemoryRouter initialEntries={['/student-dashboard-new']}>
        <Header user={{ name: 'طالب', role: 'student' }} />
      </MemoryRouter>
    );
    expect(studentRender.getByTitle('الأنشطة')).toBeDefined();
    expect(studentRender.getByTitle('المحادثات')).toBeDefined();
    studentRender.unmount();

    // 4. Principal Dashboard render
    const principalRender = render(
      <MemoryRouter initialEntries={['/principal-dashboard']}>
        <Header user={{ name: 'المدير', role: 'principal' }} />
      </MemoryRouter>
    );
    expect(principalRender.getByTitle('الأنشطة')).toBeDefined();
    expect(principalRender.getByTitle('المحادثات')).toBeDefined();
    principalRender.unmount();
  });
});
