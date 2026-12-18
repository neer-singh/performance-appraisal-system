import '@testing-library/jest-dom/jest-globals';

const storage = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, String(value)),
  removeItem: (key: string) => storage.delete(key),
  clear: () => storage.clear(),
};

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: localStorageMock });

// Radix UI primitives (Select) rely on pointer-capture and scrollIntoView APIs that jsdom does not implement.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined;
}

// Permissions follow the faked user's kind, so page tests do not need to fake the permissions API.
jest.mock('@/context/usePermissions', () => ({
  usePermissions: () => {
    const { useAuth } = jest.requireActual<typeof import('@/context/AuthContext')>('@/context/AuthContext');
    const mocked = jest.requireMock<typeof import('@/context/AuthContext')>('@/context/AuthContext');
    const auth = (mocked?.useAuth ?? useAuth)();
    const { permissionsFor } = jest.requireActual<typeof import('./permissionsFor')>('./permissionsFor');
    const held = new Set(permissionsFor(auth.currentUser?.role));
    return { can: (key: string) => held.has(key), isLoading: false };
  },
  useFeatureStatus: () => () => 'Working',
}));
