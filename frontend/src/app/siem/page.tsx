
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import ReactECharts from 'echarts-for-react';
import {
    Table,
    Tag,
    Typography,
    Button,
    Space,
    Modal,
    Select,
    message,
    Form,
    Row,
    Col,
    Statistic,
    Input,
    Drawer,
    Divider,
    Switch,
    Alert,
    Tooltip
} from 'antd';
import {
    SafetyCertificateOutlined,
    ReloadOutlined,
    PlusCircleOutlined,
    CheckCircleOutlined,
    CloseCircleOutlined,
    FilterOutlined,
    DownloadOutlined,
    UploadOutlined
} from '@ant-design/icons';
import { apiFetch } from '@/lib/api';
import usePageVisibility from '@/lib/usePageVisibility';

const { Title, Text } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const RANGE_OPTIONS: { label: string; value: string; days: number }[] = [
    { label: 'Last 24h', value: '24h', days: 1 },
    { label: '7 days', value: '7d', days: 7 },
    { label: '30 days', value: '30d', days: 30 },
    { label: 'All (90d)', value: '90d', days: 90 }
];

export default function SiemPage() {
    const [alerts, setAlerts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [selectedAlert, setSelectedAlert] = useState<any>(null);
    const [cases, setCases] = useState<any[]>([]);
    const [caseLoading, setCaseLoading] = useState(false);
    const [stats, setStats] = useState<any>(null);
    const [heatmap, setHeatmap] = useState<any>(null);
    const [sigmaRules, setSigmaRules] = useState<any[]>([]);
    const [sigmaLoading, setSigmaLoading] = useState(false);
    const [sigmaModalOpen, setSigmaModalOpen] = useState(false);
    const [uploadName, setUploadName] = useState('');
    const [uploadContent, setUploadContent] = useState('');
    const [sigmaOverwrite, setSigmaOverwrite] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [severityFilter, setSeverityFilter] = useState<string | undefined>(undefined);
    const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
    const [rangeFilter, setRangeFilter] = useState('7d');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchDraft, setSearchDraft] = useState('');
    const [autoRefresh, setAutoRefresh] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<string | null>(null);
    const [form] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();
    const isVisible = usePageVisibility();

    const activeRange = RANGE_OPTIONS.find((r) => r.value === rangeFilter) ?? RANGE_OPTIONS[1];
    const refreshIntervalMs = 60000;

    const noteUpdated = () => {
        setLastUpdated(new Date().toISOString());
    };

    const fetchAlerts = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            params.set('limit', '200');
            params.set('days', String(activeRange.days));
            if (severityFilter) params.set('severity', severityFilter);
            if (statusFilter) params.set('status', statusFilter);
            if (searchQuery) params.set('q', searchQuery);

            const res = await apiFetch(`/api/v1/siem/alerts?${params.toString()}`, { auth: true });
            if (res.ok) {
                const json = await res.json();
                setAlerts(json);
            } else {
                setError('Failed to load alerts');
            }
        } catch (e) {
            console.error('Failed to fetch alerts', e);
            setError('Failed to load alerts');
        } finally {
            setLoading(false);
            noteUpdated();
        }
    };

    const fetchStats = async () => {
        try {
            const res = await apiFetch(`/api/v1/siem/stats?days=${activeRange.days}`, { auth: true });
            if (res.ok) {
                setStats(await res.json());
            }
        } catch (e) {
            console.error('Failed to fetch stats', e);
        }
    };

    const fetchHeatmap = async () => {
        try {
            const res = await apiFetch(`/api/v1/siem/heatmap?days=${Math.min(activeRange.days, 30)}`, { auth: true });
            if (res.ok) {
                setHeatmap(await res.json());
            }
        } catch (e) {
            console.error('Failed to fetch heatmap', e);
        }
    };

    const fetchSigmaRules = async () => {
        setSigmaLoading(true);
        try {
            const res = await apiFetch('/api/v1/siem/sigma/rules', { auth: true });
            if (res.ok) {
                setSigmaRules(await res.json());
            }
        } catch (e) {
            console.error('Failed to fetch sigma rules', e);
        } finally {
            setSigmaLoading(false);
        }
    };

    const reloadSigmaRules = async () => {
        const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';
        if (!canWrite) {
            messageApi.error('Not authorized to manage Sigma rules');
            return;
        }
        try {
            const res = await apiFetch('/api/v1/siem/sigma/reload', { method: 'POST', auth: true });
            if (res.ok) {
                messageApi.success('Sigma rules reloaded');
                fetchSigmaRules();
            } else {
                messageApi.error('Failed to reload Sigma rules');
            }
        } catch (e) {
            messageApi.error('Failed to reload Sigma rules');
        }
    };

    const uploadSigmaRule = async () => {
        if (!uploadName.trim() || !uploadContent.trim()) {
            messageApi.warning('Provide a file name and rule content');
            return;
        }
        const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';
        if (!canWrite) {
            messageApi.error('Not authorized to manage Sigma rules');
            return;
        }
        try {
            const res = await apiFetch('/api/v1/siem/sigma/rules', {
                method: 'POST',
                auth: true,
                json: { file_name: uploadName, content: uploadContent, overwrite: sigmaOverwrite }
            });
            if (res.ok) {
                messageApi.success('Sigma rule uploaded');
                setUploadName('');
                setUploadContent('');
                setSigmaOverwrite(false);
                fetchSigmaRules();
            } else {
                if (res.status === 409) {
                    messageApi.error('Rule file already exists (enable overwrite to replace)');
                } else {
                    messageApi.error('Failed to upload Sigma rule');
                }
            }
        } catch (e) {
            messageApi.error('Failed to upload Sigma rule');
        }
    };

    const fetchCases = async () => {
        setCaseLoading(true);
        try {
            const res = await apiFetch('/api/v1/cases', { auth: true });
            if (res.ok) {
                setCases(await res.json());
            }
        } catch (e) {
            console.error('Failed to fetch cases', e);
        } finally {
            setCaseLoading(false);
        }
    };

    useEffect(() => {
        fetchAlerts();
    }, [severityFilter, statusFilter, rangeFilter, searchQuery]);

    useEffect(() => {
        fetchStats();
        fetchHeatmap();
    }, [rangeFilter]);

    useEffect(() => {
        apiFetch('/api/v1/auth/me', { auth: true }).then(async (res) => {
            if (res.ok) setCurrentUser(await res.json());
        }).catch(() => { });
    }, []);

    useEffect(() => {
        if (sigmaModalOpen) {
            fetchSigmaRules();
        }
    }, [sigmaModalOpen]);

    useEffect(() => {
        if (!autoRefresh || !isVisible) return;
        const id = setInterval(() => {
            fetchAlerts();
            fetchStats();
            fetchHeatmap();
        }, refreshIntervalMs);
        return () => clearInterval(id);
    }, [autoRefresh, isVisible, severityFilter, statusFilter, rangeFilter, searchQuery]);

    const refreshAll = async () => {
        await Promise.all([fetchAlerts(), fetchStats(), fetchHeatmap()]);
    };

    const formatAge = (ts?: string) => {
        if (!ts) return 'N/A';
        const created = new Date(ts).getTime();
        if (Number.isNaN(created)) return 'N/A';
        const diff = Date.now() - created;
        if (diff < 60000) return 'Just now';
        const minutes = Math.floor(diff / 60000);
        if (minutes < 60) return `${minutes}m`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ${minutes % 60}m`;
        const days = Math.floor(hours / 24);
        return `${days}d ${hours % 24}h`;
    };

    const exportCsv = () => {
        if (!alerts.length) {
            messageApi.warning('No alerts to export');
            return;
        }
        const escapeCsv = (value: any) => {
            const str = (value ?? '').toString();
            if (str.includes('"') || str.includes(',') || str.includes('\n')) {
                return `"${str.replace(/\"/g, '""')}"`;
            }
            return str;
        };
        const headers = ['id', 'rule_name', 'severity', 'status', 'description', 'created_at'];
        const rows = alerts.map((alert) => [
            alert.id,
            alert.rule_name,
            alert.severity,
            alert.resolved ? 'resolved' : 'open',
            alert.description,
            alert.created_at
        ]);
        const csv = [headers.join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `siem_alerts_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
    };

    const openCaseModal = (record: any) => {
        setSelectedAlert(record);
        setIsModalVisible(true);
        fetchCases();
    };

    const openDrawer = (record: any) => {
        setSelectedAlert(record);
        setDrawerOpen(true);
    };

    const handleAddToCase = async (values: any) => {
        const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';
        if (!canWrite) {
            messageApi.error('Not authorized to link alerts');
            return;
        }
        try {
            const res = await apiFetch(`/api/v1/cases/${values.case_id}/alerts/${selectedAlert.id}`, {
                method: 'POST',
                auth: true
            });

            if (res.ok) {
                messageApi.success('Alert linked to case successfully');
                setIsModalVisible(false);
                form.resetFields();
                fetchAlerts();
            } else {
                messageApi.error('Failed to link alert');
            }
        } catch (e) {
            messageApi.error('Error linking alert');
        }
    };

    const toggleResolve = async (record: any, resolved: boolean) => {
        const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';
        if (!canWrite) {
            messageApi.error('Not authorized to update alerts');
            return;
        }
        try {
            const res = await apiFetch(`/api/v1/siem/alerts/${record.id}`, {
                method: 'PATCH',
                auth: true,
                json: { resolved }
            });
            if (res.ok) {
                messageApi.success('Alert updated');
                fetchAlerts();
                fetchStats();
                fetchHeatmap();
            } else {
                messageApi.error('Failed to update alert');
            }
        } catch (e) {
            messageApi.error('Failed to update alert');
        }
    };

    const bulkResolve = async (action: 'resolve' | 'reopen') => {
        if (!selectedRowKeys.length) return;
        const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';
        if (!canWrite) {
            messageApi.error('Not authorized to update alerts');
            return;
        }
        try {
            const res = await apiFetch('/api/v1/siem/alerts/bulk', {
                method: 'POST',
                auth: true,
                json: { action, alert_ids: selectedRowKeys }
            });
            if (res.ok) {
                messageApi.success('Bulk action complete');
                setSelectedRowKeys([]);
                fetchAlerts();
                fetchStats();
                fetchHeatmap();
            } else {
                messageApi.error('Bulk action failed');
            }
        } catch (e) {
            messageApi.error('Bulk action failed');
        }
    };

    const columns = [
        {
            title: 'Severity',
            dataIndex: 'severity',
            key: 'severity',
            render: (sev: string) => {
                let color = 'blue';
                if (sev === 'Critical') color = 'red';
                if (sev === 'High') color = 'orange';
                if (sev === 'Medium') color = 'gold';
                if (sev === 'Low') color = 'green';
                return <Tag color={color}>{sev}</Tag>;
            }
        },
        {
            title: 'Status',
            dataIndex: 'resolved',
            key: 'resolved',
            render: (resolved: boolean) => (
                <Tag color={resolved ? 'green' : 'volcano'}>{resolved ? 'Resolved' : 'Open'}</Tag>
            )
        },
        {
            title: 'Rule Name',
            dataIndex: 'rule_name',
            key: 'rule_name',
            render: (text: string) => <Text strong>{text}</Text>
        },
        {
            title: 'Description',
            dataIndex: 'description',
            key: 'description'
        },
        {
            title: 'Time',
            dataIndex: 'created_at',
            key: 'created_at',
            render: (ts: string) => (ts ? new Date(ts).toLocaleString() : 'N/A')
        },
        {
            title: 'Age',
            dataIndex: 'created_at',
            key: 'age',
            render: (ts: string) => formatAge(ts)
        },
        {
            title: 'Action',
            key: 'action',
            render: (_: any, record: any) => (
                <Space>
                    <Button
                        size="small"
                        icon={<PlusCircleOutlined />}
                        onClick={(e) => {
                            e.stopPropagation();
                            openCaseModal(record);
                        }}
                        disabled={!canWrite || !!record.case_id}
                    >
                        Add to Case
                    </Button>
                    {record.resolved ? (
                        <Button
                            size="small"
                            icon={<CloseCircleOutlined />}
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleResolve(record, false);
                            }}
                            disabled={!canWrite}
                        >
                            Reopen
                        </Button>
                    ) : (
                        <Button
                            size="small"
                            icon={<CheckCircleOutlined />}
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleResolve(record, true);
                            }}
                            disabled={!canWrite}
                        >
                            Resolve
                        </Button>
                    )}
                </Space>
            )
        }
    ];

    const heatmapOption = useMemo(() => {
        if (!heatmap) return null;
        return {
            tooltip: { position: 'top' },
            grid: { height: '60%', top: '10%' },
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

    const trendOption = useMemo(() => {
        if (!stats?.trend) return null;
        return {
            tooltip: { trigger: 'axis' },
            grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
            xAxis: {
                type: 'category',
                data: stats.trend.days,
                axisLabel: { color: '#8b949e' }
            },
            yAxis: {
                type: 'value',
                axisLabel: { color: '#8b949e' },
                splitLine: { lineStyle: { color: '#30363d' } }
            },
            series: [
                {
                    name: 'Alerts',
                    type: 'line',
                    data: stats.trend.counts,
                    smooth: true,
                    areaStyle: { opacity: 0.2 },
                    itemStyle: { color: '#58a6ff' }
                }
            ]
        };
    }, [stats]);

    const severityOption = useMemo(() => {
        if (!stats?.by_severity) return null;
        const data = Object.entries(stats.by_severity).map(([name, value]) => ({
            name,
            value,
            itemStyle: {
                color:
                    name === 'Critical'
                        ? '#f5222d'
                        : name === 'High'
                            ? '#fa8c16'
                            : name === 'Medium'
                                ? '#faad14'
                                : '#52c41a'
            }
        }));
        return {
            tooltip: { trigger: 'item' },
            legend: {
                bottom: 0,
                textStyle: { color: '#8b949e' }
            },
            series: [
                {
                    name: 'Severity Mix',
                    type: 'pie',
                    radius: ['45%', '70%'],
                    avoidLabelOverlap: false,
                    label: { show: false },
                    emphasis: {
                        label: {
                            show: true,
                            fontSize: 14,
                            color: '#ffffff'
                        }
                    },
                    data
                }
            ]
        };
    }, [stats]);

    const rowSelection = {
        selectedRowKeys,
        onChange: (keys: React.Key[]) => setSelectedRowKeys(keys)
    };
    const canWrite = (currentUser?.role || '').toLowerCase() !== 'viewer';

    return (
        <MainLayout>
            {contextHolder}
            <Space orientation="vertical" style={{ width: '100%' }} size="large">
                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <Title level={2} style={{ margin: 0 }}>
                            <SafetyCertificateOutlined style={{ marginRight: 12, color: '#cf222e' }} />
                            SIEM & Alerting
                        </Title>
                        <Text type="secondary" style={{ marginTop: 4, display: 'block' }}>
                            Real-time security events, Sigma detections, and workflow actions.
                        </Text>
                        <Text type="secondary" style={{ marginTop: 4, display: 'block' }}>
                            Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'N/A'}
                        </Text>
                    </div>
                    <Space>
                        <Button icon={<FilterOutlined />} onClick={() => setSigmaModalOpen(true)}>
                            Sigma Rules
                        </Button>
                        <Button icon={<ReloadOutlined />} onClick={refreshAll}>
                            Refresh
                        </Button>
                        <Space size="small">
                            <Switch checked={autoRefresh} onChange={setAutoRefresh} />
                            <Text type="secondary">Auto-refresh (60s)</Text>
                        </Space>
                    </Space>
                </div>

                <Row gutter={[16, 16]}>
                    <Col xs={12} sm={6}>
                        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                            <Statistic title="Total Alerts" value={stats?.total || 0} valueStyle={{ fontSize: 26 }} />
                        </div>
                    </Col>
                    <Col xs={12} sm={6}>
                        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                            <Statistic title="Open" value={stats?.open || 0} valueStyle={{ color: '#fa8c16', fontSize: 26 }} />
                        </div>
                    </Col>
                    <Col xs={12} sm={6}>
                        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                            <Statistic title="Resolved" value={stats?.resolved || 0} valueStyle={{ color: '#52c41a', fontSize: 26 }} />
                        </div>
                    </Col>
                    <Col xs={12} sm={6}>
                        <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px', textAlign: 'center' }}>
                            <Statistic title="Critical" value={stats?.by_severity?.Critical || 0} valueStyle={{ color: '#f5222d', fontSize: 26 }} />
                        </div>
                    </Col>
                </Row>

                <Row gutter={[16, 16]}>
                    <Col xs={24} lg={16}>
                        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
                            <Title level={4} style={{ marginBottom: 16 }}>Alert Trend</Title>
                            {trendOption ? (
                                <ReactECharts option={trendOption} style={{ height: 240, width: '100%' }} />
                            ) : (
                                <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b949e' }}>
                                    No trend data yet.
                                </div>
                            )}
                        </div>
                    </Col>
                    <Col xs={24} lg={8}>
                        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
                            <Title level={4} style={{ marginBottom: 16 }}>Severity Mix</Title>
                            {severityOption ? (
                                <ReactECharts option={severityOption} style={{ height: 240, width: '100%' }} />
                            ) : (
                                <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b949e' }}>
                                    No severity data yet.
                                </div>
                            )}
                        </div>
                    </Col>
                </Row>

                <Row gutter={[16, 16]}>
                    <Col xs={24} lg={14}>
                        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
                            <Title level={4} style={{ marginBottom: 16 }}>Alerts Heatmap</Title>
                            {heatmapOption ? (
                                <ReactECharts option={heatmapOption} style={{ height: 280, width: '100%' }} />
                            ) : (
                                <div style={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b949e' }}>
                                    No heatmap data yet.
                                </div>
                            )}
                        </div>
                    </Col>
                    <Col xs={24} lg={10}>
                        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px' }}>
                            <Title level={4} style={{ marginBottom: 16 }}>Top Rules</Title>
                            <Table
                                size="small"
                                dataSource={stats?.top_rules || []}
                                rowKey="rule_name"
                                pagination={false}
                                columns={[
                                    { title: 'Rule', dataIndex: 'rule_name', key: 'rule_name' },
                                    { title: 'Hits', dataIndex: 'count', key: 'count', width: 80 }
                                ]}
                            />
                        </div>
                    </Col>
                </Row>

                <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px' }}>
                    <Row gutter={[12, 12]} align="middle">
                        <Col xs={24} md={6}>
                            <Input.Search
                                placeholder="Search alerts"
                                value={searchDraft}
                                onChange={(e) => {
                                    const next = e.target.value;
                                    setSearchDraft(next);
                                    if (!next.trim()) {
                                        setSearchQuery('');
                                    }
                                }}
                                onSearch={(value) => setSearchQuery(value.trim())}
                                allowClear
                            />
                        </Col>
                        <Col xs={12} md={4}>
                            <Select
                                placeholder="Severity"
                                style={{ width: '100%' }}
                                allowClear
                                value={severityFilter}
                                onChange={(value) => setSeverityFilter(value)}
                            >
                                <Option value="Critical">Critical</Option>
                                <Option value="High">High</Option>
                                <Option value="Medium">Medium</Option>
                                <Option value="Low">Low</Option>
                            </Select>
                        </Col>
                        <Col xs={12} md={4}>
                            <Select
                                placeholder="Status"
                                style={{ width: '100%' }}
                                allowClear
                                value={statusFilter}
                                onChange={(value) => setStatusFilter(value)}
                            >
                                <Option value="open">Open</Option>
                                <Option value="resolved">Resolved</Option>
                            </Select>
                        </Col>
                        <Col xs={12} md={4}>
                            <Select
                                value={rangeFilter}
                                style={{ width: '100%' }}
                                onChange={(value) => setRangeFilter(value)}
                            >
                                {RANGE_OPTIONS.map((opt) => (
                                    <Option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </Option>
                                ))}
                            </Select>
                        </Col>
                        <Col xs={24} md={6} style={{ textAlign: 'right' }}>
                            <Space>
                                {selectedRowKeys.length > 0 && (
                                    <>
                                        <Tooltip title="Resolve selected">
                                            <Button icon={<CheckCircleOutlined />} onClick={() => bulkResolve('resolve')} disabled={!canWrite}>
                                                Resolve ({selectedRowKeys.length})
                                            </Button>
                                        </Tooltip>
                                        <Tooltip title="Reopen selected">
                                            <Button icon={<CloseCircleOutlined />} onClick={() => bulkResolve('reopen')} disabled={!canWrite}>
                                                Reopen
                                            </Button>
                                        </Tooltip>
                                    </>
                                )}
                                <Button icon={<DownloadOutlined />} onClick={exportCsv}>
                                    Export CSV
                                </Button>
                                <Button icon={<ReloadOutlined />} onClick={refreshAll}>
                                    Refresh
                                </Button>
                            </Space>
                        </Col>
                    </Row>
                </div>

                {error && (
                    <Alert
                        type="warning"
                        showIcon
                        message="Alerts unavailable"
                        description={error}
                    />
                )}
                {!loading && !error && alerts.length === 0 && (
                    <Alert
                        type="info"
                        showIcon
                        message="No alerts yet"
                        description="SIEM is running. Alerts will appear when detections trigger."
                    />
                )}

                <div className="glass-panel" style={{ padding: '24px', borderRadius: '12px', minHeight: '600px' }}>
                    <Table
                        dataSource={alerts}
                        columns={columns}
                        rowKey="id"
                        loading={loading}
                        rowSelection={rowSelection}
                        locale={{ emptyText: loading ? 'Loading alerts...' : 'No alerts found.' }}
                        onRow={(record) => ({
                            onClick: () => openDrawer(record)
                        })}
                    />
                </div>
            </Space>

            <Modal
                title="Add Alert to Case"
                open={isModalVisible}
                onCancel={() => setIsModalVisible(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleAddToCase}>
                    <Form.Item label="Select Case" name="case_id" rules={[{ required: true, message: 'Please select a case' }]}>
                        <Select placeholder="Choose an active case" loading={caseLoading}>
                            {cases.map((c) => (
                                <Option key={c.id} value={c.id}>
                                    {c.title} ({c.status})
                                </Option>
                            ))}
                        </Select>
                    </Form.Item>
                    <Form.Item style={{ textAlign: 'right', marginTop: 20 }}>
                        <Button onClick={() => setIsModalVisible(false)} style={{ marginRight: 8 }}>
                            Cancel
                        </Button>
                        <Button type="primary" htmlType="submit">
                            Link Alert
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title="Sigma Rule Management"
                open={sigmaModalOpen}
                onCancel={() => setSigmaModalOpen(false)}
                footer={null}
                width={820}
            >
                <Space orientation="vertical" style={{ width: '100%' }} size="middle">
                    <Row justify="space-between" align="middle">
                        <Col>
                            <Text type="secondary">Manage active Sigma rule files and reload detections.</Text>
                        </Col>
                        <Col>
                            <Space>
                                <Button icon={<ReloadOutlined />} onClick={reloadSigmaRules} disabled={!canWrite}>
                                    Reload
                                </Button>
                            </Space>
                        </Col>
                    </Row>
                    <Table
                        size="small"
                        dataSource={sigmaRules}
                        rowKey={(row) => row.id || row.title}
                        loading={sigmaLoading}
                        pagination={{ pageSize: 6 }}
                        columns={[
                            { title: 'Title', dataIndex: 'title', key: 'title' },
                            { title: 'Level', dataIndex: 'level', key: 'level', width: 120 },
                            { title: 'Status', dataIndex: 'status', key: 'status', width: 140 },
                            { title: 'File', dataIndex: 'file', key: 'file', width: 180 }
                        ]}
                    />
                    <Divider />
                    <Title level={5}>Upload New Rule</Title>
                    <Row gutter={[12, 12]}>
                        <Col xs={24} md={8}>
                            <Input
                                placeholder="rule_name.yml"
                                value={uploadName}
                                onChange={(e) => setUploadName(e.target.value)}
                            />
                        </Col>
                        <Col xs={24} md={16}>
                            <Space>
                                <Button type="primary" icon={<UploadOutlined />} onClick={uploadSigmaRule} disabled={!canWrite}>
                                    Upload Rule
                                </Button>
                                <Space size="small">
                                    <Switch checked={sigmaOverwrite} onChange={setSigmaOverwrite} disabled={!canWrite} />
                                    <Text type="secondary">Overwrite existing</Text>
                                </Space>
                            </Space>
                        </Col>
                        <Col span={24}>
                            <TextArea
                                rows={6}
                                placeholder="Paste Sigma YAML here"
                                value={uploadContent}
                                onChange={(e) => setUploadContent(e.target.value)}
                            />
                        </Col>
                    </Row>
                </Space>
            </Modal>

            <Drawer
                title="Alert Details"
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                width={420}
            >
                {selectedAlert ? (
                    <Space orientation="vertical" style={{ width: '100%' }} size="small">
                        <Title level={5} style={{ margin: 0 }}>{selectedAlert.rule_name}</Title>
                        <Text type="secondary">{selectedAlert.description}</Text>
                        <Divider style={{ margin: '12px 0' }} />
                        <Text>Severity: <Tag color={selectedAlert.severity === 'Critical' ? 'red' : selectedAlert.severity === 'High' ? 'orange' : selectedAlert.severity === 'Medium' ? 'gold' : 'green'}>{selectedAlert.severity}</Tag></Text>
                        <Text>Status: <Tag color={selectedAlert.resolved ? 'green' : 'volcano'}>{selectedAlert.resolved ? 'Resolved' : 'Open'}</Tag></Text>
                        <Text>Created: {selectedAlert.created_at ? new Date(selectedAlert.created_at).toLocaleString() : 'N/A'}</Text>
                        <Text>Age: {formatAge(selectedAlert.created_at)}</Text>
                        <Text>Rule ID: {selectedAlert.id}</Text>
                        <Divider style={{ margin: '12px 0' }} />
                        <Space>
                            <Button icon={<PlusCircleOutlined />} onClick={() => openCaseModal(selectedAlert)} disabled={!canWrite || !!selectedAlert.case_id}>
                                Add to Case
                            </Button>
                            {selectedAlert.resolved ? (
                                <Button icon={<CloseCircleOutlined />} onClick={() => toggleResolve(selectedAlert, false)} disabled={!canWrite}>
                                    Reopen
                                </Button>
                            ) : (
                                <Button icon={<CheckCircleOutlined />} onClick={() => toggleResolve(selectedAlert, true)} disabled={!canWrite}>
                                    Resolve
                                </Button>
                            )}
                        </Space>
                    </Space>
                ) : (
                    <Text type="secondary">Select an alert to view details.</Text>
                )}
            </Drawer>
        </MainLayout>
    );
}
