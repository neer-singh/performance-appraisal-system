import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react';
import * as echarts from 'echarts/core';
import { EChartBox } from '@/components/charts/EChartBox';

jest.mock('echarts/core', () => ({ init: jest.fn(), use: jest.fn() }));
jest.mock('echarts/charts', () => ({}));
jest.mock('echarts/components', () => ({}));
jest.mock('echarts/renderers', () => ({}));

const chart = {
  setOption: jest.fn(),
  resize: jest.fn(),
  dispose: jest.fn(),
};

afterEach(() => {
  jest.mocked(echarts.init).mockReset();
  chart.setOption.mockReset();
  chart.resize.mockReset();
  chart.dispose.mockReset();
});

describe('EChartBox lifecycle', () => {
  it('initializes, resizes, and disposes its chart instance', () => {
    jest.mocked(echarts.init).mockReturnValue(chart as never);
    const option = { title: { text: 'Cycle progress' } };
    const { container, unmount } = render(<EChartBox option={option} height={240} />);

    expect(container.firstChild).toHaveStyle({ height: '240px', width: '100%' });
    expect((echarts.init as jest.Mock).mock.calls[0][0]).toBe(container.firstChild);
    expect(chart.setOption).toHaveBeenCalledWith(option);
    fireEvent.resize(window);
    expect(chart.resize).toHaveBeenCalledTimes(1);

    unmount();
    expect(chart.dispose).toHaveBeenCalledTimes(1);
    fireEvent.resize(window);
    expect(chart.resize).toHaveBeenCalledTimes(1);
  });
});
