import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastContainer } from '../components/common/ToastContainer';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { FIXED_ADMIN_EMAIL } from '../lib/passwordPolicy';
import { AdminPage } from '../pages/AdminPage';

describe('Single-Owner Admin Route Protection & Fixed Username', () => {
  it('shows Admin Login gate locked to gowtham892522@gmail.com with no public registration', async () => {
    render(
      <MemoryRouter>
        <NotificationProvider>
          <AuthProvider>
            <ToastContainer />
            <AdminPage />
          </AuthProvider>
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Admin Portal' })).toBeInTheDocument();
    expect(screen.queryByText('Portfolio Overview')).not.toBeInTheDocument();

    const emailInput = screen.getByLabelText('Fixed Owner Username');
    expect(emailInput).toHaveValue(FIXED_ADMIN_EMAIL);
    expect(emailInput).toHaveAttribute('readonly');

    const submitBtn = screen.getByRole('button', { name: /Sign In to Dashboard/i });
    expect(submitBtn).toBeEnabled();
    expect(screen.getByRole('link', { name: /Back to Public Portfolio/i })).toHaveAttribute(
      'href',
      '/'
    );
  });

  it('allows switching to Initial Setup and displays live 5-rule password validation', async () => {
    render(
      <MemoryRouter>
        <NotificationProvider>
          <AuthProvider>
            <ToastContainer />
            <AdminPage />
          </AuthProvider>
        </NotificationProvider>
      </MemoryRouter>
    );

    const setupTab = await screen.findByRole('tab', { name: 'Initial Setup' });
    fireEvent.click(setupTab);

    const pwInput = screen.getByLabelText('Create Initial Password');
    fireEvent.change(pwInput, { target: { value: 'Gowtham@123' } });
    expect(screen.getByTestId('password-strength-badge')).toHaveTextContent('Strength: Strong');
  });
});
