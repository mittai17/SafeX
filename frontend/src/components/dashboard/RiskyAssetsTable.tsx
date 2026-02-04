
'use client';
import { Table, Tag, Progress, Typography, Tooltip, List, Button, message } from 'antd';
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons';
import { apiFetch } from '@/lib/api';

const { Text } = Typography;

const severityWeight = (sev?: string) => {
    if (!sev) return 0;
    const s = sev.toLowerCase();
    if (s === 'critical') return 30;
    if (s === 'high') return 20;
    if (s === 'medium') return 12;
    if (s === 'low') return 5;
    return 0;
};

const getStatus = (record: any) => {
    if (record.status) return record.status;
    if (!record.timestamp) return 'Unknown';
    const ts = new Date(record.timestamp).getTime();
    if (Number.isNaN(ts)) return 'Unknown';
    const ageMs = Date.now() - ts;
    return ageMs > 2 * 60 * 1000 ? 'Offline' : 'Online';
};

const formatTimeAgo = (timestamp?: string) => {
    if (!timestamp) return '—';
    const ts = new Date(timestamp).getTime();
    if (Number.isNaN(ts)) return '—';
    const diffMs = Date.now() - ts;
    const diffSec = Math.max(0, Math.floor(diffMs / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    return `${diffHr}h ago`;
};

const computeRiskScore = (record: any) => {
    if (typeof record.risk_score === 'number') return record.risk_score;
    const cpu = record.cpu_percent || 0;
    const mem = record.memory_percent || 0;
    const disk = record.disk_percent || 0;
    const base = Math.max(cpu, mem, disk);
    const netTotal = (record.network_sent_kbps || 0) + (record.network_recv_kbps || 0);
    const netBonus = netTotal > 5000 ? 20 : netTotal > 2000 ? 10 : 0;
    const vulnScore = Math.min(
        40,
        (record.vulnerabilities || []).reduce((sum: number, v: any) => sum + severityWeight(v.severity), 0) ||
        (record.vuln_count || 0) * 5
    );
    const offlineBonus = getStatus(record) === 'Offline' ? 15 : 0;
    return Math.min(100, Math.round(base + netBonus + vulnScore + offlineBonus));
};

const computeRiskFactors = (record: any) => {
    if (Array.isArray(record.risk_factors) && record.risk_factors.length > 0) return record.risk_factors;
    const factors: string[] = [];
    if ((record.cpu_percent || 0) > 85) factors.push('High CPU');
    if ((record.memory_percent || 0) > 85) factors.push('High Memory');
    if ((record.disk_percent || 0) > 90) factors.push('Disk Pressure');
    const netTotal = (record.network_sent_kbps || 0) + (record.network_recv_kbps || 0);
    if (netTotal > 5000) factors.push('Network Spike');
    else if (netTotal > 2000) factors.push('Elevated Network');
    const hasCritical = (record.vulnerabilities || []).some((v: any) => (v.severity || '').toLowerCase() === 'critical');
    const hasHigh = (record.vulnerabilities || []).some((v: any) => (v.severity || '').toLowerCase() === 'high');
    if (hasCritical) factors.push('Critical Vulns');
    else if (hasHigh || (record.vuln_count || 0) > 0) factors.push('Vulnerabilities');
    if (getStatus(record) === 'Offline') factors.push('Offline');
    return factors;
};

const RiskyAssetsTable = ({ data }: { data: any[] }) => {
    const [messageApi, contextHolder] = message.useMessage();

    const handleQuarantine = async (record: any) => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        if (!token) {
            messageApi.error('Please log in to quarantine assets.');
            return;
        }
        try {
            const res = await apiFetch(`/api/v1/assets/${record.asset_id}/quarantine`, {
                method: 'POST',
                auth: true
            });
            if (res.ok) {
                messageApi.success(`Quarantine requested for ${record.hostname}`);
            } else {
                messageApi.error('Quarantine failed');
            }
        } catch {
            messageApi.error('Quarantine request error');
        }
    };

    const columns = [
        {
            title: 'Hostname',
            dataIndex: 'hostname',
            key: 'hostname',
            render: (text: string, record: any) => (
                <div>
                    <Text strong style={{ color: '#58a6ff' }}>{text}</Text>
                    <div style={{ fontSize: '10px', color: '#8b949e' }}>{record.ip || '—'}</div>
                    {record.os?.name && (
                        <div style={{ fontSize: '10px', color: '#6e7681' }}>
                            {record.os.name} {record.os.release || ''}
                        </div>
                    )}
                </div>
            )
        },
        {
            title: 'Status',
            key: 'status',
            render: (_: any, record: any) => {
                const status = getStatus(record);
                return <Tag color={status === 'Online' ? 'green' : status === 'Offline' ? 'red' : 'default'}>{status}</Tag>;
            }
        },
        {
            title: 'Risk Score',
            key: 'score',
            render: (_: any, record: any) => {
                const score = computeRiskScore(record);
                const factors = computeRiskFactors(record);
                let color = '#52c41a';
                if (score >= 80) color = '#f5222d';
                else if (score >= 60) color = '#faad14';
                return (
                    <div style={{ width: 120 }}>
                        <Tooltip title={factors.length > 0 ? factors.join(', ') : 'No significant risk factors'}>
                            <Progress percent={Math.round(score)} size="small" strokeColor={color} />
                        </Tooltip>
                        <div style={{ fontSize: '10px', color: '#8b949e', marginTop: 2 }}>
                            {factors.slice(0, 2).join(' • ') || 'Stable'}
                        </div>
                    </div>
                );
            }
        },
        {
            title: 'Vulns',
            dataIndex: 'vuln_count',
            key: 'vuln_count',
            render: (count: number, record: any) => (
                <Tooltip
                    title={
                        record.vulnerabilities && record.vulnerabilities.length > 0 ? (
                            <List
                                size="small"
                                dataSource={record.vulnerabilities}
                                renderItem={(item: any) => (
                                    <List.Item style={{ padding: '4px 0', border: 'none' }}>
                                        <Tag color={item.severity === 'Critical' ? 'red' : item.severity === 'High' ? 'orange' : item.severity === 'Medium' ? 'gold' : 'blue'} style={{ fontSize: '10px' }}>
                                            {item.severity}
                                        </Tag>
                                        <Text style={{ color: '#fff', fontSize: '11px' }}>{item.package_name}</Text>
                                    </List.Item>
                                )}
                            />
                        ) : 'No vulnerabilities detected'
                    }
                    overlayStyle={{ maxWidth: '300px' }}
                >
                    <Tag color={count > 0 ? (record.vulnerabilities?.some((v: any) => v.severity === 'Critical') ? 'red' : 'orange') : 'green'} style={{ cursor: 'help' }}>
                        {count || 0}
                    </Tag>
                </Tooltip>
            )
        },
        {
            title: 'Network (KB/s)',
            key: 'network',
            render: (_: any, record: any) => {
                const sent = typeof record.network_sent_kbps === 'number' ? record.network_sent_kbps.toFixed(1) : '—';
                const recv = typeof record.network_recv_kbps === 'number' ? record.network_recv_kbps.toFixed(1) : '—';
                return (
                    <div style={{ fontSize: '12px' }}>
                        <div style={{ color: '#faad14' }}>
                            <ArrowUpOutlined style={{ fontSize: '10px' }} /> {sent}
                        </div>
                        <div style={{ color: '#a371f7' }}>
                            <ArrowDownOutlined style={{ fontSize: '10px' }} /> {recv}
                        </div>
                    </div>
                );
            }
        },
        {
            title: 'Last Seen',
            key: 'last_seen',
            render: (_: any, record: any) => (
                <Text style={{ color: '#8b949e', fontSize: '12px' }}>{formatTimeAgo(record.timestamp)}</Text>
            )
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Button
                    size="small"
                    danger
                    disabled={!record.asset_id}
                    onClick={() => handleQuarantine(record)}
                >
                    Quarantine
                </Button>
            )
        }
    ];

    // Sort by risk
    const sorted = [...data].sort((a, b) => {
        return computeRiskScore(b) - computeRiskScore(a);
    }).slice(0, 10);

    return (
        <>
            {contextHolder}
            <Table
                columns={columns}
                dataSource={sorted}
                pagination={false}
                size="small"
                rowKey="hostname"
                className="glass-table"
            />
        </>
    );
};

export default RiskyAssetsTable;
