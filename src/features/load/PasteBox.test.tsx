// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasteBox } from './PasteBox';

afterEach(cleanup);

function paste(files: File[], text = ''): void {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { files, getData: () => text } });
  act(() => { window.dispatchEvent(event); });
}
const pdf = new File(['%PDF-1.4'], 'demo.pdf');

describe('the paste box', () => {
  it('passes on each lot of files, however many times', () => {
    const onFiles = vi.fn();
    render(<PasteBox isDisabled={false} onFiles={onFiles} />);
    paste([pdf, pdf]);
    paste([pdf]);
    expect(onFiles.mock.calls).toEqual([[[pdf, pdf]], [[pdf]]]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says what to do instead when it gets text or nothing', () => {
    const onFiles = vi.fn();
    render(<PasteBox isDisabled={false} onFiles={onFiles} />);
    paste([], 'Dear customer');
    expect(screen.getByRole('status').textContent).toContain('text, not a file');
    paste([]);
    expect(screen.getByRole('status').textContent).toContain('tap Choose files');
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('takes a PDF from the button where a browser allows it, and gives advice where it doesn’t', async () => {
    const onFiles = vi.fn();
    const user = userEvent.setup();
    render(<PasteBox isDisabled={false} onFiles={onFiles} />);
    const read = vi.spyOn(navigator.clipboard, 'read');
    read.mockResolvedValueOnce([{ types: ['application/pdf'], getType: async () => new Blob(['%PDF-1.4']) } as unknown as ClipboardItem]);
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ type: 'application/pdf' })]);
    read.mockRejectedValueOnce(new Error('not allowed'));
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    expect(screen.getByRole('status').textContent).toContain('No file came through');
  });
});
