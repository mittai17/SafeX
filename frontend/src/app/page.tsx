
'use client';

import React, { useEffect, useMemo, useState, useRef } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import HistoryChart from '@/components/dashboard/HistoryChart';
import StatusDonut from '@/components/dashboard/StatusDonut';
import RecentAlarmsList from '@/components/dashboard/RecentAlarmsList';
import EvidenceList from '@/components/dashboard/EvidenceList';
import RiskyAssetsTable from '@/components/dashboard/RiskyAssetsTable';
import ReactECharts from 'echarts-for-react';
import { apiFetch, buildApiUrl } from '@/lib/api';
import usePageVisibility from '@/lib/usePageVisibility';
import { Typography, Row, Col, Statistic, Tag, Button, Space, Alert } from 'antd';
import {
  DesktopOutlined,
  CloudServerOutlined,
  ThunderboltOutlined,
  WarningOutlined,
  ReloadOutlined
} from '@ant-design/icons';

const { Title, Text } = Typography;

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [liveAi, setLiveAi] = useState<any>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveStreamActive, setLiveStreamActive] = useState(false);
  const liveStreamRef = useRef(false);
  const [deepAi, setDeepAi] = useState<any>(null);
  const [deepLoading, setDeepLoading] = useState(false);
  const [deepError, setDeepError] = useState<string | null>(null);
  const [heatmap, setHeatmap] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const isVisible = usePageVisibility();
  const isFetchingRef = useRef(false);

  const handleAcquire = async (hostname: string) => {
    // ... preserved for future use if needed, but not in current layout
  };

  const noteUpdated = () => {
    setLastUpdated(new Date().toISOString());
  };

  const fetchHealth = async () => {
    setHealthError(null);
    try {
      const res = await apiFetch('/api/v1/monitoring/health', { auth: true });
      if (res.ok) {
        setHealth(await res.json());
      } else {
        setHealthError('Health endpoint unavailable');
      }
    } catch {
      setHealthError('Health endpoint unavailable');
    }
  };

  const fetchRealData = async () => {
    try {
      setDataError(null);
      const res = await apiFetch('/api/dashboard', { auth: true });
      let dashboardJson: any = null;
      if (res.ok) {
        dashboardJson = await res.json();
        setData(dashboardJson);
        setLastUpdated(new Date().toISOString());
      } else {
        setDataError('Dashboard data unavailable');
      }

      const evRes = await apiFetch('/api/v1/forensics/evidence', { auth: true });
      if (evRes.ok) {
        setEvidence(await evRes.json());
      }

      const alertRes = await apiFetch('/api/v1/siem/alerts', { auth: true });
      if (alertRes.ok) {
        setAlerts(await alertRes.json());
      }

      const heatRes = await apiFetch('/api/v1/siem/heatmap?days=7', { auth: true });
      if (heatRes.ok) {
        setHeatmap(await heatRes.json());
      } else {
        // Empty heatmap so chart still renders with "no data" state
        const today = new Date();
        const days: string[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(today);
          d.setDate(d.getDate() - i);
          days.push(d.toISOString().slice(0, 10));
        }
        setHeatmap({ days, severities: ['Critical', 'High', 'Medium', 'Low'], data: [] });
      }

      setLiveLoading(true);
      setLiveError(null);
      try {
        const aiRes = await apiFetch('/api/v1/ai/live', { auth: true });
        if (aiRes.ok) {
          const json = await aiRes.json();
          setLiveAi(json);
        } else {
          const errText = await aiRes.text();
          setLiveError('Live AI unavailable');
          console.warn('Live AI response not ok:', aiRes.status, errText);
        }
      } catch (e) {
        setLiveError('Live AI unavailable');
        console.warn('Live AI fetch error:', e);
      }
      setLiveLoading(false);

      const primaryHost = dashboardJson?.devices?.[0]?.hostname;
      if (primaryHost) {
        const tRes = await apiFetch(`/api/v1/forensics/timeline?hostname=${primaryHost}`, { auth: true });
        if (tRes.ok) {
          setTimeline(await tRes.json());
        }
      }
    } catch (error) {
      console.error("Failed to fetch dashboard data", error);
      setDataError('Dashboard data unavailable');
      setLiveError('Live AI unavailable');
      setLiveLoading(false);
    } finally {
      noteUpdated();
    }
  };

  const runDeepAnalysis = async () => {
    setDeepLoading(true);
    setDeepError(null);
    try {
      const res = await apiFetch('/api/v1/ai/dashboard', { auth: true });
      if (res.ok) {
        setDeepAi(await res.json());
      } else {
        setDeepError('Deep AI unavailable');
      }
    } catch {
      setDeepError('Deep AI unavailable');
    } finally {
      setDeepLoading(false);
    }
  };

  const fetchData = async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);
    try {
      await Promise.all([fetchRealData(), fetchHealth()]);
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  };

  useEffect(() => {
    if (!isVisible) return;
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [isVisible]);

  useEffect(() => {
    liveStreamRef.current = liveStreamActive;
  }, [liveStreamActive]);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (typeof window === 'undefined' || !('EventSource' in window)) {
      setLiveStreamActive(false);
      return;
    }
    const tokenParam = token ? `token=${encodeURIComponent(token)}&` : '';
    const url = buildApiUrl(`/api/v1/ai/live/stream?${tokenParam}interval=8`);
    const es = new EventSource(url);
    setLiveStreamActive(true);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setLiveAi(data);
        setLiveError(null);
      } catch (e) {
        setLiveError('Live AI stream parse error');
      }
    };
    es.onerror = () => {
      setLiveStreamActive(false);
      setLiveError('Live AI stream disconnected');
      es.close();
    };
    return () => {
      es.close();
      setLiveStreamActive(false);
    };
  }, []);

  const devices = data?.devices || [];
  const primaryDevice = devices[0];
  const history = primaryDevice?.history || [];
  const summary = data?.summary || { total: 0, online: 0, offline: 0, open_vulns: 0, critical_assets: 0, avg_risk: 0 };

  const heatmapOption = useMemo(() => {
    if (!heatmap) return null;
    return {
      tooltip: {
        position: 'top'
      },
      grid: {
        height: '60%',
        top: '10%'
      },
      xAxis: {
        type: 'category',
        data: heatmap.days,
        axisLabel: { color: '#8b949e' }
      },
      yAxis: {
        type: 'category',
        data: heatmap.severities,
        axisLabel: { color: '#8b949e' }
      },
      visualMap: {
        min: 0,
        max: 10,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: '5%',
        textStyle: { color: '#8b949e' }
      },
      series: [
        {
          type: 'heatmap',
          data: heatmap.data,
          label: { show: false },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.5)'
            }
          }
        }
      ]
    };
  }, [heatmap]);

  const severityData = [
    { name: 'Critical', value: alerts.filter((a: any) => a.severity === 'Critical').length, itemStyle: { color: '#f5222d' } },
    { name: 'High', value: alerts.filter((a: any) => a.severity === 'High').length, itemStyle: { color: '#fa8c16' } },
    { name: 'Medium', value: alerts.filter((a: any) => a.severity === 'Medium').length, itemStyle: { color: '#faad14' } },
    { name: 'Low', value: alerts.filter((a: any) => a.severity === 'Low').length, itemStyle: { color: '#52c41a' } },
  ].filter(d => d.value > 0);

  const agentStatus = health?.agent?.status || 'unknown';
  const agentColor = agentStatus === 'online' ? 'green' : agentStatus === 'offline' ? 'red' : 'default';

  return (
    <MainLayout>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <div>
            <Title level={2} style={{ margin: 0, fontWeight: 300 }}>
              Security Dashboard
            </Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Avg Risk: {summary.avg_risk || 0}/100
            </Text>
            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}
            </Text>
          </div>
        </Col>
        <Col>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>Refresh</Button>
        </Col>
      </Row>

      {(dataError || healthError) && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Data feed issues detected"
          description={dataError || healthError}
        />
      )}
      {!loading && devices.length === 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="No live assets yet"
          description="Waiting for agent telemetry. Ensure the agent is running and connected."
        />
      )}

      <Row gutter={[24, 24]}>
        {/* Summary Cards */}
        <Col span={24}>
          <Row gutter={[16, 16]}>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{
                padding: '20px',
                borderRadius: '12px',
                textAlign: 'center',
                position: 'relative',
                overflow: 'hidden'
              }}>
                <div style={{
                  position: 'absolute',
                  top: '-50%',
                  left: '-50%',
                  width: '200%',
                  height: '200%',
                  background: 'radial-gradient(circle, rgba(88,166,255,0.05) 0%, transparent 50%)',
                  animation: 'pulse 4s infinite ease-in-out'
                }} />
                <DesktopOutlined style={{ fontSize: 28, color: '#58a6ff', marginBottom: 8, position: 'relative' }} />
                <Statistic title={<span style={{ color: 'var(--color-text-secondary, #656d76)' }}>Total Assets</span>} value={summary.total} styles={{ content: { fontSize: 28, position: 'relative' } }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <CloudServerOutlined style={{ fontSize: 28, color: '#3fb950', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: 'var(--color-text-secondary, #656d76)' }}>Online</span>} value={summary.online} styles={{ content: { color: '#3fb950', fontSize: 28 } }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <WarningOutlined style={{ fontSize: 28, color: '#faad14', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: 'var(--color-text-secondary, #656d76)' }}>Open Vulns</span>} value={summary.open_vulns || 0} styles={{ content: { color: '#faad14', fontSize: 28 } }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <ThunderboltOutlined style={{ fontSize: 28, color: '#f5222d', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: 'var(--color-text-secondary, #656d76)' }}>Critical Assets</span>} value={summary.critical_assets || 0} styles={{ content: { color: '#f5222d', fontSize: 28 } }} />
              </div>
            </Col>
          </Row>
        </Col>

        {/* Chart & Risky Assets */}
        <Col xs={24} lg={16}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginBottom: 24 }}>
            <Title level={4} style={{ marginBottom: 16 }}>System Performance & Network</Title>
            <HistoryChart data={history} />
          </div>

          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
            <Title level={4} style={{ marginBottom: 16 }}>Top Risky Assets</Title>
            <RiskyAssetsTable data={devices} />
          </div>

          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginTop: 24 }}>
            <Title level={4} style={{ marginBottom: 16 }}>Threat Heatmap (Last 7 Days)</Title>
            {heatmapOption ? (
              <>
                {heatmap && heatmap.data?.length === 0 && (
                  <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>No alerts in the last 7 days.</Text>
                )}
                <ReactECharts option={heatmapOption} style={{ height: 280, width: '100%' }} />
              </>
            ) : (
              <Text type="secondary">Loading heatmap…</Text>
            )}
          </div>
        </Col>

        {/* Right Column: Alerts, Severity, Health */}
        <Col xs={24} lg={8}>
          <Space orientation="vertical" style={{ width: '100%' }} size={24}>
            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <Title level={5} style={{ marginBottom: 8 }}>System Health</Title>
              <Space orientation="vertical" size={4}>
                <Text>Backend: <Tag color={health ? 'green' : 'default'}>{health ? 'Online' : 'Unknown'}</Tag></Text>
                <Text>Agents: <Tag color={agentColor}>{agentStatus.toUpperCase()}</Tag>
                  {typeof health?.agent?.online_count === 'number' && (
                    <span style={{ marginLeft: 6, color: 'var(--color-text-secondary, #656d76)' }}>
                      ({health.agent.online_count}/{health.agent.total_assets ?? 0} online)
                    </span>
                  )}
                </Text>
                <Text>Last heartbeat: {health?.latest?.asset_heartbeat ? new Date(health.latest.asset_heartbeat).toLocaleString() : 'N/A'}</Text>
                <Text>Ingest lag: {typeof health?.ingest_lag_sec === 'number' ? `${health.ingest_lag_sec}s` : 'N/A'}</Text>
              </Space>
            </div>
            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ marginBottom: 8 }}>Live AI (Local)</h3>
              {liveError && <Text style={{ color: '#faad14' }}>{liveError}</Text>}
              <Text style={{ color: 'var(--color-text-secondary, #656d76)', display: 'block', marginTop: 8 }}>
                {liveAi?.summary || (liveLoading ? 'Generating live summary...' : 'Live AI summary not available.')}
              </Text>
              <div style={{ marginTop: 10 }}>
                <Text style={{ color: 'var(--color-text-secondary, #656d76)', fontSize: 12 }}>
                  <strong style={{ color: 'var(--color-text-primary, #1f2328)' }}>Why it matters:</strong> {liveAi?.why || '—'}
                </Text>
              </div>
              <div style={{ marginTop: 10 }}>
                <Title level={5} style={{ marginBottom: 6 }}>What to check next</Title>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary, #656d76)' }}>
                  {(liveAi?.next_steps || []).slice(0, 3).map((r: string, idx: number) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
              <div style={{ marginTop: 8 }}>
                <Tag color="blue">Confidence: {liveAi?.confidence || 'Low'}</Tag>
              </div>
              <div style={{ marginTop: 12 }}>
                <Button icon={<ReloadOutlined />} size="small" onClick={runDeepAnalysis} loading={deepLoading}>
                  Run Deep Analysis
                </Button>
              </div>
              {deepError && <Text style={{ color: '#faad14', display: 'block', marginTop: 8 }}>{deepError}</Text>}
              {deepAi?.summary && (
                <div style={{ marginTop: 10 }}>
                  <Title level={5} style={{ marginBottom: 6 }}>Deep Analysis</Title>
                  <Text style={{ color: 'var(--color-text-secondary, #656d76)', display: 'block' }}>{typeof deepAi.summary === 'string' ? deepAi.summary : ''}</Text>
                  {deepAi?.root_cause && (
                    <Text style={{ color: 'var(--color-text-secondary, #656d76)', display: 'block', marginTop: 6, fontSize: 12 }}>
                      <strong>Root cause:</strong> {typeof deepAi.root_cause === 'string' ? deepAi.root_cause : ''}
                    </Text>
                  )}
                  {Array.isArray(deepAi.recommendations) && deepAi.recommendations.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary, #656d76)', marginTop: 6 }}>
                      {deepAi.recommendations.slice(0, 5).map((r: string, idx: number) => (
                        <li key={idx}>{typeof r === 'string' ? r : String(r)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ marginBottom: 16 }}>Alert Severity</h3>
              <StatusDonut title="Severity" data={severityData} total={alerts.length} />
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ marginBottom: 16 }}>Agent Health</h3>
              <StatusDonut
                title="Health"
                data={[
                  { value: summary.online || 0, name: 'Online', itemStyle: { color: '#3fb950' } },
                  { value: summary.offline || 0, name: 'Offline', itemStyle: { color: '#8b949e' } },
                ]}
                total={summary.total}
              />
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ marginBottom: 16 }}>Recent Alerts</h3>
              <RecentAlarmsList data={alerts} />
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ marginBottom: 16 }}>MITRE Timeline</h3>
              <div style={{ maxHeight: 220, overflow: 'auto' }}>
                {timeline.length > 0 ? timeline.map((t: any, idx: number) => (
                  <div key={idx} style={{ marginBottom: 10 }}>
                    <Text style={{ color: '#656d76', fontSize: 12 }}>{new Date(t.timestamp).toLocaleString()}</Text>
                    <div style={{ fontSize: 13 }}>{t.title}</div>
                    {t.mitre?.technique_id && (
                      <Tag color="purple" style={{ marginTop: 4 }}>{t.mitre.technique_id}</Tag>
                    )}
                  </div>
                )) : (
                  <Text type="secondary">No MITRE events yet.</Text>
                )}
              </div>
            </div>
          </Space>
        </Col>

        <Col span={24}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginBottom: 24 }}>
            <Title level={4} style={{ marginBottom: 16 }}>Evidence Locker</Title>
            <EvidenceList data={evidence} />
          </div>
        </Col>
      </Row>
    </MainLayout>
  );
}
