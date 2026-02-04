
'use client';

import React, { useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import HistoryChart from '@/components/dashboard/HistoryChart';
import StatusDonut from '@/components/dashboard/StatusDonut';
import RecentAlarmsList from '@/components/dashboard/RecentAlarmsList';
import EvidenceList from '@/components/dashboard/EvidenceList';
import RiskyAssetsTable from '@/components/dashboard/RiskyAssetsTable';
import { Typography, Row, Col, Statistic, Tag, Button, Space, message, Layout } from 'antd';
import {
  DesktopOutlined,
  CloudServerOutlined,
  ThunderboltOutlined,
  SafetyCertificateOutlined,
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
  const [loading, setLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();

  const handleAcquire = async (hostname: string) => {
    // ... preserved for future use if needed, but not in current layout
  };

  const fetchRealData = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/dashboard');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }

      const evRes = await fetch('http://localhost:8000/api/v1/forensics/evidence');
      if (evRes.ok) {
        setEvidence(await evRes.json());
      }

      const alertRes = await fetch('http://localhost:8000/api/v1/siem/alerts');
      if (alertRes.ok) {
        setAlerts(await alertRes.json());
      }
    } catch (error) {
      console.error("Failed to fetch dashboard data", error);
    }
  };

  const fetchData = async () => {
    // Safe check for localStorage
    const demo = typeof window !== 'undefined' && localStorage.getItem('demoMode') === 'true';
    if (demo) {
      setData({
        summary: { total: 24, online: 22, offline: 2 },
        devices: Array(24).fill(0).map((_, i) => ({
          hostname: `workstation-${i}`,
          ip: `192.168.1.${100 + i}`,
          status: Math.random() > 0.05 ? 'Online' : 'Offline',
          cpu_percent: Math.random() * 100,
          memory_percent: Math.random() * 100,
          disk_percent: Math.random() * 100,
          history: Array(20).fill(0).map(() => Math.random() * 80),
          timestamp: new Date().toISOString()
        }))
      });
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

  const devices = data?.devices || [];
  const primaryDevice = devices[0];
  const history = primaryDevice?.history || [];
  const summary = data?.summary || { total: 0, online: 0, offline: 0 };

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
          <Title level={2} style={{ margin: 0, color: '#f0f6fc', fontWeight: 300 }}>
            Security Dashboard
            {isDemo && <Tag color="purple" style={{ marginLeft: 10 }}>DEMO MODE</Tag>}
          </Title>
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
                <Statistic title={<span style={{ color: '#8b949e' }}>Total Agents</span>} value={summary.total} valueStyle={{ color: '#f0f6fc', fontSize: 28 }} />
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
                <ThunderboltOutlined style={{ fontSize: 28, color: '#faad14', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Alerts</span>} value={alerts.length} valueStyle={{ color: '#faad14', fontSize: 28 }} />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                <SafetyCertificateOutlined style={{ fontSize: 28, color: '#a371f7', marginBottom: 8 }} />
                <Statistic title={<span style={{ color: '#8b949e' }}>Evidence</span>} value={evidence.length} valueStyle={{ color: '#a371f7', fontSize: 28 }} />
              </div>
            </Col>
          </Row>
        </Col>

        {/* Chart & Risky Assets */}
        <Col xs={24} lg={16}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', marginBottom: 24 }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>System Load (Average)</Title>
            <HistoryChart data={history} />
          </div>

          <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
            <Title level={4} style={{ color: '#f0f6fc', marginBottom: 16 }}>Top Risky Assets</Title>
            <RiskyAssetsTable data={devices} />
          </div>
        </Col>

        {/* Right Column: Alerts, Severity, Health */}
        <Col xs={24} lg={8}>
          <Space direction="vertical" style={{ width: '100%' }} size={24}>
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
