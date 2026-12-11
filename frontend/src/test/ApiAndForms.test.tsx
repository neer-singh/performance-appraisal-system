import { afterEach, describe, expect, it } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { AuthProvider } from '../context/AuthContext';
import { ApiError, api, httpClient, setApiDevUserId } from '../lib/api';
import { AdminPortalPage } from '../pages/AdminPortalPage';

const originalAdapter = httpClient.defaults.adapter;

afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
  setApiDevUserId(null);
});

describe('Axios api service & interceptors', () => {
  it('attaches X-Dev-User-Id header through the Axios request interceptor', async () => {
    let capturedUserId: string | null = null;
    const mockAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      capturedUserId = config.headers.get('X-Dev-User-Id')?.toString() ?? null;
      return {
        data: [],
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    httpClient.defaults.adapter = mockAdapter;
    setApiDevUserId('emp-arjun');

    await api.getCycles();
    expect(capturedUserId).toBe('emp-arjun');
  });

  it('normalizes AxiosError payloads into ApiError', async () => {
    const mockAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Request failed with status code 422', 'ERR_BAD_REQUEST', config, undefined, {
        data: {
          error: 'Weightage must sum to 100%',
          code: 'INVALID_WEIGHTAGE',
          errors: ['Adjust KRA weights to equal 100%.'],
        },
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: new AxiosHeaders(),
        config,
      });
    };

    httpClient.defaults.adapter = mockAdapter;

    await expect(api.getMe()).rejects.toMatchObject({
      name: 'Error',
      status: 422,
      code: 'INVALID_WEIGHTAGE',
      message: 'Weightage must sum to 100%',
      errors: ['Adjust KRA weights to equal 100%.'],
    });

    await expect(api.getMe()).rejects.toBeInstanceOf(ApiError);
  });
});

describe('React Hook Form + Zod modal validation in AdminPortalPage', () => {
  it('validates Create Appraisal Cycle modal fields with Zod before enabling submit', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <AdminPortalPage />
        </AuthProvider>
      </QueryClientProvider>,
    );

    const createCycleBtn = await screen.findByRole('button', { name: /Create Appraisal Cycle/i });
    await user.click(createCycleBtn);

    const submitBtn = screen.getByRole('button', { name: /Create Draft Cycle/i });
    expect(submitBtn).toBeDisabled();

    const cycleNameInput = screen.getByPlaceholderText(/FY 2026-27 Mid-Year Review/i);
    await user.type(cycleNameInput, 'A');
    expect(await screen.findByText(/Cycle name is required/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.type(cycleNameInput, 'nnual Cycle FY 2026-27');
    await waitFor(() => expect(submitBtn).toBeEnabled());
  });
});
