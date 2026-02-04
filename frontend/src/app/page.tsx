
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
import { Typography, Row, Col, Statistic, Tag, Button, Space, message } from 'antd';
import {
  DesktopOutlined,
  CloudServerOutlined,
  ThunderboltOutlined,
  WarningOutlined,
  ReloadOutlined
} from '@ant-design/icons';

const { Title, Text } = Typography;

const mockRecentAlarms = [
  { id: '1', rule_name: 'SSH Brute Force', severity: 'Critical', description: 'Repeated failed logins from 192.168.1.105', created_at: new Date().toISOString() },
  { id: '2', rule_name: 'Ransomware Pattern', severity: 'High', description: 'File encryption activity detected on Workstation-Alpha', created_at: new Date().toISOString() },
  { id: '3', rule_name: 'Suspicious Powershell', severity: 'Medium', description: 'Encoded command executed', created_at: new Date().toISOString() },
];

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
  const [isDemo, setIsDemo] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();

  const handleAcquire = async (hostname: string) => {
    // ... preserved for future use if needed, but not in current layout
  };

  const fetchRealData = async () => {
    try {
      const res = await apiFetch('/api/dashboard', { auth: true });
      let dashboardJson: any = null;
      if (res.ok) {
        dashboardJson = await res.json();
        setData(dashboardJson);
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
      }

      if (!liveStreamRef.current) {
        setLiveLoading(true);
        setLiveError(null);
        const aiRes = await apiFetch('/api/v1/ai/live', { auth: true });
        if (aiRes.ok) {
          setLiveAi(await aiRes.json());
        } else {
          setLiveError('Live AI unavailable');
        }
        setLiveLoading(false);
      }

      const primaryHost = dashboardJson?.devices?.[0]?.hostname;
      if (primaryHost) {
        const tRes = await apiFetch(`/api/v1/forensics/timeline?hostname=${primaryHost}`, { auth: true });
        if (tRes.ok) {
          setTimeline(await tRes.json());
        }
      }
    } catch (error) {
      console.error("Failed to fetch dashboard data", error);
      if (!liveStreamRef.current) {
        setLiveError('Live AI unavailable');
        setLiveLoading(false);
      }
    }
  };

  const runDeepAnalysis = async () => {
    const demo = typeof window !== 'undefined' && localStorage.getItem('demoMode') === 'true';
    if (demo) {
      setDeepAi({
        summary: 'Deep analysis indicates potential credential access attempts with lateral movement indicators.',
        recommendations: [
          'Review authentication telemetry and isolate affected hosts.',
          'Validate recent admin privilege escalations.',
          'Run full disk and memory acquisition on top-risk endpoints.'
        ],
        root_cause: 'Likely credential stuffing leading to abnormal process execution patterns.'
      });
      return;
    }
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
    // Safe check for localStorage
    const demo = typeof window !== 'undefined' && localStorage.getItem('demoMode') === 'true';
    if (demo) {
      const demoDevices = Array(24).fill(0).map((_, i) => {
          const hostname = i === 0 ? 'Production-Server-01' : `Workstation-${i.toString().padStart(2, '0')}`;
          const history = Array(20).fill(0).map((__, idx) => ({
            time: new Date(Date.now() - (20 - idx) * 60 * 1000).toISOString(),
            cpu: Math.random() * 80,
            mem: Math.random() * 80,
            net_sent: Math.random() * 500,
            net_recv: Math.random() * 800
          }));

          const hasVulns = i % 5 === 0;
          const vulns = hasVulns ? [
            { package_name: 'openssh-server', severity: 'High', description: 'Weak key exchange algorithms' },
            { package_name: 'sudo', severity: 'Medium', description: 'Heap buffer overflow potential' }
          ] : [];

          return {
            hostname,
            ip: `192.168.1.${100 + i}`,
            status: Math.random() > 0.05 ? 'Online' : 'Offline',
            cpu_percent: Math.random() * 100,
            memory_percent: Math.random() * 100,
            disk_percent: Math.random() * 100,
            network_sent_kbps: Math.random() * 500,
            network_recv_kbps: Math.random() * 800,
            history,
            vuln_count: vulns.length,
            vulnerabilities: vulns,
            timestamp: new Date().toISOString()
          };
        });

      const openVulns = demoDevices.reduce((sum, d) => sum + (d.vuln_count || 0), 0);
      const criticalAssets = demoDevices.filter(d =>
        (d.vuln_count || 0) > 0 || d.cpu_percent > 85 || d.memory_percent > 85 || d.disk_percent > 90
      ).length;

      setData({
        summary: { total: 24, online: 22, offline: 2, open_vulns: openVulns, critical_assets: criticalAssets, avg_risk: 0 },
        devices: demoDevices
      });
      setLiveAi({
        summary: 'Live telemetry shows elevated CPU and network bursts across multiple endpoints.',
        why: 'Sustained spikes often correlate with incident activity or runaway processes.',
        next_steps: [
          'Inspect top risk hosts for unusual processes.',
          'Validate recent login failures and exposed ports.',
          'Confirm high severity vulnerabilities are patched.'
        ],
        confidence: 'Medium'
      });
      setHeatmap({
        days: Array(7).fill(0).map((_, i) => new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10)),
        severities: ['Critical', 'High', 'Medium', 'Low'],
        data: Array(7).fill(0).flatMap((_, d) => [0, 1, 2, 3].map(s => [d, s, Math.floor(Math.random() * 6)]))
      });
      setTimeline([
        { timestamp: new Date().toISOString(), title: 'Brute force detected', mitre: { technique_id: 'T1110' } },
        { timestamp: new Date().toISOString(), title: 'Suspicious PowerShell', mitre: { technique_id: 'T1059' } }
      ]);
      setAlerts([
        { id: '1', rule_name: 'Unauthorized Access', severity: 'Critical', description: 'Failed login attempts from external IP', created_at: new Date().toISOString() },
        { id: '2', rule_name: 'Malware Detected', severity: 'High', description: 'Signature match for Ransomware.A', created_at: new Date(Date.now() - 3600000).toISOString() },
        { id: '3', rule_name: 'Port Scan', severity: 'Medium', description: 'Internal port scan detected', created_at: new Date(Date.now() - 7200000).toISOString() },
        { id: '4', rule_name: 'High CPU', severity: 'Low', description: 'CPU > 90% for 5 mins', created_at: new Date(Date.now() - 10000000).toISOString() },
        { id: '5', rule_name: 'Data Exfiltration', severity: 'Critical', description: 'Large upload to unknown IP', created_at: new Date().toISOString() },
      ]);
      setEvidence([
        { id: '1', file_name: 'memory_dump.raw', evidence_type: 'memory', file_hash_sha256: 'abc123mockhash', hostname: 'workstation-5', uploaded_at: new Date().toISOString() },
        { id: '2', file_name: 'auth.log', evidence_type: 'log', file_hash_sha256: 'def456mockhash', hostname: 'server-db', uploaded_at: new Date().toISOString() },
        { id: '3', file_name: 'registry_hives.zip', evidence_type: 'disk', file_hash_sha256: '789xyzmock', hostname: 'workstation-2', uploaded_at: new Date().toISOString() }
      ]);
    } else {
      await fetchRealData();
    }
    setLoading(false);
  };

  useEffect(() => {
    // Set isDemo state on mount
    setIsDemo(localStorage.getItem('demoMode') === 'true');

    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    liveStreamRef.current = liveStreamActive;
  }, [liveStreamActive]);

  useEffect(() => {
    const demo = typeof window !== 'undefined' && localStorage.getItem('demoMode') === 'true';
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (demo || !token || typeof window === 'undefined' || !('EventSource' in window)) {
      setLiveStreamActive(false);
      return;
    }
    const url = buildApiUrl(`/api/v1/ai/live/stream?token=${encodeURIComponent(token)}&interval=8`);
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

  return (
    <MainLayout>
      {contextHolder}
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <div>
            <Title level={2} style={{ margin: 0, color: '#f0f6fc', fontWeight: 300 }}>
              Security Dashboard
              {isDemo && <Tag color="purple" style={{ marginLeft: 10 }}>DEMO MODE</Tag>}
            </Title>
            <Text style={{ color: '#8b949e', fontSize: 12 }}>
              Avg Risk: {summary.avg_risk || 0}/100
            </Text>
          </div>
        </Col>
        <Col>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>Refresh</Button>
        </Col>
      </Row>

      <Row gutter={[24, 24]}>
        {/* Summary Cards */}
        <Col span={24}>
          <Row gutter={[16, 16]}>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <DesktopOutlined style={{ fontSize: 28, color: '#58a6ff', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Total Assets</span>} value={summary.total} valueStyle={{ color: '#f0f6fc', fontSize: 28 }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <CloudServerOutlined style={{ fontSize: 28, color: '#3fb950', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Online</span>} value={summary.online} valueStyle={{ color: '#3fb950', fontSize: 28 }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <WarningOutlined style={{ fontSize: 28, color: '#faad14', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Open Vulns</span>} value={summary.open_vulns || 0} valueStyle={{ color: '#faad14', fontSize: 28 }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <ThunderboltOutlined style={{ fontSize: 28, color: '#f5222d', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Critical Assets</span>} value={summary.critical_assets || 0} valueStyle={{ color: '#f5222d', fontSize: 28 }} />
              </div>
            </Col>
          </Row>
        </Col>

        {/* Chart & Risky Assets */}
        <Col xs={24} lg={16}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginBottom: 24 }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>System Performance & Network</Title>
            <HistoryChart data={history} />
          </div>

          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>Top Risky Assets</Title>
            <RiskyAssetsTable data={devices} />
          </div>

          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginTop: 24 }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>Threat Heatmap (Last 7 Days)</Title>
            {heatmapOption ? (
              <ReactECharts option={heatmapOption} style={{ height: 280, width: '100%' }} />
            ) : (
              <Text style={{ color: '#8b949e' }}>No heatmap data available.</Text>
            )}
          </div>
        </Col>

        {/* Right Column: Alerts, Severity, Health */}
        <Col xs={24} lg={8}>
          <Space direction="vertical" style={{ width: '100%' }} size={24}>
            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ color: '#f0f6fc', marginBottom: 8 }}>Live AI (Local)</h3>
              {liveError && <Text style={{ color: '#faad14' }}>{liveError}</Text>}
              <Text style={{ color: '#8b949e', display: 'block', marginTop: 8 }}>
                {liveAi?.summary || (liveLoading ? 'Generating live summary...' : 'Live AI summary not available.')}
              </Text>
              <div style={{ marginTop: 10 }}>
                <Text style={{ color: '#8b949e', fontSize: 12 }}>
                  <strong style={{ color: '#c9d1d9' }}>Why it matters:</strong> {liveAi?.why || '—'}
                </Text>
              </div>
              <div style={{ marginTop: 10 }}>
                <Title level={5} style={{ color: '#f0f6fc', marginBottom: 6 }}>What to check next</Title>
                <ul style={{ margin: 0, paddingLeft: 18, color: '#8b949e' }}>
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
                  <Title level={5} style={{ color: '#f0f6fc', marginBottom: 6 }}>Deep Analysis</Title>
                  <Text style={{ color: '#8b949e' }}>{deepAi.summary}</Text>
                  {deepAi?.recommendations && (
                    <ul style={{ margin: 0, paddingLeft: 18, color: '#8b949e', marginTop: 6 }}>
                      {deepAi.recommendations.slice(0, 3).map((r: string, idx: number) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ color: '#f0f6fc', marginBottom: 16 }}>Alert Severity</h3>
              <StatusDonut title="Severity" data={severityData} total={alerts.length} />
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ color: '#f0f6fc', marginBottom: 16 }}>Agent Health</h3>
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
              <h3 style={{ color: '#f0f6fc', marginBottom: 16 }}>Recent Alerts</h3>
              <RecentAlarmsList data={alerts.length > 0 ? alerts : mockRecentAlarms} />
            </div>

            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <h3 style={{ color: '#f0f6fc', marginBottom: 16 }}>MITRE Timeline</h3>
              <div style={{ maxHeight: 220, overflow: 'auto' }}>
                {timeline.length > 0 ? timeline.map((t: any, idx: number) => (
                  <div key={idx} style={{ marginBottom: 10 }}>
                    <Text style={{ color: '#8b949e', fontSize: 12 }}>{new Date(t.timestamp).toLocaleString()}</Text>
                    <div style={{ color: '#f0f6fc', fontSize: 13 }}>{t.title}</div>
                    {t.mitre?.technique_id && (
                      <Tag color="purple" style={{ marginTop: 4 }}>{t.mitre.technique_id}</Tag>
                    )}
                  </div>
                )) : (
                  <Text style={{ color: '#8b949e' }}>No MITRE events yet.</Text>
                )}
              </div>
            </div>
          </Space>
        </Col>

        <Col span={24}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginBottom: 24 }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>Evidence Locker</Title>
            <EvidenceList data={evidence} />
          </div>
        </Col>
      </Row>
    </MainLayout>
  );
}
