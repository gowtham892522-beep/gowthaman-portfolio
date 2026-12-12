import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastContainer } from '../components/common/ToastContainer';
import { NotificationProvider, useNotifications } from '../context/NotificationContext';

function TriggerHarness() {
  const { notify } = useNotifications();
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          void notify({
            type: 'success',
            message: 'Certificate uploaded successfully!',
            durationMs: 2000,
          })
        }
      >
        Trigger Success
      </button>
      <button
        type="button"
        onClick={() =>
          void notify({
            type: 'error',
            message: 'Upload failed. Please try again.',
            durationMs: 0,
          })
        }
      >
        Trigger Error
      </button>
    </div>
  );
}

describe('Notification toast system', () => {
  it('renders multiple toasts, supports manual dismiss and auto-dismiss', async () => {
    vi.useFakeTimers();
    render(
      <NotificationProvider>
        <ToastContainer />
        <TriggerHarness />
      </NotificationProvider>
    );

    fireEvent.click(screen.getByText('Trigger Success'));
    fireEvent.click(screen.getByText('Trigger Error'));

    expect(screen.getByText('Certificate uploaded successfully!')).toBeInTheDocument();
    expect(screen.getByText('Upload failed. Please try again.')).toBeInTheDocument();

    // Auto-dismisses the 2000ms success toast, keeps persistent error toast
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.queryByText('Certificate uploaded successfully!')).not.toBeInTheDocument();
    expect(screen.getByText('Upload failed. Please try again.')).toBeInTheDocument();

    // Manual dismiss
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Upload failed. Please try again.')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
