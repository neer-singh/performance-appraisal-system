import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EChartsOption } from 'echarts';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { EChartBox } from '../components/charts/EChartBox';

export function AnalyticsPage() {
  const { activeCycle, currentUser } = useAuth();
  const cycleId = activeCycle?.id ?? '';

  const analyticsQuery = useQuery({
    queryKey: ['analytics-goals', cycleId, currentUser?.id],
    queryFn: () => api.getGoalsAnalytics(cycleId),
    enabled: Boolean(cycleId && currentUser?.id),
  });

  const data = analyticsQuery.data;

  const funnelOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 24, bottom: 40 },
      xAxis: {
        type: 'category',
        data: data.statusFunnel.map((s) => s.status),
        axisLabel: { fontSize: 11, color: '#475569' },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: '#64748b' },
      },
      series: [
        {
          name: 'Employees',
          type: 'bar',
          barWidth: '48%',
          data: data.statusFunnel.map((s) => s.count),
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: (params) => {
              const palette = ['#94a3b8', '#64748b', '#2563eb', '#f59e0b', '#10b981', '#7c3aed'];
              return palette[params.dataIndex % palette.length];
            },
          },
        },
      ],
    };
  }, [data]);

  const deptOption = useMemo<EChartsOption>(() => {
    if (!data) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#475569' } },
      grid: { left: 110, right: 24, top: 20, bottom: 44 },
      xAxis: { type: 'value', minInterval: 1 },
      yAxis: {
        type: 'category',
        data: data.departmentProgress.map((d) => d.departmentName),
        axisLabel: { color: '#334155', fontSize: 12 },
      },
      series: [
        {
          name: 'Approved / Locked',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => d.approvedOrLocked),
          itemStyle: { color: '#10b981' },
        },
        {
          name: 'Submitted (Pending)',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => Math.max(0, d.submittedOrApproved - d.approvedOrLocked)),
          itemStyle: { color: '#2563eb' },
        },
        {
          name: 'Remaining',
          type: 'bar',
          stack: 'total',
          data: data.departmentProgress.map((d) => Math.max(0, d.total - d.submittedOrApproved)),
          itemStyle: { color: '#e2e8f0' },
        },
      ],
    };
  }, [data]);

  if (analyticsQuery.isLoading) {
    return <div className="h-80 animate-pulse rounded-xl bg-slate-200/70" />;
  }

  if (analyticsQuery.isError || !data) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load Python AnalyticsService summary. Verify the gateway and analytics service are running.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Goal Analytics Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Powered by internal Python AnalyticsService (Polars + SciPy) &bull; Scoped to your {currentUser?.role} permissions.
        </p>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Goal Completion Rate</div>
          <div className="mt-1 text-2xl font-semibold text-red-600 tabular-nums">{data.completionRatePct}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Submitted / Approved</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {data.submittedOrApprovedCount} / {data.totalEmployees}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Avg KRAs per Active Plan</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{data.avgKrasPerEmployee}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">100% Weightage Compliant</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
            {data.weightageCompliantCount}
          </div>
        </div>
      </div>

      {/* Apache ECharts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Goal Status Funnel</h2>
          <p className="mt-0.5 text-xs text-slate-500">Distribution of employees across goal lifecycle states</p>
          <div className="mt-3">
            <EChartBox option={funnelOption} height={300} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">Department Goal Progress</h2>
          <p className="mt-0.5 text-xs text-slate-500">Approved, pending review, and remaining goal plans by department</p>
          <div className="mt-3">
            <EChartBox option={deptOption} height={300} />
          </div>
        </div>
      </div>
    </div>
  );
}
