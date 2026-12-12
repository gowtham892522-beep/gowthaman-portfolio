import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastContainer } from '../components/common/ToastContainer';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { PublicPortfolioPage } from '../pages/PublicPortfolioPage';

describe('Public Portfolio Access & Resume Download Options (No Login Required)', () => {
  it('renders full portfolio content, CGPA details, and Resume Download Options dialog', async () => {
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-resume');
    window.URL.revokeObjectURL = vi.fn();

    render(
      <MemoryRouter>
        <NotificationProvider>
          <AuthProvider>
            <ToastContainer />
            <PublicPortfolioPage />
          </AuthProvider>
        </NotificationProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Gowthaman D' })).toBeInTheDocument();

    const portrait = screen.getByAltText('Professional portrait of Gowthaman D');
    expect(portrait).toHaveAttribute('src', '/assets/gowthaman-profile.webp');

    // Header has no GD square logo mark
    expect(document.querySelector('.pub-brand-mark')).toBeNull();
    expect(document.querySelector('.pub-brand-name')?.textContent).toBe('Gowthaman D');

    // Project displays relevant marketing image
    const projImg = screen.getByAltText(
      'Exploring the Impact of Promotional Campaigns on Marketing Strategies in Hero MotoCorp Ltd.'
    );
    expect(projImg).toHaveAttribute('src', '/assets/project-hero-motocorp-marketing.jpg');

    // Certificates do not show "Original PDF Credential" placeholder
    expect(screen.queryByText('Original PDF Credential')).not.toBeInTheDocument();

    expect(screen.getByText('HR – Human Resource Management')).toBeInTheDocument();
    expect(screen.getByText('Recilens Corporation Pvt.')).toBeInTheDocument();
    expect(screen.getByText('International Human Resource Management')).toBeInTheDocument();

    // Updated Education & CGPA labels
    expect(screen.getByText('Master of Business Administration')).toBeInTheDocument();
    expect(screen.getByText('8.0 Current CGPA (Second Semester)')).toBeInTheDocument();
    expect(screen.getByText('Bachelor of Business Administration')).toBeInTheDocument();
    expect(screen.getByText('6.2 Overall CGPA')).toBeInTheDocument();

    const adminLinks = screen.getAllByRole('link', { name: 'Admin' });
    expect(adminLinks.length).toBeGreaterThanOrEqual(1);
    adminLinks.forEach((link) => expect(link).toHaveAttribute('href', '/admin'));

    expect(screen.queryByText('Experience Management')).not.toBeInTheDocument();
    expect(screen.queryByText('Category Management')).not.toBeInTheDocument();

    // Clicking Download Resume opens Resume Download Options dialog
    fireEvent.click(screen.getAllByRole('button', { name: /Download Resume/i })[0]);
    expect(await screen.findByRole('heading', { name: 'Resume Download Options' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes — Include Photograph' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No — Without Photograph' })).toBeInTheDocument();
    expect(screen.getByLabelText('B. Resume Colour Style')).toHaveValue('Original PPT Colours');

    // Preview Resume toggles live preview pane
    fireEvent.click(screen.getByRole('button', { name: /Preview Resume/i }));
    expect(screen.getByText(/Times-Roman \/ Times-Bold/i)).toBeInTheDocument();

    // Choose No photograph + Black & White ATS and download
    fireEvent.click(screen.getByRole('button', { name: 'No — Without Photograph' }));
    fireEvent.change(screen.getByLabelText('B. Resume Colour Style'), {
      target: { value: 'Black & White ATS' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Download My Resume PDF/i }));
    expect(await screen.findByText(/Your resume download is starting\./i)).toBeInTheDocument();
  });
});
