import { afterEach, describe, expect, it } from '@jest/globals';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { ApiError, api, httpClient } from '@/lib/api';

const originalAdapter = httpClient.defaults.adapter;

afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
});

describe('Axios api service & interceptors', () => {
  it('normalizes AxiosError payloads into ApiError', async () => {
    const mockAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Request failed with status code 422', 'ERR_BAD_REQUEST', config, undefined, {
        data: {
          error: 'Weightage must sum to 100%',
          code: 'INVALID_WEIGHTAGE',
          errors: ['Adjust Goal weights to equal 100%.'],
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
      errors: ['Adjust Goal weights to equal 100%.'],
    });

    await expect(api.getMe()).rejects.toBeInstanceOf(ApiError);
  });
});
