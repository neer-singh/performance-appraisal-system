import { describe, expect, it, jest } from '@jest/globals';
import { StrictMode, type ReactElement, type ReactNode } from 'react';

const mockRender = jest.fn<(element: ReactNode) => void>();
const mockCreateRoot = jest.fn<(element: Element | DocumentFragment) => { render: typeof mockRender }>(
  () => ({
    render: mockRender,
  }),
);

jest.mock('react-dom/client', () => ({ createRoot: mockCreateRoot }));
jest.mock('@/App', () => ({ App: () => null }));
jest.mock('@/index.css', () => ({}));

describe('frontend entry point', () => {
  it('mounts the strict-mode app into the root element', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    await import('@/main');

    const mountedRoot = (mockCreateRoot.mock.calls as unknown as Array<[Element | DocumentFragment]>)[0][0];
    expect(mountedRoot).toBe(root);
    expect(mockRender).toHaveBeenCalledTimes(1);
    expect((mockRender.mock.calls[0][0] as ReactElement).type).toBe(StrictMode);
    root.remove();
  });
});
