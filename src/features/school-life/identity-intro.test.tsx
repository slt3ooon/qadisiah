import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IdentityIntro } from './IdentityIntro';

afterEach(() => { cleanup(); sessionStorage.clear(); });

describe('IdentityIntro', () => {
  it('shows the intro over the page and can be skipped', async () => {
    render(<IdentityIntro><p>شاشة الدخول</p></IdentityIntro>);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('مركز إثراء في الظهران')).toBeTruthy();
    expect(screen.getByText('شاشة الدخول')).toBeTruthy();
    fireEvent.click(screen.getByText('تخطي المقدمة'));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 800)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sessionStorage.getItem('qadisiyah-identity-intro-seen')).toBe('1');
  });

  it('does not show again in the same session', () => {
    sessionStorage.setItem('qadisiyah-identity-intro-seen', '1');
    render(<IdentityIntro><p>شاشة الدخول</p></IdentityIntro>);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('شاشة الدخول')).toBeTruthy();
  });
});
